import React, { useEffect, useState } from "react";
import { View, StyleSheet } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import LinearGradient from "react-native-linear-gradient";
import { colors, spacing, radius, elevation } from "../../theme";

// Placeholder blocks shown while a screen's first payload is in flight. Built on
// reanimated + react-native-linear-gradient (both already dependencies) rather than
// react-native-skeleton-placeholder, which needs @react-native-masked-view and would
// force an app rebuild.
//
// A highlight sweeps left-to-right instead of the whole block pulsing: a pulse reads as
// "this thing is blinking", a sweep reads as "this is loading". The sweep runs on the UI
// thread, so many blocks on one screen stay cheap.
const SWEEP_MS = 1100;

export default function Skeleton({ width, height = 12, radius: r = radius.s, style }) {
  // The sweep needs a pixel width to travel across, and `width` is often "100%".
  const [measured, setMeasured] = useState(0);
  const x = useSharedValue(0);

  useEffect(() => {
    if (!measured) return;
    x.value = 0;
    x.value = withRepeat(
      withTiming(1, { duration: SWEEP_MS, easing: Easing.inOut(Easing.quad) }),
      -1,
      false,
    );
  }, [measured, x]);

  const sweep = useAnimatedStyle(() => ({
    transform: [{ translateX: -measured + x.value * (measured * 2) }],
  }));

  return (
    <View
      onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}
      style={[{ width, height, borderRadius: r }, styles.block, style]}
    >
      {measured ? (
        <Animated.View style={[StyleSheet.absoluteFill, sweep]}>
          <LinearGradient
            colors={["transparent", "rgba(255,255,255,0.55)", "transparent"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

// Repeating card rows — the shape most list screens settle into once loaded.
export function SkeletonList({ rows = 5, height = 72, style }) {
  return (
    <View style={[styles.list, style]}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} width="100%" height={height} radius={radius.m} />
      ))}
    </View>
  );
}

// The context card most devotee screens open with — the Utsav on Donations, the temple on
// Poojas, the event on RSVP. Drawn at the height the real one settles at, so the sections
// under it do not slide up when it lands (2026-07-31).
export function SkeletonHero({ height = 132, style }) {
  return <Skeleton width="100%" height={height} radius={radius.l} style={style} />;
}

// A section heading, empty: the brass rule and the serif title it sits under. Cheap, and it
// is what makes a loading screen keep the page's spine instead of becoming a stack of
// anonymous blocks — the thing that made these screens feel structureless.
export function SkeletonHeading({ style }) {
  return (
    <View style={[styles.heading, style]}>
      <Skeleton width={26} height={2} radius={1} />
      <Skeleton width={132} height={16} />
    </View>
  );
}

// The admin manage card, drawn empty (2026-07-31). Every Manage* list rendered `null` while
// its first payload was in flight, so the screen arrived as a blank page under a full header
// and then snapped into content — which reads as broken rather than loading.
//
// A real card outline with grey bars inside it, not a plain block: the surface, the radius
// and the divider above the actions are already correct when the data lands, so the only
// thing that changes is the text filling in. That is what stops the jump.
export function SkeletonCards({ rows = 4, lines = 2, art = false, actions = true, style }) {
  return (
    <View style={[styles.list, style]}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.card}>
          <View style={styles.cardTop}>
            {art ? <Skeleton width={56} height={56} radius={radius.s} /> : null}
            <View style={styles.cardBody}>
              {/* Title, then progressively shorter meta lines — an even stack of equal bars
                  reads as a table, not as a card with a heading. */}
              <Skeleton width="62%" height={14} />
              {Array.from({ length: lines }, (_l, l) => (
                <Skeleton key={l} width={`${46 - l * 12}%`} height={10} />
              ))}
            </View>
            <Skeleton width={54} height={18} radius={radius.pill} />
          </View>
          {actions ? (
            <View style={styles.cardActions}>
              <Skeleton width={52} height={11} />
              <Skeleton width={44} height={11} />
              <Skeleton width={48} height={11} />
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // overflow hidden keeps the sweep inside the block's rounded corners.
  block: { backgroundColor: colors.skeleton, overflow: "hidden" },
  list: { gap: spacing.m, paddingTop: spacing.m },
  // Matches SectionHeading's own rule-over-title stack and bottom gap, so the heading does
  // not shift when the real one replaces it.
  heading: { gap: 6, marginTop: spacing.m, marginBottom: spacing.m - 4 },

  // Deliberately the same surface / radius / padding / elevation as the cards these stand
  // in for, so the card does not resize or restyle when the data arrives — which now means
  // the card recipe: warm hairline + the whisper shade (2026-08-01).
  card: {
    backgroundColor: colors.bg,
    borderRadius: radius.m,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: spacing.m,
    gap: spacing.s,
    ...elevation.soft,
  },
  cardTop: { flexDirection: "row", alignItems: "flex-start", gap: spacing.s },
  cardBody: { flex: 1, gap: 8 },
  cardActions: {
    flexDirection: "row",
    gap: spacing.l,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.s + 2,
  },
});
