// Resolves a shared exhibition or store link to the thing it points at (2027-01). Read-only: the
// backend (public_app/routes/inviteResolve.js) only looks the code up. Joining still goes through
// the existing membership flows, so nothing here joins anyone.
import api from "../api/axios";

// { exhibition, contests: [{ id, org_id, title, access_type, status, banner_image }] }, or null when
// the code is not a live exhibition (expired, unapproved, unknown).
export async function resolveExhibitionInvite(code) {
  try {
    const r = await api.get(`/invite-resolve/exhibition/${encodeURIComponent(code)}`);
    return r.data || null;
  } catch (e) {
    return null;
  }
}

// The one place an exhibition contest is opened from a link or a QR scan (2027-01), so links and the
// scanner share the same logic. Exhibition contests use the Discover contest screen, which carries the
// public / private / invite-only membership steps for them. `code` is the exhibition join code from the
// link: invite-only membership uses it, so the person is not asked for it again.
export function openExhibitionContest(navigation, contestId, code) {
  return navigation.navigate("DiscoverContestDetail", { id: contestId, autoJoin: true, code });
}

// Resolves an exhibition code and opens it: one contest -> its details, several -> the contest list,
// an unknown code -> the list with an "invalid link" message. Never Join Super Mart.
export async function openExhibitionInvite(navigation, code) {
  const r = await resolveExhibitionInvite(code);
  if (!r) return navigation.navigate("ExhibitionContestPicker", { invalid: true, contests: [] });
  const contests = r.contests || [];
  if (contests.length === 1) return openExhibitionContest(navigation, contests[0].id, code);
  return navigation.navigate("ExhibitionContestPicker", { exhibition: r.exhibition, contests, code });
}

// { org_id, org_name, org_logo, access_type, invite_code }, or null when the code is not a live
// Super Mart join code.
export async function resolveStoreInvite(code) {
  try {
    const r = await api.get(`/invite-resolve/store/${encodeURIComponent(code)}`);
    return r.data?.store || null;
  } catch (e) {
    return null;
  }
}
