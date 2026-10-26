import api from "../axios";

export const orgEvents = (orgId, params) => api.get(`/orgs/${orgId}/events`, { params });
export const getEvent = (id) => api.get(`/events/${id}`);
export const myEvents = () => api.get("/my/events");
export const setRsvp = (id, payload) => api.put(`/events/${id}/rsvp`, payload);
export const bookTickets = (id, qty) => api.post(`/events/${id}/tickets/book`, { qty });
export const myTickets = () => api.get("/my/tickets");
export const joinByCode = (code) => api.post("/events/join", { code });
export const eventHome = (id) => api.get(`/events/${id}/home`);
export const occasions = () => api.get("/occasions");
export const createEvent = (orgId, fields) => api.post(`/orgs/${orgId}/events`, fields);
export const editEvent = (id, fields) => api.put(`/events/${id}`, fields);
export const createSubEvent = (eventId, fields) => api.post(`/events/${eventId}/sub_events`, fields);
export const editSubEvent = (id, fields) => api.put(`/sub_events/${id}`, fields);
export const deleteSubEvent = (id) => api.delete(`/sub_events/${id}`);
