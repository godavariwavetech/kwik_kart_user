import { Share } from "react-native";
import { format } from "date-fns";
import { fmtTime } from "../utils/time";
import { PLAY_STORE_URL } from "../config/config";

// The public invite URL. Hardcoded to production rather than derived from config.baseURL:
// this string is pasted into other people's chats and outlives the session, so a devtunnel
// or LAN address must never be able to leak into one.
export const inviteUrl = (code) => `https://utsavz.com/join/${encodeURIComponent(code)}`;
// Super Mart join link: since 2026-10-29 the Kwik Kart Play Store listing itself, carrying the
// code as an install referrer ("mart_code=<CODE>"). A new user installs and the first launch
// prefills JoinSupermart from the referrer (lib/deepLink.js installReferrerLink); the in-app
// scanner reads the code straight out of the URL (linkFromUrl). Play's "Open" button for an
// already-installed app does NOT pass the referrer, so the typed code stays in every message.
// Old https://utsavz.com/mart/<CODE> links/QRs already printed are still parsed by deepLink.js.
export const martInviteUrl = (code) =>
  `${PLAY_STORE_URL}&referrer=${encodeURIComponent(`mart_code=${code}`)}`;

// Build the date from its YYYY-MM-DD parts rather than `new Date(iso)`: the API sends
// midnight UTC, which east of UTC parses to the previous evening and formats as the
// wrong day.
function inviteDate(startDate) {
  const [y, m, d] = String(startDate).slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  return format(new Date(y, m - 1, d), "EEEE, d MMMM yyyy");
}

// Shared to WhatsApp far more often than anywhere else, so `*bold*` is used — but only
// on the code, which is the one thing the reader has to act on. The old template shouted
// (🎉 banners, 👉 arrows around the code), printed the event name twice, and showed the
// raw ISO date; this reads like an invitation and ends with what to actually do.
export function buildEventInviteMessage(ev) {
  const L = [`You're invited to *${ev.event_name}*`, ""];

  const when = ev.start_date ? inviteDate(ev.start_date) : null;
  if (when) L.push(`🗓️ ${when}${ev.start_time ? ` · ${fmtTime(ev.start_time)}` : ""}`);
  const where = [ev.venue_name, ev.venue_address].filter(Boolean).join(", ");
  if (where) L.push(`📍 ${where}`);
  if (when || where) L.push("");

  // A LINK, not a code to retype (2026-08-14). The link is an Android App Link, so tapping it
  // opens the Utsav straight in the app; anyone without the app lands on the same URL as a
  // page that offers the Play Store. That page is server-rendered with the Utsav's banner in
  // its og: tags, which is what makes the message preview as a picture of the Utsav in
  // WhatsApp rather than as a bare line of text — see utsav_backend inviteCtrl.js.
  //
  // The code is still printed underneath. The link is the happy path, but a forwarded
  // screenshot, a copy-paste that drops the URL, or an iPhone with no app all leave the code
  // as the way in, and it is the only thing that works when nothing else does.
  if (ev.event_code) {
    L.push("Tap to join:", inviteUrl(ev.event_code), "");
    L.push(`Or open Utsav → Join an Utsav → enter code *${ev.event_code}*`);
  } else {
    L.push("Join us on the Utsav app.");
  }
  return L.join("\n");
}

export async function shareEvent(ev) {
  try {
    await Share.share({ message: buildEventInviteMessage(ev) });
  } catch {
    // user dismissed the sheet — not an error
  }
}

// Share a ROLE's invite code, not the Utsav's. The two are different doors: the event code
// makes whoever redeems it a plain member, while a role code raises a pending request for
// that role into the org's approvals queue. "Invite Volunteer" shared the event code until
// 2026-07-31, so it promised a volunteer and delivered a member.
//
// Mints the code on first use — a role has none until someone asks to share it — and hands
// the fresh one back so the caller can keep its copy current.
export async function shareRoleInvite(orgId, role, { generateInvite, message }) {
  let code = role.invite_code;
  if (!code) {
    const res = await generateInvite(orgId, role.id);
    code = res.data.code;
  }
  try {
    await Share.share({ message: message(role.role_name, code) });
  } catch {
    // user dismissed the sheet — not an error
  }
  return code;
}
