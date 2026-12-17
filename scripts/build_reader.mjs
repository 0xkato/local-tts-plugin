// Produce one movable file. file:// pages cannot fetch sibling modules or
// weights, so embed the verified extension inputs and load them in a worker.
import { build } from "esbuild";
import { createWriteStream } from "node:fs";
import { cp, readFile, readdir, realpath, rename, rm } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const [root, dist] = process.argv.slice(2);
const portable = await realpath(join(root, "portable"));
const reader = join(portable, "reader");
await cp(fileURLToPath(new URL("../portable/reader/", import.meta.url)), reader, { recursive: true });
const source = name => readFile(join(reader, name), "utf8");

async function bundle(entry, worker = false) {
  const result = await build({
    entryPoints: [entry],
    absWorkingDir: portable,
    bundle: true,
    write: false,
    // Chromium rejects module workers created from a blob on a file: page.
    format: worker ? "iife" : "esm",
    define: worker ? { "import.meta.url": "self.location.href" } : {},
    target: "es2022",
    plugins: [{
      name: "embedded-kokoro",
      setup(build) {
        build.onResolve({ filter: /^\.\/resources\.mjs$/ }, () => ({ path: join(reader, "embedded.mjs") }));
      },
    }],
  });
  return result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
}

async function* files(folder, prefix = "") {
  for (const item of (await readdir(folder, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, "en"))) {
    if (item.isDirectory()) yield* files(join(folder, item.name), prefix + item.name + "/");
    else yield prefix + item.name;
  }
}

async function notices() {
  const dir = join(root, "licenses");
  let text = "";
  for await (const name of files(dir)) {
    text += name + "\n\n" + await readFile(join(dir, name), "utf8") + "\n\n";
  }
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
}

const assets = ["vendor/ort/ort-wasm-simd-threaded.mjs", "vendor/ort/ort-wasm-simd-threaded.wasm"];
for (const name of ["model", "vendor/misaki/data"]) {
  for await (const file of files(join(portable, name))) assets.push(name + "/" + file);
}

const css = await source("reader.css");
const icon = await readFile(join(root, "icons/icon.svg"), "utf8");
const licenses = await notices();
const html = (await source("reader.html"))
  .replace("<!-- style -->", () => "<style>" + css + "</style>")
  .replace("<!-- icon -->", () => icon)
  .replace("<!-- notices -->", () => licenses);
const front = await bundle(join(reader, "reader.mjs"));
const worker = await bundle(join(portable, "synth.mjs"), true);
const destination = join(dist, "Local-TTS.html");
async function* render() {
  const [before, after] = html.split("<!-- embedded reader -->");
  yield before;
  yield '<script type="text/plain" id="worker">' + worker + "</script>\n";
  for (const name of assets) {
    const data = gzipSync(await readFile(join(portable, name)));
    // Keep individual text nodes small even for the 92 MB model.
    for (let offset = 0; offset < data.length; offset += 1024 * 1024) {
      const encoded = data.subarray(offset, offset + 1024 * 1024).toString("base64");
      yield '<script type="application/octet-stream" data-file="./' + name + '">' + encoded + "</script>\n";
    }
  }
  yield '<script type="module">' + front + "</script>\n" + after;
}

const tmp = destination + "." + process.pid + ".tmp";
const out = createWriteStream(tmp);
try {
  await pipeline(render(), out);
  await rename(tmp, destination);
  console.log("Local-TTS.html  " + out.bytesWritten.toLocaleString("en") + " bytes");
} finally {
  await rm(tmp, { force: true });
}
