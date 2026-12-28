import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet, Animated, Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';

// The app's bottom bar: a solid burgundy bar where the active tab sits in a white circle that rises
// above the bar, its label bold underneath; the other tabs are plain outline icons.
//
// Feel (taken from the reference video): pressing a tab dips its icon, then the old circle shrinks
// away on the spot while the new tab's circle springs up from below with a small bounce. There is no
// slide between tabs -- each tab owns its circle.
//
// items: [{ key, label, icon, inactiveIcon, flex?, badge?, render? }]  (a `render` item is a special
// button, such as the store's "+", that takes a slot but never becomes the active tab.)
const BAR = '#641E32';
const PAGE = '#F4ECDF';
const SOFT = '#E6CFD5';
const CIRCLE = 54;
const LIFT = 22; // how far the circle rises above the bar

function Item({ item, active, onPress }) {
  const pop = useRef(new Animated.Value(active ? 1 : 0)).current; // 0 = no circle, 1 = full circle
  const press = useRef(new Animated.Value(1)).current; // the icon's dip while a finger is down
  const first = useRef(true);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (active) {
      // Springs past 1 and settles: the little bounce.
      Animated.spring(pop, { toValue: 1, useNativeDriver: true, friction: 4.5, tension: 150 }).start();
    } else {
      Animated.timing(pop, { toValue: 0, duration: 150, easing: Easing.in(Easing.quad), useNativeDriver: true }).start();
    }
  }, [active, pop]);

  const circleStyle = {
    opacity: pop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
    transform: [
      { translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) },
      { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) },
    ],
  };
  // The bar icon is only there while there is no circle.
  const iconOpacity = pop.interpolate({ inputRange: [0, 0.3], outputRange: [1, 0], extrapolate: 'clamp' });

  const down = () => Animated.timing(press, { toValue: 0.72, duration: 90, useNativeDriver: true }).start();
  const up = () => Animated.spring(press, { toValue: 1, useNativeDriver: true, friction: 3.5, tension: 220 }).start();

  return (
    <Pressable
      style={[styles.item, item.flex ? { flex: item.flex } : null]}
      onPress={onPress}
      onPressIn={down}
      onPressOut={up}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={item.label}
      testID={`tab-${item.label}`}
    >
      <View style={styles.slot}>
        <Animated.View style={{ opacity: iconOpacity, transform: [{ scale: press }] }}>
          <Icon name={item.inactiveIcon || item.icon} size={22} color={SOFT} />
        </Animated.View>
        <Animated.View pointerEvents="none" style={[styles.circle, circleStyle]}>
          <Animated.View style={{ transform: [{ scale: press }] }}>
            <Icon name={item.icon} size={24} color={BAR} />
          </Animated.View>
        </Animated.View>
        {item.badge ? (
          <View style={styles.badge}><Text style={styles.badgeText}>{item.badge > 9 ? '9+' : item.badge}</Text></View>
        ) : null}
      </View>
      <Text style={[styles.label, active && styles.labelOn]} numberOfLines={1}>{item.label}</Text>
    </Pressable>
  );
}

export default function GlowTabBar({ items, activeKey, onPress }) {
  const insets = useSafeAreaInsets();
  // The bar answers the tap at once (the circle starts springing in this very frame) and only then
  // hands over to navigation, whose screen mounting can keep the JS thread busy for a moment. Without
  // this the bounce waited for the new screen to be ready, which felt like lag.
  const [sel, setSel] = useState(activeKey);
  const latest = useRef(activeKey);
  latest.current = activeKey;
  useEffect(() => { setSel(activeKey); }, [activeKey]);
  const choose = (key) => {
    if (key === latest.current) return onPress(key);
    setSel(key);
    // Let the animation start on screen first, then navigate.
    requestAnimationFrame(() => requestAnimationFrame(() => onPress(key)));
    // If navigation did not actually move to that tab (blocked / cancelled), fall back to the real one.
    setTimeout(() => setSel(latest.current), 900);
    return undefined;
  };
  return (
    <View style={styles.outer} pointerEvents="box-none">
      {/* The gradient is a background layer, not the bar's container: on iOS LinearGradient's layer has
          masksToBounds = YES, which cut off the top of the raised active circle. */}
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        <LinearGradient
          pointerEvents="none"
          colors={['#7C2A42', '#641E32', '#4A1424']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {items.map((it) => (it.render
          ? <View key={it.key} style={styles.item}>{it.render()}</View>
          : <Item key={it.key} item={it} active={it.key === sel} onPress={() => choose(it.key)} />))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The strip above the bar holds the raised circle. It is pulled up over the screen's content (marginTop)
  // instead of taking room of its own, so the content runs right down to the bar with no gap, and it
  // lets touches through (box-none) so nothing under it is blocked.
  outer: { paddingTop: LIFT, marginTop: -LIFT },
  bar: {
    flexDirection: 'row',
    backgroundColor: BAR, // under the gradient; also gives the iOS shadow its shape
    paddingTop: 8,
    elevation: 12,
    shadowColor: '#2B1A1F',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -3 },
  },
  item: { flex: 1, alignItems: 'center', paddingBottom: 2 },
  slot: { height: 30, width: 60, alignItems: 'center', justifyContent: 'center' },
  circle: {
    position: 'absolute',
    top: -LIFT - 2,
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    backgroundColor: '#FFFFFF',
    borderWidth: 4,
    borderColor: PAGE,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 14,
    shadowColor: '#2B1A1F',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  label: { fontSize: 11, fontWeight: '500', color: SOFT, marginTop: 6 },
  labelOn: { color: '#FFFFFF', fontWeight: '700', marginTop: 12 },
  badge: {
    position: 'absolute',
    top: -2,
    right: 10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: '#BD96A1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 9.5, fontWeight: '700', color: '#2B1A1F' },
});
