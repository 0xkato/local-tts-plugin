// Kokoro's English front end (misaki-js) knows words, numbers, currency and a
// few marks. Anything else goes to a small neural model that drops digits and
// says "ex" for symbols, so "10°C" and "20°C" sounded the same. Say those
// things in words first. Highlighting still follows the page's own text.

const NUM = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?`;
const plural = (n, one, many) => (n === "1" ? one : many);

const UNIT_NAMES = [
  [["km", "kms"], "kilometer", "kilometers"], [["cm"], "centimeter", "centimeters"],
  [["mm"], "millimeter", "millimeters"], [["nm"], "nanometer", "nanometers"],
  [["\u00b5m", "\u03bcm"], "micrometer", "micrometers"], [["m"], "meter", "meters"],
  [["in"], "inch", "inches"], [["ft"], "foot", "feet"], [["yd"], "yard", "yards"], [["mi"], "mile", "miles"],
  [["kg", "kgs"], "kilogram", "kilograms"], [["mg"], "milligram", "milligrams"],
  [["lb", "lbs"], "pound", "pounds"], [["oz"], "ounce", "ounces"], [["qt"], "quart", "quarts"],
  [["ml", "mL"], "milliliter", "milliliters"], [["mmol"], "millimole", "millimoles"],
  [["tbsp", "Tbsp", "tbs"], "tablespoon", "tablespoons"], [["tsp"], "teaspoon", "teaspoons"],
  [["kcal"], "kilocalorie", "kilocalories"],
  [["mph"], "mile per hour", "miles per hour"],
  [["kph", "kmh", "km/h"], "kilometer per hour", "kilometers per hour"],
  [["ns"], "nanosecond", "nanoseconds"], [["\u00b5s", "\u03bcs"], "microsecond", "microseconds"],
  [["ms"], "millisecond", "milliseconds"], [["sec", "secs"], "second", "seconds"],
  [["min", "mins"], "minute", "minutes"], [["hr", "hrs"], "hour", "hours"],
  [["wk", "wks"], "week", "weeks"], [["yr", "yrs"], "year", "years"],
  [["Hz", "hz"], "hertz", "hertz"], [["kHz", "khz"], "kilohertz", "kilohertz"],
  [["MHz", "mhz"], "megahertz", "megahertz"], [["GHz", "ghz"], "gigahertz", "gigahertz"],
  [["kW"], "kilowatt", "kilowatts"], [["MW"], "megawatt", "megawatts"], [["GW"], "gigawatt", "gigawatts"],
  [["kWh", "kwh"], "kilowatt hour", "kilowatt hours"], [["MWh"], "megawatt hour", "megawatt hours"],
  [["GWh"], "gigawatt hour", "gigawatt hours"], [["mAh"], "milliamp hour", "milliamp hours"],
  [["dB"], "decibel", "decibels"], [["fps"], "frame per second", "frames per second"],
  [["kbps"], "kilobit per second", "kilobits per second"],
  [["Mbps"], "megabit per second", "megabits per second"],
  [["Gbps"], "gigabit per second", "gigabits per second"], [["pts"], "point", "points"],
];
const UNITS = Object.fromEntries(UNIT_NAMES.flatMap(([keys, one, many]) => keys.map(key => [key, [one, many]])));
const GLUED_ONLY = new Set(["in", "yd", "mi"]); // "5 in a row"
const AREA_ONLY = new Set(["m"]); // "5m" is already read well
const LENGTHS = "km|cm|mm|m|ft|in|yd|mi";
const UNIT_KEYS = Object.keys(UNITS).sort((a, b) => b.length - a.length).join("|");

const SCALES = { C: "Celsius", F: "Fahrenheit", "℃": "Celsius", "℉": "Fahrenheit" };
const COMPASS = { N: "north", S: "south", E: "east", W: "west" };
const MONEY = { $: ["dollar", "dollars"], "£": ["pound", "pounds"], "€": ["euro", "euros"],
  "¥": ["yen", "yen"], "₹": ["rupee", "rupees"] };
const MAGNITUDES = { k: "thousand", K: "thousand", m: "million", M: "million", mn: "million",
  b: "billion", B: "billion", bn: "billion", t: "trillion", T: "trillion", tn: "trillion" };
const FRACTIONS = { "½": "a half", "⅓": "a third", "⅔": "two thirds", "¼": "a quarter", "¾": "three quarters",
  "⅕": "a fifth", "⅖": "two fifths", "⅗": "three fifths", "⅘": "four fifths", "⅙": "a sixth",
  "⅚": "five sixths", "⅐": "a seventh", "⅛": "an eighth", "⅜": "three eighths", "⅝": "five eighths",
  "⅞": "seven eighths", "⅑": "a ninth", "⅒": "a tenth" };
const VULGAR = `[${Object.keys(FRACTIONS).join("")}]`;
const NAMED = "Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tues|Tue|Wed|Thurs|Thur|Thu|Fri|Sat|Sun|"
  + "January|February|March|April|May|June|July|August|September|October|November|December|"
  + "Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept|Sep|Oct|Nov|Dec|[A-Z]";

const re = (source, flags = "gu") => new RegExp(source, flags);
const ADDRESS = re(String.raw`\b(?:https?:\/\/|www\.)\S+|[\p{L}\p{N}._%+\-]+@[\p{L}\p{N}\-]+(?:\.[\p{L}\p{N}\-]+)+|`
  + String.raw`\b[\p{L}\p{N}\-]+(?:\.[\p{L}\p{N}\-]+)*\.(?:com|org|net|edu|gov|io|ai|app|dev|info|biz|me|tv|co|us|uk|`
  + String.raw`ru|de|fr|eu|ca|au|jp|cn|in)\b(?:\/[^\s"'<>()]*)?`, "giu");
const TEMPERATURE = re(String.raw`(?<![\p{L}\p{N}.,])([-+]?)(${NUM})\s?(?:[°\u00ba\u02da]\s?([CF])|([℃℉]))(?![\p{L}\p{N}])`);
const COORDINATE = re(String.raw`(${NUM})\s?[°\u00ba\u02da](?:\s?(${NUM})\s?[′'](?:\s?(${NUM})\s?[″"])?)?(?:\s?([NSEW]))?(?![\p{L}\p{N}])`);
// Copied from Wikipedia, "km²" arrives as "km2".
const UNIT = re(String.raw`(?<![\p{L}\p{N}.,])(${NUM})(\s?|-)(${UNIT_KEYS})([²³]|(?<=(?:${LENGTHS}))[23])?(?![\p{L}\p{N}])`);
const UNIT_RANGE = re(String.raw`(?<![\p{L}\p{N}.,\-])(${NUM})-(?=${NUM}\s?(?:[°\u00ba\u02da]\s?[CF]|[℃℉]|(?:${UNIT_KEYS})(?![\p{L}\p{N}])))`);

function temperature(match, sign, n, letter, symbol) {
  const said = sign === "-" ? "minus " : sign === "+" ? "plus " : "";
  return `${said}${n} ${plural(n, "degree", "degrees")} ${SCALES[letter ?? symbol]}`;
}

function coordinate(match, degrees, minutes, seconds, direction) {
  if (minutes === undefined && direction === undefined) return match;
  let said = `${degrees} ${plural(degrees, "degree", "degrees")}`;
  if (minutes !== undefined) said += ` ${minutes} ${plural(minutes, "minute", "minutes")}`;
  if (seconds !== undefined) said += ` ${seconds} ${plural(seconds, "second", "seconds")}`;
  return direction ? `${said} ${COMPASS[direction]}` : said;
}

const feetAndInches = (match, feet, inches) =>
  `${feet} ${plural(feet, "foot", "feet")} ${inches} ${plural(inches, "inch", "inches")}`;

function unit(match, n, gap, key, power, offset, whole) {
  if ((gap === " " && GLUED_ONLY.has(key)) || (!power && AREA_ONLY.has(key))) return match;
  const [one, many] = UNITS[key];
  // "a 5km walk": after "a" or "an" the unit describes a noun
  const named = n === "1" || /(?:^|[^\p{L}])an?\s+$/iu.test(whole.slice(0, offset)) ? one : many;
  if (power) return `${n} ${/[²2]/.test(power) ? "square" : "cubic"} ${named}`;
  if (gap === "-") return `${n}-${one.replaceAll(" ", "-")}`;
  return `${n} ${named}`;
}

function years(match, from, to) {
  const end = to.length === 2 ? Number(from.slice(0, 2) + to) : Number(to);
  return end > Number(from) && end < 2100 ? `${from} to ${to}` : match;
}

// Lower-case letters with no vowel ("mp", "px") or short mixed case ("IPv")
// are initials; misaki-js only spells them out in capitals.
function initials(letters) {
  if (/^[A-Z]+s$/.test(letters)) return letters;
  if (!/[aeiouy]/i.test(letters)) return letters.toUpperCase();
  return letters.length <= 3 && letters.replace(/[^A-Z]/g, "").length >= 2 ? letters.toUpperCase() : letters;
}

function words(text) {
  return text
    .replace(/[\u00ad\u200b-\u200d\u2060\ufeff\ufe0e\ufe0f]|\p{Me}/gu, "")
    .replace(/[\u2010\u2011]/g, "-")
    .replace(/\u2012/g, "–")
    .replace(/\u2015/g, "—")
    .replace(/\u2212/g, "-")
    .replace(/[«„]/g, "“")
    .replace(/»/g, "”")
    .replace(/\u2044/g, "/")
    // dashes: ranges, compounds, minus signs and pauses
    .replace(/(\d[^\s–—]{0,3}?)\s?–\s?(?=[-+]?[$£€¥₹]?\d)/g, "$1 to ")
    .replace(re(String.raw`\b(${NAMED})(\.?)\s?–\s?(${NAMED})\b`, "g"), "$1$2 to $3")
    .replace(/(?<=\p{L})–(?=\p{L})/gu, "-")
    .replace(/(?<![\p{L}\p{N}])–(?=\d)/gu, "-")
    .replace(/\s*–\s*/g, " — ")
    .replace(/(?<![\d\-])((?:1\d|20)\d{2})-(\d{4}|\d{2})(?![\d\-])/g, years)
    .replace(UNIT_RANGE, "$1 to ")
    // angles, temperatures, heights
    .replace(/±/g, " plus or minus ")
    .replace(TEMPERATURE, temperature)
    .replace(COORDINATE, coordinate)
    .replace(re(String.raw`(${NUM})\s?[°\u00ba\u02da]`), (match, n) => `${n} ${plural(n, "degree", "degrees")} `)
    .replace(re(String.raw`(${NUM})\s?′\s?(${NUM})\s?″`), feetAndInches)
    .replace(/(?<![\d'])(\d)'(\d{1,2})"/g, feetAndInches)
    .replace(re(String.raw`(${NUM})\s?′`), (match, n) => `${n} ${plural(n, "foot", "feet")} `)
    .replace(re(String.raw`(${NUM})\s?″`), (match, n) => `${n} ${plural(n, "inch", "inches")} `)
    // money
    .replace(re(String.raw`([$£€¥₹])\s?(${NUM})(?:\s?(thousand|million|billion|trillion)|(tn|bn|mn|[kKmMbBtT]))(?![\p{L}\p{N}])`),
      (match, symbol, n, word, short) => ` ${n} ${word ?? MAGNITUDES[short]} ${MONEY[symbol][1]}`)
    .replace(re(String.raw`([¥₹])\s?(${NUM})`), (match, symbol, n) => ` ${n} ${plural(n, ...MONEY[symbol])}`)
    .replace(re(String.raw`(${NUM})(tn|bn|mn)(?![\p{L}\p{N}])`), (match, n, short) => `${n} ${MAGNITUDES[short]}`)
    .replace(re(String.raw`(${NUM})\s?¢`), (match, n) => `${n} ${plural(n, "cent", "cents")}`)
    .replace(re(String.raw`(${NUM})\s?‰`), "$1 per mille")
    // arrows and math
    .replace(/(?<=[\p{L}\p{N}])\s*(?:->|=>|[→⟶⇒])\s*(?=[\p{L}\p{N}])/gu, " to ")
    .replace(/->|=>|[←→↑↓↔⇐⇒⇔⟵⟶]/g, " ")
    .replace(/(?<![\p{L}\p{N}])~\s?(?=[-+]?\d)/gu, "about ")
    .replace(/\s*≈\s*/g, " approximately ")
    .replace(/\s*(?:≤|<=(?=\s*[-+]?\d))\s*/g, " less than or equal to ")
    .replace(/\s*(?:≥|>=(?=\s*[-+]?\d))\s*/g, " greater than or equal to ")
    .replace(/\s*(?:≠|!=)\s*/g, " not equal to ")
    .replace(/\s*<\s*(?=[-+]?\d)/g, " less than ")
    .replace(/\s*>\s*(?=[-+]?\d)/g, " greater than ")
    .replace(/={3,}/g, " ")
    .replace(/\s*==?\s*/g, " equals ")
    .replace(re(String.raw`(${NUM}|\p{L})\s?\^\s?(?=[-+]?\d)`), "$1 to the power of ")
    .replace(re(String.raw`(${NUM})×(?=\d)`), "$1 by ")
    .replace(/\s*×\s*/g, " times ")
    .replace(re(String.raw`(${NUM})\s?\*\s?(?=\d)`), "$1 times ")
    .replace(re(String.raw`(\d)\s?(${VULGAR})`), (match, n, part) => `${n} and ${FRACTIONS[part]}`)
    .replace(re(VULGAR), part => ` ${FRACTIONS[part]} `)
    .replace(/(?<![\p{L}\p{N}&#])#\s?(?=\d)/gu, "number ")
    .replace(/№\s?/g, "number ")
    .replace(/\b([A-G])#(?![\p{L}\p{N}#])/g, "$1 sharp")
    .replace(/(?<=\S)@|@(?=\S)/g, " at ")
    .replace(/§§\s?(?=\d)/g, "sections ")
    .replace(/§\s?(?=\d)/g, "section ")
    // units, powers and footnote marks
    .replace(re(String.raw`(?<![\p{L}\p{N}.,])(${NUM})\s?sq\.?\s?(${LENGTHS})(?![\p{L}\p{N}])`),
      (match, n, key, offset, whole) => unit(match, n, "", key, "²", offset, whole))
    .replace(UNIT, unit)
    .replace(/(\d\.\d+)s(?![\p{L}\p{N}])/gu, "$1 seconds")
    .replace(/(?<![\p{L}\p{N}])(tbsp|Tbsp|tbs|tsp)(?![\p{L}\p{N}])/gu, (match, key) => UNITS[key][0])
    .replace(/(?<=\d|(?<![\p{L}\p{N}])\p{L}{1,2})²/gu, " squared ")
    .replace(/(?<=\d|(?<![\p{L}\p{N}])\p{L}{1,2})³/gu, " cubed ")
    .replace(/[¹²³⁰⁴-⁹]/g, "")
    // letters glued to numbers: "12px", "mp3"
    .replace(/(\d)((?=[A-Za-z]*[a-z])[A-Za-z]{2,})(?![A-Za-z])/g,
      (match, digit, letters) => /^(?:st|nd|rd|th|am|pm|ish)$/i.test(letters) ? match : `${digit} ${initials(letters)}`)
    .replace(/(?<![\p{L}\p{N}])((?=[A-Za-z]*[a-z])[A-Za-z]{2,})(?=\d)/gu, (match, letters) => `${initials(letters)} `)
    // separators, brackets and anything else the voice cannot say
    .replace(/\s+[•·|¦]\s+/g, ", ")
    .replace(/(\d)\s+\/\s+(?=\d)/g, "$1/")
    .replace(/\s+\/\s+/g, ", ")
    .replace(/\s*[[{]\s*/g, " (")
    .replace(/\s*[\]}]\s*/g, ") ")
    .replace(/[^\p{L}\p{M}\p{N}\s.,;:!?'"“”‘’()\-—…&@%+$£€/]/gu, " ");
}

export function speakable(text) {
  let said = "";
  let last = 0;
  for (const address of text.matchAll(ADDRESS)) {
    said += words(text.slice(last, address.index)) + address[0];
    last = address.index + address[0].length;
  }
  return (said + words(text.slice(last)))
    .replace(/\s+/g, " ")
    .replace(/ (?=[,.;:!?)…”])/g, "")
    .replace(/(?<=[(“]) /g, "")
    .replace(/,(?=[,.;:!?])/g, "")
    .replace(/^[ ,]+|[ ,]+$/g, "");
}
