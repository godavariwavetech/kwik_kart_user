import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { fetchAccess } from "../store/slices/accessSlice";

// Store staff permissions for one Super Mart (2026-11-02). Defaults to the active store.
//   const { loaded, isAdmin, isStaff, roleName, can, canView, any } = useStoreAccess(orgId);
//   can('products', 'add')  -> the store admin always true
//   canView('orders')       -> can('orders', 'view')
//   any                     -> admin, or staff holding at least one permission
// Cosmetic only: the backend checks every call itself.
export function accessHelpers(access) {
  const isAdmin = !!access?.is_admin;
  const perms = access?.permissions || {};
  const can = (moduleKey, action) => isAdmin || !!perms[moduleKey]?.includes(action);
  return {
    isAdmin,
    isStaff: !!access?.is_staff,
    suspended: !!access?.suspended,
    roleName: access?.role?.name || null,
    can,
    canView: (moduleKey) => can(moduleKey, "view"),
    any: isAdmin || Object.keys(perms).length > 0,
  };
}

export default function useStoreAccess(orgIdArg, { fetchIfMissing = true } = {}) {
  const dispatch = useDispatch();
  const activeOrgId = useSelector((s) => s.auth.activeOrgId);
  const orgId = orgIdArg || activeOrgId;
  const access = useSelector((s) => (orgId ? s.access.byOrg[orgId] : undefined));
  const loaded = access !== undefined;

  useEffect(() => {
    if (fetchIfMissing && orgId && !loaded) dispatch(fetchAccess(orgId));
  }, [fetchIfMissing, orgId, loaded, dispatch]);

  return {
    orgId,
    loaded,
    refresh: () => orgId && dispatch(fetchAccess(orgId)),
    ...accessHelpers(access),
  };
}
