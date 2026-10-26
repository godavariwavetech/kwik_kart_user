import api from "../axios";

// Devotee
export const getAuctions = (eventId) => api.get(`/events/${eventId}/auctions`);
export const getAuction = (id) => api.get(`/auctions/${id}`);
// participant_type 1 individual, 2 group. A group also sends group_name + members[].
export const register = (id, payload) => api.post(`/auctions/${id}/register`, payload);
export const placeBid = (id, amount) => api.post(`/auctions/${id}/bids`, { amount });
export const getBids = (id, limit) => api.get(`/auctions/${id}/bids`, { params: { limit } });
export const getSettlement = (id) => api.get(`/auctions/${id}/settlement`);
// ⛔ NOT BUILT ON THE BACKEND (2026-08-10). `auction_groups_t` carries no code column and
// `routes/auctions.js` has no join route — this path is a PROPOSAL from the Enter Group Code board
// (2674:10711) and is currently served by the mock adapter only. Needs DB_CHANGELOG + the
// dashboard developer before it becomes a contract.
export const joinGroup = (id, code) => api.post(`/auctions/${id}/groups/join`, { code });
// ⛔ ALSO NOT BUILT (2026-08-10). `auction_participants_t` has no budget-limit column. Same status
// as `joinGroup` above: a proposal from the Budget Limit board (2673:10493), mock-served only.
export const setBudgetLimit = (id, amount) => api.put(`/auctions/${id}/budget_limit`, { amount });
// ⛔ NOT BUILT (2026-08-11), and it is a different verb from `placeBid` above, not a rename. The
// tile-1 board draws the primary button as "Place Next Bid" for a group leader and **Contribute**
// for a member (2659:25100 against 2674:11249): the leader moves the group's bid, a member adds
// money toward it. Nothing models a per-member contribution — `auction_settlement_splits_t` is
// the post-win split, not a running pot — so this is a PROPOSAL, mock-served, same status as
// joinGroup / setBudgetLimit.
export const contribute = (id, amount) => api.post(`/auctions/${id}/contributions`, { amount });
// ⛔ TWO PAYLOAD EXTENSIONS the same panel needs, also proposals (2026-08-11). Both hang off
// `my_participation` on GET /auctions/:id rather than being new routes, because the panel reads
// them on the same fetch it already makes:
//   • `my_participation.contribution` — "Your Current Contribution" (2659:29093). No column.
//   • `my_participation.budget_limit` — "Maximun Safe Limit" (2659:29097), the number
//     `setBudgetLimit` writes. It is currently write-only: nothing reads it back.
// Until they land the panel reads 0 for both, which draws the board's own pre-start state.
// ⛔ TWO MORE PROPOSALS, from the tile-3 "Bid History" panel (2026-08-12). Both are mock-served:
//   • `getRounds` — `auction_bids_t` has NO ROUND COLUMN, so the "Round Wise" sub-tab and its
//     expanded per-member breakdown cannot be served at all. This is the panel's one hard gap.
//   • `getContributions` — "Bid Amount" lists each member's paid total against the group's pot,
//     is the same unmodelled per-member pot `contribute` above names. `auction_settlement_splits_t`
//     is the post-win split, not a running total.
// Same status as joinGroup / setBudgetLimit: DB_CHANGELOG + the dashboard developer, no SQL yet.
export const getRounds = (id) => api.get(`/auctions/${id}/rounds`);
export const getContributions = (id) => api.get(`/auctions/${id}/contributions`);
// ✅ LIVE since 2026-08-13 — tile 4's invitations, built on `auction_group_members_t` with no new
// columns. The user settled the semantics the boards imply: status 1 = pending the LEADER's
// approval, 2 = accepted, 3 = rejected. (The schema COMMENT still reads '1 invited, 2 accepted,
// 3 declined' — the invitee's own answer — and correcting it is a DB_CHANGELOG + dashboard-dev
// item, not this slice's.)
//
// These are keyed by GROUP and USER, not by an invite id: the row's own id is not what the
// leader is acting on, the person is. `groupId` comes off `my_participation.group_id`.
export const getGroupMembers = (id, groupId) =>
  api.get(`/auctions/${id}/groups/${groupId}/members`);
// status: 2 accepted, 3 rejected. There is no un-decide on any board, and the server refuses a
// row that is not still pending. Accepting is refused if it would take the group past 100%.
export const setGroupMemberStatus = (id, groupId, userId, status) =>
  api.put(`/auctions/${id}/groups/${groupId}/members/${userId}`, { status });
// ⛔ THE TILE-2 CHAT (2026-08-13), and this one is a DIFFERENT KIND of gap from the others above
// — the schema has already decided the transport, and it is not this API.
//   • `chat_groups_t` EXISTS, but it stores no messages: `firebase_thread_id varchar(100)
//     COMMENT 'messages stored in Firebase'`. So a real bid chat is a Firebase thread the app
//     subscribes to, not a REST list, and the app has Firebase MESSAGING (push) only — no
//     Firestore/RTDB client. Wiring one is a dependency call, not a slice.
//   • That table also has no auction scope: `group_type` is '1 org, 2 event, 3 team' with FKs to
//     organizations/events/teams. An `auction_groups_t` thread has no row shape and no 4th type.
// So `getChat` is a PROPOSAL in the shape the PANEL needs, mock-served, and deliberately returns
// the pinned poll on the same fetch (the `my_participation` pattern) rather than as a 2nd route.
export const getChat = (id) => api.get(`/auctions/${id}/chat`);
export const sendMessage = (id, text) => api.post(`/auctions/${id}/chat`, { text });
// One emoji per user per message; posting the same one again clears it. No board shows a picker,
// so the set is the two the boards draw.
export const reactToMessage = (id, messageId, emoji) =>
  api.post(`/auctions/${id}/chat/${messageId}/reactions`, { emoji });
// ⚠️ VOTING IS NOT PROPOSED — `POST /polls/:id/vote` is a SHIPPED route and the pinned poll uses
// it through `endpoints/polls.js`. What is missing is only the poll's SCOPE and its pin:
// `polls_t` hangs off org_id/event_id with no auction (or auction-group) column, and there is no
// `pinned` flag for the board's "Pin Poll in chat". Both are DB_CHANGELOG + dashboard-dev.
// ✅ LIVE since the go-live audit (2026-08-13). The old note here said nothing modelled a past
// winner per YEAR — that was wrong: `auction_previous_winners_t` exists and carries year +
// group_name + group_leader + winning_amount + image_url, the model already read it per auction,
// and only the event-scoped route was missing. Built with zero schema change; `winning_amount`
// comes back aliased `amount`, which is what `winnerRows()` reads.
export const getPreviousWinners = (eventId) => api.get(`/events/${eventId}/auctions/winners`);
// The online leg only. Every other way the temple takes the money is recorded by an admin
// through recordOfflinePayment below (client A-M1, 2026-08-04).
export const paySettlement = (id) => api.post(`/auctions/${id}/settlement/pay`);

// Admin
export const getManaged = (eventId) => api.get(`/events/${eventId}/auctions/manage`);
export const createAuction = (eventId, fields) => api.post(`/events/${eventId}/auctions`, fields);
export const updateAuction = (id, fields) => api.put(`/auctions/${id}`, fields);
// 1 scheduled, 2 live, 3 paused, 4 ended, 6 cancelled.
export const setStatus = (id, status) => api.put(`/auctions/${id}/status`, { status });
export const extend = (id, seconds) => api.post(`/auctions/${id}/extend`, { seconds });
export const getRegistrations = (id) => api.get(`/auctions/${id}/registrations`);
export const setRegistrationStatus = (id, pid, status) =>
  api.put(`/auctions/${id}/registrations/${pid}`, { status });
export const declareWinner = (id) => api.post(`/auctions/${id}/declare_winner`);
export const getAdminSettlement = (id) => api.get(`/auctions/${id}/settlement/manage`);
// method: cash | cheque | bank_transfer | upi_offline | other. `split_id` for one member's
// share; omit it for an individual winner paying the whole amount.
export const recordOfflinePayment = (id, method, splitId) =>
  api.put(`/auctions/${id}/settlement/offline`, { method, split_id: splitId });
// A cancelled bid keeps its row and stops counting. There is no edit — a wrong bid is
// cancelled with a reason and a corrected one placed as a new bid.
export const cancelBid = (id, bidId, reason) =>
  api.delete(`/auctions/${id}/bids/${bidId}`, { data: { reason } });
export const setBlocked = (id, pid, blocked) =>
  api.put(`/auctions/${id}/bidders/${pid}/block`, { blocked });

// The winner defaulted — the runner-up takes it.
export const rollback = (id) => api.post(`/auctions/${id}/rollback`);
export const deleteAuction = (id) => api.delete(`/auctions/${id}`);
