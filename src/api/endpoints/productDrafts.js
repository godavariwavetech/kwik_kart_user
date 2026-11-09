import ReactNativeBlobUtil from "react-native-blob-util";
import api from "../axios";
import { baseURL } from "../../config/config";
import { store } from "../../store";

// Quick Add product drafts (2026-11-09) -- uapi/public_app/controllers/productDraftsCtrl.js.
// Voice / photo go to OUR backend, which calls Sarvam (no Sarvam key in the app) and saves the
// products it finds as drafts. Drafts are not inventory; approve() runs the regular create.
//   storeDrafts(orgId)  -- Manage Products (store admin / staff with Products > Add)
//   sellerDrafts()      -- a seller's own Vendor Products
// Draft: { id, source, raw_text, status: draft|approving|failed, error, vendor_id,
//          data: <Add Product form payload>, flags: { uncertain[], heard_prices{}, name_original },
//          missing: [field], problems: [{field, message}], ready }

// Multipart upload with blob-util: RN's fetch/FormData fails ("Network request failed") on the
// recorder's file:// path (see api/sarvam.js history). Returns the parsed JSON body.
async function upload(path, field, file, fields) {
  const token = store.getState()?.auth?.token;
  const parts = [
    {
      name: field,
      filename: file.name,
      type: file.type,
      data: ReactNativeBlobUtil.wrap(String(file.uri).replace(/^file:\/\//, "")),
    },
  ];
  Object.keys(fields || {}).forEach((k) => parts.push({ name: k, data: String(fields[k]) }));
  const res = await ReactNativeBlobUtil.config({ timeout: 60000 }).fetch(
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
    throw Object.assign(new Error(body?.message || `Upload failed (${status})`), { status, payload: body });
  }
  return body;
}

function make(base) {
  return {
    list: () => api.get(base),
    // data: the Add Product form payload; vendor_id for store drafts.
    create: (data) => api.post(base, data),
    update: (id, data) => api.put(`${base}/${id}`, data),
    remove: (ids) => api.post(`${base}/remove`, { ids }),
    approve: (ids) => api.post(`${base}/approve`, { ids }, { timeout: 120000 }),
    job: (jobId) => api.get(`${base}/jobs/${jobId}`),
    // uri: recorder file path. language: te-IN | en-IN | hi-IN (Telugu + English mixed -> te-IN).
    fromVoice: (uri, language) =>
      upload(`${base}/voice`, "audio", { uri, name: "voice.mp4", type: "audio/mp4" }, { language }),
    // asset: react-native-image-picker asset. language: te-IN | en-IN | hi-IN.
    fromImage: (asset, language) =>
      upload(
        `${base}/image`,
        "image",
        { uri: asset.uri, name: asset.fileName || "list.jpg", type: asset.type || "image/jpeg" },
        { language },
      ),
  };
}

export const storeDrafts = (orgId) => make(`/orgs/${orgId}/product-drafts`);
export const sellerDrafts = () => make("/my/vendor/product-drafts");
