// The extension can read its bundled files directly. The standalone reader
// supplies the same interface from embedded data in its HTML file.
export function configure(ort) {
  ort.env.wasm.wasmPaths = new URL("./vendor/ort/", import.meta.url).href;
}

export async function packaged(path) {
  const response = await fetch(new URL(path, import.meta.url));
  if (!response.ok) throw new Error("Missing packaged Kokoro file: " + path);
  return response;
}
