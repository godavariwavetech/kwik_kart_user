import api from "../axios";

// Seller delivery slots for NORMAL orders (2026-11-24) -- uapi vendorDeliverySlotsCtrl.
// Separate from the Try & Buy slots (api/endpoints/tryBuy.js): own list, own capacity.

// ---- Customer (checkout) ----

// One section per seller in the cart, only bookable slots, earliest first. No seller names.
// -> { today, sellers: [{ vendor_id, has_slots, today, days: [{ date, weekday, slots: [{ slot_id,
//      label, start_time, end_time, remaining }] }], default: { slot_id, date, label } | null }] }
export const cartSlots = (orgId) => api.get("/ecommerce/checkout/delivery-slots", { params: { org_id: orgId } });

// One seller's bookable slots (same shape as one cartSlots section).
export const vendorSlots = (vendorId) => api.get(`/ecommerce/delivery-slots/vendor/${vendorId}`);

// Re-check picks without placing: -> { valid, problems: [{ vendor_id, code, message }] }
export const validateSlots = (orgId, sellerSlots) =>
  api.post("/ecommerce/checkout/delivery-slots/validate", { org_id: orgId, seller_slots: sellerSlots });

// ---- Seller (or the store admin) ----

// Slots + the coming days with booked / remaining / pending (placed) / accepted.
export const getSlots = (vendorId) => api.get(`/vendors/${vendorId}/delivery-slots`);
// body: { start_time 'HH:MM', end_time, days: [0-6], capacity, booking_cutoff_minutes?,
//         advance_days?, grace_minutes?, is_active? }
export const createSlot = (vendorId, body) => api.post(`/vendors/${vendorId}/delivery-slots`, body);
export const updateSlot = (vendorId, slotId, body) => api.put(`/vendors/${vendorId}/delivery-slots/${slotId}`, body);
export const setSlotActive = (vendorId, slotId, isActive) =>
  api.put(`/vendors/${vendorId}/delivery-slots/${slotId}/status`, { is_active: isActive });
export const deleteSlot = (vendorId, slotId) => api.delete(`/vendors/${vendorId}/delivery-slots/${slotId}`);
// Extends one date only: { date: 'YYYY-MM-DD', end_time: 'HH:MM' }
export const extendSlot = (vendorId, slotId, date, endTime) =>
  api.post(`/vendors/${vendorId}/delivery-slots/${slotId}/extend`, { date, end_time: endTime });
