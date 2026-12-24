import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, RefreshControl, ActivityIndicator, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import PremiumEmpty from '../../../../components/ui/PremiumEmpty';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import { resolveImage } from '../../imageUrl';
import { useTryBuyBookings, isDelivered } from './useTryBuyBookings';
import { ContestPageSkeleton } from '../../components/ContestSkeletons';
import { LightHeader, PURPLE, PURPLE_SOFT, shareEntry, fmtDate, EntryProgress, entryHint } from './fashionContestUserUi';

// "My Contest Entry": the customer's own entry in this contest (photo, status, votes, rank), the
// voting status and the leaderboard, with a Share Voting Link button. Data: GET
// /my/fashion-contests/:id/leaderboard (+ the contest itself for its closing date).
const STATUS = {
  approved: { label: 'Approved · Live', color: '#4E7D5B', bg: '#EAF1EA' },
  pending: { label: 'Pending Review', color: '#8C5A69', bg: '#BD96A1' },
  awaiting_photo: { label: 'Awaiting Photo', color: '#2B1A1F', bg: '#F1E3E7' },
  rejected: { label: 'Not Approved', color: '#B3402F', bg: '#F8E9E6' },
};

export default function ContestLeaderboardScreen() {
  const navigation = useNavigation();
  const { orgId, id, title } = useRoute().params || {};
  const insets = useSafeAreaInsets();
  const user = useSelector((s) => s.auth.user);
  const [data, setData] = useState(null);
  const [contest, setContest] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [idx, setIdx] = useState(0); // which of my entries is shown (when I have several)
  const [all, setAll] = useState(false); // leaderboard: top 3 or everyone

  const load = useCallback(() => {
    contestApi.getContest(id, orgId).then((r) => setContest(r.data)).catch(() => {});
    return contestApi
      .getLeaderboard(id, orgId)
      .then((r) => {
        setData(r.data);
        setError(null);
      })
      .catch((e) => setError(e.message || 'Could not load your entry'));
  }, [id, orgId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const { pending, requests } = useTryBuyBookings(id, data?.mine, orgId, title);

  const mine = data?.mine || [];
  const live = mine.filter((m) => m.status !== 'awaiting_photo');
  const cur = live[Math.min(idx, Math.max(live.length - 1, 0))] || null;
  const board = data?.leaderboard || [];
  const shown = all ? board : board.slice(0, 3);
  const myRow = cur && cur.rank && !shown.some((b) => b.entry_id === cur.entry_id) ? cur : null;
  const votingLive = (contest?.status || data?.contest?.status) === 'active';
  const myName = (cur?.participant_name || user?.name || 'You').trim();
  const st = cur ? STATUS[cur.status] || STATUS.pending : null;

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <View style={styles.container}>
      <LightHeader title="My Contest Entry" subtitle={data?.contest?.title || title || 'Fashion Contest'} />
      {!data && !error ? (
        <ContestPageSkeleton />
      ) : error && !data ? (
        <View style={styles.centered}>
          <Text style={styles.muted}>{error}</Text>
          <TouchableOpacity onPress={load}><Text style={styles.link}>Try again</Text></TouchableOpacity>
        </View>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + (cur ? 100 : 30) }]}
            refreshControl={<RefreshControl refreshing={refreshing} colors={[PURPLE]} onRefresh={onRefresh} />}
          >
            {/* Try & Buy bookings with no entry yet, and entries still waiting for their photo */}
            {pending.map((b) => (
              <View key={b.entry_id} style={styles.pendingCard}>
                <Text style={styles.pendingTitle}>{b.product_name || 'Your Try & Buy booking'}</Text>
                <EntryProgress entry={b} request={requests[b.source_ref_id]} />
                <Text style={styles.hint}>{entryHint(b, requests[b.source_ref_id])}</Text>
                {isDelivered(requests[b.source_ref_id]) ? (
                  <TouchableOpacity
                    style={styles.wideBtn}
                    activeOpacity={0.85}
                    onPress={() =>
                      navigation.navigate('UserContestSubmit', {
                        orgId, id, title, method: 'try_and_buy', requestId: b.source_ref_id,
                        productId: b.product_id, productName: b.product_name, vendorId: b.vendorId,
                      })
                    }
                  >
                    <Text style={styles.wideBtnText}>Upload photo & join contest</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ))}
            {mine.filter((m) => m.status === 'awaiting_photo').map((m) => (
              <View key={m.entry_id} style={styles.pendingCard}>
                <Text style={styles.pendingTitle}>{m.product_name || 'Your Try & Buy booking'}</Text>
                <EntryProgress entry={m} request={requests[m.source_ref_id]} />
                {entryHint(m, requests[m.source_ref_id]) ? <Text style={styles.hint}>{entryHint(m, requests[m.source_ref_id])}</Text> : null}
                <TouchableOpacity
                  style={styles.wideBtn}
                  activeOpacity={0.85}
                  onPress={() => navigation.navigate('UserContestSubmit', { orgId, id, title, resumeEntryId: m.entry_id, productName: m.product_name })}
                >
                  <Text style={styles.wideBtnText}>Add photo</Text>
                </TouchableOpacity>
              </View>
            ))}

            {cur ? (
              <>
                {live.length > 1 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                    {live.map((m, i) => (
                      <TouchableOpacity key={m.entry_id} style={[styles.chip, i === idx && styles.chipOn]} onPress={() => setIdx(i)}>
                        <Text style={[styles.chipText, i === idx && styles.chipTextOn]} numberOfLines={1}>{m.product_name || m.entry_code}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                ) : null}

                <View style={styles.entryCard}>
                  {cur.photo_url ? <Image source={{ uri: resolveImage(cur.photo_url) }} style={styles.entryImg} resizeMode="cover" /> : <View style={styles.entryImg} />}
                  <View style={styles.flex}>
                    <Text style={styles.entryTitle} numberOfLines={2}>{data?.contest?.title || title}</Text>
                    <Text style={styles.entryMeta}>Entry ID {cur.entry_code}</Text>
                    {cur.product_name ? <Text style={styles.entryMeta} numberOfLines={1}>Outfit: {cur.product_name}</Text> : null}
                    <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
                      <Text style={[styles.statusText, { color: st.color }]}>{st.label}</Text>
                    </View>
                  </View>
                </View>

                <View style={styles.tiles}>
                  <View style={[styles.tile, { backgroundColor: '#F3E6EA', borderColor: '#F3E6EA' }]}>
                    <Icon name="heart-outline" size={18} color={PURPLE} />
                    <Text style={styles.tileNum}>{cur.votes_count ?? 0}</Text>
                    <Text style={styles.tileLabel}>Total Votes</Text>
                  </View>
                  <View style={[styles.tile, { backgroundColor: '#F1E3E7', borderColor: '#BD96A1' }]}>
                    <Icon name="trophy-outline" size={18} color="#8C5A69" />
                    <Text style={styles.tileNum}>{cur.rank ? `#${cur.rank}` : '-'}</Text>
                    <Text style={styles.tileLabel}>Current Rank</Text>
                  </View>
                  <View style={[styles.tile, { backgroundColor: '#F3E6EA', borderColor: '#F3E6EA' }]}>
                    <Icon name="people-outline" size={18} color={PURPLE} />
                    <Text style={styles.tileNum}>{data.entries_count ?? 0}</Text>
                    <Text style={styles.tileLabel}>Total Entries</Text>
                  </View>
                </View>

                <View style={styles.voting}>
                  <View>
                    <Text style={styles.vLabel}>Voting status</Text>
                    <View style={[styles.vPill, !votingLive && styles.vPillOff]}>
                      <Text style={[styles.vPillText, !votingLive && styles.vPillTextOff]}>{votingLive ? 'Live' : 'Closed'}</Text>
                    </View>
                  </View>
                  <View style={styles.vRight}>
                    <Text style={styles.vLabel}>Contest closes</Text>
                    <Text style={styles.vDate}>{contest?.end_date ? fmtDate(contest.end_date) : '-'}</Text>
                  </View>
                </View>

                <View style={styles.twoBtns}>
                  <TouchableOpacity style={styles.outBtn} activeOpacity={0.85} onPress={() => navigation.navigate('UserContestVote', { code: cur.entry_code })}>
                    <Text style={styles.outBtnText}>View My Entry</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.outBtn} activeOpacity={0.85} onPress={() => setAll((v) => !v)}>
                    <Text style={styles.outBtnText}>{all ? 'Show Top 3' : 'Leaderboard'}</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : !pending.length && !mine.length ? (
              <View style={styles.noEntry}>
                <Icon name="trophy-outline" size={38} color="#B3A6A1" />
                <Text style={styles.noEntryTitle}>You haven't entered this contest yet</Text>
                <Text style={styles.muted}>Join the contest to see your votes and rank here.</Text>
              </View>
            ) : null}

            <View style={styles.boardCard}>
              <Text style={styles.boardTitle}>Contest Leaderboard</Text>
              {shown.length === 0 ? <PremiumEmpty icon="podium-outline" title="No entries yet" text="Approved entries will appear on the leaderboard. Check back soon." style={{ paddingTop: 20 }} /> : null}
              {shown.map((b) => (
                <TouchableOpacity
                  key={b.entry_id}
                  style={[styles.boardRow, b.is_mine && styles.boardMine]}
                  activeOpacity={0.8}
                  onPress={() => navigation.navigate('UserContestVote', { code: b.entry_code })}
                >
                  <View style={[styles.rankDot, b.is_mine && styles.rankDotMine]}>
                    <Text style={[styles.rankText, b.is_mine && { color: '#FFFFFF' }]}>{b.rank}</Text>
                  </View>
                  <Text style={[styles.boardName, b.is_mine && styles.boardNameMine]} numberOfLines={1}>
                    {b.is_mine ? `You · ${b.user_name || myName}` : b.user_name || 'Customer'}
                  </Text>
                  <Icon name="heart-outline" size={14} color={b.is_mine ? PURPLE : '#7D6F70'} />
                  <Text style={[styles.boardVotes, b.is_mine && { color: PURPLE }]}>{b.votes_count}</Text>
                </TouchableOpacity>
              ))}
              {myRow ? (
                <View style={[styles.boardRow, styles.boardMine]}>
                  <View style={[styles.rankDot, styles.rankDotMine]}><Text style={[styles.rankText, { color: '#FFFFFF' }]}>{myRow.rank}</Text></View>
                  <Text style={[styles.boardName, styles.boardNameMine]} numberOfLines={1}>You · {myName}</Text>
                  <Icon name="heart-outline" size={14} color={PURPLE} />
                  <Text style={[styles.boardVotes, { color: PURPLE }]}>{myRow.votes_count}</Text>
                </View>
              ) : null}
            </View>
          </ScrollView>

          {cur ? (
            <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
              <TouchableOpacity style={styles.cta} activeOpacity={0.9} onPress={() => shareEntry(cur.entry_code, data?.contest?.title || title)}>
                <Text style={styles.ctaText}>Share Voting Link</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4ECDF' },
  flex: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  body: { padding: 16 },
  muted: { fontSize: 12.5, color: '#7D6F70', textAlign: 'center' },
  link: { color: PURPLE, fontWeight: '700', fontSize: 13.5 },
  pendingCard: { backgroundColor: '#F3E6EA', borderRadius: 16, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#F3E6EA' },
  pendingTitle: { fontSize: 13.5, fontWeight: '700', color: '#2B1A1F' },
  hint: { fontSize: 12, color: '#7D6F70', marginTop: 10, textAlign: 'center', lineHeight: 17 },
  wideBtn: { marginTop: 10, alignItems: 'center', backgroundColor: PURPLE, borderRadius: 14, paddingVertical: 11 },
  wideBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  chips: { gap: 8, paddingBottom: 12 },
  chip: { maxWidth: 160, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7, backgroundColor: PURPLE_SOFT, borderWidth: 1, borderColor: '#F3E6EA' },
  chipOn: { backgroundColor: PURPLE, borderColor: PURPLE },
  chipText: { fontSize: 12.5, fontWeight: '700', color: '#641E32' },
  chipTextOn: { color: '#FFFFFF' },
  entryCard: { flexDirection: 'row', gap: 14, backgroundColor: '#F3E6EA', borderRadius: 18, padding: 12, borderWidth: 1, borderColor: '#F3E6EA' },
  entryImg: { width: 82, height: 104, borderRadius: 12, backgroundColor: PURPLE_SOFT },
  entryTitle: { fontSize: 18, fontWeight: '700', color: '#2B1A1F' },
  entryMeta: { fontSize: 12.5, color: '#7D6F70', marginTop: 4 },
  statusPill: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginTop: 8 },
  statusText: { fontSize: 11.5, fontWeight: '700' },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 14 },
  tile: { flex: 1, borderRadius: 16, borderWidth: 1, padding: 12 },
  tileNum: { fontSize: 22, fontWeight: '700', color: '#2B1A1F', marginTop: 8 },
  tileLabel: { fontSize: 11.5, color: '#7D6F70', marginTop: 2 },
  voting: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, borderRadius: 16, borderWidth: 1, borderColor: '#F3E6EA', padding: 14 },
  vLabel: { fontSize: 12, color: '#7D6F70' },
  vPill: { alignSelf: 'flex-start', backgroundColor: '#EAF1EA', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 3, marginTop: 6 },
  vPillOff: { backgroundColor: '#EEE4D6' },
  vPillText: { fontSize: 12, fontWeight: '700', color: '#4E7D5B' },
  vPillTextOff: { color: '#7D6F70' },
  vRight: { alignItems: 'flex-end' },
  vDate: { fontSize: 16, fontWeight: '700', color: '#2B1A1F', marginTop: 6 },
  twoBtns: { flexDirection: 'row', gap: 12, marginTop: 14 },
  outBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: PURPLE, borderRadius: 14, paddingVertical: 13 },
  outBtnText: { color: PURPLE, fontSize: 14, fontWeight: '700' },
  noEntry: { alignItems: 'center', paddingVertical: 24, gap: 6 },
  noEntryTitle: { fontSize: 15, fontWeight: '700', color: '#2B1A1F', marginTop: 6 },
  boardCard: { marginTop: 16, borderRadius: 18, borderWidth: 1, borderColor: '#F3E6EA', padding: 14 },
  boardTitle: { fontSize: 17, fontWeight: '700', color: '#2B1A1F', marginBottom: 6 },
  boardRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 6, borderRadius: 12 },
  boardMine: { backgroundColor: '#F3E6EA' },
  rankDot: { width: 28, height: 28, borderRadius: 16, backgroundColor: '#F3E6EA', alignItems: 'center', justifyContent: 'center' },
  rankDotMine: { backgroundColor: PURPLE },
  rankText: { fontSize: 12.5, fontWeight: '700', color: '#641E32' },
  boardName: { flex: 1, fontSize: 14, fontWeight: '600', color: '#2B1A1F' },
  boardNameMine: { fontWeight: '700' },
  boardVotes: { fontSize: 14, fontWeight: '700', color: '#2B1A1F', minWidth: 28, textAlign: 'right' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#F3E6EA' },
  cta: { alignItems: 'center', justifyContent: 'center', backgroundColor: PURPLE, borderRadius: 16, paddingVertical: 16 },
  ctaText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
