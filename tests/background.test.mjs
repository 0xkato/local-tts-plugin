import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");
const settle = () => new Promise(resolve => setImmediate(resolve));

function event() {
  const listeners = [];
  return { listeners, addListener: listener => listeners.push(listener) };
}

// The background script with a stand-in browser API and Kokoro connection.
function background(sendMessage) {
  const posted = [];
  const chrome = {
    runtime: { onMessage: event(), onConnect: event(), onInstalled: event(), onStartup: event(), lastError: null },
    storage: {
      local: { get: async defaults => ({ ...defaults }), set: async () => {} },
      session: { get: async () => ({}), set: async () => {}, remove: async () => {} },
    },
    tabs: { onRemoved: event(), sendMessage, query: async () => [] },
    contextMenus: { onClicked: event(), removeAll: async () => {}, create: () => {} },
    commands: { onCommand: event() },
  };
  vm.runInContext(source, vm.createContext({
    chrome, console, setTimeout, clearTimeout,
    connectPortableKokoro: () => ({ postMessage: message => posted.push(message), disconnect() {} }),
  }));
  return { chrome, posted };
}

const menuClick = { menuItemId: "read-selection", selectionText: "Read this aloud.", frameId: 0 };

test("Read aloud reads the selected text where the page cannot, as in a PDF", async () => {
  const { chrome, posted } = background(async () => { throw new Error("Receiving end does not exist."); });
  chrome.contextMenus.onClicked.listeners[0](menuClick, { id: 7 });
  for (let i = 0; i < 20 && !posted.some(m => m.type === "play"); i++) await settle();
  assert.deepEqual(posted.filter(m => m.type === "play").map(m => m.text), ["Read this aloud."]);
});

test("Read aloud leaves the reading to the page when the page starts it", async () => {
  const { chrome, posted } = background(async () => ({ started: true }));
  chrome.contextMenus.onClicked.listeners[0](menuClick, { id: 7 });
  for (let i = 0; i < 20; i++) await settle();
  assert.deepEqual(posted.filter(m => m.type === "play"), []);
});
