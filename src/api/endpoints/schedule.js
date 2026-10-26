import api from "../axios";

// One list for both sides — event_schedule_t has no status column, so there is no separate
// admin read. The response carries `can_manage`, which is what decides whether the edit
// actions are offered.
export const getSchedule = (eventId, date) =>
  api.get(`/events/${eventId}/schedule`, { params: date ? { date } : {} });

export const createItem = (eventId, payload) => api.post(`/events/${eventId}/schedule`, payload);
export const updateItem = (id, payload) => api.put(`/schedule/${id}`, payload);
export const deleteItem = (id) => api.delete(`/schedule/${id}`);
