import axios from "axios";
import { store } from "../store";
import { mockAdapter } from "./mock";

// Static build: every request is answered by the in-memory mock adapter (src/api/mock.js) --
// nothing leaves the device. baseURL is only a prefix the adapter strips off.
const api = axios.create({
  baseURL: "https://static.kwikkart.local/public_app",
  headers: { "Content-Type": "application/json" },
  adapter: mockAdapter,
});

api.interceptors.request.use((config) => {
  const token = store.getState()?.auth?.token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res.data,
  (err) => {
    const payload = err.response?.data;
    const message = payload?.message || err.message || "Something went wrong";
    return Promise.reject(
      Object.assign(new Error(message), { payload, status: err.response?.status }),
    );
  },
);

export default api;
