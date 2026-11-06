// Sarvam speech-to-text, called straight from the app — TEST ONLY. The key ships inside the APK
// this way, so before a store release this call must move behind our backend
// (app -> api.kwikkart.in -> api.sarvam.ai) and SARVAM_API_KEY must leave .env.
import ReactNativeBlobUtil from "react-native-blob-util";
import { unzipSync, strFromU8 } from "fflate";
import { SARVAM_API_KEY } from "@env";

const STT_URL = "https://api.sarvam.ai/speech-to-text";

// filePath: local recording from react-native-nitro-sound (AAC in an .mp4 container).
// Uploaded with blob-util because RN's fetch/FormData fails ("Network request failed") on the
// recorder's file:// path. Returns Sarvam's JSON: { request_id, transcript, language_code, ... }.
// Keep clips under ~30s; longer audio needs the batch API.
export async function speechToText(filePath, languageCode = "unknown") {
  const path = filePath.replace(/^file:\/\//, "");
  const res = await ReactNativeBlobUtil.fetch(
    "POST",
    STT_URL,
    { "api-subscription-key": SARVAM_API_KEY, "Content-Type": "multipart/form-data" },
    [
      { name: "file", filename: "voice.mp4", type: "audio/mp4", data: ReactNativeBlobUtil.wrap(path) },
      { name: "model", data: "saaras:v4" },
      { name: "language_code", data: languageCode },
    ],
  );
  const status = res.info().status;
  const data = res.json();
  console.log("[sarvam] HTTP", status, JSON.stringify(data));
  if (status < 200 || status >= 300) {
    throw new Error(data?.error?.message || `Sarvam STT failed (${status})`);
  }
  return data;
}

// ---- Document AI (Sarvam Vision) — handwriting / printed page to text. TEST ONLY, same key caveat.
// Job flow: POST /parse (multipart image) -> poll /status -> GET /download-url -> ZIP with
// <file>/<file>.md and <file>/metadata/page_NNN.json (blocks with text + reading_order).
const DOC_AI = "https://api.sarvam.ai/doc-ai/v1/job";
const DOC_TERMINAL = ["completed", "partially_completed", "failed", "rejected"];

async function docAiJson(url) {
  const res = await fetch(url, { headers: { "api-subscription-key": SARVAM_API_KEY } });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.detail || data?.title || `Sarvam Doc AI failed (${res.status})`);
  return data;
}

// ---- Translate (Sarvam Translate) -- e.g. Telugu handwriting read by Doc AI -> English. TEST ONLY,
// same key caveat. POST /translate, sarvam-translate:v1 (formal, 2000 chars per request), so the
// text goes line by line in chunks under that limit and the translations are joined back up.
const TRANSLATE_URL = "https://api.sarvam.ai/translate";
const TRANSLATE_MAX = 1800;

export async function translateText(text, { source = "te-IN", target = "en-IN" } = {}) {
  const lines = String(text || "").split("\n");
  const chunks = [];
  let cur = "";
  for (const line of lines) {
    const piece = line.slice(0, TRANSLATE_MAX);
    if (cur && cur.length + piece.length + 1 > TRANSLATE_MAX) {
      chunks.push(cur);
      cur = piece;
    } else {
      cur = cur ? `${cur}\n${piece}` : piece;
    }
  }
  if (cur.trim()) chunks.push(cur);
  const out = [];
  for (const input of chunks) {
    const res = await fetch(TRANSLATE_URL, {
      method: "POST",
      headers: { "api-subscription-key": SARVAM_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        input,
        source_language_code: source,
        target_language_code: target,
        model: "sarvam-translate:v1",
        numerals_format: "international",
      }),
    });
    const data = await res.json();
    console.log("[sarvam translate]", res.status, JSON.stringify(data).slice(0, 1500));
    if (!res.ok) throw new Error(data?.error?.message || data?.detail || `Sarvam translate failed (${res.status})`);
    out.push(data.translated_text || "");
  }
  return out.join("\n");
}

// imageUri: file:// URI from react-native-image-picker. onStatus(text) reports progress.
// Returns { jobId, status, text, markdown, blocks }.
export async function documentToText(imageUri, { language = "en-IN", mime = "image/jpeg", onStatus } = {}) {
  const path = imageUri.replace(/^file:\/\//, "");
  onStatus?.("Uploading image…");
  const up = await ReactNativeBlobUtil.fetch(
    "POST",
    `${DOC_AI}/parse`,
    { "api-subscription-key": SARVAM_API_KEY, "Content-Type": "multipart/form-data" },
    [
      { name: "file", filename: `page.${mime === "image/png" ? "png" : "jpg"}`, type: mime, data: ReactNativeBlobUtil.wrap(path) },
      { name: "language", data: language },
      { name: "output_format", data: "md" },
    ],
  );
  const job = up.json();
  console.log("[sarvam doc] submit", up.info().status, JSON.stringify(job));
  if (!job?.job_id) throw new Error(job?.detail || job?.title || `Upload failed (${up.info().status})`);

  let st;
  for (let i = 0; i < 60; i += 1) {
    await new Promise((r) => setTimeout(r, 2500));
    st = await docAiJson(`${DOC_AI}/${job.job_id}/status`);
    onStatus?.(`Reading… (${st.status})`);
    if (DOC_TERMINAL.includes(String(st.status).toLowerCase())) break;
  }
  console.log("[sarvam doc] status", JSON.stringify(st));
  if (!["completed", "partially_completed"].includes(String(st?.status).toLowerCase())) {
    throw new Error(`Job ${st?.status || "timed out"}`);
  }

  onStatus?.("Downloading result…");
  const { url } = await docAiJson(`${DOC_AI}/${job.job_id}/download-url`);
  const zipRes = await ReactNativeBlobUtil.fetch("GET", url);
  const bytes = Uint8Array.from(ReactNativeBlobUtil.base64.decode(zipRes.base64()), (c) =>
    c.charCodeAt(0),
  );
  const files = unzipSync(bytes);

  const names = Object.keys(files);
  const mdName = names.find((n) => n.endsWith(".md"));
  // Embedded images come back as huge base64 data URIs — drop them for display.
  const markdown = mdName
    ? strFromU8(files[mdName]).replace(/!\[[^\]]*\]\(data:[^)]*\)/g, "[image]")
    : "";
  const blocks = names
    .filter((n) => /metadata\/page_\d+\.json$/.test(n))
    .sort()
    .flatMap((n) => JSON.parse(strFromU8(files[n])).blocks || [])
    .filter((b) => b.layout_tag !== "image")
    .sort((a, b) => a.reading_order - b.reading_order);
  // Handwritten pages can come back as a single "image" block (so no text blocks) while the
  // markdown still holds every line -- seen on a Telugu handwritten list (2026-11-06). Fall back to
  // the markdown then, minus image placeholders and markdown markup.
  const fromBlocks = blocks.map((b) => b.text).join("\n");
  const fromMarkdown = markdown
    .split("\n")
    .map((l) =>
      l
        .replace(/\[image\]/g, "")
        .replace(/^\s*#+\s*/, "")
        .replace(/^\s*[*\-•]\s*(?=\d)/, "")
        .replace(/\*\*|__/g, "")
        .replace(/\\([.()*_#-])/g, "$1")
        .trim(),
    )
    .filter(Boolean)
    .join("\n");
  const text = fromBlocks.trim() ? fromBlocks : fromMarkdown;
  // TEST ONLY (2026-11-06): the full extracted result, in chunks so logcat doesn't truncate it.
  const dump = (label, s) => {
    const str = String(s || "");
    for (let i = 0; i < Math.max(str.length, 1); i += 1500) {
      console.log(`[sarvam doc] ${label} ${i / 1500 + 1}/${Math.max(1, Math.ceil(str.length / 1500))}: ${str.slice(i, i + 1500)}`);
    }
  };
  console.log("[sarvam doc] files", JSON.stringify(names));
  dump("markdown", markdown);
  dump("blocks", JSON.stringify(blocks.map((b) => ({ order: b.reading_order, tag: b.layout_tag, text: b.text }))));
  return { jobId: job.job_id, status: st.status, text, markdown, blocks };
}
