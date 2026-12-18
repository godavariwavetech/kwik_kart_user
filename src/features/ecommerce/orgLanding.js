import * as vendorPortalApi from "../../api/endpoints/vendorPortal";
import * as staffApi from "../../api/endpoints/staff";
import { setAccess } from "../../store/slices/accessSlice";
import { SHOW_SELLER_ADMIN_VIEW } from "./featureFlags";

// Which dashboard this login gets in ONE Super Mart (2026-11-06, multi-store roles). A role is
// per store (org_members_t.role_id), never per mobile number: the same login can be the admin of
// Store A and staff of Store B, so this is asked again for every store the user lands on --
// RootNavigator's boot and SwitchOrganization's "Switch" both come through here.
//
//   roleKey: org_members_t's role_key for this store, from GET /my/orgs (null when unknown)
//   -> 'admin'  org_admin                                  -> EcommerceAdmin (everything)
//      'staff'  staff role with at least one permission    -> EcommerceAdmin (only what's granted)
//      'vendor' approved seller of this store              -> VendorHome
//      null     plain member                               -> Ecommerce (storefront)
//
// Staff permissions are always re-read from the server (GET /orgs/:id/my-access) and written to
// the access slice, so a switch never shows another store's -- or a stale -- permission set.
// Cosmetic only: the backend checks every call itself.
export async function resolveOrgLanding(orgId, roleKey, dispatch) {
  if (!orgId) return null;
  // Customer-only build: no admin/staff/seller landing, everyone opens the storefront (a shared
  // Try & Buy guest keeps their Try & Buy view). See featureFlags.js.
  if (!SHOW_SELLER_ADMIN_VIEW) return roleKey === "try_buy_guest" ? "trybuy" : null;

  let access = null;
  try {
    const res = await staffApi.myAccess(orgId);
    access = res.data;
    dispatch(setAccess({ orgId, access }));
  } catch (e) {
    // Offline: fall through on roleKey alone; the guarded screens re-fetch on mount.
  }

  if (roleKey === "org_admin" || access?.is_admin) return "admin";
  // Shared Try & Buy guest (2026-11-17): Try & Buy only in this store.
  if (roleKey === "try_buy_guest") return "trybuy";
  const perms = access?.permissions || {};
  if (access?.is_staff && !access?.suspended && Object.keys(perms).length) return "staff";

  try {
    const vRes = await vendorPortalApi.myVendor(orgId);
    const v = vRes.data.vendor;
    if (v?.approval_status === 2 && v.org_id === orgId) return "vendor";
  } catch (e) {
    // No seller identity in this store -- plain member.
  }
  return null;
}

// The screen a role lands on, plus its params. Same mapping as RootNavigator's homeRoute.
export function landingFor(role, orgId) {
  if (role === "admin" || role === "staff") return { name: "EcommerceAdmin", params: { orgId } };
  if (role === "vendor") return { name: "VendorHome", params: { orgId } };
  if (role === "trybuy") return { name: "SharedTryBuyStore", params: { orgId } };
  // Explicit nulls so the storefront reads the freshly switched activeOrgId, not stale params.
  return { name: "Ecommerce", params: { orgId: null, orgName: null } };
}
