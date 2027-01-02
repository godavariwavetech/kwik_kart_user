import { Linking, NativeModules, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { normalizeCode } from "../features/onboarding/screens/JoinUtsavScreen";
import { PLAY_PACKAGE } from "../config/config";

// Invitation deep links: https://utsavz.com/join/<CODE> (an Utsav -> JoinUtsav) and, since
// 2026-10-05, https://utsavz.com/mart/<CODE> (a Super Mart join code -> JoinSupermart).
//
// Deliberately NOT React Navigation's `linking` config. That maps a URL onto a route in the
// CURRENT navigator, and `JoinUtsav` only exists in the authed stack (RootNavigator renders
// Login/OtpVerify instead when there is no token). A recipient tapping an invite is, by
// definition, usually someone who has just installed the app and is not signed in — with
// `linking` their code would resolve to nothing and be lost in silence. So the URL is parsed
// here, held, and replayed once the app has a signed-in user.
//
// A /join/ code is held in memory only (a /mart/ one is also stored -- see storeInvite). A link is a live intent — if someone taps an invite, gives
// up at the OTP screen and comes back tomorrow, silently pulling them into that Utsav is not
// what they asked for.

const HOSTS = ["utsavz.com", "www.utsavz.com"];
// Kwik Kart join link (lib/share.js martInviteUrl, 2026-10-30): the backend serves the landing
// page under /invite, so https://api.kwikkart.in/invite/mart/<CODE> reads as /mart/<CODE>.
// stagingapi (2027-01-02): staging builds share staging links (config.INVITE_BASE_URL).
const PREFIXED_HOSTS = { "api.kwikkart.in": "/invite", "stagingapi.kwikkart.in": "/invite" };

// First path segment -> link kind.
// trybuy (2026-11-17): a shared Try & Buy (lib/share.js tryBuyShareUrl).
// contest (2026-12): a shared Fashion Contest entry -> its voting screen (lib/share.js contestShareUrl).
// fcontest (2026-12): a shared Fashion Contest itself, code "C<contestId>O<orgId>" -> join the store, open the contest.
// exhibition (2026-12): an Exhibition join link (/invite/exhibition/<CODE>, utsav://exhibition/<CODE>, Play
// referrer "exhibition_code=<CODE>") -> Join Super Mart in Exhibition Mode with the code filled in.
const KINDS = { join: "join", mart: "mart", trybuy: "trybuy", contest: "contest", fcontest: "fcontest", exhibition: "exhibition" };

// normalizeCode caps at 10 characters, which a C<contestId>O<orgId> code can outgrow.
const normalizeFor = (kind, raw) =>
  kind === "fcontest" ? String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 24) : normalizeCode(raw);
// { contestId, orgId } of a fcontest code, else null.
export function parseFContestCode(code) {
  const m = String(code || "").match(/^C(\d{1,9})O(\d{1,9})$/);
  return m ? { contestId: Number(m[1]), orgId: Number(m[2]) } : null;
}

// A Play Store install referrer -> { kind, code }: "mart_code=<CODE>" (Super Mart invite) or
// "trybuy_code=<CODE>" (shared Try & Buy, 2026-11-17).
function referrerLink(referrer) {
  const r = String(referrer || "");
  for (const [param, kind] of [["mart_code", "mart"], ["trybuy_code", "trybuy"], ["contest_code", "contest"], ["fcontest_code", "fcontest"], ["exhibition_code", "exhibition"]]) {
    const m = r.match(new RegExp("(?:^|&)" + param + "=([^&]+)"));
    const code = m ? normalizeFor(kind, decodeURIComponent(m[1])) : null;
    if (code) return { kind, code };
  }
  return null;
}

// { kind: "join" | "mart" | "trybuy", code } for a link this app handles, else null. Accepts the https
// App Link and the utsav:// scheme, and tolerates a trailing slash, a query string or a
// fragment — links get mangled by chat apps and mail clients.
export function linkFromUrl(url) {
  if (!url) return null;
  const s = String(url).trim();
  // Kwik Kart Play Store invite (lib/share.js martInviteUrl, 2026-10-29):
  // https://play.google.com/store/apps/details?id=com.kwikkart.user&referrer=mart_code%3D<CODE>
  if (/^https?:\/\/play\.google\.com\/store\/apps\/details/i.test(s)) {
    const query = s.split("?")[1] || "";
    const params = {};
    query.split("&").forEach((kv) => {
      const [k, v = ""] = kv.split("=");
      if (k) params[k] = decodeURIComponent(v.replace(/\+/g, " "));
    });
    if (params.id !== PLAY_PACKAGE) return null;
    return referrerLink(params.referrer);
  }
  let path = null;
  const https = s.match(/^https?:\/\/([^/]+)(\/[^?#]*)/i);
  if (https) {
    const host = https[1].toLowerCase();
    const prefix = PREFIXED_HOSTS[host];
    if (prefix) {
      if (!https[2].toLowerCase().startsWith(prefix + "/")) return null;
      path = https[2].slice(prefix.length);
    } else if (HOSTS.includes(host)) {
      path = https[2];
    } else {
      return null;
    }
  } else {
    const scheme = s.match(/^utsav:\/\/([^?#]*)/i);
    if (scheme) path = "/" + scheme[1];
  }
  if (!path) return null;
  const seg = path.split("/").filter(Boolean);
  const kind = seg.length >= 2 ? KINDS[seg[0].toLowerCase()] : null;
  if (!kind) return null;
  const code = normalizeFor(kind, decodeURIComponent(seg[1]));
  if (kind === "fcontest" && !parseFContestCode(code)) return null;
  return code ? { kind, code } : null;
}

// The Utsav invite code of a /join/ link, else null.
export function codeFromUrl(url) {
  const link = linkFromUrl(url);
  return link && link.kind === "join" ? link.code : null;
}

// Deferred deep link (2026-10-05): someone without the app tapped a /mart/ link, the web page
// (utsav_backend inviteCtrl.martPage) sent them to the Play Store with referrer
// "mart_code=<CODE>", and this is the first launch after installing. Android only, and read
// once per install (AsyncStorage flag) so a later launch never replays a code nobody just
// tapped. The native side is android/.../InstallReferrerModule.kt.
const REFERRER_DONE_KEY = "deepLink.installReferrerChecked";

async function installReferrerLink() {
  if (Platform.OS !== "android" || !NativeModules.InstallReferrer) return null;
  try {
    if ((await AsyncStorage.getItem(REFERRER_DONE_KEY)) === "1") return null;
    await AsyncStorage.setItem(REFERRER_DONE_KEY, "1");
    const referrer = await NativeModules.InstallReferrer.getReferrer();
    return referrerLink(referrer);
  } catch (e) {
    return null;
  }
}

// A Super Mart invite survives the app being closed before it reaches JoinSupermart
// (2026-10-16) -- e.g. install from the Play Store, open, close at the OTP screen, come back
// later. Unlike a /join/ link (see top) this is safe to hold on disk: a mart invite is only
// PREFILLED on JoinSupermart, never auto-submitted, so restoring it can't join anyone to
// anything. Dropped once delivered (clearStoredInvite) or after a week.
const STORED_INVITE_KEY = "deepLink.pendingMartInvite";
const STORED_INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// A shared Try & Buy link (2026-11-17) is held the same way, so it survives install + sign-in.
async function storeInvite(link) {
  if (!["mart", "trybuy", "contest", "fcontest", "exhibition"].includes(link.kind)) return;
  try {
    await AsyncStorage.setItem(STORED_INVITE_KEY, JSON.stringify({ kind: link.kind, code: link.code, at: Date.now() }));
  } catch (e) {}
}

async function storedInvite() {
  try {
    const raw = await AsyncStorage.getItem(STORED_INVITE_KEY);
    if (!raw) return null;
    const { kind, code, at } = JSON.parse(raw);
    const k = ["trybuy", "contest", "fcontest", "exhibition"].includes(kind) ? kind : "mart";
    const c = normalizeFor(k, code);
    if (c && Date.now() - Number(at) < STORED_INVITE_TTL_MS) return { kind: k, code: c };
    await AsyncStorage.removeItem(STORED_INVITE_KEY);
  } catch (e) {}
  return null;
}

// Call once the invite has been handed to its screen.
export function clearStoredInvite() {
  return AsyncStorage.removeItem(STORED_INVITE_KEY).catch(() => {});
}

// Calls back with { kind, code } for the link that launched the app, for any link tapped while
// it is already running, for a first launch after a Play Store install that came from a
// /mart/ link, and for a mart invite stored by an earlier launch that never delivered it.
// Returns an unsubscribe.
export function subscribeToInviteLinks(onLink) {
  let alive = true;
  const emit = (link) => {
    if (!link || !alive) return;
    storeInvite(link);
    onLink(link);
  };
  const handle = (url) => emit(linkFromUrl(url));
  // The cold-start case: the app was not running when the link was tapped. Precedence: a real
  // tap, then the install referrer (first launch only), then a stored, undelivered invite.
  Linking.getInitialURL()
    .then(async (url) => {
      if (linkFromUrl(url)) return handle(url);
      const link = (await installReferrerLink()) || (await storedInvite());
      emit(link);
    })
    .catch(() => {});
  const sub = Linking.addEventListener("url", (e) => handle(e.url));
  return () => {
    alive = false;
    sub.remove();
  };
}
