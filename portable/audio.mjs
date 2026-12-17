import { sentenceSpans } from "./text.mjs";
import { catalog, voices } from "./voices.mjs";

const rate = 24000;
const idleMs = 5 * 60 * 1000;
let port, worker, context, source, idleTimer, heartbeat;
let createWorker;
let epoch = 0, requestId = 0;
const jobs = new Map();
const clips = new Map();
let readingId, text = "", sentences = [], index = 0;
let mode = "stopped", voice = "af_heart", speed = 1.5;

function send(message) {
  port?.postMessage(message);
}

function state(value, message) {
  mode = value;
  send({ type: "state", readingId, state: value, index, total: sentences.length, message });
}

function releaseWorker() {
  worker?.terminate();
  worker = null;
  for (const { reject } of jobs.values()) reject(new Error("Kokoro worker stopped"));
  jobs.clear();
  clips.clear();
}

function request(type, fields) {
  if (!worker) {
    worker = createWorker();
    worker.onmessage = ({ data }) => {
      const job = jobs.get(data.id);
      if (!job) return;
      jobs.delete(data.id);
      if (data.error) job.reject(new Error(data.error));
      else job.resolve(data.samples);
    };
    worker.onerror = event => {
      for (const { reject } of jobs.values()) reject(new Error(event.message || "Kokoro could not load."));
      releaseWorker();
    };
  }
  return new Promise((resolve, reject) => {
    const id = ++requestId;
    jobs.set(id, { resolve, reject });
    worker.postMessage({ type, id, voice, speed, ...fields });
  });
}

function cancelPlayback() {
  epoch++;
  if (source) {
    source.stop();
    source = null;
  }
}

function release() {
  clearTimeout(idleTimer);
  clearInterval(heartbeat);
  cancelPlayback();
  releaseWorker();
  if (context) context.close().catch(() => {});
  context = null;
  text = "";
  sentences = [];
  mode = "stopped";
}

function idle() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    send({ type: "bye", reason: "idle" });
    port?.disconnect();
  }, idleMs);
}

function clip(i) {
  if (!clips.has(i)) {
    const [a, b] = sentences[i];
    const promise = request("synth", { text: text.slice(a, b) });
    promise.catch(() => {}); // lookahead may be discarded by pause/skip
    clips.set(i, promise);
  }
  return clips.get(i);
}

function levelFrames(samples) {
  const size = rate * 0.04;
  const levels = [];
  let peak = 0;
  for (let i = 0; i < samples.length; i += size) {
    const end = Math.min(i + size, samples.length);
    let sum = 0;
    for (let j = i; j < end; j++) sum += samples[j] ** 2;
    const rms = Math.sqrt(sum / (end - i));
    levels.push(rms);
    peak = Math.max(peak, rms);
  }
  return levels.map(value => peak && value ? Math.round(100 * Math.max(0, 1 + 20 * Math.log10(value / peak) / 36)) : 0);
}

function showSentence(paused = false) {
  send({ type: "sentence", readingId, index, total: sentences.length, paused, speed,
         engine: "kokoro", engineName: "Kokoro", voice, voiceLabel: voices[voice] });
}

async function start() {
  cancelPlayback();
  const turn = epoch;
  clearTimeout(idleTimer);
  state("loading", "Preparing Kokoro…");
  try {
    while (index < sentences.length) {
      const samples = await clip(index);
      if (epoch !== turn) return;
      if (samples.length) {
        context ??= new AudioContext();
        if (context.state !== "running") {
          await Promise.race([context.resume(), new Promise((_, reject) => setTimeout(
            () => reject(new Error("The browser paused audio. Press Play to try again.")), 4000))]);
        }
        if (epoch !== turn) return;
        const buffer = context.createBuffer(1, samples.length, rate);
        buffer.copyToChannel(samples, 0);
        const node = context.createBufferSource();
        node.buffer = buffer;
        node.connect(context.destination);
        const ended = new Promise(resolve => { node.onended = () => { node.disconnect(); resolve(); }; });
        source = node;
        node.start();
        state("playing");
        showSentence();
        send({ type: "levels", readingId, index, levels: levelFrames(samples), frame: 0.04 });
        if (index + 1 < sentences.length) clip(index + 1);
        await ended;
        if (epoch !== turn) return;
        source = null;
      }
      clips.delete(index);
      index++;
    }
    index = Math.max(0, sentences.length - 1);
    state("finished");
    idle();
  } catch (error) {
    if (epoch !== turn) return;
    cancelPlayback();
    releaseWorker();
    state("error", error.message);
    idle();
  }
}

function choose(message) {
  const selected = message.voices?.kokoro ?? message.voice ?? voice;
  voice = Object.hasOwn(voices, selected) ? selected : "af_heart";
  speed = Math.max(0.5, Math.min(2, Number(message.speed ?? speed) || 1.5));
}

function handle(message) {
  const live = mode === "loading" || mode === "playing";
  if (!live) idle();
  switch (message.type) {
    case "hello":
      return send(catalog);
    case "preload":
      // Hovering over Play only warms the current voice. During a reading
      // the worker is already busy and lookahead takes priority.
      if (!live && mode !== "paused" && !worker) {
        choose(message);
        request("preload", {}).catch(error => send({ type: "error", engine: "kokoro", message: error.message }));
      }
      return;
    case "play":
      cancelPlayback();
      choose(message);
      readingId = message.readingId;
      text = message.text;
      sentences = sentenceSpans(text);
      index = Math.max(0, Math.min(sentences.length - 1, Number(message.startIndex) || 0));
      clips.clear();
      send({ type: "reading", readingId, sentences, engine: "kokoro", engineName: "Kokoro", voice, voiceLabel: voices[voice] });
      return start();
    case "toggle":
      return handle({ type: mode === "paused" ? "resume" : "pause" });
    case "pause":
      if (live) { cancelPlayback(); state("paused"); idle(); }
      return;
    case "resume":
      if (mode === "paused") return start();
      return;
    case "next":
    case "prev":
      if (!sentences.length) return;
      index = Math.max(0, Math.min(sentences.length - 1, index + (message.type === "next" ? 1 : -1)));
      // The sentence after the current one is usually prepared already.
      for (const key of clips.keys()) if (key !== index) clips.delete(key);
      if (live) return start();
      if (mode === "paused") showSentence(true);
      return;
    case "speed":
    case "voice":
      choose({ ...message, speed: message.value ?? speed });
      clips.clear();
      if (live) return start();
      if (mode === "paused") showSentence(true);
      return;
    case "stop":
      cancelPlayback();
      clips.clear();
      state("stopped");
      text = "";
      sentences = [];
      idle();
  }
}

function extensionWorker() {
  return new Worker(new URL("./synth.mjs", import.meta.url), { type: "module" });
}

export function connectAudio(receive, disconnected, workerFactory = extensionWorker) {
  port?.disconnect();
  createWorker = workerFactory;
  const channel = {
    postMessage: receive,
    disconnect() {
      if (port !== channel) return;
      port = null;
      release();
      disconnected();
    },
  };
  port = channel;
  heartbeat = setInterval(() => send({ type: "heartbeat" }), 15000);
  idle();
  return { postMessage: handle, disconnect: channel.disconnect };
}
