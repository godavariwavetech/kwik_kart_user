import React, { useEffect, useState } from "react";
import { Image, Keyboard, StyleSheet, useWindowDimensions } from "react-native";
import authBg from "../../assets/auth-bg.png";

// Full-bleed art behind Login and OTP (Figma 2515:6043 / 2515:6107).
//
// The asset is the whole splash artwork — Utsav logo, tagline, marigolds — but only its
// bottom band (temples, water, diyas, "A Divine Experience Awaits") is ever meant to be
// seen; the hero and the card cover the rest.
//
// In Figma that works by accident: the image is 853x1844 (0.4626) and the design frame is
// 394x852 (0.4624), so `cover` fits it almost exactly. Real devices are not that ratio —
// a 20:9 phone is ~0.443 — and `cover` then re-centres the art, pushing the logo down into
// the gap below the card. So don't rely on `cover` to place it: size it by width and pin
// it to the bottom, which puts the band on the bottom edge on any screen. Whatever
// overflows the top is the logo half, and that is hidden behind the hero anyway.
const ART_W = 853;
const ART_H = 1844;

// Hidden while the keyboard is up. The art is pinned to the true window bottom (Android is
// edge-to-edge in RN 0.83, so the window never shrinks for the keyboard), and the card sits
// on a transparent scroll view — so with the keyboard open its tagline band shows through
// in the gap just above the keyboard and paints over the focused input. Dropping the art
// while typing leaves Screen's white behind the card instead; the top hero/peach panel are
// separate opaque layers, so only the decorative lower band goes.
function useKeyboardVisible() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setVisible(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

export default function AuthBackground() {
  const { width } = useWindowDimensions();
  if (useKeyboardVisible()) return null;
  return (
    <Image
      source={authBg}
      style={[styles.art, { width, height: width * (ART_H / ART_W) }]}
      resizeMode="cover"
      pointerEvents="none"
    />
  );
}

const styles = StyleSheet.create({
  art: { position: "absolute", left: 0, bottom: 0 },
});
