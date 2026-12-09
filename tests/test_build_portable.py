"""Packaging the portable edition so Firefox's add-on validator accepts it."""
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("build_portable", ROOT / "scripts" / "build_portable.py")
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)


def test_a_large_json_file_becomes_parts_under_the_limit(tmp_path):
    source, target = tmp_path / "data", tmp_path / "out"
    source.mkdir()
    tagger = {"scale": 1000, "tags": ["NN", "VB"], "empty": {},
              "weights": {f"word{i}": [i, -i, i * 7] for i in range(4000)}}
    (source / "tagger.json").write_text(json.dumps(tagger))
    (source / "small.json").write_text('{"a": 1}')
    (source / "bart-us.bin").write_bytes(b"\x00\x01")

    build.copy_misaki_data(source, target, part_size=20_000)

    index = json.loads((target / "tagger.json").read_text())
    names = index["local-tts:parts"]
    assert len(names) > 3
    assert all((target / name).stat().st_size <= 20_000 for name in names)
    assert build.merge_parts(json.loads((target / name).read_text()) for name in names) == tagger
    assert (target / "small.json").read_text() == '{"a": 1}'
    assert (target / "bart-us.bin").read_bytes() == b"\x00\x01"
