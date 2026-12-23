import React, { useCallback, useState } from 'react';
import PremiumEmpty from '../../../../components/ui/PremiumEmpty';
import { View, Text, ScrollView, RefreshControl, ActivityIndicator, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import { LightHeader, PURPLE } from './fashionContestUserUi';
import { ContestPageSkeleton } from '../../components/ContestSkeletons';
import { Hero, Podium, Winners, Row, SectionTitle, boardStyles as b } from '../../components/ContestBoard';

// User Mode "View Score Board": the whole contest leaderboard (everyone sees it, entered or not) and,
// once the store admin has declared the winner, the final results. GET /my/fashion-contests/:id/scoreboard.
export default function ContestScoreboardScreen() {
  const navigation = useNavigation();
  const { orgId, id, title } = useRoute().params || {};
  const insets = useSafeAreaInsets();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () => contestApi.getScoreboard(id, orgId).then((r) => { setData(r.data); setError(null); }).catch((e) => setError(e.message || 'Could not load the score board')),
    [id, orgId],
  );
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const done = !!data?.contest?.winner_declared;
  const winnerRanks = new Set((data?.winners || []).map((w) => w.entry_id));
  return (
    <View style={styles.container}>
      <LightHeader title="Score Board" subtitle={data?.contest?.title || title || 'Fashion Contest'} />
      {!data && !error ? <ContestPageSkeleton /> : error && !data ? (
        <View style={styles.centered}>
          <Text style={styles.muted}>{error}</Text>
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
              { label: 'Participants', value: data.totals.participants },
              { label: 'Total votes', value: data.totals.votes },
              { label: 'Stores', value: data.totals.stores },
            ]}
          />
          {done ? <Winners winners={data.winners} accent={PURPLE} title="Contest Winners" /> : null}
          {!done ? <Podium entries={data.leaderboard.slice(0, 3)} /> : null}
          <SectionTitle count={data.leaderboard.length}>{done ? 'Final Rankings' : 'Current Rankings'}</SectionTitle>
          <View style={b.card}>
            {data.leaderboard.length === 0 ? <PremiumEmpty icon="podium-outline" title="No entries yet" text="Approved entries will appear here. Check back soon." style={{ paddingTop: 20 }} /> : null}
            {data.leaderboard.map((r) => (
              <Row
                key={r.entry_id}
                r={r}
                accent={PURPLE}
                mine
                // Final Rankings: only your own entry opens; other people's looks aren't clickable once results are out.
                onPress={done && !r.is_mine ? undefined : () => navigation.navigate('UserContestVote', { code: r.entry_code })}
                extra={winnerRanks.has(r.entry_id) ? 'Winner' : null}
              />
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3E6EA' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  muted: { fontSize: 12.5, color: '#7D6F70', textAlign: 'center' },
  link: { color: PURPLE, fontWeight: '700', fontSize: 13.5 },
});
