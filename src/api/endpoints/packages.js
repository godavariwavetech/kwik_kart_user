import api from "../axios";

// Furniture rental packages (2026-12-23). uapi public_app/controllers/packagesCtrl.js (customer)
// and packagesManageCtrl.js (store admin + seller); spec: kwikkart_backend/docs/specs/
// 2026-12-16-furniture-rent-api.md, "Furniture Packages". Packages exist only for Furniture
// stores -- every call below answers "not furniture" / an empty list for any other store type,
// and the app shows nothing package-related there.

// ---- Customer ----
// Package = { id, name, description, image_url, vendor_name, items: [{ item_id, product_id,
// variant_id, product_name, variant_name, image_url, quantity, can_replace }], individual_total,
// package_price (null = rent only), buy, rent: { available, plans: [{ tenure_months,
// monthly_rent, deposit, save_percent }] }, available, reason }
export const list = (orgId) => api.get("/ecommerce/packages", { params: { org_id: orgId } });
export const detail = (id) => api.get(`/ecommerce/packages/${id}`);
// The existing products that may replace one item for a duration, each with the change it makes:
// { original: { name, monthly_rent, deposit }, options: [{ product_id, variant_id, name,
// variant_name, image_url, monthly_rent, deposit, rent_difference, deposit_difference }] }
export const replacements = (id, itemId, tenureMonths) =>
  api.get(`/ecommerce/packages/${id}/replacements`, { params: { item_id: itemId, tenure_months: tenureMonths } });
// Rent quote in the rent checkout's own shape ({ label, sellers: [seller], pay_now }) + package:
// { base_monthly_rent, rent_difference, monthly_rent, base_deposit, deposit_difference, deposit,
// total_rent, tenure_months }. replacements: [{ item_id, product_id, variant_id }].
export const rentQuote = (id, { tenureMonths, replacements: reps, addressId, couponCode } = {}) =>
  api.post(`/ecommerce/packages/${id}/quote`, {
    mode: "rent",
    tenure_months: tenureMonths,
    replacements: reps || [],
    ...(addressId ? { address_id: addressId } : {}),
    ...(couponCode ? { coupon_code: couponCode } : {}),
  });
// Places the rent order through the rent checkout (cash on delivery, seller coupon and delivery
// slot rules as rental.createOrder). Returns { order_id, order_number, quote, discount, grand_total }.
export const rentOrder = (id, { tenureMonths, replacements: reps, addressId, note, couponCode, sellerSlots, paymentMethod, autoPay } = {}) =>
  api.post(`/ecommerce/packages/${id}/orders`, {
    mode: "rent",
    tenure_months: tenureMonths,
    replacements: reps || [],
    address_id: addressId,
    ...(note ? { note } : {}),
    ...(couponCode ? { coupon_code: couponCode } : {}),
    ...(sellerSlots ? { seller_slots: sellerSlots } : {}),
    ...(paymentMethod === "online" ? { payment_method: "online" } : {}),
    ...(paymentMethod === "online" && autoPay ? { auto_pay: true } : {}),
  });

// ---- Management: store admin (scope { orgId }) or seller (scope { seller: true, storeId? }) ----
// Same bodies and answers for both; the server scopes every call (store's Products permissions,
// or the seller's own record). body: { vendor_id (store admin, create), name, description,
// image (data URI or kept URL), package_price (optional), is_active, items: [{ product_id,
// variant_id, quantity, allow_replace }], rental_plans: [{ tenure_months, monthly_rent, deposit, is_active }] }
const base = (scope) => (scope.seller ? "/my/vendor/packages" : `/orgs/${scope.orgId}/packages`);
const withStore = (scope, params) =>
  scope.seller && scope.storeId ? { ...(params || {}), store_id: scope.storeId } : params;

// { is_furniture, sellers: [{ vendor_id, business_name, rent_enabled }] } (store admin)
// { is_furniture, rent_enabled, vendor_id } (seller)
export const manageContext = (scope) => api.get(`${base(scope)}/context`, { params: withStore(scope) });
// The existing products to choose from: [{ id, name, image_url, is_available, rentable,
// subcategory_name, options: [{ variant_id, name, color, price, image_url }] }]
export const manageProducts = (scope, { vendorId, q } = {}) =>
  api.get(`${base(scope)}/products`, {
    params: withStore(scope, { ...(vendorId ? { vendor_id: vendorId } : {}), ...(q ? { q } : {}) }),
  });
export const manageList = (scope, { vendorId, q, status } = {}) =>
  api.get(base(scope), {
    params: withStore(scope, {
      ...(vendorId ? { vendor_id: vendorId } : {}),
      ...(q ? { q } : {}),
      ...(status ? { status } : {}),
    }),
  });
export const manageGet = (scope, id) => api.get(`${base(scope)}/${id}`, { params: withStore(scope) });
export const manageCreate = (scope, body) => api.post(base(scope), body, { params: withStore(scope) });
export const manageUpdate = (scope, id, body) => api.post(`${base(scope)}/${id}`, body, { params: withStore(scope) });
export const manageSetStatus = (scope, id, isActive) =>
  api.post(`${base(scope)}/${id}/status`, { is_active: isActive ? 1 : 0 }, { params: withStore(scope) });
export const manageRemove = (scope, id) => api.post(`${base(scope)}/${id}/delete`, {}, { params: withStore(scope) });

// Buy (2026-12-11): the package as the store built it (no replacements), at its sale price -- or,
// for a rental-only package, the sum of its items' prices. Cash on delivery, free delivery, the
// seller's coupon and delivery slot (same rules as the rent checkout).
// Quote: { package_id, name, mode: 'buy', vendor_id, vendor_name, delivery_coverage,
// individual_total, package_price, items_total, delivery_charge, discount, coupon, coupons,
// pay_now, items }.
export const buyQuote = (id, { addressId, couponCode } = {}) =>
  api.post(`/ecommerce/packages/${id}/quote`, {
    mode: "buy",
    ...(addressId ? { address_id: addressId } : {}),
    ...(couponCode ? { coupon_code: couponCode } : {}),
  });
// Returns { order_id, order_number, quote, discount, grand_total }.
export const buyOrder = (id, { addressId, note, couponCode, sellerSlots } = {}) =>
  api.post(`/ecommerce/packages/${id}/orders`, {
    mode: "buy",
    address_id: addressId,
    ...(note ? { note } : {}),
    ...(couponCode ? { coupon_code: couponCode } : {}),
    ...(sellerSlots && sellerSlots.length ? { seller_slots: sellerSlots } : {}),
  });
