import api from "../axios";

// Backend: utsav_backend/public_app/routes/roles.js
// Design: utsav_backend/docs/specs/2026-07-23-roles-permissions-design.md

export const listRoles = (orgId) => api.get(`/orgs/${orgId}/roles`);
export const createRole = (orgId, roleName) => api.post(`/orgs/${orgId}/roles`, { role_name: roleName });
export const setPermission = (orgId, roleId, moduleKey, manage) =>
  api.put(`/orgs/${orgId}/roles/${roleId}/permission`, { module_key: moduleKey, manage });
export const generateInvite = (orgId, roleId) => api.post(`/orgs/${orgId}/roles/${roleId}/invite`);

// The member directory (Org-Admin only — it carries mobile numbers). Paged 30 at a time,
// `q` matches name or mobile.
export const members = (orgId, params) => api.get(`/orgs/${orgId}/members`, { params });

// Promote/demote an approved member (Org-Admin only). Invite codes still bring people in;
// this is how a role is corrected afterwards without ejecting them from the org.
export const setMemberRole = (orgId, memberId, roleId) =>
  api.put(`/orgs/${orgId}/members/${memberId}/role`, { role_id: roleId });

export const approvals = (orgId) => api.get(`/orgs/${orgId}/approvals`);
// roleId (optional, 2026-11-02): approve a staff request into one of the store's staff roles.
export const decide = (orgId, memberId, action, roleId) =>
  api.post(`/orgs/${orgId}/approvals/${memberId}`, roleId ? { action, role_id: roleId } : { action });

// Redeem a role invite code (any authenticated user).
// orgId (optional): only accept a code of this org.
export const redeem = (code, orgId) => api.post("/roles/redeem", orgId ? { code, org_id: orgId } : { code });

// Request a join/staff role for yourself against an org (onboarding preferences).
export const requestRole = (orgId, roleKey) =>
  api.post(`/orgs/${orgId}/request-role`, { role_key: roleKey });
