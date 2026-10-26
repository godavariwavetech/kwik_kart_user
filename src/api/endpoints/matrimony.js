import api from "../axios";

// matrimony_events_t is platform-wide — no org_id at all (see matrimonyCtrl.js on the
// backend). Any authenticated user may submit one; it stays pending until a platform admin
// approves it (a dashboard_api-side step not built in public_app yet), so a fresh submission
// won't appear in listEvents() right away.
export const createMeetup = (fields) => api.post(`/matrimony_events`, fields);
// The checklist hub's per-section Save, once a draft row already exists (createMeetup ran on
// the first section saved) — re-sends the WHOLE form every time, same as create, so the
// server row and the hub's local state stay one snapshot instead of drifting apart.
export const updateMeetup = (id, fields) => api.put(`/matrimony_events/${id}`, fields);
// Public feed (MatrimonyScreen.jsx) — always just published + approved, for every caller.
export const listEvents = () => api.get(`/matrimony_events`);
// The signed-in user's own submissions, any status (MyMatrimonyMeetupsScreen.jsx).
export const listMine = () => api.get(`/matrimony_events/mine`);
// Full event + registration status breakdown for one of the caller's own events
// (EventDashboardScreen.jsx, reached from a card tap on MyMatrimonyMeetupsScreen). 404s if the
// event isn't the caller's own.
export const getEventDashboard = (id) => api.get(`/matrimony_events/${id}/dashboard`);
// Every registrant for one of the caller's own events (RegistrationListScreen.jsx, reached from
// EventDashboardScreen's status rows / Quick Actions). Same ownership scoping as the dashboard.
export const listEventRegistrations = (id) => api.get(`/matrimony_events/${id}/registrations`);

// RegisterAndPayScreen's own status check on mount — whether the caller already applied for
// this event, and where that application stands (`data.registration` is null if not).
export const myRegistration = (eventId) => api.get(`/matrimony_events/${eventId}/my_registration`);

// MeetUpSnapshotScreen's community-stats preview — public to any authenticated user, scoped to
// CONFIRMED (paid) registrations only. Reached from MeetUpDetailsScreen's "View Snapshot".
export const getEventSnapshot = (eventId) => api.get(`/matrimony_events/${eventId}/snapshot`);

// MatrimonyScreen's public feed — every ACTIVE registration the caller has, across every event,
// in one call, so each card can show its own status badge without one request per card.
export const myRegistrations = () => api.get(`/matrimony/my_registrations`);

// RegisterAndPayScreen's "Submit Application" / "Proceed to Pay" / "Confirm Registration". Not
// ownership-scoped like the calls above — this registers the CALLER (via their own matrimony
// profile) for someone else's published event. `data.confirmed` means nothing further to do
// (free, or awaiting verification with no charge yet); otherwise a Razorpay order comes back to
// complete via payments.confirmPayment. requires_verification defers the charge — see
// payForRegistration below.
export const registerForEvent = (eventId, fields) => api.post(`/matrimony_events/${eventId}/register`, fields);

// RegisterAndPayScreen's "Proceed to Pay" on an ALREADY-approved application (the
// "Congratulations... Complete your payment" screen) — resumes payment on the existing
// registration rather than creating a new one, which register() above would refuse.
export const payForRegistration = (eventId, payload) => api.post(`/matrimony_events/${eventId}/pay`, payload);

// RegistrationListScreen's / PendingApprovalsScreen's approve/reject action — the organizer
// side of verification. Only the event's own creator may call this (backend-enforced).
export const verifyRegistration = (registrationId, fields) =>
  api.put(`/matrimony_registrations/${registrationId}/verify`, fields);

// RegistrationDetailsScreen — the full profile + registration + payment picture for one
// applicant. Same ownership gate as verifyRegistration.
export const getRegistrationDetail = (registrationId) => api.get(`/matrimony_registrations/${registrationId}`);

// Whether the caller already has a matrimony profile — MeetUpDetailsScreen's Register Now
// gate. `data.profile` is null if they don't have one yet.
export const getMyProfile = () => api.get(`/matrimony/profile/mine`);
// CreateMatrimonyProfileScreen's "Confirm & Register" step. One per account — the backend
// 409s if the caller already has one.
export const createProfile = (fields) => api.post(`/matrimony/profiles`, fields);
// CreateMatrimonyProfileScreen's "Edit Profile" flow (the view-profile screen's Edit button).
// 404s if the caller has no profile yet — same row getMyProfile/createProfile operate on.
export const updateProfile = (fields) => api.put(`/matrimony/profile/mine`, fields);

// Wizard dropdown data (CreateMatrimonyMeetupScreen step 2) — platform-wide taxonomy, not
// org/event-scoped.
export const listReligions = () => api.get(`/matrimony/religions`);
export const listCommunities = () => api.get(`/matrimony/communities`);
export const listSubCommunities = (communityId) => api.get(`/matrimony/communities/${communityId}/sub_communities`);
