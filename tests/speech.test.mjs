import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createEnglishG2P, DATA_DIR } from "misaki-js";
import { misakiData } from "../portable/misaki-data.mjs";
import { speakable } from "../portable/speech.mjs";

// The same loader the extension uses, reading misaki-js's own data files.
const english = createEnglishG2P(misakiData(async name => {
  const file = await readFile(DATA_DIR + name);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.length);
}));

function expect(cases) {
  for (const [text, spoken] of Object.entries(cases)) assert.equal(speakable(text), spoken, text);
}

test("temperatures, angles and coordinates are read as words", () => {
  expect({
    "It was 10°C.": "It was 10 degrees Celsius.",
    "It was 1°C.": "It was 1 degree Celsius.",
    "It was \u22125°F.": "It was minus 5 degrees Fahrenheit.",
    "It was -5 °F.": "It was minus 5 degrees Fahrenheit.",
    "It was +2℃.": "It was plus 2 degrees Celsius.",
    "Highs of 20–25°C.": "Highs of 20 to 25 degrees Celsius.",
    "Highs of 2-3°C.": "Highs of 2 to 3 degrees Celsius.",
    "Bake at 180\u00baC.": "Bake at 180 degrees Celsius.",
    "Turn 90°.": "Turn 90 degrees.",
    "Turn 1° left.": "Turn 1 degree left.",
    "London is at 51°30′26″N.": "London is at 51 degrees 30 minutes 26 seconds north.",
    "It lies at 0°7'W.": "It lies at 0 degrees 7 minutes west.",
    "It lies at 45°S.": "It lies at 45 degrees south.",
    "He is 6′2″ tall.": "He is 6 feet 2 inches tall.",
    "He is 5'11\" tall.": "He is 5 feet 11 inches tall.",
  });
});

test("units glued to numbers are read as words", () => {
  expect({
    "Walk 5km.": "Walk 5 kilometers.",
    "Walk 1 km.": "Walk 1 kilometer.",
    "A 5-km walk.": "A 5-kilometer walk.",
    "A 5km walk.": "A 5 kilometer walk.",
    "It is 13.5km away.": "It is 13.5 kilometers away.",
    "It is 1,300km away.": "It is 1,300 kilometers away.",
    "It is ~13 km away.": "It is about 13 kilometers away.",
    "It weighs 3kg.": "It weighs 3 kilograms.",
    "Take 500mg daily.": "Take 500 milligrams daily.",
    "Add 250ml of milk.": "Add 250 milliliters of milk.",
    "A 3.5GHz chip.": "A 3.5 gigahertz chip.",
    "It uses 40kWh a day.": "It uses 40 kilowatt hours a day.",
    "It holds 5,000mAh.": "It holds 5,000 milliamp hours.",
    "Drive at 30mph.": "Drive at 30 miles per hour.",
    "Drive at 50km/h.": "Drive at 50 kilometers per hour.",
    "It runs at 60fps.": "It runs at 60 frames per second.",
    "Speeds of 100Mbps.": "Speeds of 100 megabits per second.",
    "It is 6ft tall.": "It is 6 feet tall.",
    "It is 12in wide.": "It is 12 inches wide.",
    "It took 250ms.": "It took 250 milliseconds.",
    "Wait 5 mins.": "Wait 5 minutes.",
    "An area of 13km².": "An area of 13 square kilometers.",
    "It covers 2m².": "It covers 2 square meters.",
    "It is 7nm wide.": "It is 7 nanometers wide.",
    "It is 3\u00b5m wide.": "It is 3 micrometers wide.",
    "Play it at 85dB.": "Play it at 85 decibels.",
    "It has 200kcal.": "It has 200 kilocalories.",
    "Lift 10lbs.": "Lift 10 pounds.",
    "They scored 30pts.": "They scored 30 points.",
    "An area of 105 km2 (41 sq mi).": "An area of 105 square kilometers (41 square miles).",
    "A 1,000 sq ft flat.": "A 1,000 square foot flat.",
    "Add 2 tbsp of oil.": "Add 2 tablespoons of oil.",
    "Add ½ tsp salt.": "Add a half teaspoon salt.",
    "He ran it in 9.58s.": "He ran it in 9.58 seconds.",
  });
});

test("money with magnitudes and other currencies is read in spoken order", () => {
  expect({
    "It cost $13bn.": "It cost 13 billion dollars.",
    "It cost $2.5 billion.": "It cost 2.5 billion dollars.",
    "It raised £4m.": "It raised 4 million pounds.",
    "It is worth €3tn.": "It is worth 3 trillion euros.",
    "It cost $5k.": "It cost 5 thousand dollars.",
    "It cost ¥500.": "It cost 500 yen.",
    "It cost ₹1.": "It cost 1 rupee.",
    "Debt hit 13bn.": "Debt hit 13 billion.",
    "It costs 99¢.": "It costs 99 cents.",
    "It costs 1¢.": "It costs 1 cent.",
  });
});

test("dashes become ranges, hyphens or pauses", () => {
  expect({
    "Read pages 10–20.": "Read pages 10 to 20.",
    "From 2020–2024.": "From 2020 to 2024.",
    "From 2020-2024.": "From 2020 to 2024.",
    "The 1990-95 period.": "The 1990 to 95 period.",
    "Open Mon–Fri.": "Open Mon to Fri.",
    "Open 9am–5pm.": "Open 9am to 5pm.",
    "The A–Z guide.": "The A to Z guide.",
    "The Paris–London train.": "The Paris-London train.",
    "Wait – what?": "Wait — what?",
    "COVID\u201119 spread.": "COVID-19 spread.",
    "It fell to –5.": "It fell to -5.",
  });
});

test("math and reference symbols are read as words", () => {
  expect({
    "An error of ±3%.": "An error of plus or minus 3%.",
    "Keep it <13 or ≥42.": "Keep it less than 13 or greater than or equal to 42.",
    "Set x=13.": "Set x equals 13.",
    "A 1920×1080 screen.": "A 1920 by 1080 screen.",
    "It is 2× faster.": "It is 2 times faster.",
    "So 3 × 4 = 12.": "So 3 times 4 equals 12.",
    "Compute 13^2.": "Compute 13 to the power of 2.",
    "So 13² is 169.": "So 13 squared is 169.",
    "Add 1½ cups.": "Add 1 and a half cups.",
    "Add ½ cup.": "Add a half cup.",
    "Add 2¾.": "Add 2 and three quarters.",
    "Cut ⅛ off.": "Cut an eighth off.",
    "A #1 hit.": "A number 1 hit.",
    "Chanel №5.": "Chanel number 5.",
    "It is in C# and F#.": "It is in C sharp and F sharp.",
    "It is 13‰.": "It is 13 per mille.",
    "See §13.": "See section 13.",
    "The results[13] show it.": "The results (13) show it.",
    "Half is 1 / 2.": "Half is 1/2.",
    "Paris → London.": "Paris to London.",
    "Install vite@5 today.": "Install vite at 5 today.",
    "Ask @jane today.": "Ask at jane today.",
  });
});

test("letters glued to numbers are separated", () => {
  expect({
    "An mp3 file.": "An MP 3 file.",
    "Use IPv4 or IPv6.": "Use IPV 4 or IPV 6.",
    "Set it to 12px.": "Set it to 12 PX.",
    "An int32 value.": "An int 32 value.",
    "A 4wd car.": "A 4 WD car.",
  });
});

test("symbols the voice cannot say are dropped", () => {
  expect({
    "A turning point 😀.": "A turning point.",
    "Terms apply*.": "Terms apply.",
    "News | Politics": "News, Politics",
    "News • Politics": "News, Politics",
    "«Bonjour»": "“Bonjour”",
    "Use snake_case.": "Use snake case.",
    "Brand™ is ©2024.": "Brand is 2024.",
    "→ Next step": "Next step",
    "a\u00a0b": "a b",
  });
});

test("ordinary sentences are left alone", () => {
  for (const text of [
    "I was 13 in 2010.",
    "The study ran for ten years, and the results surprised everyone.",
    "It's 5 o'clock, she said.",
    "Meet at 10:30 on 3/4.",
    "Prices rose 13% to $42.50.",
    "Visit example.com/item42 or mail user123@example.com today.",
    "COVID19 and H2O and x86 and v2.",
    "The 1990s, the 21st century, 10am.",
    "Born 2024-01-15.",
    "Don’t say “hello” (please)!",
    "Wait — what… really?",
    "Rock & roll @ home + more.",
  ]) assert.equal(speakable(text), text);
});

// Kokoro's English front end sends a token it does not know to a small neural
// model, which drops digits and reads symbols as "ex". Swapping 13 for 42 must
// change what the voice says, and nothing may come out as "ex".
const TEMPLATES = [
  "It was N°C.", "It was N°F.", "It was N℃.", "Turn N°.", "It was \u2212N°C.", "It was -N°C.", "It was 0.N°C.",
  "At N°30′N.", "He is N′2″.", "It is N′.", "It is N″.", "Walk Nkm.", "Walk N.5km.", "Lift Nkg.",
  "It is Ncm.", "It is Nft.", "A NGHz chip.", "A NHz tone.", "It used NkWh.", "Drive Nmph.",
  "Drive Nkm/h.", "Add Nml.", "It was N× faster.", "Use N×7 tiles.", "Take Nmg.", "It cost $Nbn.",
  "It took Nms.", "Use IPvN.", "It is ±N.", "It is #N.", "It is N½.", "It is Nnm.", "It is N\u00b5m.",
  "It is Nfps.", "It is NMbps.", "Play mpN.", "Use utfN.", "Use shaN.", "It is \u2212N.", "It is \u2212N%.",
  "It is ~N.", "It is ≈N.", "It is <N.", "It is >N.", "It is ≤N.", "It is ≥N.", "It is N‰.",
  "It is N¢.", "Go →N.", "Go N→.", "It is N^2.", "See [N].", "Set N=7.", "Set =N.", "Scored Npts.",
  "It is Nmmol.", "It is N\u03bcs.", "It is Nns.", "It is Nqt.", "It is Nmb.", "It is Nkb.", "It is Ngb.",
  "It is Nwk.", "It is Nwks.", "It is Nyrs.", "It is Nhrs.", "It is Nlbs.", "It is Nhz.", "It is Nkwh.",
  "Use intN.", "Use Npx.", "Use abcN.", "It is N².", "COVID\u2011N spread.", "Pages N–20.", "It is –N.",
  "It is N😀.", "It is N*.", "See §N.", "Chanel №N.", "It is N|7.", "It is N•7.", "It is N km2.",
  "It is N sq mi.", "Ran it in N.5s.", "Use vite@N.", "Add N tbsp.",
];

for (const accent of ["us", "gb"]) {
  test(`numbers next to symbols survive in the ${accent} voices`, async () => {
    const phonemize = await english(accent);
    for (const template of TEMPLATES) {
      const [low, high] = ["13", "42"].map(n => speakable(template.replaceAll("N", n)));
      const [a, b] = [low, high].map(phonemize);
      assert.notEqual(a, b, `${template} -> ${low} -> ${a}`);
      if (!/x/i.test(low)) assert.doesNotMatch(a, /ɛks/, `${template} -> ${low} -> ${a}`);
    }
  });

  // misaki-js joins spaCy's emoticon special cases across spaces: ": 3"
  // became ":3" and "8)" one token, and the digit was not read.
  test(`a digit after a colon or before a bracket is read in the ${accent} voices`, async () => {
    const phonemize = await english(accent);
    const bare = text => phonemize(text).replace(/[ˈˌ]/g, "");
    for (const [text, word] of [
      ["Score: 3.", "3"], ["Step 2: 1 cup.", "1"], ["Count: 0.", "0"], ["See item 8) now.", "8"],
      ["Paris (pronunciation: (paʁi)) is old.", "pronunciation"],
    ]) assert.ok(bare(speakable(text)).includes(bare(word)), `${text} -> ${phonemize(speakable(text))}`);
  });
}
