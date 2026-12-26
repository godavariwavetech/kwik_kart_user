import React, { useRef, useState } from "react";
import { Pressable, TextInput, StyleSheet } from "react-native";

// The boxed-code interaction, lifted out of `OtpVerifyScreen` on 2026-08-10 when the auction
// group-code screen needed the same thing: a row of cells drawn over ONE off-screen TextInput,
// with the row acting as a focus proxy. Two implementations of this would have been two places
// for the caret-position bug to come back.
//
// Only the INTERACTION is shared, deliberately. Each screen still draws its own cells through
// `renderCell` — the OTP boxes are auth chrome (55x52, cream when filled, lifted when active) and
// the auction boxes are the auction board's (33x41, maroon 0.5 outline, no fill). Folding both
// into one styled component would have meant a variant flag for every difference.
//
// `sanitize` is per-screen too: OTP keeps digits (`/\D/g`), a group code keeps upper-case
// alphanumerics. It runs before the length clamp, so a paste of a formatted code still fits.
export default function CodeInput({
  length,
  value,
  onChange,
  sanitize = (v) => v,
  keyboardType = "default",
  autoCapitalize = "none",
  autoFocus = true,
  cellHeight = 52,
  style,
  renderCell,
  testID, // on the row: UI tests tap it to focus the hidden input, then type
}) {
  const inputRef = useRef(null);
  const [focused, setFocused] = useState(false);
  return (
    // Plain Pressable, not `Press`: this is a focus proxy for the hidden input, so it
    // deliberately has no press feedback of its own.
    <Pressable style={[styles.row, style]} onPress={() => inputRef.current?.focus()} testID={testID}>
      {Array.from({ length }).map((_, i) =>
        renderCell({
          index: i,
          char: value[i] || "",
          filled: !!value[i],
          // The cell awaiting input, so the caret position is unmistakable in a row of boxes
          // that have no caret of their own.
          active: focused && value.length === i,
        }),
      )}
      <TextInput
        ref={inputRef}
        style={[styles.hidden, { height: cellHeight }]}
        value={value}
        onChangeText={(v) => onChange(sanitize(v).slice(0, length))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        // iOS offers the code from an incoming SMS above the keyboard (Android reads it through
        // react-native-otp-verify instead, OtpVerifyScreen).
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        maxLength={length}
        autoFocus={autoFocus}
        caretHidden
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", position: "relative" },
  hidden: { position: "absolute", opacity: 0, width: "100%" },
});
