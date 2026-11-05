import React, { useEffect, useRef } from "react";
import { KeyboardAvoidingView, Keyboard, ScrollView, StyleSheet, TextInput } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Keyboard-safe hero+card wrapper, shared by Login/OTP and every long create/edit form
// (Create Pooja, Create Utsav, KYC, the admin form screens...): keeps the focused field
// visible above the keyboard by scrolling, and looks exactly like the static design when
// the keyboard is closed.
// keyboardVerticalOffset (optional): defaults to the status-bar inset, right for screens wrapped in
// a SafeAreaView with top padding. Pass 0 when the screen's header itself already pads for the
// status bar (e.g. VendorHeader) -- the default would count it twice and leave a blank strip of
// that height above the keyboard.
export default function FormScreen({ children, style, keyboardVerticalOffset }) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef(null);
  const scrollY = useRef(0);

  // behavior="padding" shrinks the viewport but ScrollView doesn't scroll on its own, so a
  // field under the keyboard stays hidden until the user scrolls manually. Bring just the
  // focused field into view above the keyboard — NOT scrollToEnd(), which on every
  // multi-field form here (Create Pooja included) jumped the whole page to the bottom on
  // every focus change, discarding wherever the user had scrolled to.
  //
  // NOT scrollResponderScrollNativeHandleToKeyboard either (the previous fix here): RN's own
  // comment on it admits "the calculations performed here assume the scroll view takes up the
  // entire screen" — it measures the field relative to the ScrollView's content and mixes that
  // with the keyboard's on-SCREEN y, which only cancels out when the ScrollView starts at y=0.
  // Every caller wraps this below a FormHeader, so it never does, and the result was every
  // field landing short by a fixed amount (the header's height) — a field "scrolls to a
  // certain point" that isn't actually under it, and the user has to scroll the rest of the
  // way by hand on every field. EventHubScreen's comment bar hit the same class of bug and
  // fixed it by working entirely in window coordinates instead of content coordinates; this is
  // that same fix (measureInWindow + a tracked scroll offset), generalised to "whichever field
  // is currently focused".
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) => {
      const focused = TextInput.State.currentlyFocusedInput?.();
      if (focused == null) return;
      const keyboardTop = e.endCoordinates.screenY;
      requestAnimationFrame(() => {
        focused.measureInWindow?.((x, y, width, height) => {
          const overlap = y + height + 24 - keyboardTop;
          if (overlap > 0) {
            scrollRef.current?.scrollTo({ y: scrollY.current + overlap, animated: true });
          }
        });
      });
    });
    return () => show.remove();
  }, []);

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      // "padding" on BOTH platforms: RN 0.83 forces edge-to-edge on Android, where the
      // manifest's adjustResize is ignored — the window never shrinks, so without KAV
      // the keyboard overlays inputs/CTAs (seen on CompleteProfile). No double-inset
      // risk since adjustResize is dead under edge-to-edge.
      behavior="padding"
      // KAV's onLayout height excludes the Screen SafeAreaView top padding, but the
      // keyboard's screenY is in full-screen coords — without this offset the padding
      // comes up short by the status-bar inset and the bottom CTA stays half-covered.
      keyboardVerticalOffset={keyboardVerticalOffset ?? insets.top}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.content, style]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onScroll={(e) => { scrollY.current = e.nativeEvent.contentOffset.y; }}
        scrollEventThrottle={16}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1 },
});
