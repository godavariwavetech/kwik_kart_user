import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { colors, spacing, display, type, serifBold } from "../../theme";

// Section headings were all the same anonymous 14px medium black, so no section on a
// screen outranked any other. Setting them in the bundled display serif over a short
// brass rule gives the page a spine — and reuses the face the hero already establishes
// instead of introducing a new one.
//
// `right` takes a trailing action (a "View all" link), so the heading owns the whole
// row and callers stop rebuilding that layout per screen.
//
// `rule={false}` for a heading *inside* a card: the brass rule marks a page-level
// section, and repeating it within an already-bordered box is the accessory to remove.
export default function SectionHeading({ title, right, rule = true, style }) {
  return (
    <View style={[styles.wrap, style]}>
      <View style={styles.titleCol}>
        {rule ? <View style={styles.rule} /> : null}
        <Text style={[styles.title, !rule && styles.titleCard]}>{title}</Text>
      </View>
      {right || null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: spacing.m - 4,
  },
  titleCol: { gap: 6, flexShrink: 1 },
  rule: { width: 26, height: 2, borderRadius: 1, backgroundColor: colors.gold },
  title: { ...serifBold, fontSize: display.section, color: colors.ink },
  titleCard: { fontSize: type.h1 - 2 },
});
