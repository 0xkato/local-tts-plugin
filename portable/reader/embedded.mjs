// The first message supplies the compressed files. Later messages use the
// normal synthesis protocol. Decode only the voice and accent in use.
let assets;

export async function configure(ort) {
  assets = await new Promise(resolve => {
    self.addEventListener("message", event => {
      event.stopImmediatePropagation();
      resolve(event.data);
    }, { once: true });
  });
  const base = "./vendor/ort/ort-wasm-simd-threaded";
  // The runtime resolves the binary relative to its loader even with a
  // wasmBinary override. A blob URL cannot serve as that base directory.
  async function url(extension, type) {
    const response = await packaged(base + extension);
    return URL.createObjectURL(new Blob([await response.blob()], { type }));
  }
  ort.env.wasm.wasmPaths = {
    mjs: await url(".mjs", "text/javascript"),
    wasm: await url(".wasm", "application/wasm"),
  };
}

export async function packaged(path) {
  const parts = assets[path];
  if (!parts) throw new Error("Missing reader data. Download Local TTS again.");
  const chunks = [];
  for (const part of parts) {
    const encoded = await part.text();
    const bytes = Uint8Array.fromBase64
      ? Uint8Array.fromBase64(encoded)
      : Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
    chunks.push(bytes);
  }
  return new Response(new Blob(chunks).stream().pipeThrough(new DecompressionStream("gzip")));
}
