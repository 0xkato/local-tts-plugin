import { connectAudio } from "./audio.mjs";

const api = globalThis.browser ?? globalThis.chrome;
let connected;
function attach() {
  if (connected) return;
  const wire = api.runtime.connect({ name: "portable-kokoro-audio" });
  connected = wire;
  const audio = connectAudio(message => wire.postMessage(message), () => {
    connected = null;
    wire.disconnect();
  });
  wire.onMessage.addListener(audio.postMessage);
  wire.onDisconnect.addListener(audio.disconnect);
}
api.runtime.onMessage.addListener(message => { if (message?.type === "attach-kokoro-audio") attach(); });
attach();
