import api from "../axios";

// Org-admin-managed category list — populates the vendor-registration category dropdown
// (see uapi/public_app/controllers/ecommerceCategoriesCtrl.js).
export const list = (orgId) => api.get(`/orgs/${orgId}/ecommerce_categories`);
export const create = (orgId, fields) => api.post(`/orgs/${orgId}/ecommerce_categories`, fields);
export const update = (id, fields) => api.put(`/ecommerce_categories/${id}`, fields);
export const remove = (id) => api.delete(`/ecommerce_categories/${id}`);
