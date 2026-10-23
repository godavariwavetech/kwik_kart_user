import React from "react";
import { View, Text, StatusBar, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import Icon from "react-native-vector-icons/Ionicons";
import Press from "./Press";
import { colors, spacing, type } from "../../theme";

// RULE: every screen renders inside this wrapper. RN core SafeAreaView is a no-op on
// Android, and RN 0.83 is edge-to-edge — without the safe-area-context insets, content
// lands under the status bar and bottom buttons hide behind the navigation bar. Both
// edges are on by default. Opt-outs must be explicit: hero screens that paint under the
// status bar pass edges={[]}; tab screens pass edges={["top"]} (the tab bar already
// sits above the navigation bar, so a bottom inset there would double up).
export default function Screen({ title, back, right, padded = true, edges = ["top", "bottom"], bg, children }) {
  const navigation = useNavigation();
  return (
    <SafeAreaView style={[styles.safe, bg && { backgroundColor: bg }]} edges={edges}>
      {/* This is a white surface, so it needs dark status-bar icons. Without this the style
          leaks in from whichever screen is still mounted underneath — the home header sets
          light-content and never unmounts, so the clock and battery were white on white here
          (2026-07-29). RN merges StatusBar props across mounted instances, so declaring only
          barStyle keeps App.jsx's translucent/transparent. */}
      <StatusBar barStyle="dark-content" />
      {title ? (
        <View style={styles.header}>
          {back ? (
            <Press
              onPress={() => navigation.goBack()}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              borderless
              scale={0.85}
            >
              <Icon name="arrow-back" size={24} color={colors.text} />
            </Press>
          ) : null}
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {right || null}
        </View>
      ) : null}
      <View style={[styles.body, padded && { paddingHorizontal: spacing.m }]}>{children}</View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // Cream, not white (2026-08-01). EventHub and Donations already stood on cream while every
  // Screen-based page stood on white, so their cards had no ground to sit on — which is why
  // those screens reached for a grey `surface` fill to get an edge at all. One warm ground
  // app-wide, and a white card with a hairline reads as a card everywhere.
  safe: { flex: 1, backgroundColor: colors.cream },
  header: { flexDirection: "row", alignItems: "center", padding: spacing.m, gap: spacing.s },
  title: { fontSize: type.title, fontWeight: "700", color: colors.text, flex: 1 },
  body: { flex: 1 },
});
