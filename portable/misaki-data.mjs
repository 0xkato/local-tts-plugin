// How Kokoro's English front end (misaki-js) reads its data files.
//
// Firefox's add-on validator refuses to parse a file of 5 MB or more, so the
// build splits large JSON files; the file then only lists its parts.
//
// misaki-js applies spaCy's emoticon special cases even across spaces, so
// "Score: 3" became the emoticon ":3" and "item 8)" lost its 8. Reading aloud
// has no use for emoticons, so those cases are left out.

const PARTS = "local-tts:parts";
const EMOTICON = /[:;=<>()[\]{}|\\^_*]/;
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

export function misakiData(read) {
  async function json(name) {
    const data = JSON.parse(new TextDecoder().decode(await read(name)));
    if (!Array.isArray(data[PARTS])) return data;
    const whole = {};
    for (const part of await Promise.all(data[PARTS].map(json))) {
      for (const [key, value] of Object.entries(part)) {
        whole[key] = isObject(value) && isObject(whole[key]) ? Object.assign(whole[key], value) : value;
      }
    }
    return whole;
  }
  return {
    async json(name) {
      const data = await json(name);
      if (name === "spacy-tokenizer.json") {
        data.specials = Object.fromEntries(Object.entries(data.specials).filter(([key]) => !EMOTICON.test(key)));
        data.affixed = data.affixed.filter(key => !EMOTICON.test(key));
      }
      return data;
    },
    binary: read,
  };
}
