import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image, StatusBar, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import AccessBadge from '../ecommerce/components/AccessBadge';
import Skeleton from '../../components/ui/Skeleton';
import { C } from './DiscoverUi';

// Shared, premium layout of the three Discovery detail screens (exhibition, store, contest): a full-bleed
// hero with a floating back button, a cream sheet that overlaps it, info tiles, notices, and a sticky
// action bar. Presentation only -- every screen keeps its own data loading and actions.

export const HERO_H = 300;
const SHEET_OVERLAP = 30;

function BackButton({ navigation, style }) {
  return (
    <TouchableOpacity style={[s.back, style]} onPress={() => navigation.goBack()} activeOpacity={0.8} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
      <Icon name="chevron-back" size={22} color={C.ink} />
    </TouchableOpacity>
  );
}

// Hero image (or a burgundy panel with a gold glyph when the item has none), darkened toward the bottom so
// the badge and count stay readable.
export function DetailHero({ navigation, src, icon, access, countLabel, tint }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={s.hero}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      {src ? (
        <Image source={{ uri: src }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <View style={[StyleSheet.absoluteFill, s.heroFallback]}>
          <Icon name={icon} size={64} color={C.gold} />
        </View>
      )}
      <LinearGradient
        colors={['rgba(43,26,31,0.45)', 'rgba(43,26,31,0)', 'rgba(43,26,31,0.55)']}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <BackButton navigation={navigation} style={{ top: insets.top + 10, left: 16 }} />
      <AccessBadge type={access} style={{ position: 'absolute', right: 16, top: insets.top + 14 }} />
      {countLabel ? (
        <View style={[s.count, { bottom: SHEET_OVERLAP + 14 }]}>
          <Icon name={tint || 'people-outline'} size={13} color={C.ink} />
          <Text style={s.countText}>{countLabel}</Text>
        </View>
      ) : null}
    </View>
  );
}

// The cream sheet that slides over the hero's lower edge.
export function DetailSheet({ children }) {
  return <View style={s.sheet}>{children}</View>;
}

export function DetailTitle({ title, kicker }) {
  return (
    <View>
      {kicker ? <Text style={s.kicker}>{kicker}</Text> : null}
      <Text style={s.title}>{title}</Text>
    </View>
  );
}

export function MetaRow({ icon, text }) {
  if (!text) return null;
  return (
    <View style={s.metaRow}>
      <Icon name={icon} size={16} color={C.gold} />
      <Text style={s.metaText}>{text}</Text>
    </View>
  );
}

export function InfoTiles({ items }) {
  const rows = items.filter((x) => x && x.value !== undefined && x.value !== null && x.value !== '');
  if (!rows.length) return null;
  return (
    <View style={s.tiles}>
      {rows.map((t) => (
        <View key={t.label} style={s.tile}>
          <View style={s.tileIcon}><Icon name={t.icon} size={16} color={C.deep} /></View>
          <Text style={s.tileLabel}>{t.label}</Text>
          <Text style={s.tileValue} numberOfLines={2}>{t.value}</Text>
        </View>
      ))}
    </View>
  );
}

export function Notice({ icon, color, bg, children }) {
  return (
    <View style={[s.notice, { backgroundColor: bg }]}>
      <Icon name={icon} size={18} color={color} />
      <Text style={[s.noticeText, { color }]}>{children}</Text>
    </View>
  );
}

export function SectionTitle({ children }) {
  return (
    <View style={s.secWrap}>
      <Text style={s.sec}>{children}</Text>
      <View style={s.secBar} />
    </View>
  );
}

export function AboutText({ children }) {
  return <Text style={s.about}>{children}</Text>;
}

export function OrganiserCard({ name }) {
  return (
    <View style={s.org}>
      <View style={s.orgAv}><Text style={s.orgAvText}>{(name || '?').slice(0, 2).toUpperCase()}</Text></View>
      <View style={{ flex: 1 }}>
        <Text style={s.orgLabel}>Hosted by</Text>
        <Text style={s.orgName} numberOfLines={1}>{name}</Text>
      </View>
    </View>
  );
}

// Sticky bottom bar: the primary action (children) and a one-line reassurance underneath.
export function DetailBar({ foot, children }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 14) + 4 }]}>
      {children}
      {foot ? <Text style={s.foot}>{foot}</Text> : null}
    </View>
  );
}

// The outlined "Cancel Request" button used when a request is pending.
export function CancelButton({ label, onPress, busy }) {
  return (
    <TouchableOpacity style={s.cancel} onPress={onPress} disabled={busy} activeOpacity={0.85}>
      {busy ? <ActivityIndicator color={C.deep} /> : <Text style={s.cancelText}>{label}</Text>}
    </TouchableOpacity>
  );
}

// First-load state: the same layout, drawn empty, so nothing jumps when the data lands.
export function DetailSkeleton({ navigation }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={s.page}>
      <StatusBar barStyle="dark-content" translucent backgroundColor="transparent" />
      <View style={s.hero}>
        <Skeleton width="100%" height={HERO_H} radius={0} />
        <BackButton navigation={navigation} style={{ top: insets.top + 10, left: 16 }} />
      </View>
      <View style={s.sheet}>
        <Skeleton width={90} height={11} radius={99} />
        <Skeleton width="78%" height={26} style={{ marginTop: 12 }} />
        <Skeleton width="55%" height={13} style={{ marginTop: 14 }} />
        <View style={[s.tiles, { marginTop: 20 }]}>
          <View style={s.tile}><Skeleton width={30} height={30} radius={15} /><Skeleton width="60%" height={10} style={{ marginTop: 10 }} /><Skeleton width="85%" height={14} style={{ marginTop: 8 }} /></View>
          <View style={s.tile}><Skeleton width={30} height={30} radius={15} /><Skeleton width="60%" height={10} style={{ marginTop: 10 }} /><Skeleton width="85%" height={14} style={{ marginTop: 8 }} /></View>
        </View>
        <Skeleton width={150} height={16} style={{ marginTop: 28 }} />
        <Skeleton width="100%" height={12} style={{ marginTop: 14 }} />
        <Skeleton width="96%" height={12} style={{ marginTop: 8 }} />
        <Skeleton width="70%" height={12} style={{ marginTop: 8 }} />
      </View>
      <View style={[s.bar, { paddingBottom: Math.max(insets.bottom, 14) + 4 }]}>
        <Skeleton width="100%" height={50} radius={99} />
        <Skeleton width="55%" height={11} style={{ marginTop: 12, alignSelf: 'center' }} />
      </View>
    </View>
  );
}

// Error state with a floating back button (the hero isn't there to carry one).
export function DetailTopBar({ navigation }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 6 }}>
      <StatusBar barStyle="dark-content" translucent backgroundColor="transparent" />
      <TouchableOpacity style={[s.back, { position: 'relative', borderWidth: 1, borderColor: C.mist }]} onPress={() => navigation.goBack()} activeOpacity={0.8}>
        <Icon name="chevron-back" size={22} color={C.ink} />
      </TouchableOpacity>
    </View>
  );
}

export const detailPage = { flex: 1, backgroundColor: C.surface };

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.surface },
  hero: { height: HERO_H, backgroundColor: C.mist },
  heroFallback: { backgroundColor: C.orange, alignItems: 'center', justifyContent: 'center' },
  back: { position: 'absolute', width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center', shadowColor: C.ink, shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  count: { position: 'absolute', left: 16, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.gold, borderRadius: 99, paddingHorizontal: 11, paddingVertical: 5 },
  countText: { color: C.ink, fontSize: 11.5, fontWeight: '700', letterSpacing: 0.3 },
  sheet: { marginTop: -SHEET_OVERLAP, backgroundColor: C.surface, borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 28 },
  kicker: { fontSize: 11, fontWeight: '700', color: C.pending, letterSpacing: 1.4, textTransform: 'uppercase', marginBottom: 6 },
  title: { fontSize: 26, fontWeight: '700', color: C.ink, lineHeight: 33, letterSpacing: 0.1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  metaText: { fontSize: 13.5, color: C.slate, flex: 1, lineHeight: 19 },
  tiles: { flexDirection: 'row', gap: 12, marginTop: 20 },
  tile: { flex: 1, backgroundColor: C.white, borderRadius: 20, borderWidth: 1, borderColor: C.mist, padding: 14 },
  tileIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.blush, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { fontSize: 10.5, color: C.slate, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginTop: 10 },
  tileValue: { fontSize: 14.5, fontWeight: '700', color: C.ink, marginTop: 4, lineHeight: 20 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 18, padding: 14, marginTop: 16 },
  noticeText: { flex: 1, fontSize: 13, lineHeight: 19, fontWeight: '600' },
  secWrap: { marginTop: 28 },
  sec: { fontSize: 18, fontWeight: '700', color: C.ink, letterSpacing: 0.1 },
  secBar: { width: 28, height: 3, borderRadius: 2, backgroundColor: C.gold, marginTop: 6 },
  about: { fontSize: 14.5, lineHeight: 23, color: C.slate, marginTop: 12 },
  org: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, backgroundColor: C.white, borderRadius: 20, borderWidth: 1, borderColor: C.mist, padding: 14 },
  orgAv: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.orange, borderWidth: 1.5, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  orgAvText: { color: C.gold, fontWeight: '700', fontSize: 14 },
  orgLabel: { fontSize: 10.5, color: C.slate, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  orgName: { fontSize: 15, fontWeight: '700', color: C.ink, marginTop: 2 },
  bar: { backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.mist, paddingHorizontal: 20, paddingTop: 14, shadowColor: C.ink, shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: -4 }, elevation: 8 },
  foot: { fontSize: 12, color: C.slate, textAlign: 'center', marginTop: 10, letterSpacing: 0.2 },
  cancel: { borderRadius: 99, paddingVertical: 14, alignItems: 'center', borderWidth: 1.5, borderColor: C.deep, backgroundColor: C.white },
  cancelText: { fontSize: 14, fontWeight: '600', color: C.deep, letterSpacing: 0.3 },
});
