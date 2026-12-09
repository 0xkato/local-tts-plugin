// The audio document connects back after its scripts have loaded. It is an
// offscreen document on Chromium and an extension-owned frame on Firefox.
(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const url = api.runtime.getURL("portable/audio.html");
  const name = "portable-kokoro-audio";

  async function launch() {
    if (api.offscreen) {
      const open = await api.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"], documentUrls: [url] });
      if (!open.length) {
        await api.offscreen.createDocument({
          url, reasons: ["WORKERS", "AUDIO_PLAYBACK"], justification: "Generate Kokoro speech locally and play it.",
        });
        return;
      }
    } else if (!document.getElementById(name)) {
      const frame = document.createElement("iframe");
      frame.id = name;
      frame.hidden = true;
      frame.src = url;
      document.body.append(frame);
      return;
    }
    await api.runtime.sendMessage({ type: "attach-kokoro-audio" });
  }

  globalThis.connectPortableKokoro = (receive, disconnected) => {
    let wire = null;
    let closed = false;
    const commands = [];
    const timeout = setTimeout(() => close("The browser could not start the Kokoro audio engine."), 15000);
    function close(message) {
      if (closed) return;
      closed = true;
      clearTimeout(timeout);
      api.runtime.onConnect.removeListener(accept);
      if (wire) wire.disconnect();
      commands.length = 0;
      disconnected(message ? { error: { message } } : {});
    }
    function accept(port) {
      if (port.name !== name || port.sender?.url !== url || port.sender?.id !== api.runtime.id) return;
      clearTimeout(timeout);
      api.runtime.onConnect.removeListener(accept);
      wire = port;
      port.onMessage.addListener(receive);
      port.onDisconnect.addListener(() => close(port.error?.message));
      for (const command of commands.splice(0)) port.postMessage(command);
    }
    api.runtime.onConnect.addListener(accept);
    launch().catch(error => close(error.message));
    return {
      postMessage(message) {
        if (closed) throw new Error("Kokoro audio is disconnected");
        if (wire) wire.postMessage(message);
        else commands.push(message);
      },
      disconnect: () => close(),
    };
  };
})();
