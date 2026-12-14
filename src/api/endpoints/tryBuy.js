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

// ---- Shared Try & Buy (2026-11-17) -- uapi tryBuyShareCtrl ----
// The owner shares their Try & Buy cart; friends who open the link / enter the code add their
// own items to the same booking, and the owner confirms it as one request.

// Owner: { items, address_id?, slot_id?, slot_date?, note?, request_id? } -> { share_id, code }
// request_id (2026-11-18): sharing a placed order -- the share takes that order's slot and closes
// for adding one hour before it (400 SHARE_SLOT_CUTOFF after that).
export const createShare = (body) => api.post("/ecommerce/try-buy/shares", body);
// -> { shares: [{ id, code, org_id, org_name, vendor_id, vendor_name, owner_name, is_owner }] }
export const myShares = (orgId) =>
  api.get("/ecommerce/try-buy/shares/mine", { params: orgId ? { org_id: orgId } : {} });
// -> { share_id, org_id, org_name, status, is_owner, granted_role }
export const joinShare = (code) => api.post("/ecommerce/try-buy/shares/join", { code });
// Full view: { id, code, status, vendor_name, owner, is_owner, label, slot, address, members:
//   [{ user_id, name, role, is_you, items: [...], items_count }], summary, request }
export const getShare = (id) => api.get(`/ecommerce/try-buy/shares/${id}`);
// Owner: { address_id?, slot_id?, slot_date?, note? }
export const updateShare = (id, body) => api.put(`/ecommerce/try-buy/shares/${id}`, body);
export const shareProducts = (id, params) => api.get(`/ecommerce/try-buy/shares/${id}/products`, { params });
// { product_id, variant_id?, color?, qty? } -> the full view
export const addShareItem = (id, item) => api.post(`/ecommerce/try-buy/shares/${id}/items`, item);
export const updateShareItem = (id, itemId, qty) => api.put(`/ecommerce/try-buy/shares/${id}/items/${itemId}`, { qty });
export const removeShareItem = (id, itemId) => api.delete(`/ecommerce/try-buy/shares/${id}/items/${itemId}`);
export const notifyShareOwner = (id) => api.post(`/ecommerce/try-buy/shares/${id}/notify`);
export const leaveShare = (id) => api.post(`/ecommerce/try-buy/shares/${id}/leave`);
export const bookShare = (id) => api.post(`/ecommerce/try-buy/shares/${id}/book`);
// Owner stops sharing -> { items (the owner's own lines), vendor_id, vendor_name, org_id }
export const cancelShare = (id) => api.post(`/ecommerce/try-buy/shares/${id}/cancel`);

// Video Conference (Google Meet) -- uapi public_app/controllers/meetingsCtrl.js, the same API the
// Dashboard's "Generate Meet link" form uses.
// createMeeting body: { title, description?, attendees?: [email], start_time (ISO), duration_minutes }
// -> { data: { id, eventId, hangoutLink, htmlLink, start, end } }
// NOTE: the server currently lets only the seller (or their org staff) create these (loadManagedVendor);
// a buyer gets 403 until the backend allows it for Try & Buy bookings.
export const createMeeting = (vendorId, body) => api.post(`/vendors/${vendorId}/meetings`, body);
// -> { data: [{ id, title, description, hangout_link, html_link, attendees, start_time, end_time, status }] }
export const listMeetings = (vendorId) => api.get(`/vendors/${vendorId}/meetings`);
// Furniture rental video calls: the customer's own, and the calls customers booked with this seller.
// -> { data: [{ id, title, hangout_link, start_time, end_time, status, business_name | customer_name, customer_mobile }] }
export const myVideoCalls = () => api.get('/my/video-calls');
export const sellerVideoCalls = () => api.get('/my/vendor/video-calls');
