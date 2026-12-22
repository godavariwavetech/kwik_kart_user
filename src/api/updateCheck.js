import { Linking, Platform } from "react-native";
import { confirm } from "../components/ui/Overlays";
import { APP_STORE_ID, APP_VERSION_CODE, PLAY_PACKAGE, PLAY_STORE_URL } from "../config/config";
import { t } from "../i18n";

// Update prompt, driven by the X-App-Min-Version / X-App-Latest-Version headers the backend
// stamps on every response (utsav_backend/app.js). Fed from the axios interceptor, so any API
// call the app already makes doubles as the version check — no endpoint, no launch round-trip.
//
// Below MIN the dialog is blocking (breaking API change: the app cannot work). Below LATEST it
// is a dismissible nudge, shown once per app session — re-prompting on the next launch is
// enough, so nothing is persisted.

let nudged = false;
let showing = false;

export function checkAppVersion(headers) {
  if (showing || !headers) return;

  // Absent headers (old server, or a response that never reached it) mean "no opinion" — 0
  // here keeps every comparison below false rather than blocking the app on a missing value.
  const min = Number(headers["x-app-min-version"]) || 0;
  const latest = Number(headers["x-app-latest-version"]) || 0;
  // The same version number is sent by both apps. On iOS with no App Store id there is nothing to
  // open, so a prompt -- worst of all the blocking one -- would be a dead end: skip it.
  if (Platform.OS === "ios" && !APP_STORE_ID) return;
  const blocking = APP_VERSION_CODE < min;

  if (!blocking) {
    if (nudged || APP_VERSION_CODE >= latest) return;
    nudged = true;
  }

  showing = true;
  confirm({
    title: t("update.title"),
    message: blocking ? t("update.blockingMessage") : t("update.message"),
    confirmText: t("update.action"),
    cancelText: t("common.cancel"),
    blocking,
  }).then((ok) => {
    showing = false;
    if (ok) {
      // iOS: the App Store, by id. Without an id (app not listed yet) there is nowhere to send them.
      if (Platform.OS === "ios") {
        if (APP_STORE_ID) {
          Linking.openURL(`itms-apps://apps.apple.com/app/id${APP_STORE_ID}`).catch(() =>
            Linking.openURL(`https://apps.apple.com/app/id${APP_STORE_ID}`).catch(() => {}),
          );
        }
        return;
      }
      // market:// opens the Play app directly; the https URL is the fallback when it is
      // missing (emulators, sideloaded devices).
      Linking.openURL(`market://details?id=${PLAY_PACKAGE}`).catch(() =>
        Linking.openURL(PLAY_STORE_URL).catch(() => {}),
      );
    }
  });
}

// Test hook: lets a reload-driven check re-arm without restarting the app.
export function resetUpdatePrompt() {
  nudged = false;
  showing = false;
}
