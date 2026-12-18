import api from "../axios";

// Rent (2026-12-16) -- Furniture items rented for a tenure. uapi public_app/controllers/rentalCtrl.js,
// spec: kwikkart_backend/docs/specs/2026-12-16-furniture-rent-api.md. Separate from the normal
// cart: a rent order is its own COD order (first month's rent + refundable deposit).
//
// Whether a product can be rented at all, and its plans, come on the product itself
// (getProduct -> product.rent = { available, label, plans: [{ id, tenure_months, monthly_rent,
// deposit, save_percent }] }) -- the server decides, the app never guesses.

// items: [{ product_id, variant_id?, tenure_months, qty }]. Returns { label, sellers: [{ vendor_name,
// items[], first_month_rent, deposit_total, delivery_charge, pay_now }], pay_now, unavailable_count }.
// (2026-12-10) Each seller also carries coupons[] (the seller's live coupons, applicable or why not);
// couponCode prices one: seller.coupon { code, applied, reason, discount }, seller.discount, and
// pay_now after it. The coupon only comes off the first month's rent, never the deposit.
export const quote = (items, addressId, couponCode) =>
  api.post("/ecommerce/rent/quote", {
    items,
    ...(addressId ? { address_id: addressId } : {}),
    ...(couponCode ? { coupon_code: couponCode } : {}),
  });

// Seller side: a product's Rental Pricing grid (Add/Edit Product, when "Available on Rent" is ticked).
// Owner-only on the server (the login's own seller record); storeId picks that record when the
// login has more than one store. GET -> { feature_enabled, rent_option, plans: [{ id, tenure_months,
// monthly_rent, deposit, is_active }] }. PUT rules: tenure 1-36 months, unique, rent > 0,
// deposit >= 0, max 8 plans; an empty list clears the grid.
const storeParams = (storeId) => (storeId ? { params: { store_id: storeId } } : undefined);
export const getPlans = (productId, storeId) =>
  api.get(`/my/vendor/products/${productId}/rental-plans`, storeParams(storeId));
export const savePlans = (productId, plans, storeId) =>
  api.put(`/my/vendor/products/${productId}/rental-plans`, { rental_plans: plans }, storeParams(storeId));

// 400 codes: ADDRESS_REQUIRED, ADDRESS_LOCATION_MISSING, RENT_UNAVAILABLE (fresh quote in data),
// RENT_ONE_SELLER, coupon_invalid, delivery_slot_required, delivery_slot_unavailable.
// Returns { order_id, order_number, quote, discount, grand_total }.
// opts (2026-12-10): { couponCode, sellerSlots: [{ vendor_id, slot_id, date }] } -- the cart
// checkout's own shapes. Sending sellerSlots means a slot is required when the seller has one.
export const createOrder = (items, addressId, note, opts = {}) =>
  api.post("/ecommerce/rent/orders", {
    items,
    address_id: addressId,
    ...(note ? { note } : {}),
    ...(opts.couponCode ? { coupon_code: opts.couponCode } : {}),
    ...(opts.sellerSlots ? { seller_slots: opts.sellerSlots } : {}),
    ...(opts.paymentMethod === "online" ? { payment_method: "online" } : {}),
    ...(opts.paymentMethod === "online" && opts.autoPay ? { auto_pay: true } : {}),
  });

// The customer's rentals (2026-12-10, for My Orders): one row per rented item, newest first --
// { id, order_id, org_id, product_name, variant_name, image_url, qty, tenure_months, status
// (requested | active | return_requested | returned | cancelled), status_label, start_date,
// end_date (YYYY-MM-DD; null until the order is delivered), days_left (active / return_requested
// only), return_requested_at, returned_at, deposit_held, deposit_refund }.
export const myRentals = () => api.get("/ecommerce/rentals");

// Rental management (2026-12-11) -- the backend's rental lifecycle (kwikkart_backend
// public_app/controllers/rentalRequestsCtrl.js, spec docs/specs/2026-12-23-rental-lifecycle.md).
// rentalId = the rental row's id (myRentals()[].id), never a product id. Every amount comes from
// the server; the app only sends choices. Errors: 4xx { message, code }.

// { rental, plans, policy, extension_options: [{ months, available, monthly_rent?, extension_rent?,
// new_end_date?, reason? }], actions: { cancel, return, extend, upgrade }, open_request, reasons }
export const rentalDetail = (rentalId) => api.get(`/ecommerce/rentals/${rentalId}`);

// What it would cost, before confirming. Nothing is saved.
// { type: 'cancel'|'return' } -> settlement (cancellation_adjustment, deposit_refund, net_collect, ...)
// { type: 'extend', months } -> { months, extension_rent, deposit_due, current_end_date, new_end_date, pay_now, needs_approval }
// { type: 'upgrade', target: { product_id, variant_id? } | { package_id } } -> settlement + { upgrade: { new_monthly_rent, new_deposit,
//   deposit_carried, deposit_topup, deposit_return, collect_now, net_collect }, replacement: { name, ... }, remaining_months, group_count }
export const rentalQuote = (rentalId, body) => api.post(`/ecommerce/rentals/${rentalId}/quote`, body);

// { reason (required), reason_text? } -> { request, quote }. Codes: REASON_REQUIRED, CANCEL_NOT_ALLOWED, REQUEST_OPEN.
export const cancelRental = (rentalId, body) => api.post(`/ecommerce/rentals/${rentalId}/cancel`, body);

// { reason?, reason_text? } -> { request, quote }; the rental becomes return_requested.
export const returnRental = (rentalId, body) => api.post(`/ecommerce/rentals/${rentalId}/return`, body);

// Upgrade (2026-12-31): swap the furniture on rent (a package swaps as a whole) for other furniture of the same seller.
// upgradeOptions -> { kind: 'product', products: [{ product_id, name, image_url, options: [{ variant_id, variant_name, plan: { tenure_months,
//   monthly_rent, deposit } }] }] } | { kind: 'package', packages: [{ package_id, name, item_count, plan }], skipped: [{ name, reason }] }
// upgradeRental { target, reason?, reason_text?, comments? } -> { request (pending: the store approves), quote }. Codes: TARGET_*, REQUEST_OPEN, UPGRADE_NOT_ALLOWED.
export const upgradeOptions = (rentalId) => api.get(`/ecommerce/rentals/${rentalId}/upgrade-options`);
export const upgradeRental = (rentalId, body) => api.post(`/ecommerce/rentals/${rentalId}/upgrade`, body);

// { months, payment_method: 'online'|'cod' } -> { request (pending = needs approval, else approved), quote }.
export const extendRental = (rentalId, months, paymentMethod) =>
  api.post(`/ecommerce/rentals/${rentalId}/extend`, { months, payment_method: paymentMethod });

// Online extension, once approved: Razorpay order, then confirm (idempotent) -> { request, new_end_date }.
export const payRentalRequest = (requestId) => api.post(`/ecommerce/rental-requests/${requestId}/pay`);
export const confirmRentalPayment = (requestId, body) =>
  api.post(`/ecommerce/rental-requests/${requestId}/pay/confirm`, body);

// Seller: handle rental requests (2026-12-11) -- kwikkart_backend public_app/controllers/
// vendorRentalsCtrl.js. The store reviews cancel / return / extend requests, confirms the pickup,
// inspects and settles the deposit, records cash it collected. Same lifecycle code as the Super
// Admin dashboard; the server checks every id belongs to this seller's store.
// tab: 'requests' | 'pickups' | 'all' -> { rentals: [{ ...rental, customer_name, customer_mobile,
// address_line, city, open_request, seller_actions, needs_review }], counts: { requests, pickups, all } }
export const vendorRentalBoard = (tab) => api.get("/my/vendor/rental-board", { params: { tab } });
// { rental, plans, policy, open_request, requests, ledger, seller_actions: { review_request,
// extension_mark_paid, picked_up, settle, complete_settlement }, conditions }
export const vendorRentalManage = (rentalId) => api.get(`/my/vendor/rentals/${rentalId}/manage`);
// { deductions: [{ label, amount }] } -> the settlement settle() will write. Nothing saved.
export const vendorSettleQuote = (rentalId, deductions) =>
  api.post(`/my/vendor/rentals/${rentalId}/settle-quote`, { deductions });
// cancel / return: { pickup_date: 'YYYY-MM-DD', note? }; extend: { note? }
export const vendorApproveRequest = (requestId, body) =>
  api.post(`/my/vendor/rental-requests/${requestId}/approve`, body);
export const vendorRejectRequest = (requestId, note) =>
  api.post(`/my/vendor/rental-requests/${requestId}/reject`, { note });
// An approved cash extension was collected: { method, reference? } -> { new_end_date }
export const vendorMarkExtensionPaid = (requestId, body) =>
  api.post(`/my/vendor/rental-requests/${requestId}/mark-paid`, body);
export const vendorMarkPickedUp = (rentalId, pickedUpDate) =>
  api.post(`/my/vendor/rentals/${rentalId}/picked-up`, pickedUpDate ? { picked_up_date: pickedUpDate } : {});
// { condition, note?, deductions: [{label, amount}], adjustment: { status, method?, reference? },
//   refund: { status, method?, reference? } } -> settlement + rental_status
export const vendorSettleRental = (rentalId, body) => api.post(`/my/vendor/rentals/${rentalId}/settle`, body);
// A pending settlement entry: { status: 'success', method, reference? } | { status: 'failed' }
export const vendorMarkLedgerPaid = (entryId, body) => api.post(`/my/vendor/rental-ledger/${entryId}/mark-paid`, body);
