import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, RefreshControl, ActivityIndicator, TouchableOpacity, Alert, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import * as contestApi from '../../../../api/endpoints/fashionContest';
import { showToast } from '../../toast';
import { Hero, Podium, Winners, Row, SectionTitle, PURPLE, boardStyles as b } from '../../components/ContestBoard';
import { LightHeader } from '../user/fashionContestUserUi';

// Admin Mode contest dashboard: totals, every participant (name, mobile, store, votes, rank) and the
// one-time winner declaration. Declaring saves the top 3 on the backend (a second attempt is refused)
// and closes voting for this store.
export default function ContestDashboardScreen() {
  const { orgId, id } = useRoute().params || {};
  const insets = useSafeAreaInsets();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(
    () => contestApi.getDashboard(orgId, id).then((r) => { setData(r.data); setError(null); }).catch((e) => setError(e.message)),
    [orgId, id],
  );
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const declare = () => {
    const top = data.participants[0];
    Alert.alert(
      'Declare winner?',
      `${top.user_name} (${top.vendor_name}) is leading with ${top.votes_count} votes. The top ${Math.min(3, data.participants.length)} will be saved as the final result and voting will close. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Declare winner',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await contestApi.declareWinner(orgId, id);
              showToast('Winner declared');
            } catch (e) {
              showToast(e.message);
            } finally {
              setBusy(false);
              load();
            }
          },
        },
      ],
    );
  };

  const done = !!data?.contest?.winner_declared;
  return (
    <View style={styles.container}>
      <LightHeader title="Contest Dashboard" subtitle={data?.contest?.title || 'Fashion Contest'} />
      {!data && !error ? <View style={styles.centered}><ActivityIndicator color={PURPLE} /></View> : error && !data ? (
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
              { label: 'Participants', value: data.totals.participants },
              { label: 'Total votes', value: data.totals.votes },
              { label: 'Stores', value: data.totals.stores },
            ]}
            note={data.totals.pending_entries ? `${data.totals.pending_entries} entries are pending approval and not ranked yet.` : null}
          />

          {done ? <Winners winners={data.winners} accent={PURPLE} title="Declared Winners" /> : null}

          {!done ? <Podium entries={data.participants.slice(0, 3)} /> : null}
          <SectionTitle count={data.participants.length}>{done ? 'Final Rankings' : 'Leaderboard'}</SectionTitle>
          <View style={b.card}>
            {data.participants.length === 0 ? <Text style={b.empty}>No approved participants yet.</Text> : null}
            {data.participants.map((r) => (
              <Row key={r.entry_id} r={r} accent={PURPLE} extra={r.user_mobile ? `${r.user_mobile} · ${r.entry_code}` : r.entry_code} />
            ))}
          </View>

          {!done ? (
            <TouchableOpacity
              style={[styles.cta, (!data.can_declare || busy) && { opacity: 0.5 }]}
              disabled={!data.can_declare || busy}
              activeOpacity={0.85}
              onPress={declare}
            >
              {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.ctaText}>Declare Winner</Text>}
            </TouchableOpacity>
          ) : <Text style={styles.note}>The winner has been declared. Results are final.</Text>}
          {!done && !data.can_declare ? <Text style={styles.note}>A winner can be declared once the contest has started and has approved entries.</Text> : null}
        </ScrollView>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FA' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  link: { color: PURPLE, fontWeight: '800', fontSize: 13.5 },
  note: { fontSize: 12, color: '#6B7280', marginTop: 10, textAlign: 'center' },
  cta: { marginTop: 18, backgroundColor: PURPLE, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  ctaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
