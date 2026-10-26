import { useEffect } from "react";
import { AppState, PermissionsAndroid, Platform } from "react-native";
import { useDispatch, useSelector } from "react-redux";
import Geolocation from "react-native-geolocation-service";
import * as ecommerceApi from "../../api/endpoints/ecommerce";
import { fetchCart, setLocationStatus, setUserLocation } from "../../store/slices/ecommerceSlice";

// The buyer's browsing location for delivery serviceability (2026-10-03). The backend decides
// serviceability (utils/serviceability.js); this only supplies { lat, lng }.
//
// Location is REQUIRED to use Super Mart (client, 2026-10-05). Each time the store opens:
//   1. Permission is requested if not granted -- every time, not once ever. Android 12+
//      "Approximate" (COARSE) counts as granted, same as CreateYourStore / the map pickers.
//      Refused -> 'denied'; refused with "Don't ask again" -> 'blocked' (only Settings can fix).
//   2. Device location switched off -> Google's "turn on location" dialog (showLocationDialog);
//      declined -> 'gps_off'.
//   3. A fix: precise first, then a coarse / recent cached one. If both fail (indoors, weak
//      signal) the default pinned saved address stands in, else 'unavailable'.
// Any of those statuses makes LocationGate (components/LocationGate.jsx) cover the store until
// it's fixed; it re-checks whenever the app returns to the foreground (e.g. back from Settings).

// { granted, fine, blocked }. ask=false only checks -- no dialog.
async function androidPermission(ask) {
  const FINE = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
  const COARSE = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION;
  if ((await PermissionsAndroid.check(FINE)) || (await PermissionsAndroid.check(COARSE))) {
    return { granted: true, fine: await PermissionsAndroid.check(FINE), blocked: false };
  }
  if (!ask) return { granted: false, fine: false, blocked: false, unchanged: true };
  const r = await PermissionsAndroid.requestMultiple([FINE, COARSE]).catch(() => null);
  const fine = r?.[FINE] === PermissionsAndroid.RESULTS.GRANTED;
  const coarse = r?.[COARSE] === PermissionsAndroid.RESULTS.GRANTED;
  const never = PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN;
  return {
    granted: fine || coarse,
    fine,
    blocked: !fine && !coarse && (r?.[FINE] === never || r?.[COARSE] === never),
  };
}

async function iosPermission() {
  const res = await Geolocation.requestAuthorization("whenInUse").catch(() => "denied");
  // iOS never re-shows its dialog after a refusal, so anything but granted needs Settings.
  if (res === "granted") return { granted: true, fine: true, blocked: false };
  if (res === "disabled") return { granted: false, fine: false, blocked: false, gpsOff: true };
  return { granted: false, fine: false, blocked: true };
}

// { fix: { lat, lng } } or { code } (Geolocation.PositionError code). showDialog: Google's
// "turn on device location" prompt when it's off.
function gpsFix(highAccuracy, maximumAge, showDialog) {
  return new Promise((resolve) => {
    Geolocation.getCurrentPosition(
      ({ coords }) => resolve({ fix: { lat: coords.latitude, lng: coords.longitude } }),
      (err) => resolve({ code: err?.code }),
      {
        enableHighAccuracy: highAccuracy,
        timeout: 15000,
        maximumAge,
        showLocationDialog: showDialog,
      },
    );
  });
}

// 5 = location services off and the "turn on" dialog declined; 2 = no provider available.
const isGpsOff = (code) => code === 5 || code === 2;

async function savedAddressLocation() {
  try {
    const res = await ecommerceApi.listAddresses();
    const pinned = (res.data.addresses || []).filter(
      (a) => a.latitude != null && a.longitude != null,
    );
    const a = pinned.find((x) => x.is_default) || pinned[0];
    return a
      ? { lat: Number(a.latitude), lng: Number(a.longitude), source: "address", label: a.label }
      : null;
  } catch (e) {
    return null;
  }
}

// Concurrent calls (store open + returning from Settings) share one run.
let inFlight = null;

// ask (default true): may show the permission / "turn on location" dialogs. The foreground
// re-check passes false -- a dialog itself backgrounds the app on some devices, so asking there
// could loop; it only picks up what the user changed in Settings.
export function refreshUserLocation(dispatch, { ask = true } = {}) {
  if (!inFlight) inFlight = locate(dispatch, ask).finally(() => (inFlight = null));
  return inFlight;
}

async function locate(dispatch, ask) {
  if (ask) dispatch(setLocationStatus("locating"));
  let loc = null;
  try {
    const perm = Platform.OS === "android" ? await androidPermission(ask) : await iosPermission();
    if (perm.unchanged) return null; // silent re-check, still not granted: keep the gate as is
    if (!perm.granted) {
      dispatch(setLocationStatus(perm.gpsOff ? "gps_off" : perm.blocked ? "blocked" : "denied"));
      return null;
    }
    let r = await gpsFix(perm.fine, 60000, ask);
    if (r.code === 1) {
      dispatch(setLocationStatus("denied"));
      return null;
    }
    if (isGpsOff(r.code)) {
      dispatch(setLocationStatus("gps_off"));
      return null;
    }
    // Timed out (indoors / weak signal): settle for a coarse or cached position.
    if (!r.fix) r = await gpsFix(false, 10 * 60 * 1000, false);
    if (r.fix) loc = { ...r.fix, source: "gps", label: "Current location" };
  } catch (e) {
    loc = null;
  }
  if (!loc) loc = await savedAddressLocation();
  if (!loc) {
    dispatch(setLocationStatus("unavailable"));
    return null;
  }
  dispatch(setUserLocation(loc));
  // The cart may have loaded before the fix arrived -- reload it so its items carry
  // serviceability for this location (Checkout's address mode is unaffected: fetchCart prefers
  // cartAddressId).
  dispatch((_, getState) => {
    if (loc && getState().ecommerce.cartOrgId) dispatch(fetchCart());
  });
  return loc;
}

// Statuses that block the store (LocationGate).
export const LOCATION_BLOCKING = ["denied", "blocked", "gps_off", "unavailable"];

// Super Mart user entry (StoreUserTabNavigator) -- refresh each time the store is opened, so a
// buyer who has moved gets an up-to-date serviceability picture, and again whenever the app
// comes back to the foreground while the store is blocked (they may have just allowed it in
// Settings or switched location on).
export function useSupermartLocation() {
  const dispatch = useDispatch();
  const status = useSelector((s) => s.ecommerce.locationStatus);
  useEffect(() => {
    refreshUserLocation(dispatch);
  }, [dispatch]);
  useEffect(() => {
    if (!LOCATION_BLOCKING.includes(status)) return undefined;
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") refreshUserLocation(dispatch, { ask: false });
    });
    return () => sub.remove();
  }, [dispatch, status]);
}

// A vendor's delivery radius (km from the store's location) as typed into a form: required,
// above 0 and under 1000 -- the same bounds the backend enforces (vendorsCtrl.invalidDelivery).
export function isValidDeliveryRadius(value) {
  const s = String(value ?? "").trim();
  const n = Number(s);
  return s !== "" && Number.isFinite(n) && n > 0 && n < 1000;
}

// Buyer-facing wording for a backend `serviceability` reason.
export function serviceabilityText(reason) {
  switch (reason) {
    case "ok":
      return "Available for delivery";
    case "out_of_range":
      return "Not Serviceable at your location";
    case "no_store_location":
      return "Not Serviceable — store location not set";
    case "no_delivery_radius":
      return "Not Serviceable — seller hasn't set a delivery area";
    default:
      return null;
  }
}
