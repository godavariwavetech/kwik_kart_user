import api from "../axios";

// One list for both sides — teams carry no hidden state, so there is no /manage variant.
export const getTeams = (eventId) => api.get(`/events/${eventId}/teams`);
export const candidates = (eventId, q) =>
  api.get(`/events/${eventId}/teams/candidates`, { params: q ? { q } : undefined });

export const createTeam = (eventId, fields) => api.post(`/events/${eventId}/teams`, fields);
export const updateTeam = (id, fields) => api.put(`/teams/${id}`, fields);
export const deleteTeam = (id) => api.delete(`/teams/${id}`);
// Upsert: also how someone is promoted to lead or re-added after removal.
export const addMember = (teamId, userId, isLead) =>
  api.post(`/teams/${teamId}/members`, { user_id: userId, is_lead: !!isLead });
export const removeMember = (teamId, userId) => api.delete(`/teams/${teamId}/members/${userId}`);
