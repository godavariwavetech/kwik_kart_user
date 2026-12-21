import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Image, RefreshControl, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../../toast';
import * as notificationsApi from '../../../../api/endpoints/notifications';
import { ECOM } from '../../palette';
import { formatTs } from '../admin/notificationUi';

// The customer's notifications (2026-11-06): what their stores sent them. "This store" is the
// active store only; "All my stores" shows every store with its name on each row. Read state is
// per notification per store, so reading one store's never touches another's.
const PAGE = 30;

export default function MyNotificationsScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const activeOrgId = useSelector((s) => s.auth.activeOrgId);
  const [scope, setScope] = useState(activeOrgId ? 'store' : 'all');
  const [items, setItems] = useState(null);
  const [done, setDone] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const orgFilter = scope === 'store' ? activeOrgId : undefined;

  const load = useCallback(
    (offset = 0) =>
      notificationsApi
        .listMine({ org_id: orgFilter, limit: PAGE, offset })
        .then((res) => {
          const rows = res.data.notifications || [];
          setDone(rows.length < PAGE);
          setItems((prev) => (offset ? [...(prev || []), ...rows] : rows));
        })
        .catch((e) => {
          showToast(e.message);
          setItems((prev) => prev || []);
        }),
    [orgFilter],
  );
  useFocusEffect(useCallback(() => { load(0); }, [load]));

  const markAll = () => {
    if (!activeOrgId) return;
    notificationsApi
      .markAllRead(activeOrgId)
      .then(() => setItems((prev) => (prev || []).map((n) => (n.org_id === activeOrgId ? { ...n, is_read: 1 } : n))))
      .catch((e) => showToast(e.message));
  };

  const unreadHere = (items || []).some((n) => !n.is_read && n.org_id === activeOrgId);

  const renderItem = ({ item }) => (
    <TouchableOpacity
      style={[styles.row, !item.is_read && styles.rowUnread]}
      activeOpacity={0.8}
      onPress={() => {
        setItems((prev) => (prev || []).map((n) => (n.id === item.id ? { ...n, is_read: 1 } : n)));
        navigation.navigate('MyNotificationDetail', { id: item.id });
      }}
    >
      {item.image_url ? (
        <Image source={{ uri: item.image_url }} style={styles.thumb} />
      ) : (
        <View style={[styles.thumb, styles.thumbEmpty]}>
          <Icon name="megaphone-outline" size={20} color={ECOM.primary} />
        </View>
      )}
      <View style={styles.info}>
        <Text style={styles.store} numberOfLines={1}>{item.org_name}</Text>
        <Text style={[styles.title, !item.is_read && styles.titleUnread]} numberOfLines={1}>{item.title}</Text>
        <Text style={styles.body} numberOfLines={2}>{item.body}</Text>
        <Text style={styles.date}>{formatTs(item.sent_ts)}</Text>
      </View>
      {!item.is_read ? <View style={styles.dot} /> : null}
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Icon name="arrow-back" size={22} color={ECOM.ink} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notifications</Text>
        {unreadHere ? (
          <TouchableOpacity onPress={markAll}>
            <Text style={styles.markAll}>Mark all read</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {activeOrgId ? (
        <View style={styles.scopes}>
          {[
            { key: 'store', label: 'This store' },
            { key: 'all', label: 'All my stores' },
          ].map((s) => (
            <TouchableOpacity
              key={s.key}
              style={[styles.scope, scope === s.key && styles.scopeOn]}
              activeOpacity={0.8}
              onPress={() => {
                setItems(null);
                setScope(s.key);
              }}
            >
              <Text style={[styles.scopeText, scope === s.key && styles.scopeTextOn]}>{s.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      <FlatList
        data={items || []}
        keyExtractor={(n) => String(n.id)}
        renderItem={renderItem}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        onEndReachedThreshold={0.4}
        onEndReached={() => !done && items?.length && load(items.length)}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load(0);
              setRefreshing(false);
            }}
            colors={[ECOM.primary]}
          />
        }
        ListEmptyComponent={
          items === null ? null : (
            <View style={styles.empty}>
              <Icon name="notifications-outline" size={44} color="#B3A6A1" />
              <Text style={styles.emptyTitle}>No notifications yet</Text>
              <Text style={styles.emptyText}>Offers and updates from your stores will show up here.</Text>
            </View>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9F3EA' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  back: { marginRight: 12 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: ECOM.ink },
  markAll: { color: ECOM.primary, fontWeight: '700', fontSize: 13 },
  scopes: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  scope: { borderRadius: 999, borderWidth: 1, borderColor: '#EADFD0', paddingHorizontal: 14, paddingVertical: 6 },
  scopeOn: { backgroundColor: ECOM.primary, borderColor: ECOM.primary },
  scopeText: { fontSize: 12.5, fontWeight: '600', color: '#7D6F70' },
  scopeTextOn: { color: '#FFFFFF' },
  row: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F4EDE4' },
  rowUnread: { backgroundColor: '#EAF1EA' },
  thumb: { width: 54, height: 54, borderRadius: 12, marginRight: 12, backgroundColor: '#F4EDE4' },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center', backgroundColor: ECOM.primarySoft },
  info: { flex: 1 },
  store: { fontSize: 11, fontWeight: '700', color: ECOM.accentDark, marginBottom: 2 },
  title: { fontSize: 14, fontWeight: '600', color: ECOM.ink },
  titleUnread: { fontWeight: '700' },
  body: { fontSize: 12.5, color: '#7D6F70', marginTop: 2, lineHeight: 17 },
  date: { fontSize: 11, color: '#B3A6A1', marginTop: 5 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: ECOM.primary, marginLeft: 8, marginTop: 6 },
  empty: { alignItems: 'center', paddingTop: 80, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: ECOM.ink, marginTop: 12 },
  emptyText: { fontSize: 13, color: '#7D6F70', textAlign: 'center', marginTop: 6, lineHeight: 18 },
});
