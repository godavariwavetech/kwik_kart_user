import { useEffect, useState } from "react";
import * as contestAdminApi from "../../api/endpoints/fashionContest";

// Is Fashion Contest switched on for this store (org)? Super Admin decides per store type under
// Feature Access ("Fashion Contest" column), and the server enforces it on every contest route
// (fashionContestCustomerCtrl.isClothingOrg) -- so the app just asks: the admin contests list answers
// for an enabled store and is refused (403) otherwise. `enabled` stays false while loading or on any error.
export function useClothingStore(orgId) {
  const [state, setState] = useState({ loading: true, enabled: false });
  useEffect(() => {
    let cancelled = false;
    if (!orgId) {
      setState({ loading: false, enabled: false });
      return undefined;
    }
    contestAdminApi
      .listContests(orgId)
      .then(() => !cancelled && setState({ loading: false, enabled: true }))
      .catch(() => !cancelled && setState({ loading: false, enabled: false }));
    return () => {
      cancelled = true;
    };
  }, [orgId]);
  return state;
}

export const CONTEST_STATUS = {
  draft: { label: "Draft", color: "#6B6B6B", bg: "#F0F0F0" },
  upcoming: { label: "Upcoming", color: "#2F6FDB", bg: "#EAF1FC" },
  active: { label: "Ongoing", color: "#2E7D32", bg: "#EAF8EE" },
  voting_closed: { label: "Voting closed", color: "#D9730D", bg: "#FFF3E0" },
  completed: { label: "Completed", color: "#6A3FB5", bg: "#F1EAFB" },
  cancelled: { label: "Cancelled", color: "#C62828", bg: "#FDECEC" },
};

// Super Admin review of a contest (fashion_contests_t.approval_status). Only "approved" contests reach
// customers; an edit by the store admin sends the contest back to "pending".
export const APPROVAL_STATUS = {
  pending: { label: "Pending Review", color: "#D9730D", bg: "#FFF3E0" },
  approved: { label: "Approved", color: "#2E7D32", bg: "#EAF8EE" },
  rejected: { label: "Rejected", color: "#C62828", bg: "#FDECEC" },
};

export const ENTRY_STATUS = {
  // Try & Buy entry saved before the product arrived -- no photo yet, not in front of the store
  // for moderation (fashionContestEntriesCtrl.submit/addPhoto).
  awaiting_photo: { label: "Awaiting your photo", color: "#6A3FB5", bg: "#F1EAFB" },
  pending: { label: "Pending", color: "#D9730D", bg: "#FFF3E0" },
  approved: { label: "Approved", color: "#2E7D32", bg: "#EAF8EE" },
  rejected: { label: "Rejected", color: "#C62828", bg: "#FDECEC" },
};
