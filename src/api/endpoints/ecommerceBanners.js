import api from "../axios";

// Org-admin-uploaded banners. Not read by the member-facing ecommerce screen yet — admin
// CRUD only (see uapi/public_app/controllers/ecommerceBannersCtrl.js).
export const list = (orgId) => api.get(`/orgs/${orgId}/ecommerce_banners`);
export const create = (orgId, fields) => api.post(`/orgs/${orgId}/ecommerce_banners`, fields);
export const update = (id, fields) => api.put(`/ecommerce_banners/${id}`, fields);
export const remove = (id) => api.delete(`/ecommerce_banners/${id}`);
