import React from "react";
import { Text, ActivityIndicator, StyleSheet } from "react-native";
import Press from "./Press";
import { colors, radius, elevation } from "../../theme";

export default function Button({
  title,
  onPress,
  loading,
  disabled,
  variant = "primary",
  style,
  textStyle,
}) {
  const outline = variant === "outline";
  return (
    <Press
      style={[
        styles.btn,
        outline ? styles.outline : elevation.low,
        (disabled || loading) && styles.dim,
        style,
      ]}
      // A filled maroon button needs a light ripple; an outline one sits on white.
      rippleColor={outline ? "rgba(100, 30, 50, 0.10)" : "rgba(255, 255, 255, 0.24)"}
      onPress={onPress}
      disabled={disabled || loading}
    >
      {loading ? (
        <ActivityIndicator color={outline ? colors.primary : "#FFFFFF"} />
      ) : (
        <Text style={[styles.label, outline && { color: colors.primary }, textStyle]}>{title}</Text>
      )}
    </Press>
  );
}

const styles = StyleSheet.create({
  // Figma v1 button (nodes 2430:1155 / 2430:1188): p-12, rounded-12, 14px bold.
  btn: {
    backgroundColor: colors.primary,
    borderRadius: radius.m,
    padding: 12,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden", // clip the ripple to the rounded corners
  },
  outline: { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.primary },
  dim: { opacity: 0.5 },
  label: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
});
