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
  });
