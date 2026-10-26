import api from "../axios";

export const getPrasadam = (eventId, date) =>
  api.get(`/events/${eventId}/prasadam`, { params: date ? { date } : {} });
export const book = (eventId, payload) => api.post(`/events/${eventId}/prasadam/book`, payload);
export const getMyBookings = (eventId) =>
  api.get("/prasadam/my", { params: eventId ? { event_id: eventId } : {} });
export const receiptPath = (bookingId) => `/prasadam/${bookingId}/receipt`;

// Admin/manager side — needs the prasadam module granted (or an admin role).
export const getMenu = (eventId, from, to) =>
  api.get(`/events/${eventId}/prasadam/items`, { params: { from, to: to || from } });
// Sponsorship items are date-less (2026-09-16) — one flat menu, no date range to pass.
export const getSponsorshipMenu = (eventId) =>
  api.get(`/events/${eventId}/prasadam/items/sponsorship`);
export const createItem = (eventId, payload) =>
  api.post(`/events/${eventId}/prasadam/items`, payload);
export const updateItem = (eventId, itemId, payload) =>
  api.put(`/events/${eventId}/prasadam/items/${itemId}`, payload);
export const deleteItem = (eventId, itemId) =>
  api.delete(`/events/${eventId}/prasadam/items/${itemId}`);
export const getEventBookings = (eventId, date) =>
  api.get(`/events/${eventId}/prasadam/bookings`, { params: date ? { date } : {} });
