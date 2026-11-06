import { parseVoiceProducts } from "./voiceProducts";

// Product rows out of a Sarvam Document AI read (2026-11-06, TEST ONLY with the scan on Search).
// Works on English text -- a Telugu scan is translated first (Sarvam Translate). Handles the
// shapes Sarvam actually returned on test images:
//   1. an HTML <table> (printed product sheets come back as one `table` block)
//   2. a markdown table (| a | b |)
//   3. a numbered list with "label : value" lines -- e.g. a handwritten
//        1. Apple
//           Quantity : 50 kg
//           Price    : ₹180 per kg
//           Variants : Green apple, Red apple
//   4. plain "potato 1 kg 100" lines (parseVoiceProducts)
// -> { columns: [..], rows: [[..], ..] } | null

const FIELD_PATTERNS = [
  ["Quantity", /^(quantity|qty|amount|stock|parimanam)\b/i],
  ["Price", /^(price|rate|cost|mrp|dhara)\b/i],
  ["Variants", /^(variants?|varieties|types?|options?)\b/i],
  ["Unit", /^(unit|pack|size)\b/i],
];

const clean = (s) =>
  String(s || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();

function fromHtmlTable(text) {
  const table = String(text).match(/<table[\s\S]*?<\/table>/i);
  if (!table) return null;
  const rows = (table[0].match(/<tr[\s\S]*?<\/tr>/gi) || []).map((tr) =>
    (tr.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/gi) || []).map(clean),
  );
  const filled = rows.filter((r) => r.some(Boolean));
  if (filled.length < 2) return null;
  return { columns: filled[0], rows: filled.slice(1) };
}

function fromMarkdownTable(text) {
  const lines = String(text).split("\n").map((l) => l.trim()).filter((l) => /^\|.*\|$/.test(l));
  if (lines.length < 2) return null;
  const cells = (l) => l.slice(1, -1).split("|").map(clean);
  const body = lines.filter((l) => !/^\|[\s:|-]+\|$/.test(l)); // drop the |---| separator
  if (body.length < 2) return null;
  return { columns: cells(body[0]), rows: body.slice(1).map(cells) };
}

// "1. Apple (Sepu)" / "2) Milk" -- a new item. "Quantity : 50 kg" -- a field of the current one.
function fromLabelledList(text) {
  const items = [];
  let cur = null;
  const lines = String(text).split("\n").map(clean).filter(Boolean);
  for (const raw of lines) {
    const line = raw.replace(/^[*\-•]\s*/, "");
    const head = line.match(/^(\d+)\s*[.)]\s*(.+)$/);
    if (head && !/[:：]/.test(head[2])) {
      cur = { Product: head[2].trim() };
      items.push(cur);
      continue;
    }
    const kv = line.match(/^([^:：]{2,30})\s*[:：]\s*(.+)$/);
    if (kv && cur) {
      const label = kv[1].trim();
      const hit = FIELD_PATTERNS.find(([, re]) => re.test(label));
      cur[hit ? hit[0] : label.replace(/^\w/, (c) => c.toUpperCase())] = kv[2].trim();
    }
  }
  const useful = items.filter((it) => Object.keys(it).length > 1);
  if (!useful.length) return null;
  const preferred = ["Product", "Quantity", "Price", "Variants", "Unit"];
  const extra = [...new Set(useful.flatMap((it) => Object.keys(it)))].filter((k) => !preferred.includes(k));
  const columns = preferred.filter((k) => useful.some((it) => it[k])).concat(extra);
  return { columns, rows: useful.map((it) => columns.map((c) => it[c] || "")) };
}

function fromPlainLines(text) {
  const found = String(text).split("\n").flatMap((line) => parseVoiceProducts(line));
  if (!found.length) return null;
  return {
    columns: ["Product", "Quantity", "Price"],
    rows: found.map((p) => [p.name, `${p.qty} ${p.unit || ""}`.trim(), p.price != null ? `₹${p.price}` : ""]),
  };
}

export function productsFromDoc(text) {
  if (!text || !String(text).trim()) return null;
  return fromHtmlTable(text) || fromMarkdownTable(text) || fromLabelledList(text) || fromPlainLines(text);
}
