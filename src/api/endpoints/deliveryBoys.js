import api from "../axios";

// Delivery boy management (2026-10-31) -- kwikkart_backend public_app/controllers/deliveryBoysCtrl.js.
// The Super Mart admin, and staff whose role the admin allowed (Staff & Access screen), add and
// manage the store's delivery boys. The backend checks that on every call; the app only uses
// `access` to decide whether to show the entry.

export const access = (orgId) => api.get(`/orgs/${orgId}/delivery_boys/access`);

// status: 1 invited, 3 active, 5 suspended (omit for all).
export const list = (orgId, status) =>
  api.get(`/orgs/${orgId}/delivery_boys`, { params: status ? { status } : undefined });

export const show = (orgId, id) => api.get(`/orgs/${orgId}/delivery_boys/${id}`);

// An ID proof photo (base64 data URI) -> private S3 (2026-11-20), returns { file_ref } for
// `documents`. Same upload the Delivery app's own sign-up uses (deliveryCtrl.uploadDocument).
export const uploadDocument = (image) => api.post("/delivery/documents", { image });

// data: { name, mobile, email?, photo? (data URI), complete_registration, city, dob (YYYY-MM-DD),
// vehicle_type, vehicle_number, documents: { drivingLicence, aadhaar, vehicleRc?, pan? } (file_refs) }
// complete_registration true -> active right away; false -> invited, the boy registers in the
// Delivery app with the same number and is then active without approval.
export const create = (orgId, data) => api.post(`/orgs/${orgId}/delivery_boys`, data);

// patch: { name?, email?, suspended?, complete_registration?, city?, vehicle_type?, vehicle_number? }
export const update = (orgId, id, patch) => api.put(`/orgs/${orgId}/delivery_boys/${id}`, patch);

// Release from this store (2026-11-06): off the store's rosters, un-picked-up orders back to their
// sellers, number free for another store. 409 ACTIVE_DELIVERY while carrying one of this store's
// orders. -> { released_orders }
export const release = (orgId, id) => api.post(`/orgs/${orgId}/delivery_boys/${id}/release`);

// Which of the store's roles may manage delivery boys (store admin only).
export const permissions = (orgId) => api.get(`/orgs/${orgId}/delivery_boys/permissions`);
export const setPermission = (orgId, roleId, canManage) =>
  api.put(`/orgs/${orgId}/delivery_boys/permissions`, { role_id: roleId, can_manage: canManage });
