import api from "../axios";

// Customer <-> seller chat, escalating to the Store Admin and Super Admin in the same thread: kwikkart_backend
// docs/chat-api.md. One thread per customer and seller.
export const listMine = () => api.get("/my/chat/sessions");
// Also marks the thread's messages as read.
export const open = (chatId) => api.get(`/my/chat/sessions/${chatId}`);
// data: { message, vendor_id? | order_id? | support + tag?, app_platform? } -- starts the thread if there is none.
export const send = (data) => api.post("/my/chat/messages", data);
// level: 1 Store Admin, 2 Super Admin.
export const escalate = (chatId, level) => api.post(`/my/chat/sessions/${chatId}/escalate`, { level });
// Back down. level: 0 seller, 1 Store Admin.
export const moveBack = (chatId, level) => api.post(`/my/chat/sessions/${chatId}/return`, { level });

// The seller's side, across all their stores. Read-only once a chat is escalated.
export const sellerList = () => api.get("/my/vendor/chats");
export const sellerOpen = (chatId, vendorId) => api.get(`/my/vendor/chats/${chatId}`, { params: { store_id: vendorId } });
export const sellerReply = (chatId, vendorId, message) =>
  api.post(`/my/vendor/chats/${chatId}/messages`, { message }, { params: { store_id: vendorId } });

// The Store Admin's side: escalated chats of the stores they run.
export const adminList = () => api.get("/my/store-admin/chats");
export const adminOpen = (chatId) => api.get(`/my/store-admin/chats/${chatId}`);
export const adminReply = (chatId, message) => api.post(`/my/store-admin/chats/${chatId}/messages`, { message });
// Internal note: only Store Admins and the Super Admin ever see it.
export const adminNote = (chatId, message) => api.post(`/my/store-admin/chats/${chatId}/notes`, { message });
// Closes a waiting chat without a reply; the customer's next message reopens it.
export const sellerResolve = (chatId, vendorId) => api.post(`/my/vendor/chats/${chatId}/resolve`, {}, { params: { store_id: vendorId } });
export const adminResolve = (chatId) => api.post(`/my/store-admin/chats/${chatId}/resolve`, {});
