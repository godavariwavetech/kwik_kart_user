import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { t } from "../../i18n";

// One badge for every "built, but not switched on yet" surface — role cards, the account
// sheet — so unavailable things read the same everywhere. Deliberately grey rather than
// maroon: this marks something as unavailable, and brand colour would read as "new".
// The home module tiles deliberately do NOT use this: at 65pt a stacked badge added a
// whole row to every tile. They carry a corner clock instead and say the full sentence
// in a toast on tap.
export default function ComingSoonBadge({ style }) {
  return (
    <View style={[styles.pill, style]}>
      <Text style={styles.text}>{t("common.comingSoon")}</Text>
    </View>
  );
}

// Dim applied to the content behind the badge. Kept here so every caller fades by the
// same amount instead of picking its own.
export const DISABLED_OPACITY = 0.4;

const styles = StyleSheet.create({
  pill: {
    backgroundColor: "#EAE3D8",
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignSelf: "flex-start",
  },
  text: { fontSize: 10, fontWeight: "600", color: "#77736D" },
});
