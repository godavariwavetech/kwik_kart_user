import api from "../axios";

// Discovery Home + join requests (2026-12-29) -- see kwikkart_backend public_app/routes/discover.js.
// Every item comes back with `access_type` ('public' | 'private' | 'invite_only') and `action`, the one
// thing the visitor can do right now: 'open' | 'join' | 'request' | 'pending' | 'rejected' | 'code'.

// Everything the home draws: featured, exhibition rails by access type, contests, recommended,
// trending, stores by access type, and the request counts.
export const home = () => api.get("/discover/home");

// params: { q, access, city, when: 'week'|'month'|'3months', sort: 'soon'|'new', page, limit }
export const exhibitions = (params) => api.get("/discover/exhibitions", { params });
export const exhibition = (id) => api.get(`/discover/exhibitions/${id}`);
export const joinExhibition = (id) => api.post(`/discover/exhibitions/${id}/join`);
export const requestExhibition = (id) => api.post(`/discover/exhibitions/${id}/request`);
export const cancelExhibitionRequest = (id) => api.delete(`/discover/exhibitions/${id}/request`);

// params: { q, access, sort: 'soon'|'trending', page, limit }
export const contests = (params) => api.get("/discover/contests", { params });
export const contest = (id) => api.get(`/discover/contests/${id}`);
export const requestContest = (id) => api.post(`/discover/contests/${id}/request`);
export const cancelContestRequest = (id) => api.delete(`/discover/contests/${id}/request`);

// Stores (Super Mart orgs) with the caller's membership. Joining / requesting a store reuses
// orgs.joinOrg (POST /orgs/:id/join); an invite-only store needs its code (the MartHome join screen).
export const orgs = (params) => api.get("/discover/orgs", { params });

// status: 'pending' | 'approved' | 'rejected' | omitted = all -> { requests, counts }
export const myRequests = (status) => api.get("/my/requests", { params: status ? { status } : undefined });
