import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DATA_DIR } from "misaki-js";
import { misakiData } from "../portable/misaki-data.mjs";

const bytes = value => new TextEncoder().encode(JSON.stringify(value)).buffer;
async function read(name) {
  const file = await readFile(DATA_DIR + name);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.length);
}

test("a JSON file the build split into parts loads as one object", async () => {
  const files = {
    "tagger.json": bytes({ "local-tts:parts": ["tagger.1.json", "tagger.2.json"] }),
    "tagger.1.json": bytes({ scale: 1000, tags: ["NN", "VB"], weights: { a: [1], b: [2] } }),
    "tagger.2.json": bytes({ weights: { c: [3] }, tagdict: { the: "DT" } }),
  };
  const data = misakiData(async name => files[name]);
  assert.deepEqual(await data.json("tagger.json"), {
    scale: 1000, tags: ["NN", "VB"], weights: { a: [1], b: [2], c: [3] }, tagdict: { the: "DT" },
  });
});

test("binary files and ordinary JSON files load unchanged", async () => {
  const blob = new Uint8Array([1, 2, 3]).buffer;
  const files = { "bart-us.bin": blob, "us_gold.json": bytes({ parts: ["a word"], hello: "həlˈO" }) };
  const data = misakiData(async name => files[name]);
  assert.equal(await data.binary("bart-us.bin"), blob);
  assert.deepEqual(await data.json("us_gold.json"), { parts: ["a word"], hello: "həlˈO" });
});

test("the tokenizer keeps contractions and abbreviations but drops emoticons", async () => {
  const data = misakiData(read);
  const rules = await data.json("spacy-tokenizer.json");
  for (const kept of ["'s", "don't", "and/or", "w/o", "C++", "e.g.", "10a.m."]) {
    assert.ok(Object.hasOwn(rules.specials, kept) || rules.affixed.includes(kept), kept);
  }
  for (const dropped of [":3", ":1", ":0", ":(", ":)", "8)", ":D", "<3", "^_^"]) {
    assert.ok(!Object.hasOwn(rules.specials, dropped), dropped);
    assert.ok(!rules.affixed.includes(dropped), dropped);
  }
});
