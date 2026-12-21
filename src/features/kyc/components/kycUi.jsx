import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { useNavigation } from "@react-navigation/native";
import Icon from "react-native-vector-icons/Ionicons";
import Press from "../../../components/ui/Press";
import { colors, spacing, radius, elevation } from "../../../theme";

// Shared chrome for the KYC wizard (Figma KYC section 2551:5467).

// Back arrow + maroon title + "Step n of 3" + an optional right pill (Save Draft / View
// Details). Same shape as the pooja and create-event headers, kept separate because the
// step counter is specific to this flow.
export function KycHeader({ title, step, right }) {
  const navigation = useNavigation();
  return (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        <Press
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          borderless
          scale={0.85}
        >
          <Icon name="arrow-back" size={22} color="#B3402F" />
        </Press>
        <View>
          <Text style={styles.headerTitle}>{title}</Text>
          {step ? <Text style={styles.headerStep}>{step}</Text> : null}
        </View>
      </View>
      {right || null}
    </View>
  );
}

// Outlined pill used for Save Draft and View Details.
export function HeaderPill({ icon = "clipboard-outline", label, onPress }) {
  return (
    <Press style={styles.pill} scale={0.94} onPress={onPress}>
      <Icon name={icon} size={15} color={colors.primary} />
      <Text style={styles.pillText}>{label}</Text>
    </Press>
  );
}

// Field label with the design's red required marker.
export function FieldLabel({ children, required }) {
  return (
    <Text style={styles.fieldLabel}>
      {children}
      {required ? <Text style={styles.req}> *</Text> : null}
    </Text>
  );
}

// Tinted note strip — the "Your data is secure" block and the review screen's banner.
export function NoteCard({ icon, title, body, tone = "info" }) {
  const warn = tone === "warn";
  return (
    <View style={[styles.note, warn && styles.noteWarn]}>
      <View style={[styles.noteBadge, warn && styles.noteBadgeWarn]}>
        <Icon name={icon} size={18} color={warn ? "#8A6D3B" : colors.primary} />
      </View>
      <View style={styles.noteBody}>
        <Text style={[styles.noteTitle, warn && styles.noteTitleWarn]}>{title}</Text>
        {body ? <Text style={styles.noteText}>{body}</Text> : null}
      </View>
    </View>
  );
}

// One reviewed value on the Review & Submit screen: badge, label over value, chevron.
export function ReviewRow({ icon, label, value, onPress }) {
  return (
    <Press style={styles.reviewRow} scale={onPress ? 0.99 : 1} disabled={!onPress} onPress={onPress}>
      <View style={styles.reviewBadge}>
        <Icon name={icon} size={17} color={colors.primary} />
      </View>
      <View style={styles.reviewBody}>
        <Text style={styles.reviewLabel}>{label}</Text>
        <Text style={styles.reviewValue} numberOfLines={1}>
          {value || "—"}
        </Text>
      </View>
      {onPress ? <Icon name="chevron-forward" size={16} color="#7D6F70" /> : null}
    </Press>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.m,
    paddingVertical: 12,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 12, flexShrink: 1 },
  headerTitle: { fontSize: 16, fontWeight: "700", color: "#B3402F" },
  headerStep: { fontSize: 12, color: "#2B1A1F", marginTop: 2 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.s,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#F6EBD6",
    overflow: "hidden",
  },
  pillText: { fontSize: 12, fontWeight: "500", color: colors.ink },

  fieldLabel: { fontSize: 14, fontWeight: "700", color: "#2B1A1F", marginBottom: spacing.s },
  req: { color: colors.primary },

  note: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: "#F8E9E6",
    borderRadius: radius.m,
    padding: 12,
  },
  noteWarn: { backgroundColor: "#F6EBD6" },
  noteBadge: { backgroundColor: "#F8E9E6", borderRadius: radius.pill, padding: 6, alignSelf: "flex-start" },
  noteBadgeWarn: { backgroundColor: "#F6EBD6" },
  noteBody: { flex: 1, gap: 3 },
  noteTitle: { fontSize: 14, fontWeight: "700", color: colors.primary },
  noteTitleWarn: { color: "#8A6D3B" },
  noteText: { fontSize: 12, color: "#7D6F70", lineHeight: 17 },

  reviewRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.hairline,
  },
  reviewBadge: { backgroundColor: "#F8E9E6", borderRadius: radius.s, padding: 7 },
  reviewBody: { flex: 1, gap: 2 },
  reviewLabel: { fontSize: 11, color: "#7D6F70" },
  reviewValue: { fontSize: 14, fontWeight: "500", color: colors.ink },
});

export const kycCardStyle = {
  backgroundColor: colors.bg,
  borderWidth: 1,
  borderColor: colors.hairline,
  borderRadius: radius.l,
  paddingHorizontal: spacing.m,
  paddingVertical: spacing.s,
  ...elevation.soft,
};
