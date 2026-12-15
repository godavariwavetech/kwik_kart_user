import api from "../axios";

// Exhibition Mode (2026-12-10) -- kwikkart_backend public_app/routes/exhibitions.js. Access to each
// exhibition/stall is decided by the server from this login's own memberships.

// Every exhibition this login is in, with roles ['admin' | 'seller' | 'member'] and its own stalls.
export const myExhibitions = () => api.get("/my/exhibitions");
export const createExhibition = (body) => api.post("/exhibitions", body);
export const resolveCode = (code) => api.get(`/exhibitions/resolve/${encodeURIComponent(code)}`);
export const joinExhibition = (code) => api.post("/exhibitions/join", { code });
export const getExhibition = (id) => api.get(`/exhibitions/${id}`);
export const listStalls = (id, params) => api.get(`/exhibitions/${id}/stalls`, { params });
export const getStall = (id, stallId) => api.get(`/exhibitions/${id}/stalls/${stallId}`);
// The store's own live products, minus those hidden for this exhibition. params: q, vendor_id,
// category_id, sort, page, limit.
export const stallProducts = (id, stallId, params) => api.get(`/exhibitions/${id}/stalls/${stallId}/products`, { params });
// A store admin asks to add an existing store as a stall: { org_id, vendor_id?, note? }.
export const requestStall = (id, body) => api.post(`/exhibitions/${id}/stalls`, body);
// A person with no store of their own: { shop_name, store_type_id, city?, note? } -- the server uses the
// logged-in number, creates the seller as pending and the stall as pending (Exhibition Admin approves).
export const requestOwnStall = (id, body) => api.post(`/exhibitions/${id}/stalls/own`, body);
