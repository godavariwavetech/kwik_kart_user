import React from "react";
import { View, StyleSheet } from "react-native";
import Press from "./Press";
import { colors, radius, spacing, elevation } from "../../theme";

// The surface every raised block sits on. Before this, each screen hand-rolled its own
// shadowOffset/shadowOpacity, so no two cards matched. Pass `onPress` and it becomes
// tappable (press-scale + ripple) without a second component.
export default function Card({ level = "low", style, onPress, children, ...props }) {
  const Wrap = onPress ? Press : View;
  return (
    <Wrap style={[styles.card, elevation[level], style]} onPress={onPress} {...props}>
      {children}
    </Wrap>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.bg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
    borderRadius: radius.l,
    padding: spacing.m,
  },
});
