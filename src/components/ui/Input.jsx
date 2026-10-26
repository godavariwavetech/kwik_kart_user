import React, { useState } from "react";
import { View, Text, TextInput, StyleSheet } from "react-native";
import Icon from "react-native-vector-icons/Ionicons";
import { colors, spacing, radius } from "../../theme";

// v1 field style (mirrors the Login mobile input, Figma 2430:1147): bold dark label,
// rounded-12 bordered box, optional leading Ionicons icon. Focus tints the border and
// icon maroon — borderWidth stays 1 so the row never shifts.
// `right` is a trailing slot inside the box — a validity tick, a unit, a small action.
export default function Input({ label, icon, right, style, onFocus, onBlur, ...props }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.box, focused && styles.boxFocused]}>
        {icon ? (
          <Icon name={icon} size={16} color={focused ? colors.primary : "#1f1f1f"} />
        ) : null}
        <TextInput
          style={[styles.input, style]}
          placeholderTextColor="#7b7b7b"
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...props}
        />
        {right || null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: spacing.m },
  label: { fontSize: 14, fontWeight: "700", color: "#1f1f1f", marginBottom: spacing.s },
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: "#d6d6d6",
    borderRadius: radius.m,
    paddingHorizontal: 12,
    backgroundColor: colors.bg,
  },
  boxFocused: { borderColor: colors.primary, backgroundColor: "#FFFBFB" },
  input: { flex: 1, fontSize: 14, color: "#1f1f1f", paddingVertical: 14 },
});
