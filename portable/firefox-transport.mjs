import { connectAudio } from "./audio.mjs";

// Firefox allows the extension's background page to play audio. Creating the
// context in an embedded frame instead can leave resume() suspended.
globalThis.connectPortableKokoro = connectAudio;
