import * as ort from "./vendor/ort/ort.wasm.min.mjs";
import { createEnglishG2P } from "./vendor/misaki/src/index.js";
import { misakiData } from "./misaki-data.mjs";
import { speakable } from "./speech.mjs";
import { tokenChunks } from "./text.mjs";
import { voices } from "./voices.mjs";

ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
ort.env.wasm.wasmPaths = new URL("./vendor/ort/", import.meta.url).href;
const styles = new Map();
let model;
let vocabulary;

async function packaged(path) {
  const response = await fetch(new URL(path, import.meta.url));
  if (!response.ok) throw new Error("Missing packaged Kokoro file: " + path);
  return response;
}

const asset = path => packaged("./model/" + path);
const accent = createEnglishG2P(misakiData(name => packaged("./vendor/misaki/data/" + name).then(r => r.arrayBuffer())));

async function prepare(voice) {
  if (!Object.hasOwn(voices, voice)) throw new Error("Unknown Kokoro voice");
  model ??= asset("onnx/model_quantized.onnx").then(r => r.arrayBuffer())
    .then(bytes => ort.InferenceSession.create(new Uint8Array(bytes), { executionProviders: ["wasm"] }));
  vocabulary ??= asset("tokenizer.json").then(r => r.json()).then(data => data.model.vocab);
  if (!styles.has(voice)) {
    styles.set(voice, asset("voices/" + voice + ".bin").then(r => r.arrayBuffer()).then(b => new Float32Array(b)));
  }
  return Promise.all([model, vocabulary, styles.get(voice), accent(voice.startsWith("b") ? "gb" : "us")]);
}

async function generate({ text, voice, speed }) {
  const [session, vocab, styles, phonemize] = await prepare(voice);
  const parts = [];
  for (const tokens of tokenChunks(phonemize(speakable(text)), vocab)) {
    const ids = BigInt64Array.from([0, ...tokens, 0], BigInt);
    const offset = tokens.length * 256;
    const inputs = {
      input_ids: new ort.Tensor("int64", ids, [1, ids.length]),
      style: new ort.Tensor("float32", styles.subarray(offset, offset + 256), [1, 256]),
      speed: new ort.Tensor("float32", Float32Array.of(speed), [1]),
    };
    const { waveform } = await session.run(inputs, ["waveform"]);
    parts.push(waveform.data.slice());
    waveform.dispose();
    for (const tensor of Object.values(inputs)) tensor.dispose();
  }
  const audio = new Float32Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    audio.set(part, offset);
    offset += part.length;
  }
  return audio;
}

// A seek or voice change may arrive while WASM is busy. Only the newest
// waiting request needs to run once the current inference yields.
let running = false;
let waiting = null;
self.onmessage = async ({ data }) => {
  if (waiting) self.postMessage({ id: waiting.id, error: "Reading superseded" });
  waiting = data;
  if (running) return;
  running = true;
  while (waiting) {
    const job = waiting;
    waiting = null;
    try {
      if (job.type === "preload") {
        await prepare(job.voice);
        self.postMessage({ id: job.id });
      } else {
        const samples = await generate(job);
        self.postMessage({ id: job.id, samples }, [samples.buffer]);
      }
    } catch (error) {
      self.postMessage({ id: job.id, error: error.message || String(error) });
    }
  }
  running = false;
};
