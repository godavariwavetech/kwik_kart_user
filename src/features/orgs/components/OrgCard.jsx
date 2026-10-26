import React from "react";
import { Image, View, Text, StyleSheet } from "react-native";
import { FadeInDown } from "react-native-reanimated";
import Icon from "react-native-vector-icons/Ionicons";
import Press from "../../../components/ui/Press";
import { colors, spacing, type, radius, elevation, motion } from "../../../theme";

export const ORG_TYPES = { 1: "Temple", 2: "Society", 3: "Trust", 4: "Association", 5: "Club", 6: "Community", 7: "Super Mart" };
const MEMBERSHIP = { 1: "Pending", 2: "Member" };

// Compact row rather than the old 110pt banner + giant initial, which dominated the
// screen and read as a placeholder. Logo (or initial) left, details right, chevron —
// the same shape as the module and prasadam rows elsewhere in the app.
// `index` only drives the staggered entry — the list passes its row index. Capped
// because FlatList remounts rows scrolled back into view, and an uncapped delay would
// leave a row far down the list invisible for over a second.
export default function OrgCard({ org, onPress, index = 0 }) {
  const image = org.banner_image || org.logo;
  const membership = MEMBERSHIP[org.membership_status];
  return (
    <Press
      style={styles.card}
      onPress={onPress}
      scale={0.98}
      entering={FadeInDown.delay(Math.min(index, 8) * motion.stagger).duration(motion.base)}
    >
      {image ? (
        <Image source={{ uri: image }} style={styles.logo} />
      ) : (
        <View style={[styles.logo, styles.placeholder]}>
          <Text style={styles.initial}>{(org.org_name || "?").charAt(0).toUpperCase()}</Text>
        </View>
      )}
      <View style={styles.info}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1}>
            {org.org_name}
          </Text>
          {org.is_verified ? <Icon name="checkmark-circle" size={15} color={colors.success} /> : null}
        </View>
        <Text style={styles.meta} numberOfLines={1}>
          {ORG_TYPES[org.org_type] || ""}
          {org.city ? ` · ${org.city}` : ""}
        </Text>
        {membership ? (
          <View style={[styles.badge, org.membership_status === 1 && styles.badgePending]}>
            <Text
              style={[styles.badgeText, org.membership_status === 1 && styles.badgeTextPending]}
            >
              {membership}
            </Text>
          </View>
        ) : null}
      </View>
      <Icon name="chevron-forward" size={18} color="#B9B2A8" />
    </Press>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.m,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EFE9E0",
    borderRadius: radius.m,
    padding: 12,
    marginBottom: spacing.m,
    overflow: "hidden",
    ...elevation.soft,
  },
  logo: { width: 56, height: 56, borderRadius: radius.m, backgroundColor: colors.border },
  placeholder: { alignItems: "center", justifyContent: "center", backgroundColor: "#F3E7E8" },
  initial: { fontSize: 24, fontWeight: "700", color: colors.primary },
  info: { flex: 1, gap: 3 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  name: { fontSize: type.body, fontWeight: "700", color: colors.text, flexShrink: 1 },
  meta: { fontSize: type.small, color: colors.textMuted },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: "#F3E7E8",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 2,
  },
  badgePending: { backgroundColor: "#FDF1DC" },
  badgeText: { fontSize: 10, fontWeight: "700", color: colors.primary },
  badgeTextPending: { color: "#96660B" },
});
