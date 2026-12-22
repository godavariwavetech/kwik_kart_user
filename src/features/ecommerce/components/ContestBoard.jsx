import React from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { resolveImage } from '../imageUrl';
import { CONTEST_PURPLE } from './FashionContestCard';

// Shared by the three Fashion Contest dashboards (User score board, Seller dashboard, Admin
// dashboard) so they all look like the user app's purple score board: a hero stats card, a podium
// for the top three, and ranked participant cards.
export const PURPLE = CONTEST_PURPLE;
export const MEDAL = { 1: '#BD96A1', 2: '#B3A6A1', 3: '#BD96A1' };
export const ord = (n) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

export function StatusBadge({ status, onDark }) {
  const m = {
    completed: ['Completed', '#641E32', '#F3E6EA'], active: ['Ongoing', '#4E7D5B', '#EAF1EA'],
    upcoming: ['Upcoming', '#641E32', '#F1E3E7'], voting_closed: ['Voting closed', '#BD96A1', '#F1E3E7'],
  }[status] || [status, '#7D6F70', '#EEE4D6'];
  return (
    <View style={[s.badge, { backgroundColor: onDark ? '#FFFFFF' : m[2] }]}>
      <Text style={[s.badgeText, { color: m[1] }]}>{m[0]}</Text>
    </View>
  );
}

// Purple summary card: contest title + status + three headline numbers.
export function Hero({ title, status, items, note }) {
  return (
    <View style={s.hero}>
      <View style={s.heroTop}>
        <View style={s.heroIcon}><Icon name="trophy" size={22} color="#FFFFFF" /></View>
        <View style={s.flex}>
          <Text style={s.heroTitle} numberOfLines={2}>{title}</Text>
          <View style={{ marginTop: 6 }}><StatusBadge status={status} onDark /></View>
        </View>
      </View>
      <View style={s.heroTiles}>
        {items.map((t) => (
          <View key={t.label} style={s.heroTile}>
            <Text style={s.heroNum}>{t.value}</Text>
            <Text style={s.heroLabel}>{t.label}</Text>
          </View>
        ))}
      </View>
      {note ? <Text style={s.heroNote}>{note}</Text> : null}
    </View>
  );
}

export function Photo({ uri, size = 52, round, style }) {
  const base = { width: size, height: round ? size : size * 1.25, borderRadius: round ? size / 2 : 12, backgroundColor: '#F3E6EA' };
  return uri ? <Image source={{ uri: resolveImage(uri) }} style={[base, style]} /> : (
    <View style={[base, s.center, style]}><Icon name="person" size={size / 2.2} color="#641E32" /></View>
  );
}

function PodiumSlot({ e, place, height, accent }) {
  if (!e) return <View style={s.slot} />;
  const big = place === 1;
  return (
    <View style={s.slot}>
      {big ? <Icon name="ribbon" size={22} color={MEDAL[1]} style={{ marginBottom: 2 }} /> : null}
      <View style={[s.ring, { borderColor: MEDAL[place] }]}>
        <Photo uri={e.photo_url} size={big ? 78 : 62} round />
        <View style={[s.placeDot, { backgroundColor: MEDAL[place] }]}><Text style={s.placeDotText}>{place}</Text></View>
      </View>
      <Text style={[s.slotName, big && { fontSize: 14 }]} numberOfLines={1}>{e.user_name}{e.is_mine ? ' (You)' : ''}</Text>
      <Text style={s.slotStore} numberOfLines={1}>{e.vendor_name}</Text>
      <View style={[s.slotBase, { height, backgroundColor: big ? accent : '#641E32' }]}>
        <Icon name="heart" size={12} color="#FFFFFF" />
        <Text style={s.slotVotes}>{e.votes_count}</Text>
      </View>
    </View>
  );
}

// Top three on a podium (2nd - 1st - 3rd). Used for the live top 3 and for declared winners.
export function Podium({ entries, accent = PURPLE }) {
  if (!entries?.length) return null;
  const by = (r) => entries.find((e) => e.rank === r);
  return (
    <View style={s.podium}>
      <PodiumSlot e={by(2)} place={2} height={64} accent={accent} />
      <PodiumSlot e={by(1)} place={1} height={92} accent={accent} />
      <PodiumSlot e={by(3)} place={3} height={48} accent={accent} />
    </View>
  );
}

// Declared result: winner banner + podium + prize lines.
export function Winners({ winners, accent = PURPLE, title = 'Winners' }) {
  if (!winners?.length) return null;
  const withPrize = winners.filter((w) => w.prize_title);
  return (
    <View style={s.winCard}>
      <View style={s.winHead}>
        <Icon name="trophy" size={20} color={MEDAL[1]} />
        <Text style={s.winTitle}>{title}</Text>
      </View>
      <Text style={s.winSub}>{winners[0].user_name} · {winners[0].vendor_name} · {winners[0].votes_count} votes</Text>
      <Podium entries={winners} accent={accent} />
      {withPrize.map((w) => (
        <View key={w.rank} style={s.prizeRow}>
          <View style={[s.miniMedal, { backgroundColor: MEDAL[w.rank] }]}><Text style={s.placeDotText}>{w.rank}</Text></View>
          <Text style={s.prizeText} numberOfLines={1}>{w.prize_title}</Text>
        </View>
      ))}
    </View>
  );
}

// One ranked participant card. Top three get a medal; `mine` tints the viewer's / store's rows.
export function Row({ r, accent = PURPLE, mine, onPress, extra }) {
  const top = r.rank <= 3;
  const tint = mine && r.is_mine;
  return (
    <TouchableOpacity activeOpacity={onPress ? 0.8 : 1} onPress={onPress} style={[s.row, tint && s.rowMine, top && !tint && s.rowTop]}>
      <View style={[s.rank, { backgroundColor: top ? MEDAL[r.rank] : '#F3E6EA' }]}>
        <Text style={[s.rankText, !top && { color: '#641E32' }]}>{r.rank}</Text>
      </View>
      <Photo uri={r.photo_url} size={46} round />
      <View style={s.flex}>
        <Text style={s.name} numberOfLines={1}>{r.user_name}{tint ? ' (You)' : ''}</Text>
        <View style={s.storeRow}>
          <Icon name="storefront-outline" size={12} color="#7D6F70" />
          <Text style={s.store} numberOfLines={1}>{r.vendor_name}{r.product_name ? ` · ${r.product_name}` : ''}</Text>
        </View>
        {extra ? <Text style={[s.store, { color: accent, fontWeight: '700' }]} numberOfLines={1}>{extra}</Text> : null}
      </View>
      <View style={s.votePill}>
        <Icon name="heart" size={13} color={accent} />
        <Text style={[s.votes, { color: accent }]}>{r.votes_count}</Text>
      </View>
    </TouchableOpacity>
  );
}

export function SectionTitle({ children, count }) {
  return (
    <View style={s.secRow}>
      <Text style={s.sec}>{children}</Text>
      {count != null ? <View style={s.countPill}><Text style={s.countText}>{count}</Text></View> : null}
    </View>
  );
}

export const boardStyles = StyleSheet.create({
  section: { fontSize: 16, fontWeight: '700', color: '#2B1A1F', marginTop: 20, marginBottom: 8 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#F3E6EA', padding: 8 },
  empty: { fontSize: 12.5, color: '#7D6F70', textAlign: 'center', padding: 18 },
  note: { fontSize: 12, color: '#7D6F70', marginTop: 10, textAlign: 'center', lineHeight: 17 },
});

const s = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  badge: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 11.5, fontWeight: '700' },
  hero: { backgroundColor: PURPLE, borderRadius: 20, padding: 16 },
  heroTop: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  heroIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontSize: 17, fontWeight: '700', color: '#FFFFFF' },
  heroTiles: { flexDirection: 'row', gap: 8, marginTop: 14 },
  heroTile: { flex: 1, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 16, paddingVertical: 11, alignItems: 'center' },
  heroNum: { fontSize: 22, fontWeight: '700', color: '#FFFFFF' },
  heroLabel: { fontSize: 11, color: 'rgba(255,255,255,0.85)', marginTop: 2, textAlign: 'center' },
  heroNote: { fontSize: 12, color: 'rgba(255,255,255,0.9)', marginTop: 12, lineHeight: 17 },
  podium: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 6, marginTop: 14 },
  slot: { flex: 1, alignItems: 'center' },
  ring: { borderWidth: 3, borderRadius: 50, padding: 2 },
  placeDot: { position: 'absolute', bottom: -6, alignSelf: 'center', width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' },
  placeDotText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  slotName: { fontSize: 12.5, fontWeight: '700', color: '#2B1A1F', marginTop: 12, maxWidth: '96%' },
  slotStore: { fontSize: 10.5, color: '#7D6F70', maxWidth: '96%', marginBottom: 6 },
  slotBase: { width: '100%', borderTopLeftRadius: 12, borderTopRightRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 2 },
  slotVotes: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  winCard: { backgroundColor: '#F1E3E7', borderRadius: 20, borderWidth: 1.5, borderColor: '#BD96A1', padding: 16, marginTop: 14 },
  winHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  winTitle: { fontSize: 17, fontWeight: '700', color: '#2B1A1F' },
  winSub: { fontSize: 12.5, color: '#7D6F70', textAlign: 'center', marginTop: 4 },
  prizeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  miniMedal: { width: 20, height: 20, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  prizeText: { flex: 1, fontSize: 12.5, color: '#7D6F70', fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 14, marginBottom: 2 },
  rowTop: { backgroundColor: '#F1E3E7' },
  rowMine: { backgroundColor: '#F3E6EA' },
  rank: { width: 28, height: 28, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  rankText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  name: { fontSize: 14, fontWeight: '700', color: '#2B1A1F' },
  storeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  store: { flexShrink: 1, fontSize: 11.5, color: '#7D6F70' },
  votePill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F3E6EA', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  votes: { fontSize: 14, fontWeight: '700' },
  secRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20, marginBottom: 8 },
  sec: { fontSize: 16, fontWeight: '700', color: '#2B1A1F' },
  countPill: { backgroundColor: '#F3E6EA', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 },
  countText: { fontSize: 12, fontWeight: '700', color: PURPLE },
});
