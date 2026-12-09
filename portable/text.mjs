const splitter = new Intl.Segmenter("en", { granularity: "sentence" });
const title = /\b(?:Dr|Mr|Mrs|Ms|Prof|St|Jr|Sr)\.$/i;

export function sentenceSpans(text) {
  const spans = [];
  for (const paragraph of text.matchAll(/[^\n]+(?:\n(?!\s*\n)[^\n]+)*/g)) {
    let previous = null;
    for (const { index, segment } of splitter.segment(paragraph[0])) {
      const trimmed = segment.trim();
      if (!trimmed) continue;
      const start = paragraph.index + index + segment.indexOf(trimmed);
      const end = start + trimmed.length;
      if (previous && title.test(text.slice(...previous))) {
        previous[1] = end;
      } else {
        previous = [start, end];
        spans.push(previous);
      }
    }
  }
  return spans.flatMap(([start, end]) => {
    const parts = [];
    while (end - start > 360) {
      let cut = text.lastIndexOf(" ", start + 360);
      if (cut <= start) {
        cut = start + 360;
        const next = text.charCodeAt(cut);
        if (next >= 0xdc00 && next <= 0xdfff) cut--;
      }
      parts.push([start, cut]);
      start = cut;
      while (start < end && /\s/.test(text[start])) start++;
    }
    if (start < end) parts.push([start, end]);
    return parts;
  });
}

// The model has 510 style rows, indexed by length. Keep all phonemes in a
// long sentence by making multiple clips, preferring a word boundary.
export function tokenChunks(phonemes, vocab) {
  const ids = [];
  for (const char of phonemes) {
    if (Object.hasOwn(vocab, char)) ids.push(vocab[char]);
  }
  const chunks = [];
  for (let start = 0; start < ids.length;) {
    let end = Math.min(start + 509, ids.length);
    if (end < ids.length) {
      const space = ids.lastIndexOf(vocab[" "], end - 1);
      if (space >= start) end = space + 1;
    }
    chunks.push(ids.slice(start, end));
    start = end;
  }
  return chunks;
}
