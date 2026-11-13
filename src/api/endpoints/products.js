import api from "../axios";

// Admin-side (Manage Products) surface — org-admin-only, scoped server-side to the calling
// admin's own vendors (see uapi/public_app/controllers/productsCtrl.js). Distinct from
// api/endpoints/ecommerce.js's searchProducts/getProduct, which are the customer-facing browse
// endpoints and read a different, cross-org catalog view.
export const list = (orgId) => api.get(`/orgs/${orgId}/products`);
// Admin's own "+ Add Product" (ManageProducts.jsx) — unlike the vendor self-service create
// (vendorPortal.createProduct), vendor_id/category_id are both explicit here since this form
// has pickers for both.
export const create = (orgId, data) => api.post(`/orgs/${orgId}/products`, data);
export const get = (id) => api.get(`/products/${id}`);
// Partial update — only send the fields that changed. `images`, if included, replaces the
// product's full image set (see productsModel.replaceImages).
export const update = (id, data) => api.put(`/products/${id}`, data);
// isAvailable: 1 (active) or 0 (inactive) — ecommerce_products_t.is_available, the same flag
// the customer-facing storefront filters on.
export const updateStatus = (id, isAvailable) => api.put(`/products/${id}/status`, { is_available: isAvailable });
// "Remove Colour" on ProductFormAdmin's colour cards -- the server only allows it for one colour
// of a design that still has other colours (productsCtrl.remove).
export const remove = (id) => api.delete(`/products/${id}`);
