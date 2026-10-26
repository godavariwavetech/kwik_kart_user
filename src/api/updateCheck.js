import { Linking } from "react-native";
import { confirm } from "../components/ui/Overlays";
import { APP_VERSION_CODE } from "../config/config";
import { t } from "../i18n";

// Update prompt, driven by the X-App-Min-Version / X-App-Latest-Version headers the backend
// stamps on every response (utsav_backend/app.js). Fed from the axios interceptor, so any API
// call the app already makes doubles as the version check — no endpoint, no launch round-trip.
//
// Below MIN the dialog is blocking (breaking API change: the app cannot work). Below LATEST it
// is a dismissible nudge, shown once per app session — re-prompting on the next launch is
// enough, so nothing is persisted.

const PLAY_URL = "https://play.google.com/store/apps/details?id=com.utsavz.utsav";

let nudged = false;
let showing = false;

export function checkAppVersion(headers) {
  if (showing || !headers) return;

  // Absent headers (old server, or a response that never reached it) mean "no opinion" — 0
  // here keeps every comparison below false rather than blocking the app on a missing value.
  const min = Number(headers["x-app-min-version"]) || 0;
  const latest = Number(headers["x-app-latest-version"]) || 0;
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
      // market:// opens the Play app directly; the https URL is the fallback when it is
      // missing (emulators, sideloaded devices).
      Linking.openURL("market://details?id=com.utsavz.utsav").catch(() =>
        Linking.openURL(PLAY_URL).catch(() => {}),
      );
    }
  });
}

// Test hook: lets a reload-driven check re-arm without restarting the app.
export function resetUpdatePrompt() {
  nudged = false;
  showing = false;
}
