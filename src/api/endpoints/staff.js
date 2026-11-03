import api from "../axios";

// Super Mart staff roles & permissions (2026-11-02) -- kwikkart_backend
// public_app/controllers/staffCtrl.js. Everything but myAccess/customerInvite is store-admin only;
// the backend enforces every permission, the app only uses them to decide what to show.

// -> { is_admin, is_staff, role: { id, name, is_active } | null, suspended, permissions: { module: [actions] } }
export const myAccess = (orgId) => api.get(`/orgs/${orgId}/my-access`);

// The store's customer join code (mints it on first use). Store admin, or staff with
// Customer Invite > Share.
export const customerInvite = (orgId) => api.get(`/orgs/${orgId}/customer-invite`);

// -> { modules: [{ module_key, label, actions: [{ key, label }] }] }
export const permissionCatalogue = (orgId) => api.get(`/orgs/${orgId}/staff-permissions`);

// -> { roles: [{ id, role_name, description, is_active, is_builtin, staff_count, permissions: ['products.view', ...] }] }
export const listRoles = (orgId) => api.get(`/orgs/${orgId}/staff-roles`);
// data: { name, description, permissions: ['products.view', ...] }
export const createRole = (orgId, data) => api.post(`/orgs/${orgId}/staff-roles`, data);
export const updateRole = (orgId, roleId, data) => api.put(`/orgs/${orgId}/staff-roles/${roleId}`, data);
export const setRoleActive = (orgId, roleId, isActive) =>
  api.put(`/orgs/${orgId}/staff-roles/${roleId}/status`, { is_active: isActive });
// 409 { code: 'ROLE_IN_USE', staff: [...] } while staff hold it and no reassignToRoleId is given.
export const deleteRole = (orgId, roleId, reassignToRoleId) =>
  api.delete(`/orgs/${orgId}/staff-roles/${roleId}`, {
    data: reassignToRoleId ? { reassign_to_role_id: reassignToRoleId } : {},
  });

// Each role's own join code: whoever joins with it gets exactly that role (pending the admin's
// approval unless the role auto-approves). get = mint on first use; reset = old code stops working.
export const roleCode = (orgId, roleId) => api.post(`/orgs/${orgId}/staff-roles/${roleId}/code`);
export const resetRoleCode = (orgId, roleId) => api.post(`/orgs/${orgId}/staff-roles/${roleId}/code/reset`);

// -> { staff: [{ id, user_id, name, mobile, email, role_id, role_name, role_active, active, permissions }] }
export const listStaff = (orgId, roleId) =>
  api.get(`/orgs/${orgId}/staff`, { params: roleId ? { role_id: roleId } : undefined });
// data: { name, mobile, email?, role_id }
export const addStaff = (orgId, data) => api.post(`/orgs/${orgId}/staff`, data);
export const changeRole = (orgId, memberId, roleId) =>
  api.put(`/orgs/${orgId}/staff/${memberId}`, { role_id: roleId });
export const setStaffActive = (orgId, memberId, active) =>
  api.put(`/orgs/${orgId}/staff/${memberId}/status`, { active });
export const removeStaff = (orgId, memberId) => api.delete(`/orgs/${orgId}/staff/${memberId}`);
