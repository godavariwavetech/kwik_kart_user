import React from "react";
import { Pressable } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { motion } from "../../theme";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// Drop-in replacement for TouchableOpacity. TouchableOpacity's only feedback is an
// abrupt opacity fade, which is what makes taps read as dead — this presses the view
// in (scale) and adds the Android ripple users expect. Same props, so swapping a call
// site is a rename.
//
// `borderless` = round ripple that spills past the bounds (icon buttons, avatars);
// otherwise the ripple is clipped to the view. Pass `scale={1}` to keep the ripple but
// drop the press-in, e.g. for a full-width row you don't want shrinking.
export default function Press({
  children,
  style,
  disabled,
  scale = 0.97,
  borderless = false,
  rippleColor = "rgba(135, 11, 24, 0.12)",
  ...props
}) {
  const pressed = useSharedValue(0);

  const onPressIn = (e) => {
    pressed.value = withTiming(1, { duration: motion.fast });
    props.onPressIn?.(e);
  };

  const onPressOut = (e) => {
    pressed.value = withTiming(0, { duration: motion.base });
    props.onPressOut?.(e);
  };

  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * (1 - scale) }],
  }));

  return (
    <AnimatedPressable
      {...props}
      // Coerced: a caller writing `disabled={row.is_closed && !x}` yields the NUMBER 0, and
      // Fabric throws "Value for disabled cannot be cast from Double to boolean" instead of
      // treating it as falsy. One guard here covers every call site (2026-08-06).
      disabled={!!disabled}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      android_ripple={disabled ? undefined : { color: rippleColor, borderless }}
      style={[style, animated]}
    >
      {children}
    </AnimatedPressable>
  );
}
