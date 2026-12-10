import api from "../axios";

// Org-admin only (see uapi/public_app/controllers/vendorsCtrl.js) — vendors_t.org_id scopes
// every vendor to exactly one org (2026-09-16-ecommerce-module.sql).
export const list = (orgId) => api.get(`/orgs/${orgId}/vendors`);

// Org-wide dashboard stats for the admin Ecommerce Home tab (vendors/products/orders/sales
// counters, pending approvals, active vendors, customer users, recent vendor requests).
export const summary = (orgId) => api.get(`/orgs/${orgId}/ecommerce/summary`);
// Ecommerce Admin "View Orders" — every order across every vendor in this org.
export const orgOrders = (orgId) => api.get(`/orgs/${orgId}/ecommerce/orders`);
// Ecommerce Admin Home "Customer Users" — every buyer who has ordered from this org.
export const orgCustomers = (orgId) => api.get(`/orgs/${orgId}/ecommerce/customers`);
export const orgOrderDetail = (orgId, orderId) => api.get(`/orgs/${orgId}/ecommerce/orders/${orderId}`);

// Lands pending Super Admin approval (approval_status 1) — see uapi/public_app/controllers/vendorsCtrl.js.
export const create = (orgId, data) => api.post(`/orgs/${orgId}/vendors`, data);

// A customer's own "Become a Seller" for this store (2026-11-06): same fields as create minus
// mobile (the login's own number is used). Always lands pending the store admin's approval.
// -> { id, approval_status, already_vendor }
export const selfRegister = (orgId, data) => api.post(`/orgs/${orgId}/vendors/self-register`, data);

// Store catalogue (2026-11-06) -- the store type's master data as
// { store_type, categories: [{ id, name, image_url, products[], subcategories: [{ id, name, products[] }] }],
//   selection: { category_ids, subcategory_ids } | null (never chosen) };
// products: { id, name, weight_label, price, mrp, image_url, is_default, already_added }.
export const getCatalogSetup = (id) => api.get(`/vendors/${id}/catalog-setup`);
// { category_ids, subcategory_ids, master_product_ids } -> { category_ids, subcategory_ids, added }.
// Longer timeout than the app's 30 s default: copying a large pick of products takes a while.
export const saveCatalogSetup = (id, data) => api.put(`/vendors/${id}/catalog-setup`, data, { timeout: 180000 });

// Refetches a single vendor — used by VendorDetailScreen to pick up an edit made from VendorForm.
export const get = (id) => api.get(`/vendors/${id}`);
// Partial update — only send the fields that changed.
export const update = (id, data) => api.put(`/vendors/${id}`, data);
// Seller's Edit Delivery Charges (2026-11-30): { delivery_charge } (0 = free delivery).
// Applies to future orders only -- placed orders keep their own delivery charge.
// Either charge may be left undefined (not sent): Across India-only sellers send just
// india_delivery_charge (2026-12-19).
export const updateDeliveryCharge = (id, deliveryCharge, indiaDeliveryCharge) =>
  api.put(`/vendors/${id}/delivery-charge`, {
    ...(deliveryCharge !== undefined ? { delivery_charge: deliveryCharge } : {}),
    ...(indiaDeliveryCharge !== undefined ? { india_delivery_charge: indiaDeliveryCharge } : {}),
  });
// Org-admin's own active/inactive switch, separate from Super Admin's approval decision.
// reopenAt (2026-11-30, status 2 only): a Date -- when the store opens again by itself -- or null
// for no time. Sending status 2 again with a new time changes it. -> data { status, open, reopen_at }
export const updateStatus = (id, status, reopenAt) =>
  api.put(`/vendors/${id}/status`, {
    status,
    ...(status === 2 ? { reopen_at: reopenAt ? reopenAt.toISOString() : null } : {}),
  });
// Org-admin approving one of their own org's pending vendors directly (VendorDetails "Approve"
// button) — a second path onto approval_status alongside the Super Admin udashboard queue.
export const approve = (id) => api.put(`/vendors/${id}/approve`);
// Order counts + revenue from ecommerce_orders_t — real query, reads as empty until an order
// flow exists elsewhere in the app.
export const analytics = (id) => api.get(`/vendors/${id}/analytics`);
// Money breakdown (admin share/GST/gateway fee estimate) for a date range — {from, to} as
// "YYYY-MM-DD"; both optional. Used by VendorAccountsScreen/VendorAccountHistoryScreen.
export const settlement = (id, params) => api.get(`/vendors/${id}/settlement`, { params });
// Settlement bank account — account_number is masked server-side before it's ever stored.
export const bankGet = (id) => api.get(`/vendors/${id}/bank`);
export const bankUpsert = (id, data) => api.put(`/vendors/${id}/bank`, data);

// One-time code (60s, single use) for opening this vendor's store on the seller web version
// without a second login -- only for a vendor this login owns. See features/ecommerce/sellerWeb.js.
export const webHandoff = (id) => api.post(`/vendors/${id}/web-handoff`);

// The caller's own vendor registrations (any approval state), newest first — the store tab's "+"
// uses it to send a returning applicant to their status screen instead of the intro page.
export const mine = () => api.get("/my/vendors");

// Records the first "Start Selling" tap after approval (idempotent, submitter only) so the store
// tab's "+" opens the vendor home directly from then on.
export const markWelcomed = (id) => api.put(`/vendors/${id}/welcomed`);
