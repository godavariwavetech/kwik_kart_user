import api from "../axios";

// Fashion Contest (store admin) -- public_app/routes/fashionContestAdmin.js, on the normal app login.
// The server requires the caller to be the org admin of a Clothing store, so every call carries the
// org id. (The dashboard's /dashboard_api/fashion-contest routes need the platform dashboard's own
// login, which a store admin doesn't have; these routes call the same models.)
const B = "/my/fashion-contest-admin";

export const STATUSES = ["draft", "upcoming", "active", "voting_closed", "completed", "cancelled"];

export const listContests = (orgId) => api.get(`${B}/contests`, { params: { org_id: orgId } });

// Applies To (scope_type) picker for the Add/Edit Contest form -- same fashion-vertical-wide
// departments/categories kkdashboard's Add/Edit Contest modal uses, and products scoped to this
// store's own vendors (the server ignores any vendor_ids from the client here on purpose).
export const listDepartments = (orgId) => api.get(`${B}/departments`, { params: { org_id: orgId } });
export const listCategories = (orgId, departmentId) => api.get(`${B}/categories`, { params: { org_id: orgId, department_id: departmentId || undefined } });
export const listProducts = (orgId) => api.get(`${B}/products`, { params: { org_id: orgId } });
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

// Admin Mode: full contest dashboard (totals, every participant, ranking, winners) and the one-time
// winner declaration (top 3 by the current ranking). The server refuses a second declaration (409).
export const getDashboard = (orgId, id) => api.get(`${B}/contests/${id}/dashboard`, { params: { org_id: orgId } });
export const declareWinner = (orgId, id) => api.post(`${B}/contests/${id}/declare-winner`, { org_id: orgId });
