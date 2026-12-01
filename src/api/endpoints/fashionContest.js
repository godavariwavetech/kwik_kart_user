import api from "../axios";

// Fashion Contest (store admin) -- public_app/routes/fashionContestAdmin.js, on the normal app login.
// The server requires the caller to be the org admin of a Clothing store, so every call carries the
// org id. (The dashboard's /dashboard_api/fashion-contest routes need the platform dashboard's own
// login, which a store admin doesn't have; these routes call the same models.)
const B = "/my/fashion-contest-admin";

export const STATUSES = ["draft", "upcoming", "active", "voting_closed", "completed", "cancelled"];

export const listContests = (orgId) => api.get(`${B}/contests`, { params: { org_id: orgId } });
export const getContest = (orgId, id) => api.get(`${B}/contests/${id}`, { params: { org_id: orgId } });
export const addContest = (orgId, data) => api.post(`${B}/contests`, { ...data, org_id: orgId });
export const updateContest = (orgId, data) => api.post(`${B}/contests/update`, { ...data, org_id: orgId });
export const updateContestStatus = (orgId, id, status) => api.post(`${B}/contests/status`, { org_id: orgId, id, status });

export const addPrize = (orgId, data) => api.post(`${B}/prizes`, { ...data, org_id: orgId });
export const updatePrize = (orgId, data) => api.post(`${B}/prizes/update`, { ...data, org_id: orgId });
export const deletePrize = (orgId, id) => api.post(`${B}/prizes/delete`, { org_id: orgId, id });

export const listEntries = (orgId, params) => api.get(`${B}/entries`, { params: { ...params, org_id: orgId } });
export const moderateEntry = (orgId, id, status) => api.post(`${B}/entries/moderate`, { org_id: orgId, id, status });

export const storeSummary = (orgId, contestId) => api.get(`${B}/store-summary`, { params: { org_id: orgId, contest_id: contestId } });
