import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated, Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';

// The app's bottom bar: a solid burgundy bar where the active tab sits in a white circle that rises
// above the bar, its label bold underneath; the other tabs are plain outline icons. The circle
// glides to the tab you press, so switching tabs is felt, not just seen.
// Used by the store tabs, the visitor Discover screens and the exhibition screens.
//
// items: [{ key, label, icon, inactiveIcon, flex?, badge?, render? }]  (a `render` item is a special
// button, such as the store's "+", that takes a slot but never becomes the active tab.)
const BAR = '#641E32';
const PAGE = '#F4ECDF';
const SOFT = '#E6CFD5';
const CIRCLE = 54;
const LIFT = 22; // how far the circle rises above the bar

export default function GlowTabBar({ items, activeKey, onPress }) {
  const insets = useSafeAreaInsets();
  const [layouts, setLayouts] = useState({}); // key -> { x, w } inside the bar row
  const x = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const placed = useRef(false);
  const lastKey = useRef(activeKey);

  const active = items.find((i) => i.key === activeKey && !i.render);
  const lay = layouts[activeKey];
  const target = lay ? lay.x + lay.w / 2 - CIRCLE / 2 : null;

  // Glide the circle to the pressed tab; the first placement is instant (no slide in from the left).
  useEffect(() => {
    if (target == null) return;
    if (!placed.current) {
      x.setValue(target);
      placed.current = true;
      return;
    }
    // A smooth glide that settles without overshooting (no bounce).
    Animated.timing(x, { toValue: target, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [target, x]);

  // The icon inside the circle pops each time the active tab changes.
  useEffect(() => {
    if (lastKey.current === activeKey) return;
    lastKey.current = activeKey;
    pop.setValue(0.85);
    Animated.timing(pop, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [activeKey, pop]);

  const onLayout = (key) => (e) => {
    const { x: lx, width } = e.nativeEvent.layout;
    setLayouts((cur) => (cur[key] && cur[key].x === lx && cur[key].w === width ? cur : { ...cur, [key]: { x: lx, w: width } }));
  };

  return (
    <View style={styles.outer}>
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {active && target != null ? (
          <Animated.View pointerEvents="none" style={[styles.circle, { transform: [{ translateX: x }] }]}>
            <Animated.View style={{ transform: [{ scale: pop }] }}>
              <Icon name={active.icon} size={24} color={BAR} />
            </Animated.View>
          </Animated.View>
        ) : null}
        {items.map((it) => {
          if (it.render) {
            return <View key={it.key} style={styles.item} onLayout={onLayout(it.key)}>{it.render()}</View>;
          }
          const on = it.key === activeKey;
          return (
            <TouchableOpacity
              key={it.key}
              style={[styles.item, it.flex ? { flex: it.flex } : null]}
              activeOpacity={0.8}
              onLayout={onLayout(it.key)}
              onPress={() => onPress(it.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={it.label}
            >
              <View style={styles.slot}>
                <Icon name={it.inactiveIcon || it.icon} size={22} color={SOFT} style={on ? styles.hidden : null} />
                {it.badge ? (
                  <View style={styles.badge}><Text style={styles.badgeText}>{it.badge > 9 ? '9+' : it.badge}</Text></View>
                ) : null}
              </View>
              <Text style={[styles.label, on && styles.labelOn]} numberOfLines={1}>{it.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The top strip is part of the bar's own box and takes the page colour, so the raised circle reads
  // as sitting between page and bar.
  outer: { backgroundColor: PAGE, paddingTop: LIFT },
  bar: {
    flexDirection: 'row',
    backgroundColor: BAR,
    paddingTop: 8,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    elevation: 12,
    shadowColor: '#2B1A1F',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -3 },
  },
  item: { flex: 1, alignItems: 'center', paddingBottom: 2 },
  slot: { height: 30, width: 60, alignItems: 'center', justifyContent: 'center' },
  hidden: { opacity: 0 },
  circle: {
    position: 'absolute',
    left: 0,
    top: -LIFT + 6,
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
