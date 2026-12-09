export const voices = {
  af_heart: "Heart (US)", af_bella: "Bella (US)", af_nicole: "Nicole (US, hushed)",
  af_sarah: "Sarah (US)", am_michael: "Michael (US)", am_fenrir: "Fenrir (US)",
  bf_emma: "Emma (UK)", bm_george: "George (UK)",
};

export const catalog = {
  type: "catalog", defaultEngine: "kokoro",
  engines: [{
    key: "kokoro", name: "Kokoro", weight: "On device", detail: "Included with Local TTS",
    available: true, downloaded: true, speedControl: true, defaultVoice: "af_heart",
    voices: Object.entries(voices).map(([id, label]) => ({ id, label })),
  }],
};
