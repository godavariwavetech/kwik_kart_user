import { Share } from "react-native";
import { format } from "date-fns";
import { fmtTime } from "../utils/time";
import { INVITE_BASE_URL } from "../config/config";

// The public invite URL. Hardcoded to production rather than derived from config.baseURL:
// this string is pasted into other people's chats and outlives the session, so a devtunnel
// or LAN address must never be able to leak into one.
export const inviteUrl = (code) => `https://utsavz.com/join/${encodeURIComponent(code)}`;
// Super Mart join link (2026-10-30): the backend's landing page (kwikkart_backend
// inviteCtrl.martPage), not the Play Store listing -- a Play link can never open an installed
// app. On Android the page hands straight on through intent://: Kwik Kart opens on Join Super
// Mart with the code filled in (utsav://mart/<CODE>, lib/deepLink.js) when it is installed,
// else the Play listing with referrer "mart_code=<CODE>", which the first launch reads
// (installReferrerLink). The in-app scanner reads the code out of the URL (linkFromUrl).
// Older Play Store and https://utsavz.com/mart/<CODE> links/QRs are still parsed there too.
export const martInviteUrl = (code) =>
  `${INVITE_BASE_URL}/mart/${encodeURIComponent(code)}`;
// Shared Try & Buy link (2026-11-17): same hand-off as martInviteUrl (inviteCtrl.tryBuyPage) --
// the app via utsav://trybuy/<CODE>, else Play with referrer "trybuy_code=<CODE>".
export const tryBuyShareUrl = (code) =>
  `${INVITE_BASE_URL}/trybuy/${encodeURIComponent(code)}`;

// Shared Fashion Contest entry (2026-12): inviteCtrl.contestPage -- the app via utsav://contest/<CODE>,
// else Play with referrer "contest_code=<CODE>"; the app joins the entry's store and opens its voting screen.
export const contestShareUrl = (code) =>
  `${INVITE_BASE_URL}/contest/${encodeURIComponent(code)}`;

// Shared Fashion Contest itself (2026-12): inviteCtrl.fcontestPage -- code C<contestId>O<orgId> carries
// both ids through the Play install and sign-in (lib/deepLink.js, kind "fcontest").
export const fcontestCode = (contestId, orgId) => `C${Number(contestId)}O${Number(orgId)}`;
export const fcontestShareUrl = (contestId, orgId) =>
  `${INVITE_BASE_URL}/fcontest/${fcontestCode(contestId, orgId)}`;
export async function shareFashionContest(contest, orgId) {
  try {
    await Share.share({
      message: `Join the *${contest.title}* Fashion Contest on Kwik Kart! Show your style, win prizes.\n\n${fcontestShareUrl(contest.id, orgId)}`,
    });
  } catch {
    // user dismissed the sheet -- not an error
  }
}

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
