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
  draft: { label: "Draft", color: "#7D6F70", bg: "#F4EDE4" },
  upcoming: { label: "Upcoming", color: "#2B1A1F", bg: "#F6EBD6" },
  active: { label: "Ongoing", color: "#4E7D5B", bg: "#EAF1EA" },
  voting_closed: { label: "Voting closed", color: "#C2A266", bg: "#F6EBD6" },
  completed: { label: "Completed", color: "#641E32", bg: "#F3E6EA" },
  cancelled: { label: "Cancelled", color: "#B3402F", bg: "#F8E9E6" },
};

// Super Admin review of a contest (fashion_contests_t.approval_status). Only "approved" contests reach
// customers; an edit by the store admin sends the contest back to "pending".
export const APPROVAL_STATUS = {
  pending: { label: "Pending Review", color: "#C2A266", bg: "#F6EBD6" },
  approved: { label: "Approved", color: "#4E7D5B", bg: "#EAF1EA" },
  rejected: { label: "Rejected", color: "#B3402F", bg: "#F8E9E6" },
};

export const ENTRY_STATUS = {
  // Try & Buy entry saved before the product arrived -- no photo yet, not in front of the store
  // for moderation (fashionContestEntriesCtrl.submit/addPhoto).
  awaiting_photo: { label: "Awaiting your photo", color: "#641E32", bg: "#F3E6EA" },
  pending: { label: "Pending", color: "#C2A266", bg: "#F6EBD6" },
  approved: { label: "Approved", color: "#4E7D5B", bg: "#EAF1EA" },
  rejected: { label: "Rejected", color: "#B3402F", bg: "#F8E9E6" },
};
