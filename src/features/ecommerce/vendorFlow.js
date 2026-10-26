import * as vendorsApi from "../../api/endpoints/vendors";
import * as vendorPortalApi from "../../api/endpoints/vendorPortal";

// Shared by every entry point into the vendor module (StoreUserTabNavigator's "+" button,
// EventHubScreen's "Vendor Dashboard" switcher row, admin Home's shop-card tap): a returning
// applicant goes straight to their registration status (pending / rejected), an approved vendor
// goes straight to their vendor home -- no intro/"Start Selling" detour, ever (client,
// 2026-09-23; the one-time welcome gate this used to have never actually worked in practice
// since the endpoint that recorded it was itself unrouted until today) -- and only a
// never-registered member lands on the Become a Vendor intro.
//
// orgId optional. Omitted (EventHubScreen's account-menu row, reached from the Temple/Utsav
// side which has no Super Mart "current org" of its own): cross-org, whichever org this login
// is a vendor of. Passed (StoreUserTabNavigator's "+", admin Home's shop card -- both opened
// while browsing/managing one specific org): scoped to that org only, so an org_admin of org A
// who is ALSO a vendor of org B doesn't get bounced into org B's Vendor Dashboard while working
// in org A (2026-09-30) -- "not a vendor of THIS org" now lands on Become a Vendor pre-scoped to
// it, not silently on some other org's dashboard.
export async function openVendorDashboard(navigation, orgId) {
  // Checked first, by vendors_t.user_id -- the same identity every other vendor-module screen
  // (VendorHome, VendorOrders, VendorProducts...) resolves against. A vendor an org admin
  // registered on someone else's behalf has created_by = the ADMIN, not this login, but
  // user_id is auto-linked by mobile number at creation (vendorsModel.linkUserByMobile) --
  // so the created_by-based lookup below would miss them entirely even though they're the
  // actual vendor logging in with their own registered number.
  try {
    const res = await vendorPortalApi.myVendor(orgId);
    const v = res.data.vendor;
    if (v.approval_status === 2) {
      // v.org_id, not the (possibly undefined) orgId argument -- always the authoritative org
      // of the vendor record just resolved, so VendorHomeScreen re-resolves the same one
      // instead of picking an arbitrary row if this login has more than one (2026-09-30).
      navigation.navigate("VendorHome", { orgId: v.org_id });
    } else {
      navigation.navigate("VendorApprovalStatus", { vendorId: v.id, orgId: v.org_id });
    }
    return;
  } catch {
    // no user_id-linked vendor (in this org, when scoped) -- fall through to the created_by
    // lookup below
  }
  try {
    const res = await vendorsApi.mine();
    const latest = orgId ? res.data.vendors.find((x) => x.org_id === orgId) : res.data.vendors[0];
    if (latest?.approval_status === 2) {
      // Best-effort record of the first open, kept for data hygiene only -- doesn't gate
      // navigation, so a failure here (or one never firing) can't strand a vendor on the
      // intro page the way the old welcomed_at check did.
      if (!latest.welcomed_at) vendorsApi.markWelcomed(latest.id).catch(() => {});
      navigation.navigate("VendorHome", { orgId: latest.org_id });
      return;
    }
    // Pending / rejected: straight to the status screen, not the "Become a Seller" marketing
    // page -- they've already applied, re-showing the pitch reads as "register again".
    if (latest) {
      navigation.navigate("VendorApprovalStatus", { vendorId: latest.id, orgId: latest.org_id });
      return;
    }
  } catch {
    // fall through to the intro
  }
  navigation.navigate("BecomeAVendor", orgId ? { orgId } : undefined);
}
