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

api.interceptors.request.use((config) => {
  const token = store.getState()?.auth?.token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => {
    checkAppVersion(res.headers);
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
