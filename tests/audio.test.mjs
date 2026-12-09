import test from "node:test";
import assert from "node:assert/strict";

// Stand-ins for the synthesis worker and Web Audio, so the player runs in Node.
const workers = [];
globalThis.Worker = class {
  constructor() { this.posted = []; workers.push(this); }
  postMessage(message) { this.posted.push(message); }
  reply(id) { this.onmessage({ data: { id, samples: new Float32Array(2400).fill(0.1) } }); }
  terminate() {}
};
const sources = [];
globalThis.AudioContext = class {
  state = "running";
  destination = {};
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
  createBuffer() { return { copyToChannel() {} }; }
  createBufferSource() {
    const source = { connect() {}, disconnect() {}, start() {}, stop() { setImmediate(() => source.onended?.()); } };
    sources.push(source);
    return source;
  }
};

const { connectAudio } = await import("../portable/audio.mjs");
const settle = () => new Promise(resolve => setImmediate(resolve));
async function until(check) {
  for (let i = 0; i < 100 && !check(); i++) await settle();
  assert.ok(check(), "timed out");
}

test("skipping to a sentence that is already prepared plays it without synthesizing it again", async () => {
  const sent = [];
  const audio = connectAudio(message => sent.push(message), () => {});
  try {
    audio.postMessage({ type: "play", readingId: 1, text: "One. Two. Three.", voice: "af_heart", speed: 1.5 });
    const worker = workers.at(-1);
    const texts = () => worker.posted.filter(job => job.type === "synth").map(job => job.text);
    await until(() => texts().length === 1);
    worker.reply(worker.posted[0].id);
    await until(() => texts().length === 2); // the next sentence is prepared while this one plays
    worker.reply(worker.posted[1].id);
    await settle();

    audio.postMessage({ type: "next" });
    const shown = () => sent.some(message => message.type === "sentence" && message.index === 1);
    await until(() => texts().length > 2 || shown());
    assert.deepEqual(texts().filter(text => text === "Two."), ["Two."]);
    await until(shown);
  } finally {
    audio.disconnect();
  }
});
