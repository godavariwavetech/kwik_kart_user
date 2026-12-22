import "./src/theme/inter";
import "./src/theme/iosFixes";
import { AppRegistry } from "react-native";
import messaging from "@react-native-firebase/messaging";
import notifee from "@notifee/react-native";
import App from "./src/App";
import { ensureChannels, handleNotifeeBackgroundEvent } from "./src/lib/push";
import { name as appName } from "./app.json";

// Create the notification channels on every launch, before login — a push naming a channel the
// phone doesn't have yet is shown on Firebase's generic fallback channel with the phone's own
// sound instead.
ensureChannels();

// Push in the background / killed state. Both must be registered here, outside any component,
// so they exist before React mounts. The system draws notification+data messages itself, so
// there is nothing to do with them here; tapping one is picked up on launch by
// src/lib/push.js (onNotificationOpenedApp / getInitialNotification).
//
// Wrapped because @react-native-firebase/messaging throws at the first call when no Firebase
// app is configured, which is the case until a google-services.json for com.kwikkart.user is
// added to android/app (see android/app/build.gradle). Without it push is simply off; the app
// must still start.
try {
  messaging().setBackgroundMessageHandler(async () => {});
  // A press on a notification drawn in the foreground (notifee) after the app went to the
  // background: handed to the same tap handler as every other tap (src/lib/push.js).
  notifee.onBackgroundEvent(async (event) => handleNotifeeBackgroundEvent(event));
} catch (e) {
  console.warn("[push] background handlers not registered:", e?.message);
}

AppRegistry.registerComponent(appName, () => App);
