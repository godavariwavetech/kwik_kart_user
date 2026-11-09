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

// Delivery partners + order assignment (2026-10-30). The seller's own roster (added by name +
// mobile; that number signs in to the Delivery Partner app and goes online there), and one
// partner offered each order at a time -- see uapi/public_app/models/deliveryModel.js.
export const myDeliveryPartners = () => api.get("/my/vendor/delivery_partners");
export const addDeliveryPartner = ({ name, mobile }) => api.post("/my/vendor/delivery_partners", { name, mobile });
// fields: { name?, is_active? }
export const updateDeliveryPartner = (id, fields) => api.put(`/my/vendor/delivery_partners/${id}`, fields);
export const assignDeliveryPartner = (orderId, partnerId) =>
  api.post(`/my/vendor/orders/${orderId}/assign`, { partner_id: partnerId });
// Takes the order back from a partner who hasn't answered or hasn't picked it up yet.
export const unassignDeliveryPartner = (orderId) => api.post(`/my/vendor/orders/${orderId}/unassign`);

// Seller coupons (2026-11-19) -- the seller's own coupons only (resolved from the login).
export const myCoupons = () => api.get("/my/vendor/coupons");
export const couponOptions = () => api.get("/my/vendor/coupons/options");
export const getCoupon = (id) => api.get(`/my/vendor/coupons/${id}`);
export const createCoupon = (data) => api.post("/my/vendor/coupons", data);
export const updateCoupon = (id, data) => api.put(`/my/vendor/coupons/${id}`, data);
export const setCouponActive = (id, isActive) => api.put(`/my/vendor/coupons/${id}/status`, { is_active: isActive });
export const deleteCoupon = (id) => api.delete(`/my/vendor/coupons/${id}`);
