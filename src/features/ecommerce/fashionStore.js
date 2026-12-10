import { useEffect } from "react";
import { useSelector } from "react-redux";
import { store } from "../../store";
import { setFashionOrg } from "../../store/slices/authSlice";
import * as contestApi from "../../api/endpoints/fashionContestCustomer";

// Is this org a Fashion (Clothing) store the customer belongs to? The server decides: the
// Fashion Contest list answers `enabled` only for those (fashionContestCustomerCtrl.gate). Fashion
// stores get their own bottom tabs (Home / Orders / + / Fashion Contest) and header icons.
//
// The answer is kept per store in Redux (auth.fashionOrgs, persisted), and it is fetched while the
// splash is still up (primeFashionFlag, called from RootNavigator's landing), so the tab bar is
// right from its first frame -- the customer never sees "checking the store type".
// useIsFashionStore returns true / false once known, and undefined only while it has never been
// answered for this store (callers show nothing for that instant rather than the wrong tabs).
export async function primeFashionFlag(orgId, { force = false } = {}) {
  if (!orgId) return;
  const known = store.getState()?.auth?.fashionOrgs?.[orgId];
  if (known !== undefined && !force) return;
  try {
    const res = await contestApi.listContests(orgId);
    store.dispatch(setFashionOrg({ orgId, value: !!res.data?.enabled }));
  } catch (e) {
    // offline: leave it as it was
  }
}

export function useIsFashionStore(orgId) {
  const flag = useSelector((s) => (orgId ? s.auth.fashionOrgs?.[orgId] : false));
  useEffect(() => {
    // Keep the remembered answer fresh in the background (a store can change type).
    if (orgId) primeFashionFlag(orgId, { force: true });
  }, [orgId]);
  return orgId ? flag : false;
}
