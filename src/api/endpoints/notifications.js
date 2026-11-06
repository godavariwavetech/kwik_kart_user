import api from "../axios";

// Store notifications (2026-11-06) -- kwikkart_backend public_app/controllers/orgNotificationsCtrl.js.
// Store side needs notifications.view / notifications.send in that store (the store admin always
// has both); the backend picks the recipients itself, from that store's customers only.

// Status codes on a notification (notifications_t.status) and a recipient (push_status).
export const STATUS = { SCHEDULED: 1, SENDING: 2, SENT: 3, CANCELLED: 4, FAILED: 5 };
export const PUSH = { PENDING: 0, SENT: 1, FAILED: 2, NO_DEVICE: 3 };

// ---- Store side ----
export const list = (orgId, params) => api.get(`/orgs/${orgId}/notifications`, { params });
export const get = (orgId, id, params) => api.get(`/orgs/${orgId}/notifications/${id}`, { params });
// -> { counts: { all, active }, active_days, people: [{ id, name, mobile_masked }] }
export const audience = (orgId, q) => api.get(`/orgs/${orgId}/notifications/audience`, { params: { q } });
// data: { title, body, image_url? (data URI or URL), audience: 'all'|'active'|'selected', user_ids?,
//         send_at? (epoch ms; omit = now), action?: { type: 'store'|'product'|'category', id? } }
export const create = (orgId, data) => api.post(`/orgs/${orgId}/notifications`, data);
export const update = (orgId, id, data) => api.put(`/orgs/${orgId}/notifications/${id}`, data);
export const cancel = (orgId, id) => api.post(`/orgs/${orgId}/notifications/${id}/cancel`);

// ---- User side (the caller's own notifications) ----
export const listMine = (params) => api.get("/my/notifications", { params });
export const unreadCount = (orgId) =>
  api.get("/my/notifications/unread-count", { params: orgId ? { org_id: orgId } : undefined });
export const getMine = (id) => api.get(`/my/notifications/${id}`);
export const markRead = (id) => api.post(`/my/notifications/${id}/read`);
export const markAllRead = (orgId) => api.post("/my/notifications/read-all", { org_id: orgId });
