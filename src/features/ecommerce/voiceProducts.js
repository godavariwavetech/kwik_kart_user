// Voice product entry (test, 2026-10-29): turns a spoken list such as
// "potato 1 kg 100, onion 2 kg 80 and tomato half kg 30 rupees" (Sarvam STT transcript)
// into [{ name, qty, unit, price }]. Rule-based on purpose — English/romanised speech only for
// now; Telugu/Hindi-script transcripts will need an LLM step (e.g. Sarvam chat) instead.

const NUMBER_WORDS = {
  half: "0.5", quarter: "0.25", one: "1", two: "2", three: "3", four: "4", five: "5",
  six: "6", seven: "7", eight: "8", nine: "9", ten: "10", twelve: "12", fifteen: "15",
  twenty: "20", "twenty five": "25", thirty: "30", forty: "40", fifty: "50", sixty: "60",
  seventy: "70", eighty: "80", ninety: "90", hundred: "100", "one hundred": "100",
  "two hundred": "200", "five hundred": "500", thousand: "1000", "one thousand": "1000",
};

const UNITS = {
  kg: "kg", kgs: "kg", kilo: "kg", kilos: "kg", kilogram: "kg", kilograms: "kg",
  g: "g", gm: "g", gms: "g", gram: "g", grams: "g",
  l: "L", ltr: "L", litre: "L", litres: "L", liter: "L", liters: "L",
  ml: "ml", pc: "pc", pcs: "pc", piece: "pc", pieces: "pc",
  dozen: "dozen", packet: "packet", packets: "packet", pack: "packet",
};

const UNIT_RE = Object.keys(UNITS).sort((a, b) => b.length - a.length).join("|");
// <name> <qty> <unit> [at|for|price] [rs|rupees|₹] <price> [rs|rupees]
const ITEM_RE = new RegExp(
  `([a-z][a-z ]*?)\\s+(\\d+(?:\\.\\d+)?)\\s*(${UNIT_RE})\\b[\\s,:-]*(?:at|for|price|is)?\\s*(?:rs\\.?|rupees|₹)?\\s*(\\d+(?:\\.\\d+)?)(?:\\s*(?:rs\\b\\.?|rupees|only))*`,
  "g",
);

function normalise(text) {
  let t = ` ${text.toLowerCase()} `;
  // "twenty five" before "twenty"/"five".
  Object.keys(NUMBER_WORDS)
    .sort((a, b) => b.length - a.length)
    .forEach((w) => {
      t = t.replace(new RegExp(`\\b${w}\\b`, "g"), NUMBER_WORDS[w]);
    });
  return t
    .replace(/(\d),(\d{3})\b/g, "$1$2") // 1,000 -> 1000
    .replace(/(\d)(kg|g|gm|ml|l|ltr)\b/g, "$1 $2") // 1kg -> 1 kg
    .replace(/\.(?!\d)|[;!?\n]/g, " , ") // sentence breaks, but keep 0.5
    .replace(/\s+/g, " ");
}

export function parseVoiceProducts(transcript) {
  if (!transcript) return [];
  const text = normalise(transcript);
  const items = [];
  let m;
  while ((m = ITEM_RE.exec(text))) {
    const name = m[1]
      .replace(/^(?:and|then|next|also|item|add)\s+/g, "")
      .replace(/\s+(?:and|of)$/g, "")
      .trim();
    if (!name) continue;
    items.push({
      name: name.replace(/\b\w/g, (c) => c.toUpperCase()),
      qty: Number(m[2]),
      unit: UNITS[m[3]],
      price: Number(m[4]),
    });
  }
  return items;
}
