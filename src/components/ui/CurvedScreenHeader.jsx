import React from "react";
import { View, Text, Image, StatusBar, StyleSheet, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import Icon from "react-native-vector-icons/Ionicons";
import Press from "./Press";
import { radius } from "../../theme";
import curveArt from "../../assets/home/home-header-curve.png";
import diyaArt from "../../assets/home/home-hanging-diyas.png";

const FRAME_W = 393.59;
const CURVE_RATIO = 155.75 / FRAME_W;
const DIYA = { x: 265.65, w: 59, h: 110 };

// Inner-screen maroon scalloped header (Figma Prasadam/Performance/Donations frames):
// back arrow + white 20pt title + optional right pill ({icon, label, onPress}) or custom
// `right` node. Same curve/diya art as Home's CurvedHeader, without avatar/switcher.
export default function CurvedScreenHeader({ title, pill, right }) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scale = width / FRAME_W;
  const curveHeight = width * CURVE_RATIO;
  // The diyas hang at x 265-324 of the 393.59 design frame, and a right-side pill is wide
  // enough to reach back into that band — "My Bookings" started at ~227 and the two drew on
  // top of each other. Decoration loses to a control: no diyas when this header carries one.
  const hasAction = !!(right || pill);

  return (
    <View style={[styles.header, { height: curveHeight }]}>
      {/* Maroon curve behind the status bar — light icons, and declared here so returning
          from a white Screen restores it rather than leaving dark-on-maroon. */}
      <StatusBar barStyle="light-content" />
      <Image
        source={curveArt}
        style={{ position: "absolute", top: 0, left: 0, width, height: curveHeight }}
        resizeMode="stretch"
      />
      {hasAction ? null : (
        <Image
          source={diyaArt}
          style={{
            position: "absolute",
            top: 0,
            left: DIYA.x * scale,
            width: DIYA.w * scale,
            height: DIYA.h * scale,
          }}
          resizeMode="contain"
        />
      )}
      <View style={[styles.row, { paddingTop: insets.top + 15 }]}>
        <View style={styles.left}>
          {/* Cream ripple on both controls: they sit on the maroon curve, where the
              default maroon tint is invisible. */}
          <Press
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            borderless
            scale={0.85}
            rippleColor="rgba(254, 249, 243, 0.2)"
          >
            <Icon name="arrow-back" size={22} color="#F4ECDD" />
          </Press>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
        </View>
        {right ||
          (pill ? (
            <Press
              style={styles.pill}
              onPress={pill.onPress}
              scale={0.94}
              rippleColor="rgba(254, 249, 243, 0.2)"
            >
              {pill.icon ? <Icon name={pill.icon} size={14} color="#F4ECDD" /> : null}
              <Text style={styles.pillText}>{pill.label}</Text>
            </Press>
          ) : null)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  left: { flexDirection: "row", alignItems: "center", gap: 8 },
  // 18/600, down from 20/700 (client 2026-08-01). The title outweighed every heading on the
  // page under it, and a screen title only has to name the screen — the content is what the
  // eye should land on.
  title: { fontSize: 18, fontWeight: "600", color: "#F4ECDD", letterSpacing: 0.2, flexShrink: 1 },
  // A pill, like every other pill in the app, and drawn in cream at partial strength rather
  // than pure white at full: a solid white outline on maroon was the loudest thing on screen.
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: "rgba(254, 249, 243, 0.45)",
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: "rgba(254, 249, 243, 0.10)",
    overflow: "hidden",
  },
  pillText: { fontSize: 12, fontWeight: "600", color: "#F4ECDD" },
});
