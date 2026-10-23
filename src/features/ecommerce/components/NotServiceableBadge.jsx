import React from "react";
import { View, Text, StyleSheet } from "react-native";
import Icon from "react-native-vector-icons/Ionicons";

// Delivery serviceability badge (2026-10-03) for product cards. Renders only when the backend
// says the item can't be delivered to the buyer (is_serviceable === 0) -- unknown (null, no buyer
// location) and serviceable (1) render nothing, so cards look exactly as before in those cases.
export const isNotServiceable = (item) => item?.is_serviceable === 0;

export default function NotServiceableBadge({ item, style }) {
  if (!isNotServiceable(item)) return null;
  return (
    <View style={[styles.badge, style]}>
      <Icon name="close-circle" size={11} color="#C62828" />
      <Text style={styles.text}>Not Serviceable</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 3,
    backgroundColor: "#FDECEA",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginBottom: 4,
  },
  text: { fontSize: 10, fontWeight: "700", color: "#C62828" },
});
