import api from "../axios";

export const searchOrgs = (params) => api.get("/orgs", { params });
export const getOrg = (id) => api.get(`/orgs/${id}`);
// Org admin's registered mobile — used by the vendor module's Support screen ("Call Admin").
export const adminContact = (id) => api.get(`/orgs/${id}/admin-contact`);
export const joinOrg = (id) => api.post(`/orgs/${id}/join`);
export const leaveOrg = (id) => api.post(`/orgs/${id}/leave`);
export const myOrgs = () => api.get("/my/orgs");
export const savedOrgs = () => api.get("/my/saved_orgs");
export const saveOrg = (id) => api.post(`/orgs/${id}/save`);
export const unsaveOrg = (id) => api.post(`/orgs/${id}/unsave`);
export const createOrg = (fields) => api.post("/orgs", fields);
export const updateOrg = (id, fields) => api.put(`/orgs/${id}`, fields);
export const orgTypes = () => api.get("/org_types");
