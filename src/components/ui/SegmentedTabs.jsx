import React, { useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import Animated, { useAnimatedStyle, withSpring } from "react-native-reanimated";
import Press from "./Press";
import { colors, spacing, radius, motion } from "../../theme";

// Centred segmented control, shared by every list screen that filters by a handful of
// states (My Orgs, an org's events, …). Replaces the loose row of standalone pills that
// hugged the left edge and read as unstyled defaults: here the whole control is one
// recessed track with the active segment lifted out of it, so the group reads as a
// single component rather than three buttons.
//
// The maroon pill is a single absolutely-positioned view that springs between segments
// rather than a per-segment background that blinks on. Each segment reports its own
// x/width via onLayout, so the pill works for any tab count or label length.
export default function SegmentedTabs({ tabs, value, onChange, style }) {
  const [layouts, setLayouts] = useState({});
  const active = layouts[value];

  const pill = useAnimatedStyle(() => {
    // Nothing to point at until the active segment has measured itself.
    if (!active) return { opacity: 0 };
    return {
      opacity: 1,
      width: withSpring(active.width, motion.spring),
      transform: [{ translateX: withSpring(active.x, motion.spring) }],
    };
  });

  return (
    <View style={[styles.track, style]}>
      <Animated.View style={[styles.pill, pill]} />
      {tabs.map((tab) => {
        const on = tab.key === value;
        return (
          <Press
            key={tab.key}
            style={styles.segment}
            onPress={() => onChange(tab.key)}
            onLayout={(e) => {
              const { x, width } = e.nativeEvent.layout;
              setLayouts((prev) =>
                prev[tab.key]?.x === x && prev[tab.key]?.width === width
                  ? prev
                  : { ...prev, [tab.key]: { x, width } },
              );
            }}
            scale={0.96}
            borderless
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
          >
            <Text style={[styles.label, on && styles.labelOn]} numberOfLines={1}>
              {tab.label}
            </Text>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    alignSelf: "center",
    backgroundColor: "#F1E9DD",
    borderRadius: radius.xl,
    padding: 4,
    gap: 4,
    marginVertical: spacing.m,
  },
  segment: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: radius.l,
    alignItems: "center",
    justifyContent: "center",
  },
  pill: {
    position: "absolute",
    top: 4,
    bottom: 4,
    // left: 0, not 4 — onLayout reports x relative to the track's border box, so the
    // segment's own x already includes the track's 4pt padding.
    left: 0,
    backgroundColor: colors.primary,
    borderRadius: radius.l,
    // No elevation here on purpose: Android elevation also raises draw order, so a
    // lifted pill would paint over the segment labels sitting in sibling views.
  },
  label: { fontSize: 13, fontWeight: "600", color: "#7B6A5A" },
  labelOn: { color: "#FFFFFF" },
});
