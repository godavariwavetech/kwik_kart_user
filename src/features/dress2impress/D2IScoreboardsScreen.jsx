import React, { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image, FlatList, RefreshControl, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as visitorApi from '../../api/endpoints/visitor';
import { resolveImage } from '../ecommerce/imageUrl';
import Skeleton from '../../components/ui/Skeleton';
import PremiumEmpty from '../../components/ui/PremiumEmpty';
import { D } from './d2i';
import { timeLabel } from './D2IInfo';

// Profile -> My Score Board: every contest this person has entered (finished ones too), each with its votes and rank.
// Tapping one opens that contest's scoreboard (Your Performance).
export default function D2IScoreboardsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(() => visitorApi.myScoreboards()
    .then((r) => { setRows(r.data?.scoreboards || []); setError(null); })
    .catch((e) => setError(e.message || 'Could not load your scoreboards')), []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const refresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const renderItem = ({ item: c }) => (
    <TouchableOpacity style={styles.row} activeOpacity={0.85} accessibilityRole="button"
      onPress={() => navigation.navigate('D2IPerformance', { contest: c, entry: c.entry, fromList: true })}>
      {c.entry.photo_url ? <Image source={{ uri: resolveImage(c.entry.photo_url) }} style={styles.img} resizeMode="cover" /> : <View style={styles.img} />}
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={1}>{c.title}</Text>
        <Text style={styles.sub} numberOfLines={1}>{[c.exhibition_title || c.org_name, timeLabel(c)].filter(Boolean).join(' · ')}</Text>
        <Text style={styles.score}>
          {c.entry.rank ? `Rank #${c.entry.rank} · ${c.entry.votes_count} vote${c.entry.votes_count === 1 ? '' : 's'}` : 'Under review'}
        </Text>
      </View>
      <Icon name="chevron-forward" size={18} color={D.rose} />
    </TouchableOpacity>
  );

  return (
    <View style={styles.page}>
      <StatusBar barStyle="dark-content" backgroundColor={D.paper} />
      <View style={[styles.head, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Back">
          <Icon name="chevron-back" size={26} color={D.ink} />
        </TouchableOpacity>
        <Text style={styles.headTitle}>My Score Board</Text>
        <View style={styles.headEnd} />
      </View>
      {rows === null && error ? (
        <PremiumEmpty icon="cloud-offline-outline" title="Couldn't load" text={error} cta="Try again" onPress={load} />
      ) : rows === null ? (
        <View style={styles.list}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} width="100%" height={84} radius={16} />)}</View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(c) => `${c.id}-${c.org_id || 0}`}
          renderItem={renderItem}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={D.burgundy} />}
          ListEmptyComponent={<PremiumEmpty icon="trophy-outline" title="No scoreboards yet" text="Enter a contest and its scoreboard will show up here." />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: D.paper },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 10 },
  headTitle: { fontSize: 19, fontWeight: '800', color: D.ink },
  headEnd: { width: 26 },
  list: { paddingHorizontal: 16, paddingTop: 6, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: D.white, borderRadius: 16, borderWidth: 1, borderColor: D.border, padding: 10 },
  img: { width: 54, height: 64, borderRadius: 12, backgroundColor: D.tint },
  body: { flex: 1 },
  title: { color: D.ink, fontSize: 15, fontWeight: '800' },
  sub: { color: D.muted, fontSize: 12, marginTop: 2 },
  score: { color: D.burgundy, fontSize: 13, fontWeight: '700', marginTop: 4 },
});
