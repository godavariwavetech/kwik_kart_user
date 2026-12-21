import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';

export const X = {
  green: '#262522',
  darkGreen: '#B69562',
  orange: '#B69562',
  orangeBg: '#F4ECDD',
  orangeBorder: '#F4ECDD',
  purple: '#262522',
  ink: '#262522',
  gray: '#77736D',
  border: '#EAE3D8',
  bg: '#EAF1EA',
};

// Live / upcoming / ended, from the server's `phase` (decided from the exhibition's dates).
export const PHASE = {
  LIVE: { label: 'Live now', color: '#4E7D5B', bg: '#EAF1EA' },
  UPCOMING: { label: 'Upcoming', color: '#8A6D3B', bg: '#F4ECDD' },
  COMPLETED: { label: 'Ended', color: '#77736D', bg: '#F3F3F1' },
};
export const APPROVAL = {
  pending: { label: 'Waiting for approval', color: '#8A6D3B', bg: '#F4ECDD' },
  approved: { label: 'Approved', color: '#4E7D5B', bg: '#EAF1EA' },
  rejected: { label: 'Not approved', color: '#B3402F', bg: '#F8E9E6' },
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtDate = (v) => {
  const d = new Date(v);
  return isNaN(d.getTime()) ? '' : `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
export const fmtRange = (a, b) => `${fmtDate(a)} - ${fmtDate(b)}`;
export const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Common page frame: back button, title/subtitle, optional right slot.
export function Page({ navigation, title, subtitle, right, children }) {
  return (
    <SafeAreaView style={styles.bg} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.back} activeOpacity={0.7} onPress={() => navigation.goBack()}>
          <Icon name="chevron-back" size={20} color="#262522" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          {subtitle ? <Text style={styles.sub} numberOfLines={1}>{subtitle}</Text> : null}
        </View>
        {right || null}
      </View>
      {children}
    </SafeAreaView>
  );
}

// "Viewing as: Admin | Seller | Visitor". One person can hold different roles in one exhibition
// (e.g. created it AND sells in it), so the views they hold are switchable. Static demo: all three.
const ROLES = [
  { key: 'admin', label: 'Admin', route: 'ExhibitionAdmin', color: X.orange },
  { key: 'seller', label: 'Seller', route: 'ExhibitionSeller', color: X.purple },
  { key: 'visitor', label: 'Visitor', route: 'ExhibitionHome', color: X.green },
];
export function RoleBar({ navigation, active, exhibitionId }) {
  return (
    <View style={styles.roleWrap}>
      <Text style={styles.roleLabel}>Viewing as</Text>
      <View style={styles.roleRow}>
        {ROLES.map((r) => {
          const on = r.key === active;
          return (
            <TouchableOpacity
              key={r.key}
              style={[styles.roleBtn, on && { backgroundColor: r.color, borderColor: r.color }]}
              activeOpacity={0.85}
              disabled={on}
              onPress={() => navigation.replace(r.route, { exhibitionId })}
            >
              <Text style={[styles.roleText, on && { color: '#FFFFFF' }]}>{r.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export function Pill({ label, color, bg, icon }) {
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {icon ? <Icon name={icon} size={12} color={color} /> : <View style={[styles.dot, { backgroundColor: color }]} />}
      <Text style={[styles.pillText, { color }]}>{label}</Text>
    </View>
  );
}

export function Btn({ label, onPress, color = X.green, outline, icon, style, disabled }) {
  return (
    <TouchableOpacity
      style={[styles.btn, outline ? { borderWidth: 1.5, borderColor: color } : { backgroundColor: color }, disabled && { opacity: 0.5 }, style]}
      activeOpacity={0.85}
      onPress={onPress}
      disabled={disabled}
    >
      {icon ? <Icon name={icon} size={16} color={outline ? color : '#FFFFFF'} /> : null}
      <Text style={[styles.btnText, outline && { color }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function Field({ label, required, children, error }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={styles.fLabel}>
        {label}
        {required ? <Text style={{ color: '#B3402F' }}> *</Text> : null}
      </Text>
      {children}
      {error ? <Text style={styles.fErr}>{error}</Text> : null}
    </View>
  );
}

export const inputStyle = {
  backgroundColor: '#FFFFFF',
  borderWidth: 1,
  borderColor: X.border,
  borderRadius: 14,
  paddingHorizontal: 12,
  height: 48,
  fontSize: 14,
  color: '#262522',
};

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: X.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: '#FFFFFF' },
  back: { width: 36, height: 36, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', elevation: 2, shadowColor: '#262522', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  title: { fontSize: 17, fontWeight: '700', color: '#262522' },
  sub: { fontSize: 11.5, color: X.gray, marginTop: 1 },
  roleWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingBottom: 10 },
  roleLabel: { fontSize: 12, fontWeight: '700', color: X.gray },
  roleRow: { flexDirection: 'row', gap: 6, flex: 1 },
  roleBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 32, borderRadius: 999, borderWidth: 1, borderColor: X.border, backgroundColor: '#FFFFFF' },
  roleText: { fontSize: 12.5, fontWeight: '700', color: '#262522' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, alignSelf: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 11, fontWeight: '700' },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 48, borderRadius: 14 },
  btnText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '700' },
  fLabel: { fontSize: 13, fontWeight: '700', color: '#262522', marginBottom: 6 },
  fErr: { fontSize: 12, color: '#B3402F', marginTop: 4 },
});
