import { useEffect, useState } from "react";
import * as vendorsApi from "../../api/endpoints/vendors";
import * as ecommerceApi from "../../api/endpoints/ecommerce";

// Fashion Contest is for Clothing stores only. A store's type (vendors_t.store_type_id) belongs to a
// business vertical (store_types_t.vertical_id) -- the same chain the server's Add Product with AI
// gate uses (aiSellerCtrl AI_SELLER_VERTICAL_IDS, default 3 = Fashion & Clothing).
export const CLOTHING_VERTICAL_IDS = [3];

// Whether this store (org) is a Clothing store: its sellers share one store type, so the first one
// that has it is enough. `enabled` stays false while loading or if either lookup fails.
export function useClothingStore(orgId) {
  const [state, setState] = useState({ loading: true, enabled: false });
  useEffect(() => {
    let cancelled = false;
    if (!orgId) {
      setState({ loading: false, enabled: false });
      return undefined;
    }
    Promise.all([vendorsApi.list(orgId), ecommerceApi.listStoreTypes()])
      .then(([v, t]) => {
        if (cancelled) return;
        const vendors = v.data.vendors || [];
        const first = vendors.find((x) => (x.catalog_store_type_id ?? x.store_type_id) != null);
        const typeId = first ? first.catalog_store_type_id ?? first.store_type_id : null;
        const type = (t.data.store_types || []).find((x) => Number(x.id) === Number(typeId));
        setState({
          loading: false,
          enabled: !!type && CLOTHING_VERTICAL_IDS.includes(Number(type.vertical_id)),
        });
      })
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
