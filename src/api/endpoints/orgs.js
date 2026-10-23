import api from "../axios";

export const getOrg = (id) => api.get(`/orgs/${id}`);
export const myOrgs = () => api.get("/my/orgs");
