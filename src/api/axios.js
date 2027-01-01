import axios from "axios";
import { store } from "../store";
import { baseURL } from "../config/config";
import { checkAppVersion } from "./updateCheck";

const api = axios.create({
  baseURL,
  headers: { "Content-Type": "application/json" },
  // 15s was tight for any request carrying a base64 image (schedule cover image, prasadam,
  // profile, etc.) — the server does a synchronous S3 upload + DB write before responding,
  // and a slow tunnel/S3 round trip could time out client-side while the write still lands
  // server-side a moment later, reading as "save didn't work" even though it did.
  timeout: 30000,
});

// Seller requests follow the selected store (2026-12-07). A login can be a seller in more than one
// store; without a store the server answers /my/vendor and every /my/vendor/... request (products,
// orders, dashboard, coupons, AI tools) for whichever of its sellers it finds first -- so a product
// added after switching to one store could be saved to the seller in another. The server already
// takes ?org_id= on /my/vendor and ?store_id= (the seller id, checked against this login) on
// /my/vendor/...; this sends them for the selected store (auth.activeOrgId), once a /my/vendor
// lookup for that store (Seller Home always does one first) has told us which seller it is.
// Until then requests go out exactly as before. A request that already names a store is untouched.
const sellerByStore = {}; // { 'userId:orgId': vendorId }
const sellerKey = (state, orgId) => `${state?.auth?.user?.id ?? ''}:${orgId}`;
const pathOf = (url) => String(url || '').split('?')[0];

function scopeSellerRequest(config) {
  const path = pathOf(config.url);
  const isSeller = path === '/my/vendor';
  const isSellerSub = path.startsWith('/my/vendor/');
  if (!isSeller && !isSellerSub) return;
  const state = store.getState();
  const orgId = state?.auth?.activeOrgId;
  const vendorId = orgId ? sellerByStore[sellerKey(state, orgId)] : undefined;
  if (!vendorId) return;
  const params = config.params || {};
  if (isSeller && params.org_id == null) config.params = { ...params, org_id: orgId };
  if (isSellerSub && params.store_id == null) config.params = { ...params, store_id: vendorId };
}

function rememberSeller(res) {
  if (pathOf(res?.config?.url) !== '/my/vendor') return;
  const v = res?.data?.data?.vendor;
  if (v?.id && v?.org_id) sellerByStore[sellerKey(store.getState(), v.org_id)] = v.id;
}

// Push taps (2026-12-08): a seller notification names its store and seller, so the order it opens is
// fetched for that seller even on a cold start, before Seller Home has looked it up. The server
// still checks store_id against this login.
export function rememberSellerStore(orgId, vendorId) {
  if (orgId && vendorId) sellerByStore[sellerKey(store.getState(), orgId)] = Number(vendorId);
}

export function sellerOfStore(orgId) {
  return orgId ? sellerByStore[sellerKey(store.getState(), orgId)] : undefined;
}

export function storeOfSeller(vendorId) {
  const prefix = `${store.getState()?.auth?.user?.id ?? ''}:`;
  const hit = Object.keys(sellerByStore).find((k) => k.startsWith(prefix) && sellerByStore[k] === Number(vendorId));
  return hit ? Number(hit.slice(prefix.length)) : undefined;
}

// Inside a store-created contest every cart, wishlist and order request says so, and the server keeps that contest's
// data apart from every other contest and from normal shopping. One place, so no screen can forget it.
const CONTEST_SCOPED = /^\/ecommerce\/(cart|wishlist|orders|products|checkout\/delivery-slots|rentals|rent\/orders|try-buy\/requests)(\/|$)/;
function scopeContestRequest(config) {
  if (!CONTEST_SCOPED.test(pathOf(config.url))) return;
  const id = store.getState()?.ecommerce?.activeContest?.id;
  if (id && config.params?.contest_id == null) config.params = { ...(config.params || {}), contest_id: id };
}

api.interceptors.request.use((config) => {
  const token = store.getState()?.auth?.token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  scopeSellerRequest(config);
  scopeContestRequest(config);
  return config;
});

api.interceptors.response.use(
  (res) => {
    checkAppVersion(res.headers);
    rememberSeller(res);
    return res.data;
  },
  (err) => {
    // Also on the failure path: when the server raises the minimum version it is usually
    // because old clients have started failing, and those responses are the only ones left.
    checkAppVersion(err.response?.headers);
    // Expired/invalid session → drop straight back to login.
    if (err.response?.status === 401 && store.getState()?.auth?.token) {
      store.dispatch({ type: "auth/logout" });
    }
    // Store staff permissions changed under us (role edited/deactivated, staff suspended):
    // refresh what this login may do, so tiles and guarded screens catch up straight away.
    // Lazy require: accessSlice imports the staff API, which imports this file.
    if (err.response?.status === 403 && err.response?.data?.code === "PERMISSION_DENIED") {
      const orgId = store.getState()?.auth?.activeOrgId;
      if (orgId && !String(err.config?.url || "").includes("/my-access")) {
        store.dispatch(require("../store/slices/accessSlice").fetchAccess(orgId));
      }
    }
    const payload = err.response?.data;
    const message = payload?.message || err.message || "Network error";
    if (__DEV__) {
      console.log(
        `[API ${err.response?.status ?? "ERR"}] ${err.config?.method?.toUpperCase()} ${err.config?.url} ${JSON.stringify(err.config?.params || {})} -> ${message}`,
      );
    }
    return Promise.reject(
      Object.assign(new Error(message), { payload, status: err.response?.status }),
    );
  },
);

export default api;
