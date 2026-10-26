import api from "../axios";

export const getSummary = (eventId) => api.get(`/events/${eventId}/donations/summary`);

// The catalogue an admin picks from when creating a campaign. NOT getSummary — that returns
// only categories that already have a campaign on this event (2026-07-25).
// `excludeCategoryId`: Edit Sponsorship's own current category, so it doesn't show as
// "already running" and block re-picking itself (2026-09-05).
export const getCategoryCatalogue = (eventId, excludeCategoryId) =>
  api.get(`/events/${eventId}/donations/categories`, {
    params: excludeCategoryId ? { exclude_category_id: excludeCategoryId } : {},
  });
export const getFeed = (eventId, params) => api.get(`/events/${eventId}/donations`, { params });
export const donate = (eventId, payload) => api.post(`/events/${eventId}/donate`, payload);
export const createCampaign = (eventId, payload) =>
  api.post(`/events/${eventId}/donations/campaigns`, payload);
// campaignId, not categoryId: a campaign can move category now, so its own row id is the
// stable address (2026-09-05).
export const updateCampaign = (eventId, campaignId, payload) =>
  api.put(`/events/${eventId}/donations/campaigns/${campaignId}`, payload);
export const deleteCampaign = (eventId, campaignId) =>
  api.delete(`/events/${eventId}/donations/campaigns/${campaignId}`);
export const getMyDonations = (eventId) =>
  api.get("/donations/my", { params: eventId ? { event_id: eventId } : {} });
export const receiptPath = (donationId) => `/donations/${donationId}/receipt`;
