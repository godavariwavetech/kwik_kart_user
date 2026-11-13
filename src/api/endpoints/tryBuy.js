import api from "../axios";

// Try & Buy (2026-11-21) -- uapi public_app/controllers/tryBuyCtrl.js + vendorsCtrl.tryBuySettings.
// Separate from the normal cart/orders: nothing here touches the cart, coupons or payments.

// Create Store, before the store exists: this store type's departments, each
// { id, name, try_buy_supported, try_buy_label }.
export const storeTypeDepartments = (storeTypeId) =>
  api.get(`/ecommerce/store-types/${storeTypeId}/try-buy-departments`);

// Edit Store: { store_type, departments: [{ id, name, try_buy_supported, try_buy_label, enabled, delivery_charge }] }.
export const getStoreSettings = (vendorId) => api.get(`/vendors/${vendorId}/try-buy-settings`);
// settings: [{ department_id, enabled, delivery_charge }] -- only the departments sent are written.
export const saveStoreSettings = (vendorId, settings) =>
  api.put(`/vendors/${vendorId}/try-buy-settings`, { settings });

// items: [{ product_id, variant_id, color, qty }] -- the server prices and re-checks every line.
// -> { label, sellers: [{ vendor_id, vendor_name, items: [...], items_count, items_value,
//      delivery_charge }], items_value, delivery_total, unavailable_count }
export const quote = (items, addressId) =>
  api.post("/ecommerce/try-buy/quote", { items, ...(addressId ? { address_id: addressId } : {}) });

// 400 { code: 'TRY_BUY_UNAVAILABLE', data: quote } when something changed since the quote.
export const createRequest = (body) => api.post("/ecommerce/try-buy/requests", body);
export const listRequests = () => api.get("/ecommerce/try-buy/requests");
export const cancelRequest = (id) => api.post(`/ecommerce/try-buy/requests/${id}/cancel`);

// ---- Delivery slots (2026-11-22) -- uapi tryBuySlotsCtrl / tryBuyCtrl.vendorSlots ----

// Customer: a seller's bookable slots, today first.
// -> { today, days: [{ date, weekday, slots: [{ slot_id, label, start_time, end_time,
//      state: 'available'|'full'|'closed'|'ended'|'disabled', remaining, capacity, booking_closes_at }] }] }
export const vendorSlots = (vendorId) => api.get("/ecommerce/try-buy/slots", { params: { vendor_id: vendorId } });

// Seller (or the store admin): slots + the coming days with booked / remaining / pending / accepted.
export const getSlots = (vendorId) => api.get(`/vendors/${vendorId}/try-buy-slots`);
// body: { start_time 'HH:MM', end_time, days: [0-6, Sunday = 0], capacity, booking_cutoff_minutes,
//   advance_days, grace_minutes, is_active }
export const createSlot = (vendorId, body) => api.post(`/vendors/${vendorId}/try-buy-slots`, body);
export const updateSlot = (vendorId, slotId, body) => api.put(`/vendors/${vendorId}/try-buy-slots/${slotId}`, body);
export const setSlotActive = (vendorId, slotId, isActive) =>
  api.put(`/vendors/${vendorId}/try-buy-slots/${slotId}/status`, { is_active: isActive });
export const deleteSlot = (vendorId, slotId) => api.delete(`/vendors/${vendorId}/try-buy-slots/${slotId}`);
// One date only: { date 'YYYY-MM-DD', end_time 'HH:MM' }.
export const extendSlot = (vendorId, slotId, date, endTime) =>
  api.post(`/vendors/${vendorId}/try-buy-slots/${slotId}/extend`, { date, end_time: endTime });

// Seller's Try & Buy requests. params: { status?, date?, slot_id? }
export const vendorRequests = (vendorId, params) => api.get(`/vendors/${vendorId}/try-buy-requests`, { params });
// status: 'accepted' | 'rejected'
export const respondRequest = (vendorId, requestId, status, reason) =>
  api.put(`/vendors/${vendorId}/try-buy-requests/${requestId}/status`, { status, ...(reason ? { reason } : {}) });
