import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Image, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import { resolveImage } from '../../imageUrl';
import { showToast } from '../../toast';
import { PurpleHeader, StatusChip, PURPLE, PURPLE_SOFT, fmtRange, timeLine } from './fashionContestUserUi';

// Fashion Contest list for a Clothing store's customers: the contests the store's admin runs,
// grouped Ongoing / Upcoming / Completed (voting-closed ones sit under Completed).
const TABS = [
  { key: 'active', label: 'Ongoing', statuses: ['active'] },
  { key: 'upcoming', label: 'Upcoming', statuses: ['upcoming'] },
  { key: 'completed', label: 'Completed', statuses: ['voting_closed', 'completed'] },
  { key: 'mine', label: 'Joined', statuses: null }, // contests the customer has entered
];
const entriesText = (n) => `${n} ${n === 1 ? 'entry' : 'entries'}`;

export default function FashionContestsScreen() {
  const navigation = useNavigation();
  const params = useRoute().params || {};
  const activeOrgId = useSelector((s) => s.auth.activeOrgId);
  const orgId = params.orgId ?? activeOrgId;
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState('active');
  const [items, setItems] = useState(null);
  const [enabled, setEnabled] = useState(true);
  const [mine, setMine] = useState({}); // contest id -> the customer's own entries in it
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () =>
      contestApi
        .listContests(orgId)
        .then((res) => {
          setEnabled(!!res.data.enabled);
          const list = res.data.contests || [];
          setItems(list);
          // Which contests the customer has entered: their entries come with each scoreboard.
          Promise.all(
            list.map((c) =>
              contestApi.getLeaderboard(c.id, orgId).then((r) => [c.id, r.data.mine || []]).catch(() => [c.id, []]),
            ),
          ).then((pairs) => setMine(Object.fromEntries(pairs)));
        })
        .catch((e) => {
          showToast(e.message);
          setItems((prev) => prev || []);
        }),
    [orgId],
  );
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const statuses = TABS.find((t) => t.key === tab).statuses;
  const shown = (items || []).filter((c) => (statuses ? statuses.includes(c.status) : (mine[c.id] || []).length > 0));

  const renderItem = ({ item }) => {
    const img = item.banner_image ? resolveImage(item.banner_image) : null;
    const when = timeLine(item);
    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('UserFashionContestDetail', { orgId, id: item.id })}
      >
        {img ? (
          <Image source={{ uri: img }} style={styles.banner} />
        ) : (
          <View style={[styles.banner, styles.bannerEmpty]}>
            <Icon name="shirt-outline" size={34} color={PURPLE} />
          </View>
        )}
        <View style={styles.body}>
          <View style={styles.row}>
            <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
            <StatusChip status={item.status} />
          </View>
          <Text style={styles.meta}>{fmtRange(item)}{item.hashtag ? ` · ${item.hashtag}` : ''}</Text>
          {(mine[item.id] || []).length ? (
            <View style={styles.joined}>
              <Icon name="checkmark-circle" size={14} color="#2E7D32" />
              <Text style={styles.joinedText}>You're participating · {entriesText(mine[item.id].length)}</Text>
            </View>
          ) : null}
          {item.top_prize ? (
            <View style={styles.prizeRow}>
              <Icon name="gift-outline" size={14} color={PURPLE} />
              <Text style={styles.prize} numberOfLines={1}>{item.top_prize}</Text>
            </View>
          ) : null}
          {when ? <Text style={styles.when}>{when}</Text> : null}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <PurpleHeader title="Fashion Contest" subtitle={params.orgName || 'Show your style, win prizes'} />
      <View style={styles.tabs}>
        {TABS.map((t) => (
          <TouchableOpacity key={t.key} style={[styles.tab, tab === t.key && styles.tabOn]} activeOpacity={0.8} onPress={() => setTab(t.key)}>
            <Text style={[styles.tabText, tab === t.key && styles.tabTextOn]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <FlatList
        data={items === null ? [] : shown}
        keyExtractor={(c) => String(c.id)}
        renderItem={renderItem}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[PURPLE]} />}
        ListEmptyComponent={
          items === null ? null : (
            <View style={styles.empty}>
              <Icon name="trophy-outline" size={40} color="#B5B5B5" />
              <Text style={styles.emptyTitle}>{enabled ? (tab === 'mine' ? "You haven't joined a contest yet" : 'No contests here') : 'Not available'}</Text>
              <Text style={styles.emptyText}>
                {enabled ? 'Check the other tabs, or come back soon for new contests.' : 'Fashion Contest is available for clothing stores.'}
              </Text>
            </View>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F5FC' },
  tabs: { flexDirection: 'row', backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  tab: { flex: 1, alignItems: 'center', borderRadius: 999, paddingVertical: 8, backgroundColor: PURPLE_SOFT },
  tabOn: { backgroundColor: PURPLE },
  tabText: { fontSize: 13, fontWeight: '700', color: PURPLE },
  tabTextOn: { color: '#FFFFFF' },
  list: { padding: 16, gap: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: '#ECE6FA' },
  banner: { width: '100%', height: 140, backgroundColor: PURPLE_SOFT },
  bannerEmpty: { alignItems: 'center', justifyContent: 'center' },
  body: { padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontSize: 15.5, fontWeight: '800', color: '#1F2937' },
  meta: { fontSize: 12, color: '#6B7280', marginTop: 6 },
  joined: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: '#EAF8EE', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginTop: 8 },
  joinedText: { fontSize: 12, fontWeight: '800', color: '#2E7D32' },
  prizeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  prize: { flex: 1, fontSize: 12.5, fontWeight: '600', color: PURPLE },
  when: { fontSize: 12, fontWeight: '700', color: '#2E7D32', marginTop: 6 },
  empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#1F2937', marginTop: 12 },
  emptyText: { fontSize: 13, color: '#6B7280', textAlign: 'center', marginTop: 6, lineHeight: 18 },
});
