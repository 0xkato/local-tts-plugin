import test from "node:test";
import assert from "node:assert/strict";
import { sentenceSpans, tokenChunks } from "../portable/text.mjs";

test("sentence ranges retain original UTF-16 offsets across paragraphs and emoji", () => {
  const text = "Headline\n\nDr. Smith read one article 😀.  Then another!\n\nA list item";
  assert.deepEqual(sentenceSpans(text).map(([a,b]) => text.slice(a,b)), [
    "Headline", "Dr. Smith read one article 😀.", "Then another!", "A list item",
  ]);
  assert.deepEqual(sentenceSpans("  \n\t "), []);
});

test("oversized phoneme sequences retain every recognized token", () => {
  const symbols = "ab ".repeat(420) + "b?";
  const vocab = { a: 10, b: 11, " ": 16 };
  const expected = [...symbols].filter(c => c in vocab).map(c => vocab[c]);
  const chunks = tokenChunks(symbols, vocab);
  assert.ok(chunks.every(part => part.length > 0 && part.length <= 509));
  assert.deepEqual(chunks.flat(), expected);
  assert.deepEqual(tokenChunks("😀", vocab), []);
});

test("a long selection without punctuation starts playing in bounded passages", () => {
  const text = "read this ".repeat(450) + "a".repeat(900) + "😀end";
  const spans = sentenceSpans(text);
  assert.ok(spans.length > 10);
  assert.ok(spans.every(([a, b]) => b - a <= 360));
  assert.equal(spans.map(([a, b]) => text.slice(a,b)).join("").replaceAll(" ", ""), text.replaceAll(" ", ""));
  assert.ok(spans.every(([a]) => !(text.charCodeAt(a) >= 0xdc00 && text.charCodeAt(a) <= 0xdfff)));
});
