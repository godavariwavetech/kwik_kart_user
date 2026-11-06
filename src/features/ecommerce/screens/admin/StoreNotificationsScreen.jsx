import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Image, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import useStoreAccess from '../../../../hooks/useStoreAccess';
import { showToast } from '../../toast';
import * as notificationsApi from '../../../../api/endpoints/notifications';
import { STATUS } from '../../../../api/endpoints/notifications';
import { ECOM } from '../../palette';
import { OrderCardsSkeleton } from '../../components/StoreSkeletons';
import { GreenHeader } from './deliveryBoyUi';
import { StatusChip, AUDIENCE_LABEL, whenLine } from './notificationUi';

// Store admin "Notifications" (2026-11-06): history of what this store sent or scheduled to its
// customers, with delivery and read counts. Staff reach it with Notifications > View; the
// Create button needs Notifications > Send. The backend enforces both.
const FILTERS = [
  { key: null, label: 'All' },
  { key: STATUS.SCHEDULED, label: 'Scheduled' },
  { key: STATUS.SENT, label: 'Sent' },
  { key: STATUS.CANCELLED, label: 'Cancelled' },
  { key: STATUS.FAILED, label: 'Failed' },
];

export default function StoreNotificationsScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const orgId = route.params?.orgId;
  const { can } = useStoreAccess(orgId);
  const canSend = can('notifications', 'send');
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState(null);
  const [items, setItems] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    if (!orgId) return Promise.resolve();
    return notificationsApi
      .list(orgId, filter ? { status: filter, limit: 100 } : { limit: 100 })
      .then((res) => setItems(res.data.notifications || []))
      .catch((e) => {
        showToast(e.message);
        setItems((prev) => prev || []);
      });
  }, [orgId, filter]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const renderItem = ({ item }) => (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.8}
      onPress={() => navigation.navigate('StoreNotificationDetail', { orgId, id: item.id })}
    >
      {item.image_url ? (
        <Image source={{ uri: item.image_url }} style={styles.thumb} />
      ) : (
        <View style={[styles.thumb, styles.thumbEmpty]}>
          <Icon name="notifications-outline" size={20} color={ECOM.primary} />
        </View>
      )}
      <View style={styles.info}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
          <StatusChip status={item.status} />
        </View>
        <Text style={styles.body} numberOfLines={2}>{item.body}</Text>
        <Text style={styles.meta} numberOfLines={1}>
          {whenLine(item)} · {AUDIENCE_LABEL[item.audience] || ''}
        </Text>
        {item.status === STATUS.SENT || item.status === STATUS.FAILED || item.status === STATUS.SENDING ? (
          <Text style={styles.stats}>
            Delivered {item.sent_count} / {item.recipient_count} · Read {item.read_count}
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <GreenHeader
        title="Notifications"
        subtitle="Messages to your store's customers"
        right={
          canSend ? (
            <TouchableOpacity
              style={styles.addBtn}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('StoreNotificationForm', { orgId })}
            >
              <Icon name="add" size={18} color={ECOM.primary} />
              <Text style={styles.addText}>Create</Text>
            </TouchableOpacity>
          ) : null
        }
      />

      <View style={styles.filters}>
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={String(f.key)}
            style={[styles.filter, filter === f.key && styles.filterOn]}
            activeOpacity={0.8}
            onPress={() => {
              setItems(null);
              setFilter(f.key);
            }}
          >
            <Text style={[styles.filterText, filter === f.key && styles.filterTextOn]}>{f.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {items === null ? (
        <OrderCardsSkeleton />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n) => String(n.id)}
          renderItem={renderItem}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[ECOM.primary]} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Icon name="notifications-off-outline" size={40} color="#B5B5B5" />
              <Text style={styles.emptyTitle}>No notifications yet</Text>
              <Text style={styles.emptyText}>
                {canSend
                  ? 'Tap Create to send your customers an offer or an update.'
                  : 'Notifications this store sends will show up here.'}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FA' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  addText: { color: ECOM.primary, fontWeight: '700', fontSize: 13, marginLeft: 2 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  filter: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#DADDE2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#FFFFFF',
  },
  filterOn: { backgroundColor: ECOM.primary, borderColor: ECOM.primary },
  filterText: { fontSize: 12, color: '#4B5563', fontWeight: '600' },
  filterTextOn: { color: '#FFFFFF' },
  list: { padding: 16, gap: 10 },
  card: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#EEF0F3',
  },
  thumb: { width: 52, height: 52, borderRadius: 8, marginRight: 12, backgroundColor: '#F1F3F5' },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center', backgroundColor: ECOM.primarySoft },
  info: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontSize: 14, fontWeight: '700', color: ECOM.ink },
  body: { fontSize: 12.5, color: '#4B5563', marginTop: 3, lineHeight: 17 },
  meta: { fontSize: 11, color: '#8A8F98', marginTop: 6 },
  stats: { fontSize: 11.5, color: ECOM.accentDark, fontWeight: '600', marginTop: 3 },
  empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: ECOM.ink, marginTop: 12 },
  emptyText: { fontSize: 13, color: '#6B7280', textAlign: 'center', marginTop: 6, lineHeight: 18 },
});
