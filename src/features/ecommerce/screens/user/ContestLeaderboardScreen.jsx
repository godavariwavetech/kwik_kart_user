import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Image, RefreshControl, ActivityIndicator, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import { resolveImage } from '../../imageUrl';
import { useTryBuyBookings, isDelivered } from './useTryBuyBookings';
import { PurpleHeader, PURPLE, PURPLE_SOFT, shareEntry, EntryProgress, entryHint } from './fashionContestUserUi';

// Scoreboard for one contest at this store: ranked approved entries with their votes, plus the
// caller's own entries (with status, rank and a Share button). GET /my/fashion-contests/:id/leaderboard.
const STATUS_TEXT = {
  awaiting_photo: 'Add your photo to finish this entry',
  pending: 'Waiting for store approval', approved: 'Approved', rejected: 'Not approved',
};
const STATUS_COLOR = { awaiting_photo: '#6A3FB5', pending: '#D9730D', approved: '#2E7D32', rejected: '#C62828' };

export default function ContestLeaderboardScreen() {
  const navigation = useNavigation();
  const { orgId, id, title } = useRoute().params || {};
  const insets = useSafeAreaInsets();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () =>
      contestApi
        .getLeaderboard(id, orgId)
        .then((r) => {
          setData(r.data);
          setError(null);
        })
        .catch((e) => setError(e.message || 'Could not load the scoreboard')),
    [id, orgId],
  );
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const { pending, requests } = useTryBuyBookings(id, data?.mine);

  const header = data ? (
    <View>
      <View style={styles.stats}>
        <View style={styles.stat}><Text style={styles.statNum}>{data.entries_count}</Text><Text style={styles.statLabel}>Entries</Text></View>
        <View style={styles.stat}><Text style={styles.statNum}>{data.votes_total}</Text><Text style={styles.statLabel}>Votes</Text></View>
      </View>
      {data.mine.length || pending.length ? (
        <>
          <Text style={styles.section}>My entries</Text>
          {pending.map((b) => (
            <View key={b.entry_id} style={styles.mineCard}>
              <Text style={styles.status}>{b.product_name || 'Your Try & Buy booking'}</Text>
              <EntryProgress entry={b} request={requests[b.source_ref_id]} />
              <Text style={styles.hint}>{entryHint(b, requests[b.source_ref_id])}</Text>
              {isDelivered(requests[b.source_ref_id]) ? (
                <TouchableOpacity
                  style={styles.addPhotoBtnWide}
                  activeOpacity={0.85}
                  onPress={() =>
                    navigation.navigate('UserContestSubmit', {
                      orgId, id, title, method: 'try_and_buy', requestId: b.source_ref_id,
                      productId: b.product_id, productName: b.product_name, vendorId: b.vendorId,
                    })
                  }
                >
                  <Text style={styles.addPhotoText}>Upload photo & join contest</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ))}
          {data.mine.map((m) => (
            <View key={m.entry_id} style={styles.mineCard}>
            <View style={styles.mineRow}>
              {m.photo_url ? (
                <Image source={{ uri: resolveImage(m.photo_url) }} style={styles.thumb} />
              ) : (
                <View style={[styles.thumb, styles.thumbEmpty]}><Icon name="camera-outline" size={20} color={PURPLE} /></View>
              )}
              <View style={styles.flex}>
                <Text style={[styles.status, { color: STATUS_COLOR[m.status] }]}>{STATUS_TEXT[m.status] || m.status}</Text>
                <Text style={styles.muted} numberOfLines={1}>
                  {m.status === 'awaiting_photo'
                    ? (m.product_name || 'Your Try & Buy booking')
                    : m.status === 'approved'
                    ? `${m.votes_count} votes${m.rank ? ` · Rank #${m.rank}` : ''}`
                    : 'Votes open after approval'}
                </Text>
              </View>
              {m.status === 'awaiting_photo' ? (
                <TouchableOpacity
                  style={styles.addPhotoBtn}
                  activeOpacity={0.85}
                  onPress={() => navigation.navigate('UserContestSubmit', { orgId, id, title, resumeEntryId: m.entry_id, productName: m.product_name })}
                >
                  <Text style={styles.addPhotoText}>Add photo</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity style={styles.shareBtn} activeOpacity={0.85} onPress={() => shareEntry(m.entry_code, title)}>
                  <Icon name="share-social-outline" size={18} color={PURPLE} />
                </TouchableOpacity>
              )}
            </View>
            <EntryProgress entry={m} request={requests[m.source_ref_id]} />
            {entryHint(m, requests[m.source_ref_id]) ? <Text style={styles.hint}>{entryHint(m, requests[m.source_ref_id])}</Text> : null}
            </View>
          ))}
        </>
      ) : null}
      <Text style={styles.section}>Leaderboard</Text>
    </View>
  ) : null;

  return (
    <View style={styles.container}>
      <PurpleHeader title="Scoreboard" subtitle={data?.contest?.title || title || 'Fashion Contest'} />
      {!data && !error ? (
        <View style={styles.centered}><ActivityIndicator color={PURPLE} /></View>
      ) : error && !data ? (
        <View style={styles.centered}>
          <Text style={styles.muted}>{error}</Text>
          <TouchableOpacity onPress={load}><Text style={styles.link}>Try again</Text></TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={data.leaderboard}
          keyExtractor={(e) => String(e.entry_id)}
          ListHeaderComponent={header}
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} colors={[PURPLE]} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />
          }
          ListEmptyComponent={<Text style={[styles.muted, styles.empty]}>No approved entries yet. Check back soon.</Text>}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.card, item.is_mine && styles.cardMine]}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('UserContestVote', { code: item.entry_code })}
            >
              <Text style={styles.pos}>{item.rank}</Text>
              <Image source={{ uri: resolveImage(item.photo_url) }} style={styles.thumb} />
              <View style={styles.flex}>
                <Text style={styles.name}>{item.user_name || 'Customer'}{item.is_mine ? ' (you)' : ''}</Text>
                {item.product_name ? <Text style={styles.muted} numberOfLines={1}>{item.product_name}</Text> : null}
              </View>
              <Text style={styles.votes}>{item.votes_count} <Text style={styles.votesLabel}>votes</Text></Text>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F5FC' },
  flex: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: '#ECE6FA' },
  statNum: { fontSize: 22, fontWeight: '800', color: PURPLE },
  statLabel: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  section: { fontSize: 14, fontWeight: '800', color: '#1F2937', marginTop: 18, marginBottom: 8 },
  mineCard: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 10, marginBottom: 8, borderWidth: 1, borderColor: '#ECE6FA' },
  mineRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  addPhotoBtnWide: { marginTop: 10, alignItems: 'center', backgroundColor: PURPLE, borderRadius: 12, paddingVertical: 10 },
  hint: { fontSize: 12, color: '#6B7280', marginTop: 10, textAlign: 'center', lineHeight: 17 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 14, padding: 10, marginBottom: 8, borderWidth: 1, borderColor: '#ECE6FA' },
  cardMine: { borderColor: PURPLE },
  pos: { width: 24, textAlign: 'center', fontWeight: '800', color: '#6B7280', fontSize: 15 },
  thumb: { width: 54, height: 66, borderRadius: 10, backgroundColor: PURPLE_SOFT },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  addPhotoBtn: { backgroundColor: PURPLE, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  addPhotoText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  name: { fontSize: 14, fontWeight: '800', color: '#1F2937' },
  status: { fontSize: 13.5, fontWeight: '800' },
  muted: { fontSize: 12.5, color: '#6B7280', marginTop: 2 },
  votes: { fontSize: 16, fontWeight: '800', color: PURPLE },
  votesLabel: { fontSize: 11, fontWeight: '600', color: '#6B7280' },
  shareBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  empty: { textAlign: 'center', paddingVertical: 30 },
  link: { color: PURPLE, fontWeight: '800', fontSize: 13.5 },
});
