import { connectAudio } from "../audio.mjs";
import { sentenceSpans } from "../text.mjs";
import { voices } from "../voices.mjs";

const $ = id => document.getElementById(id);
const input = $("text");
const passage = $("passage");
const sample = "Listen to the rain. A small boat is coming into the harbor. The light in the window tells the captain where to turn.";
const bookmark = "local-tts-reader-v1";
const mark = document.createElement("mark");
const files = {};
for (const part of document.querySelectorAll("script[data-file]")) {
  (files[part.dataset.file] ??= []).push(new Blob([part.textContent]));
  part.remove();
}
const workerURL = URL.createObjectURL(new Blob([$("worker").textContent], { type: "text/javascript" }));

function createWorker() {
  const worker = new Worker(workerURL);
  worker.postMessage(files);
  return worker;
}

for (const [value, label] of Object.entries(voices)) $("voice").add(new Option(label, value));
for (let i = 5; i <= 20; i++) $("speed").add(new Option((i / 10).toFixed(1) + "×", String(i / 10)));
$("speed").value = "1.5";

let player;
let current = 0;
let ranges = [];
let state = "idle";
let readingId = 0;
let savedIndex = 0;
let saveTimer;
let loadingTimer;

function save() {
  clearTimeout(saveTimer);
  if (!$("remember").checked) return;
  try {
    localStorage.setItem(bookmark, JSON.stringify({
      text: input.value, index: savedIndex, voice: $("voice").value, speed: $("speed").value,
    }));
    $("storage-error").hidden = true;
  } catch {
    $("storage-error").textContent = "This browser couldn’t save your place. Keep this tab open to continue reading.";
    $("storage-error").hidden = false;
  }
}

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(bookmark));
    if (typeof saved?.text !== "string") return;
    input.value = saved.text;
    if (Object.hasOwn(voices, saved.voice)) $("voice").value = saved.voice;
    if ([...$("speed").options].some(o => o.value === saved.speed)) $("speed").value = saved.speed;
    if (Number.isSafeInteger(saved.index) && saved.index > 0) savedIndex = saved.index;
    $("remember").checked = true;
  } catch {
    // Storage is optional, including when a browser blocks it for file URLs.
  }
}

function highlight() {
  if (!ranges[current]) return;
  const [start, end] = ranges[current];
  mark.textContent = input.value.slice(start, end);
  passage.replaceChildren(input.value.slice(0, start), mark, input.value.slice(end));
  const box = passage.getBoundingClientRect();
  const sentence = mark.getBoundingClientRect();
  if (sentence.top < box.top || sentence.bottom > box.bottom) {
    passage.scrollTop += sentence.top - box.top - box.height / 4;
  }
}

function show(next, detail) {
  state = next;
  document.body.dataset.state = state;
  const editing = state === "idle";
  const active = state === "loading" || state === "playing";
  const blank = !input.value.trim();
  input.hidden = !editing;
  $("heading").textContent = editing ? "Listen to your text" : "Your reading";
  $("edit").hidden = editing;
  passage.hidden = editing;
  $("sample").hidden = !editing || !blank;
  $("clear").hidden = !editing || blank;
  $("prev").disabled = editing || current === 0;
  $("next").disabled = editing || current + 1 >= ranges.length;
  $("stop").disabled = editing;
  $("play").disabled = blank;
  $("play").textContent = active ? "Pause" : state === "error" ? "Retry" :
    state === "paused" || savedIndex ? "Resume" : state === "finished" ? "Replay" : "Play";
  const position = "Sentence " + (current + 1) + " of " + ranges.length;
  const messages = {
    idle: savedIndex ? "Saved at sentence " + (savedIndex + 1) : blank ? "Ready when you are" : "Ready to read",
    loading: "Preparing speech…",
    playing: position,
    paused: "Paused · " + position,
    finished: "Finished",
    error: detail || "The voice couldn’t start. Try again.",
  };
  $("status").textContent = messages[state];
  clearTimeout(loadingTimer);
  if (state === "loading") {
    loadingTimer = setTimeout(() => {
      $("status").textContent = "Preparing speech on this computer. The first play can take a little longer.";
    }, 3500);
  }
}

function receive(message) {
  if (message.readingId !== readingId) return;
  if (message.type === "state") {
    if (message.state === "stopped") return;
    if (message.state === "finished") savedIndex = 0;
    if (message.state === "loading" && current !== message.index) {
      current = savedIndex = message.index;
      highlight();
    }
    show(message.state, message.message);
  } else if (message.type === "sentence") {
    current = savedIndex = message.index;
    highlight();
    show(message.paused ? "paused" : "playing");
  } else return;
  save();
}

function play(index) {
  ranges = sentenceSpans(input.value);
  if (!ranges.length) return;
  current = savedIndex = Math.min(index, ranges.length - 1);
  show("loading");
  highlight();
  player ??= connectAudio(receive, () => { player = null; }, createWorker);
  player.postMessage({ type: "play", readingId: ++readingId, text: input.value,
    startIndex: current, voice: $("voice").value, speed: Number($("speed").value) });
}

function edit() {
  readingId++;
  player?.postMessage({ type: "stop" });
  current = savedIndex = 0;
  ranges = [];
  passage.replaceChildren();
  show("idle");
  input.focus();
  save();
}

function skip(delta) {
  const index = current + delta;
  if (!ranges[index]) return;
  if (player && ["playing", "loading", "paused"].includes(state)) {
    player.postMessage({ type: delta > 0 ? "next" : "prev" });
  } else if (state === "paused") {
    current = savedIndex = index;
    highlight();
    show("paused");
    save();
  } else {
    play(index);
  }
}

$("play").onclick = () => {
  if (player && (state === "playing" || state === "loading")) player.postMessage({ type: "pause" });
  else if (player && state === "paused") player.postMessage({ type: "resume" });
  else play(savedIndex);
};
$("next").onclick = () => skip(1);
$("prev").onclick = () => skip(-1);
$("edit").onclick = $("stop").onclick = edit;
function updateSetting(message) {
  if (player && ["loading", "playing", "paused"].includes(state)) {
    player.postMessage(message);
  }
  save();
}
$("voice").onchange = () => updateSetting({ type: "voice", voice: $("voice").value });
$("speed").onchange = () => updateSetting({ type: "speed", value: Number($("speed").value) });
$("sample").onclick = () => { input.value = sample; edit(); };
$("clear").onclick = () => { input.value = ""; edit(); };
input.oninput = () => {
  savedIndex = 0;
  show("idle");
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 350);
};
$("remember").onchange = () => {
  if ($("remember").checked) return save();
  try {
    localStorage.removeItem(bookmark);
    $("storage-error").hidden = true;
  } catch {
    $("storage-error").textContent = "The browser blocked removal of saved text. Clear site data to remove it.";
    $("storage-error").hidden = false;
  }
};
$("credits").onclick = () => document.querySelector("dialog").showModal();
window.addEventListener("pagehide", save);
restore();
show("idle");
