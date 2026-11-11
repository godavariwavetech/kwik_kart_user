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
