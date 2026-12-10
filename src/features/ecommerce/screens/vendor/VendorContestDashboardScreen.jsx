import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, ActivityIndicator, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import { Hero, Podium, Winners, Row, SectionTitle, ord, PURPLE, boardStyles as b } from '../../components/ContestBoard';
import { ContestPageSkeleton } from '../../components/ContestSkeletons';
import { LightHeader } from '../user/fashionContestUserUi';

// Seller Mode contest dashboard: only THIS seller's participants, votes and rankings in full, plus the
// overall leaderboard (public data only) to compare against. The server answers only for a seller
// taking part in the contest and never sends other stores' contact details. Sellers cannot declare winners.
export default function VendorContestDashboardScreen() {
  const { orgId, id, title } = useRoute().params || {};
  const insets = useSafeAreaInsets();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(
    () => contestApi.getSellerDashboard(id, orgId).then((r) => { setData(r.data); setError(null); }).catch((e) => setError(e.message)),
    [id, orgId],
  );
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const done = !!data?.contest?.winner_declared;
  return (
    <View style={styles.container}>
      <LightHeader title="Contest Dashboard" subtitle={data?.contest?.title || title} />
      {!data && !error ? <ContestPageSkeleton /> : error && !data ? (
        <View style={styles.centered}>
          <Text style={b.empty}>{error}</Text>
          <TouchableOpacity onPress={load}><Text style={styles.link}>Try again</Text></TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30 }}
          refreshControl={<RefreshControl refreshing={refreshing} colors={[PURPLE]} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        >
          <Hero
            title={data.contest.title}
            status={data.contest.effective_status}
            items={[
              { label: 'My participants', value: data.totals.entries },
              { label: 'Votes received', value: data.totals.votes },
              { label: 'Best rank', value: data.best ? `#${data.best.rank}` : '-' },
            ]}
            note={data.best ? `Top from your store: ${data.best.user_name} · ${ord(data.best.rank)} of ${data.best.of} · ${data.best.votes_count} votes` : "None of your store's participants are live yet."}
          />
          {data.totals.pending_entries ? <Text style={styles.best}>{data.totals.pending_entries} entries waiting for approval.</Text> : null}

          {done ? (
            data.my_winners.length ? (
              <Winners winners={data.my_winners} accent={PURPLE} title="Winner from your store!" />
            ) : <Text style={styles.best}>Winners declared: none of your store's participants placed in the top 3.</Text>
          ) : <Text style={styles.best}>Winner status: not declared yet.</Text>}

          {!done ? <Podium entries={data.leaderboard.slice(0, 3)} /> : null}
          <SectionTitle count={data.participants.length}>My participants</SectionTitle>
          <View style={b.card}>
            {data.participants.length === 0 ? <Text style={b.empty}>No approved participants from your store yet.</Text> : null}
            {data.participants.map((r) => <Row key={r.entry_id} r={r} accent={PURPLE} extra={r.caption} />)}
          </View>

          <SectionTitle count={data.leaderboard.length}>{done ? 'Final rankings (all stores)' : 'Current rankings (all stores)'}</SectionTitle>
          <View style={b.card}>
            {data.leaderboard.map((r) => <Row key={r.entry_id} r={r} accent={PURPLE} mine={r.is_mine} extra={r.is_mine ? 'Your store' : null} />)}
          </View>
        </ScrollView>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FA' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  link: { color: PURPLE, fontWeight: '800', fontSize: 13.5 },
  best: { fontSize: 12.5, color: '#374151', marginTop: 10, lineHeight: 18 },
});
