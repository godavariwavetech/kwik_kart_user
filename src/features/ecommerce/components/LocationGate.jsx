import React, { useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Linking,
  Platform,
  ActivityIndicator,
} from "react-native";
import { useDispatch, useSelector } from "react-redux";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Icon from "react-native-vector-icons/Ionicons";
import { ECOM } from "../palette";
import { refreshUserLocation, LOCATION_BLOCKING } from "../location";

// Location is required to shop (client, 2026-10-05): which products can be delivered depends on
// where the buyer is (utils/serviceability.js on the server). Covers the whole Super Mart user
// store while features/ecommerce/location.js reports no usable location, with the one action
// that fixes each case. There's no skip. Coming back from Settings re-checks automatically
// (useSupermartLocation's AppState listener), which lifts this as soon as location works.
const COPY = {
  denied: {
    icon: "location-outline",
    title: "Allow location to continue",
    body: "We use your location to show which products can be delivered to you.",
    action: "Allow location",
  },
  blocked: {
    icon: "lock-closed-outline",
    title: "Location permission is off",
    body: 'Location access was turned off for this app. Open Settings → Permissions → Location and choose "Allow".',
    action: "Open Settings",
  },
  gps_off: {
    icon: "navigate-circle-outline",
    title: "Turn on your location",
    body: "Your phone's location is switched off. Turn it on so we can check delivery to you.",
    action: "Turn on location",
  },
  unavailable: {
    icon: "cloud-offline-outline",
    title: "Couldn't find your location",
    body: "We couldn't get your current location. Move to an open area or check your connection, then try again.",
    action: "Try again",
  },
};

export default function LocationGate() {
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const status = useSelector((s) => s.ecommerce.locationStatus);
  // While a retry from this screen is running ('locating'), stay up on the last reason instead
  // of flashing the store underneath.
  const lastReason = useRef(null);
  if (LOCATION_BLOCKING.includes(status)) lastReason.current = status;
  else if (status !== "locating") lastReason.current = null;
  const reason = lastReason.current;
  if (!reason) return null;

  const busy = status === "locating";
  const copy = COPY[reason];

  const primary = () => {
    if (reason === "blocked") Linking.openSettings().catch(() => {});
    else refreshUserLocation(dispatch);
  };
  // Android has a screen for the system-wide location switch; iOS has none a third-party app may
  // open, so Settings (this app's page) is the closest.
  const openLocationSettings = () =>
    Platform.OS === "android"
      ? Linking.sendIntent("android.settings.LOCATION_SOURCE_SETTINGS").catch(() => Linking.openSettings())
      : Linking.openSettings().catch(() => {});

  return (
    <View style={[styles.root, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.iconWrap}>
        <Icon name={copy.icon} size={44} color={ECOM.accent} />
      </View>
      <Text style={styles.title}>{copy.title}</Text>
      <Text style={styles.body}>{copy.body}</Text>

      <TouchableOpacity
        style={[styles.btn, busy && styles.btnBusy]}
        activeOpacity={0.85}
        disabled={busy}
        onPress={primary}
        testID="location-allow"
      >
        {busy ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.btnText}>{copy.action}</Text>
        )}
      </TouchableOpacity>

      {reason === "gps_off" ? (
        <TouchableOpacity style={styles.link} onPress={openLocationSettings} hitSlop={8}>
          <Text style={styles.linkText}>Open location settings</Text>
        </TouchableOpacity>
      ) : null}
      {reason === "denied" ? (
        <TouchableOpacity
          style={styles.link}
          onPress={() => Linking.openSettings().catch(() => {})}
          hitSlop={8}
        >
          <Text style={styles.linkText}>Open app settings</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    elevation: 100,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  iconWrap: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: "#EAF1EA",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  title: { fontSize: 20, fontWeight: "700", color: ECOM.ink, textAlign: "center" },
  body: {
    fontSize: 14,
    lineHeight: 20,
    color: "#7D6F70",
    textAlign: "center",
    marginTop: 8,
    marginBottom: 28,
  },
  btn: {
    alignSelf: "stretch",
    backgroundColor: ECOM.accent,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
  },
  btnBusy: { opacity: 0.8 },
  btnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  link: { marginTop: 16 },
  linkText: { color: ECOM.accentDark, fontSize: 13.5, fontWeight: "600" },
});
