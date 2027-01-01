import { useEffect } from "react";
import { Alert, Linking, PermissionsAndroid, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import messaging from "@react-native-firebase/messaging";
import notifee, { AndroidImportance, AndroidStyle, AuthorizationStatus as NotifeeAuth, EventType } from "@notifee/react-native";
import * as authApi from "../api/endpoints/auth";
import { APP_VERSION_CODE } from "../config/config";

// Must match `android.notification.channel_id` in the backend's notification/fcm.js — a
// notification naming a channel that does not exist is dropped by Android, not queued.
// "general", not the earlier "default": that one was created without a sound, and Android freezes a
// channel's sound at creation.
const CHANNEL_ID = "general";
// Super Mart new-order alerts (2026-10-03) — their own channel so they can buzz. Android fixes a
// channel's sound at creation, which is why this is a separate channel rather than a sound swap
// on "default". The sound is res/raw/order_buzzer.wav (ios/Utsav/order_buzzer.wav on iOS); the
// backend names the same channel + sound in utils/push.js notifyNewOrder.
const ORDERS_CHANNEL_ID = "new_orders";
const ORDER_SOUND = "order_buzzer";

// app_version/device_model (2026-10-03) fill user_devices_t columns that already existed but were
// never sent -- so the backend can tell which phones are still on a build without the order
// buzzer (anything below APP_VERSION_CODE 10 falls back to the phone's own sound).
const register = (token) =>
  authApi
    .registerDevice({
      device_token: token,
      platform: Platform.OS === "ios" ? 2 : 1,
      provider: 1,
      app_version: String(APP_VERSION_CODE),
      device_model: [Platform.constants?.Manufacturer, Platform.constants?.Model].filter(Boolean).join(" ") || null,
    })
    .catch(() => {});

// Channels must exist before a push arrives: an FCM notification naming a channel the phone
// doesn't have is shown on Firebase's generic fallback channel with the PHONE's default sound --
// exactly the "some phones play their own sound" report. Called from index.js at every app start
// (not only after login) and again by initPush; createChannel is idempotent.
export async function ensureChannels() {
  try {
    await notifee.createChannel({
      id: CHANNEL_ID,
      name: "General",
      importance: AndroidImportance.HIGH,
      sound: "default",
      vibration: true,
    });
    // "orders" was the first id: on the 2026-10-03 device pass it got created by a JS build that
    // ran before the APK carrying res/raw/order_buzzer was installed, so it fell back to the
    // default sound -- and Android freezes a channel's sound at creation (deleting and
    // recreating the same id restores the old settings). Hence a new id; the stale one is removed.
    await notifee.deleteChannel("orders").catch(() => {});
    await notifee.createChannel({
      id: ORDERS_CHANNEL_ID,
      name: "New orders",
      description: "New orders for your store",
      importance: AndroidImportance.HIGH,
      sound: ORDER_SOUND,
      vibration: true,
      vibrationPattern: [300, 400, 300, 400, 300, 400],
    });
  } catch (e) {
    console.warn("[push] channel setup failed:", e?.message);
  }
}

// ---------------------------------------------------------------------------
// Permission (2026-10-03)
// ---------------------------------------------------------------------------
// Asked at most once per `reason` ever (persisted), so no screen re-prompts on every visit:
//   "login"     — initPush, right after sign-in (the long-standing behaviour)
//   "supermart" — the first time a signed-in user opens Super Mart, with a one-line explanation
//                 first, so a user who dismissed the login prompt gets one informed second chance
// When Android/iOS will no longer show the system dialog (denied for good), the user is pointed
// at Settings — also at most once.
const ASKED_KEY = (reason) => `push.permissionAsked.${reason}`;
const SETTINGS_HINT_KEY = "push.settingsHintShown";

const readFlag = async (key) => {
  try {
    return (await AsyncStorage.getItem(key)) === "1";
  } catch (e) {
    return false;
  }
};
const setFlag = (key) => AsyncStorage.setItem(key, "1").catch(() => {});

// "granted" | "denied" (can still ask) | "blocked" (only Settings can change it)
export async function getNotificationPermission() {
  if (Platform.OS === "android") {
    if (Platform.Version >= 33) {
      const ok = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      if (ok) return "granted";
      return (await readFlag(ASKED_KEY("blocked"))) ? "blocked" : "denied";
    }
    // Pre-13 there is no runtime prompt; notifications are on unless switched off in Settings.
    const s = await notifee.getNotificationSettings();
    return s.authorizationStatus === NotifeeAuth.DENIED ? "blocked" : "granted";
  }
  const status = await messaging().hasPermission();
  if (status === messaging.AuthorizationStatus.AUTHORIZED || status === messaging.AuthorizationStatus.PROVISIONAL) {
    return "granted";
  }
  return status === messaging.AuthorizationStatus.NOT_DETERMINED ? "denied" : "blocked";
}

async function showSettingsHintOnce() {
  if (await readFlag(SETTINGS_HINT_KEY)) return;
  setFlag(SETTINGS_HINT_KEY);
  Alert.alert(
    "Turn on notifications",
    "Notifications are off for Kwik Kart. Turn them on in Settings to get order updates.",
    [
      { text: "Not now", style: "cancel" },
      { text: "Open Settings", onPress: () => Linking.openSettings() },
    ],
  );
}

async function askSystem() {
  if (Platform.OS === "android") {
    if (Platform.Version < 33) return getNotificationPermission();
    const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    if (r === PermissionsAndroid.RESULTS.GRANTED) return "granted";
    if (r === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
      setFlag(ASKED_KEY("blocked"));
      return "blocked";
    }
    return "denied";
  }
  const status = await messaging().requestPermission();
  return status === messaging.AuthorizationStatus.AUTHORIZED || status === messaging.AuthorizationStatus.PROVISIONAL
    ? "granted"
    : "blocked";
}

const confirmExplain = (title, message) =>
  new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: "Not now", style: "cancel", onPress: () => resolve(false) },
      { text: "Allow", onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) }),
  );

// Returns the resulting status. Never throws.
export async function requestNotificationPermission({ reason = "login", explain } = {}) {
  try {
    const current = await getNotificationPermission();
    if (current === "granted") return current;
    if (current === "blocked") {
      // Only an explicit, user-facing entry point (Super Mart) nudges toward Settings; the silent
      // login path just leaves it.
      if (explain) await showSettingsHintOnce();
      return current;
    }
    if (await readFlag(ASKED_KEY(reason))) return current;
    setFlag(ASKED_KEY(reason));
    if (explain && !(await confirmExplain(explain.title, explain.message))) return current;
    const after = await askSystem();
    if (after === "blocked" && explain) await showSettingsHintOnce();
    return after;
  } catch (e) {
    console.warn("[push] permission check failed:", e?.message);
    return "denied";
  }
}

// Super Mart entry points (user store, store admin, vendor dashboard) call this on mount. One
// shared "supermart" reason, so a person is asked once in total, not once per dashboard. Small
// delay so the prompt lands on a rendered screen rather than over the transition.
export function useSupermartNotificationPrompt() {
  useEffect(() => {
    const t = setTimeout(() => {
      requestNotificationPermission({
        reason: "supermart",
        explain: {
          title: "Allow notifications?",
          message: "Get notified about your orders, including an alert the moment a new order arrives for your store.",
        },
      });
    }, 1200);
    return () => clearTimeout(t);
  }, []);
}

// ---------------------------------------------------------------------------
// Notification taps (2026-10-03)
// ---------------------------------------------------------------------------
// One tap source for all three app states — foreground (notifee press), background
// (onNotificationOpenedApp) and killed (getInitialNotification, Firebase's or notifee's). A tap
// that arrives before RootNavigator has subscribed (cold start) is held and handed over on
// subscribe. RootNavigator decides where to go; this file only delivers `data`.
let tapHandler = null;
let pendingTap = null;

// One tap can reach us twice (2026-12-08): a killed-state launch is reported by both Firebase's and
// notifee's getInitialNotification, and a notifee press in the background by both its background and
// foreground events. The same payload within a few seconds is the same tap.
const DUPLICATE_MS = 5000;
let lastTap = { key: null, at: 0 };

function deliverTap(data) {
  if (!data || !data.type) return;
  const key = JSON.stringify(data);
  const now = Date.now();
  if (key === lastTap.key && now - lastTap.at < DUPLICATE_MS) return;
  lastTap = { key, at: now };
  if (tapHandler) tapHandler(data);
  else pendingTap = data;
}

// notifee's background event (index.js): a press on a notification we drew in the foreground,
// after the app went to the background.
export function handleNotifeeBackgroundEvent({ type, detail }) {
  if (type === EventType.PRESS) deliverTap(detail?.notification?.data);
}

export function setNotificationTapHandler(fn) {
  tapHandler = fn;
  if (fn && pendingTap) {
    const d = pendingTap;
    pendingTap = null;
    fn(d);
  }
  return () => {
    if (tapHandler === fn) tapHandler = null;
  };
}

// The chat on screen right now: its new messages show in the thread, so no banner for them.
let openChatId = null;
export const setOpenChat = (chatId) => { openChatId = chatId; };

// Logout: stop this phone ringing for the account. Call while still signed in. Never throws, and
// gives up after a few seconds so a bad network cannot hold up logging out.
export function unregisterPush() {
  const run = async () => {
    const token = await messaging().getToken();
    if (token) await authApi.unregisterDevice({ device_token: token });
  };
  let timer;
  const giveUp = new Promise((resolve) => { timer = setTimeout(resolve, 4000); });
  return Promise.race([run(), giveUp]).catch(() => {}).finally(() => clearTimeout(timer));
}

const isOrderAlert = (data) => typeof data?.type === "string" && data.type.startsWith("NEW_ORDER");

let listenersAttached = false;

// Best-effort: with the placeholder google-services.json this fails fast and
// silently; becomes functional the moment the real Firebase file is dropped in.
export async function initPush() {
  // Taps first (2026-12-08): they used to be attached after the permission prompt and getToken, so
  // a cold start from a tapped notification lost the tap whenever getToken failed (no network) --
  // the throw skipped the listeners and getInitialNotification -- and a slow one left a background
  // tap unheard until it returned. Attached once per app run.
  await attachListeners();
  try {
    // Both of these have to happen at startup, before any push can arrive (2026-08-04).
    //
    // The channel used to be created inside onMessage, which only runs while the app is in
    // the FOREGROUND. A push that landed any other time named a channel that did not exist
    // yet, so the system took it and threw it away — `dumpsys notification` showed
    // numEnqueuedByApp=1 against numPostedByApp=0, with no error anywhere. That is why a
    // push had never once been seen on a handset despite FCM reporting every send as OK.
    await ensureChannels();
    // Android 13+ gates posting behind runtime POST_NOTIFICATIONS — asked once here (login);
    // Super Mart asks again once with an explanation (see requestNotificationPermission).
    await requestNotificationPermission({ reason: "login" });

    // Registered whether or not posting is allowed: the token itself needs no permission, and
    // granting it later in Settings should start delivery without another login.
    const token = await messaging().getToken();
    if (token) await register(token);
  } catch (e) {
    console.warn("[push] init skipped:", e.message);
  }
}

async function attachListeners() {
  if (listenersAttached) return;
  try {
    listenersAttached = true;
    messaging().onTokenRefresh(register);
    // Foreground only — the system draws the notification itself in every other state.
    messaging().onMessage(async (msg) => {
      try {
        if (msg.data?.type === "CHAT_MESSAGE" && openChatId && Number(msg.data.chat_id) === openChatId) return;
        const order = isOrderAlert(msg.data);
        // Store notifications carry an image (2026-11-06): the system shows it by itself in the
        // background / closed states; in the foreground we draw it, as a big picture.
        const image = msg.notification?.android?.imageUrl || msg.data?.image || null;
        await notifee.displayNotification({
          title: msg.notification?.title || "Kwik Kart",
          body: msg.notification?.body || "",
          data: msg.data || {},
          android: {
            channelId: order ? ORDERS_CHANNEL_ID : CHANNEL_ID,
            smallIcon: "ic_launcher",
            pressAction: { id: "default" },
            // The time it was sent, like the notifications the system draws in the background
            // (2026-12-08) -- notifee shows no time unless asked. sentTime: FCM's send time (ms).
            showTimestamp: true,
            timestamp: Number(msg.sentTime) || Date.now(),
            ...(image ? { largeIcon: image, style: { type: AndroidStyle.BIGPICTURE, picture: image } } : {}),
          },
          ios: order
            ? { sound: `${ORDER_SOUND}.wav` }
            : image
              ? { attachments: [{ url: image }] }
              : undefined,
        });
      } catch (e) {
        console.warn("[push] display failed:", e?.message);
      }
    });
    // Taps: foreground (our own notifee notification), background, killed.
    notifee.onForegroundEvent(({ type, detail }) => {
      if (type === EventType.PRESS) deliverTap(detail.notification?.data);
    });
    messaging().onNotificationOpenedApp((msg) => deliverTap(msg?.data));
    const initial = await messaging().getInitialNotification();
    if (initial) deliverTap(initial.data);
    const initialNotifee = await notifee.getInitialNotification();
    if (initialNotifee) deliverTap(initialNotifee.notification?.data);
  } catch (e) {
    console.warn("[push] listeners not attached:", e.message);
  }
}
