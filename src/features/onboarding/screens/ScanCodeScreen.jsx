import React, { useRef } from "react";
import { View, StyleSheet } from "react-native";
import Press from "../../../components/ui/Press";
import { Camera } from "react-native-camera-kit";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Icon from "react-native-vector-icons/Ionicons";
import { normalizeCode } from "./JoinUtsavScreen";
import { linkFromUrl } from "../../../lib/deepLink";
import { openExhibitionInvite } from "../../../lib/inviteResolve";

// No Figma spec for this screen (not part of join-context.md) — a minimal full-screen
// scanner + back control is enough. Camera permission is requested by the caller
// (JoinUtsavScreen's/JoinMartScreen's "Scan QR Code" button) before navigating here.
export default function ScanCodeScreen({ navigation, route }) {
  const scannedOnce = useRef(false);
  const insets = useSafeAreaInsets(); // clears the notch / Dynamic Island on iPhone
  // Shared between the Utsav and Mart join sheets — each passes its own route name so the
  // scan result comes back to whichever one opened the camera. Defaults to JoinUtsav so any
  // existing navigate("ScanCode") call (no target param) keeps working unchanged.
  const target = route?.params?.target || "JoinMart";

  // A QR in frame fires onReadCode repeatedly — debounce to a single navigation.
  const onReadCode = (event) => {
    if (scannedOnce.current) return;
    scannedOnce.current = true;
    // Invite QRs hold a link (Play Store referrer or an old utsavz.com/mart/ URL), not the bare
    // code — pull the code out of it; normalizing the whole URL gave "HTTPSPLAYG"-style junk.
    const raw = event.nativeEvent.codeStringValue;
    const link = linkFromUrl(raw);
    // An exhibition QR (2027-01) opens the exhibition's contest the same way a shared link does
    // (openExhibitionInvite), not the Join Super Mart screen.
    if (link?.kind === "exhibition") {
      openExhibitionInvite(navigation, link.code);
      return;
    }
    const scanned = link?.code || normalizeCode(raw);
    navigation.popTo(target, { scanned }, { merge: true });
  };

  return (
    <View style={styles.flex}>
      <Camera style={styles.flex} scanBarcode onReadCode={onReadCode} />
      <Press
        style={[styles.backBtn, { top: Math.max(insets.top, 24) + 8 }]}
        onPress={() => navigation.goBack()}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        scale={0.88}
        borderless
        // White ripple: this sits on the camera feed, where the maroon default vanishes.
        rippleColor="rgba(255, 255, 255, 0.24)"
      >
        <Icon name="arrow-back" size={24} color="#FFFFFF" />
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: "#641E32" },
  backBtn: {
    position: "absolute",
    top: 48,
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.4)",
  },
});
