import ReactNativeBlobUtil from "react-native-blob-util";
import api from "../axios";
import { baseURL } from "../../config/config";
import { store } from "../../store";

// Customer Virtual Try-On credits + plans -- public_app/routes/aiCustomer.js.
//   getPlans(productId)  free allowance, balance, trial + paid plans (all priced by the server)
//   startTrial(planId)   trial plan, once per user, no payment
//   purchasePlan(planId) pending purchase + Razorpay order; confirm via payments.confirmPayment
//   tryOn(...)           multipart; the server debits free -> plan -> purchased credits
// exhibitionId (optional): the exhibition the customer joined, so only that exhibition's credit grants
// are reported -- the server also re-checks they joined it and the product's stall is in it.
// contest: { contestId, orgId } -- a contest outfit try-on has no product; the contest's store supplies its credit grants.
export const getPlans = (productId, exhibitionId, contest) =>
  api.get("/my/ai/plans", {
    params: {
      ...(productId ? { product_id: productId } : {}),
      ...(exhibitionId ? { exhibition_id: exhibitionId } : {}),
      ...(contest?.contestId ? { contest_id: contest.contestId } : {}),
      ...(contest?.orgId ? { org_id: contest.orgId } : {}),
    },
  });
export const getBalance = () => api.get("/my/ai/balance");
export const startTrial = (planId) => api.post(`/my/ai/plans/${planId}/trial`);
export const purchasePlan = (planId) => api.post(`/my/ai/plans/${planId}/purchase`);

// photo: { uri, name, type } from react-native-image-picker. blob-util because RN's own
// FormData upload fails on file:// paths (same reason as api/endpoints/productDrafts.js).
// requestKey stays the same across retries of one user action so credits are never charged twice.
export async function tryOn({ photo, productId, requestKey, exhibitionId, contestId }) {
  const token = store.getState()?.auth?.token;
  const res = await ReactNativeBlobUtil.config({ timeout: 180000 }).fetch(
    "POST",
    `${baseURL}/my/ai/virtual-try-on`,
    { Authorization: token ? `Bearer ${token}` : "", "Content-Type": "multipart/form-data" },
    [
      {
        name: "photo",
        filename: photo.name || "photo.jpg",
        type: photo.type || "image/jpeg",
        data: ReactNativeBlobUtil.wrap(String(photo.uri).replace(/^file:\/\//, "")),
      },
      { name: "product_id", data: String(productId) },
      { name: "request_key", data: String(requestKey) },
      ...(exhibitionId ? [{ name: "exhibition_id", data: String(exhibitionId) }] : []),
      ...(contestId ? [{ name: "contest_id", data: String(contestId) }] : []),
    ],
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
