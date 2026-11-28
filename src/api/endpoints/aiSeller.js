import ReactNativeBlobUtil from "react-native-blob-util";
import api from "../axios";
import { baseURL } from "../../config/config";
import { store } from "../../store";

// Seller AI (clothing stores) -- public_app/routes/aiSeller.js.
//   getStudio()          { enabled, balance, free, fill_cost, actions, trial_used, plans } -- enabled:false for other store types
//   startTrial(planId)   the super admin's trial plan, once per seller, no payment
//   purchasePlan(planId) pending purchase + Razorpay order; confirm via payments.confirmPayment
//   runProductFill()     photo -> the Add Product form's fields (metered)
//   runPhotoStudio()     photo -> AI images (metered per action)
// The server charges credits (free first, then plan credits) only after the AI result exists.
export const getStudio = () => api.get("/my/vendor/ai/studio");
export const startTrial = (planId) => api.post(`/my/vendor/ai/plans/${planId}/trial`);
export const purchasePlan = (planId) => api.post(`/my/vendor/ai/plans/${planId}/purchase`);

const OK_MIME = /^image\/(jpeg|jpg|png|webp)$/;

// The product forms keep photos as data: URIs (just picked) or https URLs (already saved).
// Returns { base64, mime } for either.
export async function photoToBase64(uri) {
  const m = /^data:([^;]+);base64,(.*)$/s.exec(uri || "");
  if (m) return { base64: m[2], mime: OK_MIME.test(m[1]) ? m[1] : "image/jpeg" };
  const res = await ReactNativeBlobUtil.fetch("GET", uri);
  const status = res.info().status;
  if (status < 200 || status >= 300) throw new Error(`Could not read that photo (${status})`);
  const headers = res.info().headers || {};
  const type = String(headers["Content-Type"] || headers["content-type"] || "image/jpeg").split(";")[0].trim().toLowerCase();
  return { base64: res.base64(), mime: OK_MIME.test(type) ? type : "image/jpeg" };
}

// blob-util multipart (RN's own FormData fails on file/data photos, same as the other uploads).
async function upload(path, photoUri, fields, timeout) {
  const token = store.getState()?.auth?.token;
  const { base64, mime } = await photoToBase64(photoUri);
  const parts = [
    { name: "image", filename: mime === "image/png" ? "photo.png" : "photo.jpg", type: mime, data: base64 },
    ...Object.keys(fields).map((k) => ({ name: k, data: String(fields[k]) })),
  ];
  const res = await ReactNativeBlobUtil.config({ timeout }).fetch(
    "POST",
    `${baseURL}${path}`,
    { Authorization: token ? `Bearer ${token}` : "", "Content-Type": "multipart/form-data" },
    parts,
  );
  let body = null;
  try {
    body = res.json();
  } catch {
    body = null;
  }
  const status = res.info().status;
  if (status < 200 || status >= 300) {
    throw Object.assign(new Error(body?.message || `AI request failed (${status})`), { status, payload: body });
  }
  return body?.data;
}

// requestKey stays the same across retries of ONE user action so credits are never charged twice;
// a Regenerate / second fill is a new action -> a new key.
// Usage context the server records for the Super Admin reports (who is decided server-side from the
// login; these only say what this call is for): regenerate (redoing an earlier result), part (which
// catalog piece), draftRef (this product's draft id) and batchId (one Generate click).
const usageFields = ({ regenerate, part, draftRef, batchId }) => ({
  ...(regenerate ? { regenerate: "1" } : {}),
  ...(part ? { part } : {}),
  ...(draftRef ? { draft_ref: draftRef } : {}),
  ...(batchId ? { batch_id: batchId } : {}),
});

export const runProductFill = ({ photoUri, requestKey, ...usage }) =>
  upload("/my/vendor/ai/product-fill", photoUri, { request_key: requestKey, ...usageFields(usage) }, 120000);

// context (detailing image only): what the AI already read about the product, so the poster's
// title / badges match it -- { name, worn_as, color, details }, all optional.
export const runPhotoStudio = ({ photoUri, action, requestKey, context, ...usage }) =>
  upload(
    "/my/vendor/ai/photo-studio",
    photoUri,
    {
      action,
      request_key: requestKey,
      ...Object.fromEntries(Object.entries(context || {}).filter(([, v]) => v)),
      ...usageFields(usage),
    },
    240000,
  );

// After the product is saved: tags every AI operation of this draft with the new product.
export const linkAiUsage = (ref, productId) => api.post("/my/vendor/ai/usage/link", { ref, product_id: productId });
