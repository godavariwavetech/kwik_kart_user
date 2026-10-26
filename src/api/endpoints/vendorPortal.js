import api from "../axios";

// The vendor module's own screens (features/ecommerce/screens/vendor/Vendor*.jsx) — everything here is
// resolved server-side from the caller's login (vendors_t.user_id), never from a client-
// supplied vendor id, so one vendor's data is never reachable from another vendor's session.
// See uapi/public_app/controllers/vendorsCtrl.js (mine), vendorProductsCtrl.js, vendorOrdersCtrl.js.

// orgId optional -- omitted returns whichever org this login is a vendor of (the vendor
// module's own entry, no "current org" to scope to). Passed (the app's currently selected org)
// scopes the lookup to that org, so "is this login a vendor HERE" doesn't pick up a vendor
// registration in some other org (2026-09-30).
export const myVendor = (orgId) => api.get("/my/vendor", { params: orgId ? { org_id: orgId } : undefined });

export const myProducts = () => api.get("/my/vendor/products");
// Full record (+images/variants) for VendorProductFormScreen's edit mode — the list row
// doesn't carry those.
export const getProduct = (id) => api.get(`/my/vendor/products/${id}`);
export const createProduct = (data) => api.post("/my/vendor/products", data);
export const updateProduct = (id, data) => api.put(`/my/vendor/products/${id}`, data);
export const deleteProduct = (id) => api.delete(`/my/vendor/products/${id}`);

export const myOrders = () => api.get("/my/vendor/orders");
export const myOrderDetail = (id) => api.get(`/my/vendor/orders/${id}`);
// status: 2 confirmed (Accept), 3 packed, 4 out for delivery, 5 delivered, 6 cancelled (Reject).
export const updateOrderStatus = (id, status) => api.put(`/my/vendor/orders/${id}/status`, { status });
// Lower item quantities the vendor can't fully supply (2026-10-22). items: [{ item_id, qty }],
// qty may be a partial pack (0.5 of a 500 g pack = 250 g). add (2026-10-24): other sizes of
// ordered products put in instead, [{ product_id, variant_id, qty }] in whole packs.
// idempotencyKey: one per edit attempt, so a retried request never applies (or credits the
// customer) twice.
export const modifyOrderItems = (id, { items, add, reason, restock, idempotencyKey }) =>
  api.put(`/my/vendor/orders/${id}/items`, { items, add, reason, restock, idempotency_key: idempotencyKey });
