import api from "../axios";

// Saved family members, reused as devotees when booking a seva.
export const list = () => api.get("/my/family");
export const create = (payload) => api.post("/my/family", payload);
export const update = (id, payload) => api.put(`/my/family/${id}`, payload);
export const remove = (id) => api.delete(`/my/family/${id}`);
