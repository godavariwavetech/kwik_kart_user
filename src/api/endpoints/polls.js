import api from "../axios";

export const getPolls = (eventId) => api.get(`/events/${eventId}/polls`);
// The full set of options the caller wants to hold, not a delta — a retry is idempotent.
export const vote = (pollId, optionIds) => api.post(`/polls/${pollId}/vote`, { option_ids: optionIds });

export const getManaged = (eventId) => api.get(`/events/${eventId}/polls/manage`);
// ⚠️ ALSO CALLED FROM THE AUCTION BID CHAT (2026-08-13), where three things about it do not fit
// and none of them is a missing route — this one is shipped (`pollsCtrl.create`):
//   1. It is ADMIN-GATED. `create` runs `perm.can(user, org, event, 'poll', 'create')`, so an
//      auction GROUP LEADER — a devotee — 403s, and the Create Poll board hands them the button.
//   2. `polls_t` has no auction (or auction-group) column, so a poll made in a bid chat lands in
//      the event-wide Polls list instead.
//   3. The `pinned` field below is NOT a column; "Pin Poll in chat" has nothing to write to.
// All three are DB_CHANGELOG + dashboard-dev. See `features/auctions/components/auctionChatPanel.jsx`.
export const createPoll = (eventId, fields) => api.post(`/events/${eventId}/polls`, fields);
export const updatePoll = (id, fields) => api.put(`/polls/${id}`, fields);
export const deletePoll = (id) => api.delete(`/polls/${id}`);
