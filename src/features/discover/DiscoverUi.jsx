import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image, FlatList, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import AccessBadge from '../ecommerce/components/AccessBadge';
import { accessMeta } from '../ecommerce/accessTypes';
import { resolveImage } from '../ecommerce/imageUrl';
import { showToast } from '../ecommerce/toast';
import * as discoverApi from '../../api/endpoints/discover';
import { openStore } from './openStore';

// Kwickart premium palette: burgundy brand (orange = the primary action fill), deep ink text,
// champagne gold for highlights and invite-only, cream ground, white cards.
export const C = {
  orange: '#641E32', deep: '#641E32', blush: '#F3E6EA', ink: '#2B1A1F', slate: '#7D6F70', mist: '#EADFD0',
  ok: '#4E7D5B', pending: '#8C5A69', rejected: '#B3402F', teal: '#641E32', surface: '#F4ECDF', white: '#FFFFFF',
  invite: '#8C5A69', inviteBg: '#F1E3E7', gold: '#BD96A1',
};

// Banner height of a full-width card (the Exhibitions / Contests lists); rail cards use a shorter one.
export const FULL_COVER_H = 188;
// Contest banners are fashion imagery, so they get a taller (closer to 4:3) frame.
export const CONTEST_COVER_H = 224;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const d2 = (v) => { const d = new Date(v); return isNaN(d.getTime()) ? null : d; };
export const fmtDay = (v) => { const d = d2(v); return d ? `${d.getDate()} ${MONTHS[d.getMonth()]}` : ''; };
export const fmtRange = (a, b) => {
  const s = d2(a); const e = d2(b);
  if (!s || !e) return '';
  const same = s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear();
  return same ? `${s.getDate()} – ${e.getDate()} ${MONTHS[e.getMonth()]} ${e.getFullYear()}` : `${fmtDay(s)} – ${fmtDay(e)} ${e.getFullYear()}`;
};

// What the button says for each `action` the server returns. `noun` words it for the item.
export const ACTION = {
  open: { label: (n) => (n === 'contest' ? 'Open Contest' : '✓ Joined'), tone: 'ok' },
  join: { label: (n) => (n === 'org' ? 'Join Store' : n === 'contest' ? 'Join Contest' : 'Join Exhibition'), tone: 'orange' },
  request: { label: () => 'Request to Join', tone: 'ink' },
  pending: { label: () => 'Request Pending', tone: 'pending' },
  rejected: { label: () => 'Not approved', tone: 'rejected' },
  code: { label: () => 'Enter Code', tone: 'invite' },
};
const TONE = {
  orange: { bg: C.orange, fg: C.white }, ink: { bg: '#4A1424', fg: C.white }, invite: { bg: C.invite, fg: C.white },
  ok: { bg: '#EAF1EA', fg: C.ok }, pending: { bg: '#F1E3E7', fg: C.pending }, rejected: { bg: '#F8E9E6', fg: C.rejected },
};

export function ActionButton({ action, noun, onPress, busy, small, style }) {
  const a = ACTION[action] || ACTION.join;
  const t = TONE[a.tone];
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      disabled={busy}
      style={[styles.btn, small && styles.btnSmall, { backgroundColor: t.bg }, busy && { opacity: 0.6 }, style]}
    >
      {busy ? <ActivityIndicator size="small" color={t.fg} /> : <Text style={[styles.btnText, small && { fontSize: 12 }, { color: t.fg }]}>{a.label(noun)}</Text>}
    </TouchableOpacity>
  );
}

function Cover({ uri, access, height, children }) {
  const m = accessMeta(access);
  const src = resolveImage(uri);
  return (
    <View style={[styles.cover, { height }]}>
      {src ? <Image source={{ uri: src }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: m.bg, alignItems: 'center', justifyContent: 'center' }]}>
          <Icon name={m.icon} size={34} color={m.fg} />
        </View>
      )}
      <AccessBadge type={access} style={styles.coverBadge} />
      {children}
    </View>
  );
}

// kind: 'exhibition' | 'contest' | 'org'. onAction runs the join / request / open logic; onPress opens the detail.
export function ItemCard({ kind, item, width, onPress, onAction, busy, coverHeight }) {
  const title = kind === 'org' ? item.org_name : item.title;
  const meta = kind === 'org'
    ? [item.city, item.state].filter(Boolean).join(', ')
    : kind === 'contest' ? (item.exhibition_title ? `Part of ${item.exhibition_title}` : '') : (item.venue_address || '');
  const when = kind === 'org' ? '' : fmtRange(item.start_date, item.end_date);
  const cover = kind === 'org' ? (item.banner_image || item.logo) : item.banner_image;
  return (
    <TouchableOpacity activeOpacity={0.9} onPress={onPress} style={[styles.card, width ? { width } : null]}>
      <Cover uri={cover} access={item.access_type} height={coverHeight || (width === '100%' ? FULL_COVER_H : kind === 'org' ? 96 : 132)}>
        {item.phase === 'LIVE' ? <View style={styles.live}><Text style={styles.liveText}>Live now</Text></View> : null}
        {kind === 'contest' && item.winner_declared ? (
          <View style={[styles.live, { backgroundColor: '#FFF4D6', flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
            <Icon name="trophy" size={11} color="#B7791F" />
            <Text style={[styles.liveText, { color: '#8A5A00' }]}>Winners declared</Text>
          </View>
        ) : null}
      </Cover>
      <Text style={styles.cardTitle} numberOfLines={2}>{title}</Text>
      {meta ? <Text style={styles.cardMeta} numberOfLines={1}>{meta}</Text> : null}
      {when ? <Text style={styles.cardMeta}>{when}</Text> : null}
      <ActionButton action={item.action} noun={kind} small busy={busy} onPress={onAction} style={{ marginTop: 8 }} />
    </TouchableOpacity>
  );
}

export function Section({ title, subtitle, onViewAll, children }) {
  return (
    <View style={{ marginTop: 22 }}>
      <View style={styles.secHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.secTitle}>{title}</Text>
          {subtitle ? <Text style={styles.secSub}>{subtitle}</Text> : null}
        </View>
        {onViewAll ? <TouchableOpacity onPress={onViewAll} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}><Text style={styles.viewAll}>View all</Text></TouchableOpacity> : null}
      </View>
      {children}
    </View>
  );
}

export function Rail({ data, renderItem }) {
  return (
    <FlatList
      horizontal
      data={data}
      keyExtractor={(x, i) => String(x.id ?? i)}
      renderItem={renderItem}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingTop: 10 }}
    />
  );
}

export function EmptyState({ icon = 'compass-outline', title, text }) {
  return (
    <View style={styles.empty}>
      <Icon name={icon} size={34} color={C.slate} />
      <Text style={styles.emptyTitle}>{title}</Text>
      {text ? <Text style={styles.emptyText}>{text}</Text> : null}
    </View>
  );
}

// The bottom bar of Discovery Home and its list screens (PDF: Home, Exhibitions, Contests, Requests, Profile).
export function DiscoverNav({ navigation, active }) {
  const items = [
    ['DiscoveryHome', 'Home', 'home-outline'], ['DiscoverExhibitions', 'Exhibitions', 'business-outline'],
    ['DiscoverContests', 'Contests', 'trophy-outline'], ['MyRequests', 'Requests', 'time-outline'], ['MartProfile', 'Profile', 'person-outline'],
  ];
  // The screens only inset the top, so clear the phone's own bottom bar / gesture area here.
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.nav, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {items.map(([route, label, icon]) => {
        const on = route === active;
        return (
          <TouchableOpacity key={route} style={styles.navItem} activeOpacity={0.7} onPress={() => (on ? null : navigation.navigate(route))}>
            <Icon name={icon} size={20} color={on ? C.orange : C.slate} />
            <Text style={[styles.navText, on && { color: C.orange, fontWeight: '700' }]}>{label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// Runs the tap on an item's action button. Returns after it is done so the caller can refresh.
//   exhibition: open -> its home; join -> join then open; request/pending/rejected -> detail (explains it);
//               code -> the code screen.
//   contest:    open -> its exhibition (joining a public one first); request/pending/rejected -> detail.
//   org:        open -> the store itself (needs `dispatch`); join/request/pending -> the store page in this
//               design; code -> the store join-code screen.
export async function runItemAction({ kind, item, navigation, dispatch }) {
  try {
    if (kind === 'exhibition') {
      if (item.action === 'open') return navigation.navigate('ExhibitionHome', { exhibitionId: item.id });
      if (item.action === 'join') {
        await discoverApi.joinExhibition(item.id);
        navigation.navigate('ExhibitionHome', { exhibitionId: item.id });
        return true;
      }
      if (item.action === 'code') return navigation.navigate('JoinExhibition');
      return navigation.navigate('DiscoverExhibitionDetail', { id: item.id });
    }
    if (kind === 'contest') {
      if (item.action === 'open') {
        if (item.exhibition_id) {
          await discoverApi.joinExhibition(item.exhibition_id).catch(() => {}); // idempotent for a public exhibition
          return navigation.navigate('ExhibitionHome', { exhibitionId: item.exhibition_id });
        }
        return null;
      }
      return navigation.navigate('DiscoverContestDetail', { id: item.id });
    }
    if (kind === 'org') {
      if (item.action === 'open') return openStore(item.id, navigation, dispatch);
      if (item.action === 'code') return navigation.navigate('MartHome');
      return navigation.navigate('DiscoverStoreDetail', { orgId: item.id });
    }
  } catch (e) {
    showToast(e.message || 'Something went wrong');
  }
  return null;
}

export function useBusyId() {
  const [busyId, setBusyId] = useState(null);
  return [busyId, setBusyId];
}

const styles = StyleSheet.create({
  btn: { borderRadius: 99, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  btnSmall: { paddingVertical: 9, borderRadius: 99 },
  btnText: { fontSize: 14, fontWeight: '600', letterSpacing: 0.3 },
  cover: { borderRadius: 14, overflow: 'hidden', backgroundColor: C.mist, justifyContent: 'flex-end' },
  coverBadge: { position: 'absolute', left: 8, top: 8 },
  live: { position: 'absolute', right: 8, top: 8, backgroundColor: C.ok, borderRadius: 99, paddingHorizontal: 8, paddingVertical: 3 },
  liveText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  card: { width: 236, backgroundColor: C.white, borderRadius: 22, padding: 10, borderWidth: 1, borderColor: C.mist, shadowColor: C.ink, shadowOpacity: 0.06, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: C.ink, marginTop: 12, letterSpacing: 0.1 },
  cardMeta: { fontSize: 12, color: C.slate, marginTop: 3 },
  secHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
  secTitle: { fontSize: 20, fontWeight: '700', color: C.ink, letterSpacing: 0.1 },
  secSub: { fontSize: 12.5, color: C.slate, marginTop: 3 },
  viewAll: { fontSize: 13, fontWeight: '600', color: C.deep, letterSpacing: 0.3 },
  empty: { alignItems: 'center', padding: 32, gap: 6 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: C.ink },
  emptyText: { fontSize: 13, color: C.slate, textAlign: 'center' },
  nav: { flexDirection: 'row', backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.mist, paddingTop: 10, paddingBottom: 10 },
  navItem: { flex: 1, alignItems: 'center', gap: 2 },
  navText: { fontSize: 10.5, color: C.slate, letterSpacing: 0.2 },
});

// Shared by the screens below.
export const screenStyles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: C.surface },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: C.surface },
  back: { width: 38, height: 38, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.mist, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700', color: C.ink },
  sub: { fontSize: 12, color: C.slate },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.white, borderRadius: 99, borderWidth: 1, borderColor: C.mist, paddingHorizontal: 12, marginHorizontal: 16, marginTop: 10 },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 14, color: C.ink },
  chips: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 99, borderWidth: 1, borderColor: C.mist, backgroundColor: C.white },
  chipOn: { backgroundColor: C.orange, borderColor: C.orange },
  chipText: { fontSize: 12.5, color: C.ink, fontWeight: '600' },
  chipTextOn: { color: C.white },
});
