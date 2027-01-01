import ReactNativeBlobUtil from "react-native-blob-util";
import api from "../axios";
import { baseURL } from "../../config/config";
import { store } from "../../store";

// Fashion Contest, customer side -- public_app/routes/fashionContest.js. Contests are created and
// run from the admin side. `enabled` is false (and contests empty) unless this store (org) is a
// Clothing store the user belongs to, so callers simply hide the feature. Everything is scoped to
// the org id the caller passes, and the server only returns that store's contests and entries.
// Exhibition Mode: pass exhibitionId (orgId null) to get only that exhibition's contests. Every
// per-contest call below needs no extra argument: with no org_id the server finds the exhibition from
// the contest itself, so the same screens serve both modes.
export const listContests = (orgId, exhibitionId) =>
  api.get("/my/fashion-contests", { params: exhibitionId ? { exhibition_id: exhibitionId } : { org_id: orgId } });
export const getContest = (id, orgId) => api.get(`/my/fashion-contests/${id}`, { params: { org_id: orgId } });

// A shared contest link: makes the caller a regular member of the store running the contest.
export const joinContest = (id, orgId) => api.post(`/my/fashion-contests/${id}/join`, { org_id: orgId });

// Products the customer can enter with (the store's products inside the contest's scope).
export const listProducts = (id, orgId, preview) => api.get(`/my/fashion-contests/${id}/products`, { params: { org_id: orgId, ...(preview ? { preview: 1 } : {}) } });

// Virtual Try-On with the customer's own outfit photo, for a contest at a store with NO products.
//   outfit: the outfit they like in the store,  photo: their own photo   ({ uri, name, type } each)
// requestKey stays the same across retries of one user action so credits are never charged twice.
export async function outfitTryOn({ contestId, orgId, outfit, photo, requestKey }) {
  const token = store.getState()?.auth?.token;
  const file = (name, f) => ({
    name,
    filename: f.name || `${name}.jpg`,
    type: f.type || "image/jpeg",
    data: ReactNativeBlobUtil.wrap(String(f.uri).replace(/^file:\/\//, "")),
  });
  const fields = [file("outfit", outfit), file("photo", photo), { name: "request_key", data: String(requestKey) }];
  if (orgId) fields.unshift({ name: "org_id", data: String(orgId) });
  const res = await ReactNativeBlobUtil.config({ timeout: 180000 }).fetch(
    "POST",
    `${baseURL}/my/fashion-contests/${contestId}/outfit-tryon`,
    { Authorization: token ? `Bearer ${token}` : "", "Content-Type": "multipart/form-data" },
    fields,
  );
  let body = null;
  try {
    body = res.json();
  } catch {
    body = null;
  }
  const status = res.info().status;
  if (status < 200 || status >= 300) {
    throw Object.assign(new Error(body?.message || `Try-on failed (${status})`), { status, payload: body });
  }
  return body?.data;
}

// The caller's own Virtual Try-On pictures for THIS store only (the server filters by organisation).
export const tryOnGallery = (id, orgId) => api.get(`/my/fashion-contests/${id}/tryon-gallery`, { params: { org_id: orgId } });

// The store's ranked entries + the caller's own entries.
export const getLeaderboard = (id, orgId) => api.get(`/my/fashion-contests/${id}/leaderboard`, { params: { org_id: orgId } });

// Entry behind a share link (works before the caller has joined the store), join its store, vote.
export const getEntry = (code) => api.get(`/my/fashion-contest/entries/${encodeURIComponent(code)}`);
export const joinEntryStore = (code) => api.post(`/my/fashion-contest/entries/${encodeURIComponent(code)}/join`);
export const voteEntry = (code) => api.post(`/my/fashion-contest/entries/${encodeURIComponent(code)}/vote`);

// Submit an entry (multipart, like api/endpoints/aiCustomer.js tryOn: blob-util because RN's own
// FormData upload fails on file:// paths).
//   virtual_tryon: { resultImageUrl }        -- the server checks it is the caller's own try-on result
//   try_and_buy:   { sourceRefId, photo }    -- the caller's Try & Buy request at this store + a photo
//   shop_visit:    { photo }                 -- a look photographed in the shop
// photo: { uri, name, type } from react-native-image-picker.
export async function submitEntry({ contestId, orgId, method, productId, caption, participantName, photo, sourceRefId, resultImageUrl, tryonResultId, stallNumber, outfitName }) {
  const token = store.getState()?.auth?.token;
  // No org_id in Exhibition Mode: the server resolves the exhibition (and the stall's store) itself.
  const fields = [{ name: "source_module", data: method }];
  if (productId) fields.push({ name: "product_id", data: String(productId) });
  // Outfit Virtual Try-On (a store with no products): only the id of the caller's own gallery picture.
  if (tryonResultId) fields.push({ name: "tryon_result_id", data: String(tryonResultId) });
  // ...and where that outfit is (stall number) and what it is called -- both required for that entry.
  if (stallNumber) fields.push({ name: "stall_number", data: String(stallNumber) });
  if (outfitName) fields.push({ name: "outfit_name", data: String(outfitName) });
  if (orgId) fields.unshift({ name: "org_id", data: String(orgId) });
  if (caption) fields.push({ name: "caption", data: String(caption) });
  if (participantName) fields.push({ name: "participant_name", data: String(participantName) });
  if (sourceRefId) fields.push({ name: "source_ref_id", data: String(sourceRefId) });
  if (resultImageUrl) fields.push({ name: "result_image_url", data: String(resultImageUrl) });
  if (photo?.uri) {
    fields.push({
      name: "photo",
      filename: photo.name || "photo.jpg",
      type: photo.type || "image/jpeg",
      data: ReactNativeBlobUtil.wrap(String(photo.uri).replace(/^file:\/\//, "")),
    });
  }
  const res = await ReactNativeBlobUtil.config({ timeout: 120000 }).fetch(
    "POST",
    `${baseURL}/my/fashion-contests/${contestId}/entries`,
    { Authorization: token ? `Bearer ${token}` : "", "Content-Type": "multipart/form-data" },
    fields,
  );
  let body = null;
  try {
    body = res.json();
  } catch {
    body = null;
  }
  const status = res.info().status;
  if (status < 200 || status >= 300) {
    // payload carries through extra fields like { entry_id, awaiting_photo } on a 409 for a
    // draft already started -- same .payload convention api/endpoints/ecommerce.js's shared
    // axios instance already attaches, so callers can check e.payload the same way.
    throw Object.assign(new Error(body?.message || `Could not submit your entry (${status})`), { status, payload: body });
  }
  return body?.data;
}

// Finishes an 'awaiting_photo' try_and_buy entry once the product has actually been received and
// tried on -- the product, booking, caption and terms agreement were already locked in by
// submitEntry above; this only adds the photo and moves the entry to pending/approved.
export async function addEntryPhoto(entryId, photo) {
  const token = store.getState()?.auth?.token;
  if (!photo?.uri) throw new Error("Add a photo of your look.");
  const fields = [
    {
      name: "photo",
      filename: photo.name || "photo.jpg",
      type: photo.type || "image/jpeg",
      data: ReactNativeBlobUtil.wrap(String(photo.uri).replace(/^file:\/\//, "")),
    },
  ];
  const res = await ReactNativeBlobUtil.config({ timeout: 120000 }).fetch(
    "POST",
    `${baseURL}/my/fashion-contest/entries/${entryId}/photo`,
    { Authorization: token ? `Bearer ${token}` : "", "Content-Type": "multipart/form-data" },
    fields,
  );
  let body = null;
  try {
    body = res.json();
  } catch {
    body = null;
  }
  const status = res.info().status;
  if (status < 200 || status >= 300) {
    throw Object.assign(new Error(body?.message || `Could not save your photo (${status})`), { status, payload: body });
  }
  return body?.data;
}

// Public scoreboard + final results for the store's contest (User mode): every approved entry ranked,
// store names, votes, and the declared winners once the store admin has declared them.
export const getScoreboard = (id, orgId) => api.get(`/my/fashion-contests/${id}/scoreboard`, { params: { org_id: orgId } });

// Seller mode: contests running at the caller's own seller record, and that seller's own dashboard.
// The server only answers for a seller taking part in the contest.
export const listSellerContests = (orgId) => api.get("/my/fashion-contest-seller/contests", { params: { org_id: orgId } });
export const getSellerDashboard = (id, orgId) => api.get(`/my/fashion-contest-seller/contests/${id}/dashboard`, { params: { org_id: orgId } });
