// Kwik Kart (shopper app) — split out of the Utsav app on 2026-10-24. Everything here talks to
// the real backend; there is no static/mock mode in this app (the demo adapter the first split
// shipped with is gone, along with src/api/mock.js).
//
// Staging, if you need it: a second copy of the backend on the same VPS — port 2408, its own
// `utsav_development_db` cloned from production. It carries production's LIVE Razorpay, SMS and
// FCM credentials, so a payment there is real money and a push there reaches real handsets.
// Fallbacks: LAN http://192.168.1.25:2407/public_app · emulator http://10.0.2.2:2407/public_app
// export const baseURL = "https://api.utsavz.com/public_app";

// ios-test-deploy (TestFlight / App Review build) talks to the LIVE API since 2026-12-28.
export const baseURL = "https://api.kwikkart.in/public_app";

// Local backend (staging DB) on this PC, reached from a USB phone via `adb reverse tcp:2407 tcp:2407`.
// iOS TestFlight builds (ios-deploy) talk to the staging API -- a device can't reach 127.0.0.1, and iOS blocks plain http.
// export const baseURL = "https://stagingapi.kwikkart.in/public_app";

// Exhibition Mode testing (2026-12-10): the exhibition API is only on the exhibition-user-api branch.
// export const baseURL = "http://127.0.0.1:2407/public_app";

// Same local backend over Wi-Fi (this PC's LAN IP), so a flaky USB cable doesn't cut the app off.
// export const baseURL = "http://192.168.0.122:2407/public_app";
// export const baseURL = "https://dev-api.utsavz.com/public_app";
// export const baseURL = "http://10.0.2.2:2407/public_app";

// Sent as a header on every request; the server replies with the minimum it still supports and
// api/updateCheck.js raises the update prompt. Bump this with each store release.
export const APP_VERSION_CODE = 14;

// This app's Play Store listing (2026-10-29). Used by the update prompt and by Super Mart invite
// links / QR codes (lib/share.js martInviteUrl), which used to point at the Utsav app.
export const PLAY_PACKAGE = "com.kwikkart.user";
export const PLAY_STORE_URL = `https://play.google.com/store/apps/details?id=${PLAY_PACKAGE}`;

// iOS App Store listing id (the digits after "id" in the App Store URL), used by the update prompt
// (api/updateCheck.js). Empty until the app exists in App Store Connect; with no id the prompt on
// iOS has nothing to open.
export const APP_STORE_ID = "";

// "Add products on the web" (features/ecommerce/sellerWeb.js) — opens the seller site with a
// one-time handoff token.
// 2026-11-07: was https://sellers.utsavz.com/go (the old Utsav Vendor site).
export const SELLER_WEB_HANDOFF_URL = "https://sellers.kwikkart.in/go";

// Temple/Utsav events are not part of this app, so the one screen that links to them
// (orgs/OrgDetailsScreen) hides that row. Left as a flag rather than deleted so the screen
// stays diff-comparable with the Utsav app it came from.
export const EVENTS_ENABLED = false;

// "Create Store" entry points (JoinSupermart card, SwitchOrganization tile). Seller/admin
// builds set this true; the visitor-only user app keeps it false so they stay hidden.
export const SHOW_CREATE_STORE = false;

// org_types_t id for "Super Mart" — see uapi/database/2026-09-25-org-type-super-mart.sql.
// That migration is NOT applied automatically; until it's run against the target DB, creating
// or filtering orgs by this id will 400 (organizations_t.org_type is FK-validated against
// org_types_t server-side).
export const MART_ORG_TYPE = 7;

// Public legal / support pages (Login disclaimer, Profile Support menu). App Store review opens these.
export const TERMS_URL = "https://kwikkart.in/terms/";
export const PRIVACY_URL = "https://kwikkart.in/privacy-policy/";
export const ABOUT_URL = "https://kwikkart.in/";
export const SUPPORT_EMAIL = "hello@kwikkart.in";

// STORE_ONLY_BUILD (featureFlags.js) only: the org_id of the store every login lands on. Set this to the
// store the App Store review should see (its id in organizations_t). Null = the test build falls back to
// the normal landing (the user's own store, else Discovery Home), which is not a store home for a new user.
export const TEST_STORE_ORG_ID = 303; // live store for App Review (staging's test store was 1032)
