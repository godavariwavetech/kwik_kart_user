import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';

// The app's bottom bar: a solid burgundy bar where the active tab lifts into a white circle that
// rises above the bar, its label bold underneath; the other tabs are plain outline icons.
// Used by the store tabs, the visitor Discover screens and the exhibition home, so all three look
// and move the same.
//
// items: [{ key, label, icon, inactiveIcon, flex?, badge?, onPress? }]  (a custom `render` item may
// be given for a special button, such as the store's "+").
const BAR = '#641E32';
const PAGE = '#F4ECDF';
const SOFT = '#E6CFD5';
const CIRCLE = 54;
const LIFT = 22; // how far the circle rises above the bar

function Item({ item, active, onPress }) {
  const pop = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(pop, { toValue: active ? 1 : 0, useNativeDriver: true, friction: 6, tension: 120 }).start();
  }, [active, pop]);
  const lift = pop.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });
  const scale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] });
  return (
    <TouchableOpacity
      style={[styles.item, item.flex ? { flex: item.flex } : null]}
      activeOpacity={0.8}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={item.label}
    >
      <View style={styles.slot}>
        {active ? (
          <Animated.View style={[styles.circle, { opacity: pop, transform: [{ translateY: lift }, { scale }] }]}>
            <Icon name={item.icon} size={24} color={BAR} />
          </Animated.View>
        ) : (
          <Icon name={item.inactiveIcon || item.icon} size={22} color={SOFT} />
        )}
        {item.badge ? (
          <View style={styles.badge}><Text style={styles.badgeText}>{item.badge > 9 ? '9+' : item.badge}</Text></View>
        ) : null}
      </View>
      <Text style={[styles.label, active && styles.labelOn]} numberOfLines={1}>{item.label}</Text>
    </TouchableOpacity>
  );
}

export default function GlowTabBar({ items, activeKey, onPress }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.outer}>
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
        {items.map((it) => (it.render
          ? <React.Fragment key={it.key}>{it.render()}</React.Fragment>
          : <Item key={it.key} item={it} active={it.key === activeKey} onPress={() => onPress(it.key)} />))}
      </View>
    </View>
  );
}

export const GLOW_BAR = BAR;

const styles = StyleSheet.create({
  // The top strip is part of the bar's own box (so the raised circle's whole area takes touches) and
  // takes the page colour, so the circle reads as sitting between page and bar.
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
    elevation: 6,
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
