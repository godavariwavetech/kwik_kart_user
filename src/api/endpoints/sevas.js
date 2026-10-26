import api from "../axios";

// Sevas / poojas. The API says "seva" throughout; screen copy follows whichever word the
// design uses (see docs/specs/2026-07-27-sevas-poojas-design.md § Naming).

// Devotee side. eventId is optional — set only when browsing from inside a specific utsav
// (the hub's Pooja tile); SelectTempleScreen's "browse another temple" flow omits it and
// stays org-wide.
export const getDayList = (orgId, date, eventId) =>
  api.get(`/orgs/${orgId}/sevas`, {
    params: { ...(date ? { date } : {}), ...(eventId ? { event_id: eventId } : {}) },
  });
export const getSeva = (id) => api.get(`/sevas/${id}`);
export const getSlots = (id, from, to) => api.get(`/sevas/${id}/slots`, { params: { from, to } });
export const lockSeats = (slotId, seats) => api.post(`/seva-slots/${slotId}/lock`, { seats });
export const book = (slotId, payload) => api.post(`/seva-slots/${slotId}/book`, payload);
export const myBookings = () => api.get("/my/seva-bookings");
export const receiptPath = (bookingId) => `/seva-bookings/${bookingId}/receipt`;
export const joinWaitlist = (slotId, seats) => api.post(`/seva-slots/${slotId}/waitlist`, { seats });
export const leaveWaitlist = (slotId) => api.delete(`/seva-slots/${slotId}/waitlist`);

// Admin side — needs the pooja module granted (or an org admin role). Scoped to the utsav
// being managed (2026-09-10) — a pooja is created for, and only shown under, one utsav.
export const manageList = (eventId) => api.get(`/events/${eventId}/sevas/manage`);
export const create = (eventId, payload) => api.post(`/events/${eventId}/sevas`, payload);
export const update = (id, payload) => api.put(`/sevas/${id}`, payload);
export const remove = (id) => api.delete(`/sevas/${id}`);
export const checkin = (id, qrCode) => api.post(`/sevas/${id}/checkin`, { qr_code: qrCode });
