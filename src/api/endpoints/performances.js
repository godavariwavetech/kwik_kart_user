import api from "../axios";

export const getPerformances = (eventId, date) =>
  api.get(`/events/${eventId}/performances`, { params: date ? { date } : {} });
export const getPerformance = (id) => api.get(`/performances/${id}`);
export const join = (id) => api.post(`/performances/${id}/join`);

// Admin (2026-07-29). `getManaged` returns every status, unlike the devotee list which only
// ever sees approved (2) programmes.
export const getManaged = (eventId, date) =>
  api.get(`/events/${eventId}/performances/manage`, { params: date ? { date } : {} });
export const createProgram = (eventId, payload) =>
  api.post(`/events/${eventId}/performances`, payload);
export const updateProgram = (id, payload) => api.put(`/performances/${id}`, payload);
export const setStatus = (id, status) => api.put(`/performances/${id}/status`, { status });
export const deleteProgram = (id) => api.delete(`/performances/${id}`);
export const getParticipants = (id) => api.get(`/performances/${id}/participants`);
