import React, { useEffect, useMemo, useRef } from 'react';
import { View, Animated, Easing, StyleSheet, Dimensions } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

const { width: W, height: H } = Dimensions.get('window');
const CONFETTI = ['#641E32', '#BD96A1', '#F4ECDF', '#8C5A69', '#E3C7CF', '#4E7D5B'];

// "Order placed" celebration: the circle pops in, the tick draws in with a bounce, a ripple ring
// spreads out from it and confetti bursts from behind it, then drifts down the screen.
export function SuccessBurst({ color = '#4E7D5B', size = 84 }) {
  const pop = useRef(new Animated.Value(0)).current;
  const tick = useRef(new Animated.Value(0)).current;
  const ripple = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.spring(pop, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
      Animated.parallel([
        Animated.spring(tick, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }),
        Animated.timing(ripple, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]),
    ]).start();
  }, [pop, tick, ripple]);
  const ring = (delay) => ({
    opacity: ripple.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.5 - delay, 0] }),
    transform: [{ scale: ripple.interpolate({ inputRange: [0, 1], outputRange: [1, 2.1 + delay * 2] }) }],
  });
  return (
    <View style={{ width: size * 2, height: size * 2, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[styles.ring, { width: size, height: size, borderRadius: size / 2, borderColor: color }, ring(0)]} />
      <Animated.View style={[styles.ring, { width: size, height: size, borderRadius: size / 2, borderColor: color }, ring(0.15)]} />
      <Animated.View
        style={{
          width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center',
          transform: [{ scale: pop }],
        }}
      >
        <Animated.View style={{ opacity: tick, transform: [{ scale: tick.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }) }] }}>
          <Icon name="checkmark" size={size * 0.55} color="#FFFFFF" />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

// Confetti over the whole screen (touches pass through): a burst out of the tick, then it falls.
export function Confetti({ originY = H * 0.3, count = 46 }) {
  const t = useRef(new Animated.Value(0)).current;
  const bits = useMemo(
    () => Array.from({ length: count }, (_, i) => {
      const a = Math.random() * Math.PI * 2;
      const r = 70 + Math.random() * 150;
      return {
        key: i,
        color: CONFETTI[i % CONFETTI.length],
        w: 6 + Math.random() * 6,
        h: 8 + Math.random() * 8,
        round: Math.random() > 0.7,
        bx: Math.cos(a) * r,
        by: Math.sin(a) * r * 0.8 - 30,
        fx: Math.cos(a) * r * 1.2 + (Math.random() - 0.5) * 60,
        fall: H * 0.55 + Math.random() * H * 0.3,
        spin: (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 540),
        delay: Math.random() * 0.12,
      };
    }),
    [count],
  );
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 3600, easing: Easing.linear, useNativeDriver: true }).start();
  }, [t]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {bits.map((b) => {
        const d = b.delay;
        const burst = [d, d + 0.18, 1];
        const translateX = t.interpolate({ inputRange: [0, d, d + 0.18, 1], outputRange: [0, 0, b.bx, b.fx] });
        const translateY = t.interpolate({ inputRange: [0, d, d + 0.18, 1], outputRange: [0, 0, b.by, b.by + b.fall] });
        const opacity = t.interpolate({ inputRange: [0, d, d + 0.03, 0.85, 1], outputRange: [0, 0, 1, 1, 0] });
        const rotate = t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${b.spin}deg`] });
        void burst;
        return (
          <Animated.View
            key={b.key}
            style={{
              position: 'absolute', left: W / 2 - b.w / 2, top: originY,
              width: b.w, height: b.h, borderRadius: b.round ? b.w / 2 : 2, backgroundColor: b.color, opacity,
              transform: [{ translateX }, { translateY }, { rotate }],
            }}
          />
        );
      })}
    </View>
  );
}

// Fades and lifts its children in after `delay` ms.
export function Reveal({ delay = 0, children, style }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 420, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v, delay]);
  return (
    <Animated.View
      style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  ring: { position: 'absolute', borderWidth: 3 },
});
