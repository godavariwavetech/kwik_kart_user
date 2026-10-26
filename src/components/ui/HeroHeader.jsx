import React from "react";
import { Image, StyleSheet, useWindowDimensions } from "react-native";

// Figma frame 2430:1139 — width/height = 1470/1070. Computed explicitly (not via the
// `aspectRatio` style) so the box is always exactly this ratio and never flex-grown by an
// ancestor — on tall devices the leftover space must land below the card, not stretch the art.
const ART_RATIO = 1470 / 1070;

// Festive hero banner reused at the top of Login/Welcome/Join. `source` defaults to the
// login hero but callers (e.g. Welcome, with its own art at the same 1470x1070 ratio) can
// override it rather than duplicating this component.
export default function HeroHeader({ source }) {
  const { width } = useWindowDimensions();
  return (
    <Image
      source={source || require("../../assets/hero.png")}
      style={[styles.hero, { width, height: width / ART_RATIO }]}
      resizeMode="cover"
    />
  );
}

const styles = StyleSheet.create({
  hero: { alignSelf: "stretch" },
});
