import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, RefreshControl, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as contestApi from '../../../../api/endpoints/fashionContest';
import { CONTEST_STATUS, APPROVAL_STATUS, useClothingStore } from '../../fashionContest';
import { ECOM } from '../../palette';
import { OrderCardsSkeleton } from '../../components/StoreSkeletons';
import { GreenHeader } from './deliveryBoyUi';
import { StatusPill, ApprovalPill, handleContestError, fmtRange } from './fashionContestUi';

// Admin "Fashion Contest" (Clothing stores only): every contest from the backend's
// /dashboard_api/fashion-contest/contests, filtered by status. Create / open from here.
// Approval filters (Pending Review / Approved / Rejected) and schedule filters (Upcoming / Ongoing /
// Completed ...): a contest's approval_status and status are separate backend fields.
const FILTERS = [{ key: null, label: 'All' }]
  .concat(Object.keys(APPROVAL_STATUS).map((k) => ({ key: 'a:' + k, label: APPROVAL_STATUS[k].label })))
  .concat(Object.keys(CONTEST_STATUS).filter((k) => k !== 'draft').map((k) => ({ key: 's:' + k, label: CONTEST_STATUS[k].label })));
const matches = (c, key) => {
  if (!key) return true;
  const [kind, v] = key.split(':');
  return kind === 'a' ? (c.approval_status || 'pending') === v : c.status === v;
};

export default function FashionContestsScreen() {
  const navigation = useNavigation();
  const orgId = useRoute().params?.orgId;
  const insets = useSafeAreaInsets();
  const clothing = useClothingStore(orgId);
  const [filter, setFilter] = useState(null);
  const [items, setItems] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    if (!orgId) return Promise.resolve();
    return contestApi
      .listContests(orgId)
      .then((res) => setItems(res.data || []))
      .catch((e) => {
        handleContestError(e);
        setItems((prev) => prev || []);
      });
  }, [orgId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const shown = (items || []).filter((c) => matches(c, filter));

  const renderItem = ({ item }) => (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.8}
      onPress={() => navigation.navigate('FashionContestDetail', { orgId, id: item.id })}
    >
      <View style={styles.titleRow}>
        <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
        <ApprovalPill status={item.approval_status || 'pending'} />
      </View>
      {item.approval_status === 'approved' ? (
        <View style={styles.pills}><StatusPill status={item.status} /></View>
      ) : null}
      {item.approval_status === 'rejected' ? (
        <Text style={styles.reason} numberOfLines={2}>Reason: {item.rejection_reason || 'Not provided'}</Text>
      ) : null}
      <Text style={styles.meta}>{fmtRange(item)}{item.hashtag ? ` · ${item.hashtag}` : ''}</Text>
      <Text style={styles.stats}>
        {item.stores_count || 0} stores · {item.entries_count || 0} entries · {item.total_votes || 0} votes
      </Text>
    </TouchableOpacity>
  );

  let body;
  if (clothing.loading) {
    body = <OrderCardsSkeleton />;
  } else if (!clothing.enabled) {
    body = (
      <View style={styles.empty}>
        <Icon name="shirt-outline" size={40} color="#B5B5B5" />
        <Text style={styles.emptyTitle}>Clothing stores only</Text>
        <Text style={styles.emptyText}>Fashion Contest is available for Clothing store verticals.</Text>
      </View>
    );
  } else if (items === null) {
    body = <OrderCardsSkeleton />;
  } else {
    body = (
      <>
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            {FILTERS.map((f) => (
              <TouchableOpacity
                key={String(f.key)}
                style={[styles.filter, filter === f.key && styles.filterOn]}
                activeOpacity={0.8}
                onPress={() => setFilter(f.key)}
              >
                <Text style={[styles.filterText, filter === f.key && styles.filterTextOn]}>{f.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
        <FlatList
          data={shown}
          keyExtractor={(c) => String(c.id)}
          renderItem={renderItem}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[ECOM.primary]} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Icon name="trophy-outline" size={40} color="#B5B5B5" />
              <Text style={styles.emptyTitle}>{filter ? 'No contests with this status' : 'No contests yet'}</Text>
              <Text style={styles.emptyText}>Tap Create to start a fashion contest.</Text>
            </View>
          }
        />
      </>
    );
  }

  return (
    <View style={styles.container}>
      <GreenHeader
        title="Fashion Contest"
        subtitle="Create, submit for review and manage contests"
        right={
          clothing.enabled ? (
            <TouchableOpacity
              style={styles.addBtn}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('FashionContestForm', { orgId })}
            >
              <Icon name="add" size={18} color={ECOM.primary} />
              <Text style={styles.addText}>Create</Text>
            </TouchableOpacity>
          ) : null
        }
      />
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FA' },
  addBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  addText: { color: ECOM.primary, fontWeight: '700', fontSize: 13, marginLeft: 2 },
  filters: { paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  filter: { borderRadius: 999, borderWidth: 1, borderColor: '#DADDE2', paddingHorizontal: 12, paddingVertical: 6, backgroundColor: '#FFFFFF' },
  filterOn: { backgroundColor: ECOM.primary, borderColor: ECOM.primary },
  filterText: { fontSize: 12, color: '#4B5563', fontWeight: '600' },
  filterTextOn: { color: '#FFFFFF' },
  list: { padding: 16, gap: 10 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#EEF0F3' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontSize: 14.5, fontWeight: '700', color: ECOM.ink },
  pills: { flexDirection: 'row', marginTop: 6 },
  reason: { fontSize: 12, color: '#C62828', marginTop: 6 },
  meta: { fontSize: 12, color: '#6B7280', marginTop: 6 },
  stats: { fontSize: 11.5, color: ECOM.accentDark, fontWeight: '600', marginTop: 4 },
  empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: ECOM.ink, marginTop: 12 },
  emptyText: { fontSize: 13, color: '#6B7280', textAlign: 'center', marginTop: 6, lineHeight: 18 },
});
