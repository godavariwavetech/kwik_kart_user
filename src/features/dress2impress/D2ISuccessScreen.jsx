import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { D, SERIF } from './d2i';
import { PrimaryButton, Wave } from './D2IUi';

// "Entry submitted": a short order-placed style celebration, then Your Performance (the entry just made).
const AUTO_MS = 2600;

export default function D2ISuccessScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { contest, entry } = route.params || {};
  const pop = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const text = useRef(new Animated.Value(0)).current;
  const done = useRef(false);

  const next = () => {
    if (done.current) return;
    done.current = true;
    navigation.replace('D2IPerformance', { contest, entry });
  };

  useEffect(() => {
    Animated.sequence([
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 70, useNativeDriver: true }),
      Animated.timing(text, { toValue: 1, duration: 380, useNativeDriver: true }),
    ]).start();
    const loop = Animated.loop(Animated.timing(ring, { toValue: 1, duration: 1100, easing: Easing.out(Easing.ease), useNativeDriver: true }));
    loop.start();
    const t = setTimeout(next, AUTO_MS);
    return () => { clearTimeout(t); loop.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ringScale = ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] });
  const ringOpacity = ring.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] });

  return (
    <View style={[styles.page, { paddingTop: insets.top + 40, paddingBottom: insets.bottom }]}>
      <View style={styles.center}>
        <View style={styles.badge}>
          <Animated.View style={[styles.ring, { transform: [{ scale: ringScale }], opacity: ringOpacity }]} />
          <Animated.View style={[styles.circle, { transform: [{ scale: pop }] }]}>
            <MaterialCommunityIcons name="check-bold" size={54} color="#FFFFFF" />
          </Animated.View>
        </View>
        <Animated.View style={{ alignItems: 'center', opacity: text, transform: [{ translateY: text.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>
          <Text style={styles.title}>Entry Submitted!</Text>
          <Text style={styles.sub}>Your look is in {contest?.title ? `"${contest.title}"` : 'the contest'}.</Text>
          {entry?.entry_code ? <View style={styles.chip}><Text style={styles.chipText}>Entry ID {entry.entry_code}</Text></View> : null}
          <Text style={styles.hint}>Opening your performance…</Text>
        </Animated.View>
      </View>
      <View style={{ paddingHorizontal: 22 }}>
        <PrimaryButton label="View Your Performance" icon="chart-line" onPress={next} />
      </View>
      <Wave height={64 + insets.bottom} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: D.paper },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  badge: { width: 130, height: 130, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 110, height: 110, borderRadius: 55, backgroundColor: D.burgundy },
  circle: { width: 110, height: 110, borderRadius: 55, backgroundColor: D.burgundy, alignItems: 'center', justifyContent: 'center', shadowColor: D.burgundy, shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  title: { ...SERIF, fontSize: 30, fontWeight: '700', color: D.deep, marginTop: 26, textAlign: 'center' },
  sub: { fontSize: 14.5, color: D.muted, marginTop: 8, textAlign: 'center', lineHeight: 20 },
  chip: { marginTop: 14, backgroundColor: D.tint, borderRadius: 99, paddingHorizontal: 14, paddingVertical: 6 },
  chipText: { color: D.burgundy, fontWeight: '700', fontSize: 13 },
  hint: { color: D.muted, fontSize: 12.5, marginTop: 14 },
});
