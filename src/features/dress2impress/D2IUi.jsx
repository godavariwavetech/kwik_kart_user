import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import Svg, { Path, Defs, LinearGradient as SvgGradient, Stop } from 'react-native-svg';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { D } from './d2i';

const SERIF = Platform.select({ ios: 'Georgia', android: 'serif' });

// The "Dress 2 Impress" wordmark: gold crown over a serif name with laurel leaves either side.
export function D2ILogo({ sub, size = 22 }) {
  return (
    <View style={styles.logo}>
      <MaterialCommunityIcons name="crown" size={size * 0.95} color={D.gold} style={{ marginBottom: -2 }} />
      <View style={styles.logoRow}>
        <Icon name="leaf" size={size * 0.8} color={D.gold} style={{ transform: [{ rotate: '-30deg' }, { scaleX: -1 }] }} />
        <Text style={[styles.logoText, { fontSize: size }]}>
          Dress<Text style={{ color: D.crimson, fontSize: size * 1.25 }}>2</Text>Impress
        </Text>
        <Icon name="leaf" size={size * 0.8} color={D.gold} style={{ transform: [{ rotate: '30deg' }] }} />
      </View>
      {sub ? <Text style={styles.logoSub}>{sub}</Text> : null}
    </View>
  );
}

// Page header: round back button, centred logo (or a plain `title` on pages that are not about Dress 2 Impress), optional
// right slot (bell etc.).
export function D2IHeader({ onBack, right, sub, title, paddingTop = 0 }) {
  return (
    <View style={[styles.header, { paddingTop }]}>
      <TouchableOpacity style={styles.headSide} onPress={onBack} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Back">
        {onBack ? <Icon name="chevron-back" size={26} color={D.burgundy} /> : null}
      </TouchableOpacity>
      <View style={styles.headMid}>{title ? <Text style={styles.headTitle} numberOfLines={1}>{title}</Text> : <D2ILogo sub={sub} />}</View>
      <View style={[styles.headSide, { alignItems: 'flex-end' }]}>{right || null}</View>
    </View>
  );
}

// The burgundy wave with a gold edge along the bottom of the full-page screens.
export function Wave({ height = 74 }) {
  return (
    <View style={{ height }} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 360 74" preserveAspectRatio="none">
        <Defs>
          <SvgGradient id="wv" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={D.crimson} />
            <Stop offset="1" stopColor={D.deep} />
          </SvgGradient>
        </Defs>
        <Path d="M0 30 C70 6 140 54 230 28 C290 11 330 14 360 22 L360 74 L0 74 Z" fill={D.gold} opacity="0.9" />
        <Path d="M0 38 C70 16 140 62 230 36 C290 20 330 22 360 30 L360 74 L0 74 Z" fill="url(#wv)" />
      </Svg>
    </View>
  );
}

export function PrimaryButton({ label, icon, onPress, disabled, busy, style }) {
  return (
    <TouchableOpacity style={[styles.primary, (disabled || busy) && { opacity: 0.55 }, style]} activeOpacity={0.88} onPress={onPress} disabled={disabled || busy}>
      {icon ? <MaterialCommunityIcons name={icon} size={20} color="#FFFFFF" /> : null}
      <Text style={styles.primaryText}>{busy ? 'Please wait…' : label}</Text>
    </TouchableOpacity>
  );
}

export function SoftButton({ label, icon, onPress, disabled, style }) {
  return (
    <TouchableOpacity style={[styles.soft, disabled && { opacity: 0.5 }, style]} activeOpacity={0.85} onPress={onPress} disabled={disabled}>
      {icon ? <Icon name={icon} size={18} color={D.burgundy} /> : null}
      <Text style={styles.softText}>{label}</Text>
    </TouchableOpacity>
  );
}

export function Chip({ label, on, onPress }) {
  return (
    <TouchableOpacity style={[styles.chip, on && styles.chipOn]} activeOpacity={0.85} onPress={onPress}>
      <Text style={[styles.chipText, on && { color: '#FFFFFF' }]} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  headTitle: { fontSize: 20, fontWeight: '800', color: D.ink, textAlign: 'center', paddingVertical: 8 },
  logo: { alignItems: 'center' },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  logoText: { fontFamily: SERIF, fontWeight: '700', color: D.burgundy, letterSpacing: 0.2 },
  logoSub: { fontFamily: SERIF, fontWeight: '700', color: D.ink, fontSize: 13.5, marginTop: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingBottom: 8 },
  headSide: { width: 44, height: 44, justifyContent: 'center' },
  headMid: { flex: 1, alignItems: 'center' },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, backgroundColor: D.burgundy, borderRadius: 99, paddingVertical: 15, shadowColor: D.burgundy, shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 4 },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', letterSpacing: 0.2 },
  soft: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: D.white, borderRadius: 99, paddingVertical: 13, paddingHorizontal: 14, borderWidth: 1, borderColor: D.border },
  softText: { color: D.burgundy, fontSize: 14.5, fontWeight: '600' },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 99, backgroundColor: D.white, borderWidth: 1, borderColor: D.border },
  chipOn: { backgroundColor: D.burgundy, borderColor: D.burgundy },
  chipText: { color: D.burgundy, fontSize: 13.5, fontWeight: '600' },
});
