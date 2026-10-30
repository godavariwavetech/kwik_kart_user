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
  const text = blocks.map((b) => b.text).join("\n");
  return { jobId: job.job_id, status: st.status, text, markdown, blocks };
}
