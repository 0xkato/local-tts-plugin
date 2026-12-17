"""Build the offline reader and both extension ZIPs. Run npm ci --ignore-scripts first."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from urllib.request import urlopen
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from local_tts_plugin.register import CHROME_KEY

PORTABLE = ROOT / "portable"
CACHE = ROOT / "build" / "portable-assets"
DIST = ROOT / "dist"
# Mozilla's add-on validator will not parse a page, script or JSON file of
# 5 MiB or more, and AMO will not sign an add-on that contains one.
PARSED = {".html", ".htm", ".js", ".jsm", ".mjs", ".json", ".properties", ".ftl", ".dtd"}
PARSE_LIMIT = 5 * 1024 * 1024
PARTS = "local-tts:parts"  # joined again by portable/misaki-data.mjs


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def verified_asset(url, dest, digest):
    if dest.exists() and sha256(dest) == digest:
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=dest.parent, delete=False) as stream:
        tmp = Path(stream.name)
    try:
        with urlopen(url, timeout=120) as source, tmp.open("wb") as target:
            shutil.copyfileobj(source, target)
        if sha256(tmp) != digest:
            raise ValueError(f"Checksum mismatch: {url}")
        tmp.replace(dest)
        return dest
    finally:
        tmp.unlink(missing_ok=True)


def merge_parts(parts):
    whole = {}
    for part in parts:
        for key, value in part.items():
            if isinstance(value, dict) and isinstance(whole.get(key), dict):
                whole[key].update(value)
            else:
                whole[key] = value
    return whole


def split_json(data, part_size):
    """Cut a JSON object into objects of about part_size bytes, splitting large members."""
    parts, size = [{}], 0
    for key, value in data.items():
        members = value.items() if isinstance(value, dict) and value else [(None, value)]
        for name, item in members:
            cost = len(json.dumps([key if name is None else name, item], ensure_ascii=False).encode())
            if size and size + cost > part_size:
                parts.append({})
                size = 0
            if name is None:
                parts[-1][key] = item
            else:
                parts[-1].setdefault(key, {})[name] = item
            size += cost
    return parts


def copy_misaki_data(source, target, part_size=4_000_000):
    target.mkdir(parents=True)
    for path in sorted(source.iterdir()):
        if path.suffix != ".json" or path.stat().st_size <= part_size:
            shutil.copy(path, target / path.name)
            continue
        data = json.loads(path.read_text(encoding="utf-8"))
        texts = [json.dumps(part, ensure_ascii=False, separators=(",", ":")) for part in split_json(data, part_size)]
        if merge_parts(json.loads(text) for text in texts) != data:
            raise SystemExit(f"Splitting {path.name} changed its contents")
        names = [f"{path.stem}.{number}.json" for number in range(1, len(texts) + 1)]
        for name, text in zip(names, texts):
            (target / name).write_text(text, encoding="utf-8")
        (target / path.name).write_text(json.dumps({PARTS: names}) + "\n", encoding="utf-8")


def populate(root):
    shutil.copytree(ROOT / "extension", root, dirs_exist_ok=True)
    target = root / "portable"
    target.mkdir()
    for name in ("transport.js", "audio.html", "audio.mjs", "offscreen.mjs", "firefox-transport.mjs",
                 "synth.mjs", "resources.mjs", "text.mjs", "voices.mjs", "speech.mjs", "misaki-data.mjs"):
        shutil.copy(PORTABLE / name, target / name)

    lock = json.loads((PORTABLE / "model-assets.json").read_text())
    base = f'https://huggingface.co/{lock["repository"]}/resolve/{lock["revision"]}/'
    def model_file(item):
        name, digest = item
        asset = verified_asset(base + name, CACHE / name, digest)
        dest = target / "model" / name
        dest.parent.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(asset, dest)
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(model_file, lock["files"].items()))

    modules = ROOT / "node_modules"
    runtime = target / "vendor" / "ort"
    runtime.mkdir(parents=True)
    for name in ("ort.wasm.min.mjs", "ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"):
        shutil.copy(modules / "onnxruntime-web" / "dist" / name, runtime / name)
    misaki = modules / "misaki-js"
    g2p = target / "vendor" / "misaki"
    (g2p / "src").mkdir(parents=True)
    for name in ("index", "bart", "g2p", "lexicon", "normalize", "num2words-en", "tagger", "tokenizer"):
        shutil.copy(misaki / "src" / (name + ".js"), g2p / "src")
    copy_misaki_data(misaki / "data", g2p / "data")
    notices = root / "licenses"
    notices.mkdir()
    shutil.copy(ROOT / "LICENSE", notices / "Local-TTS-MIT.txt")
    shutil.copytree(misaki / "licenses", notices / "licenses")
    for name in ("LICENSE", "NOTICE", "THIRD_PARTY_NOTICES.md"):
        shutil.copy(misaki / name, notices / name)
    shutil.copy(PORTABLE / "THIRD-PARTY.md", notices)
    ort = "https://raw.githubusercontent.com/microsoft/onnxruntime/v1.23.2/"
    for name, digest in (
        ("LICENSE", "2f07c72751aed99790b8a4869cf2311df85a860b22ded05fa22803587a48922c"),
        ("ThirdPartyNotices.txt", "e9e90971a8e75a9a8ac0c6412e29c1202d079998389915aa485f46c816c3b4cc"),
    ):
        shutil.copy(verified_asset(ort + name, CACHE / "onnxruntime" / name, digest), notices / ("onnxruntime-" + name))


def check_sizes(root):
    large = sorted(path.relative_to(root).as_posix() for path in root.rglob("*")
                   if path.suffix in PARSED and path.stat().st_size >= PARSE_LIMIT)
    if large:
        raise SystemExit("Too large for Firefox's add-on validator: " + ", ".join(large))


def archive(root, browser, version):
    manifest = json.loads((ROOT / "extension" / "manifest.json").read_text())
    manifest["version"] = version
    manifest["description"] = "Highlight text and listen offline with the eight Kokoro voices included in Local TTS."
    manifest["permissions"].remove("nativeMessaging")
    manifest["content_security_policy"] = {
        "extension_pages": "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; object-src 'none'"
    }
    loader = root / "background-portable.js"
    if browser == "chromium":
        shutil.copy(PORTABLE / "start.html", root / "Start Here.html")
        manifest.pop("browser_specific_settings")
        manifest["key"] = CHROME_KEY
        manifest["minimum_chrome_version"] = "116"
        manifest["permissions"].append("offscreen")
        manifest["background"] = {"service_worker": loader.name}
        loader.write_text('importScripts("portable/transport.js", "background.js");\n', encoding="utf-8")
    else:
        (root / "Start Here.html").unlink(missing_ok=True)
        loader.unlink(missing_ok=True)
        manifest["background"] = {"type": "module", "scripts": ["portable/firefox-transport.mjs", "background.js"]}
    (root / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    dest = DIST / f"local-tts-{version}-{browser}.zip"
    with tempfile.NamedTemporaryFile(dir=DIST, delete=False) as f:
        tmp = Path(f.name)
    try:
        with zipfile.ZipFile(tmp, "w") as package:
            for path in sorted(p for p in root.rglob("*") if p.is_file()):
                info = zipfile.ZipInfo(path.relative_to(root).as_posix(), date_time=(2020, 1, 1, 0, 0, 0))
                info.create_system = 3
                info.external_attr = 0o100644 << 16
                package.writestr(info, path.read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
        tmp.replace(dest)
    finally:
        tmp.unlink(missing_ok=True)
    print(f"{dest.name}  {dest.stat().st_size:,} bytes  SHA256 {sha256(dest)}", flush=True)


if __name__ == "__main__":
    DIST.mkdir(exist_ok=True)
    version = json.loads((ROOT / "package.json").read_text())["version"]
    with tempfile.TemporaryDirectory() as work:
        root = Path(work)
        populate(root)
        check_sizes(root)
        for browser in ("chromium", "firefox"):
            archive(root, browser, version)
        subprocess.run(["node", str(ROOT / "scripts/build_reader.mjs"), str(root), str(DIST)], check=True)
