import React from "react";
import { View, Text, StyleSheet } from "react-native";
import Icon from "react-native-vector-icons/Ionicons";

// Delivery badge for Checkout's cart items (2026-10-03; checkout-only 2026-10-24). Renders only
// when the backend says the item can't be delivered to the chosen delivery address
// (is_serviceable === 0) -- unknown (null, no address yet) and deliverable (1) render nothing.
export const isNotServiceable = (item) => item?.is_serviceable === 0;

export default function NotServiceableBadge({ item, style }) {
  if (!isNotServiceable(item)) return null;
  return (
    <View style={[styles.badge, style]}>
      <Icon name="close-circle" size={11} color="#B3402F" />
      <Text style={styles.text}>Not Deliverable</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 3,
    backgroundColor: "#F8E9E6",
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginBottom: 4,
  },
  text: { fontSize: 10, fontWeight: "700", color: "#B3402F" },
});
