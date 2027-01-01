import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SectionList, Image, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import PremiumEmpty from '../../../../components/ui/PremiumEmpty';
import { showToast } from '../../toast';
import * as notificationsApi from '../../../../api/endpoints/notifications';
import { ECOM } from '../../palette';
import { format, isToday, isYesterday } from 'date-fns';
import BurgundyHeader from '../../components/BurgundyHeader';
import { resolveImage } from '../../imageUrl';
import Skeleton from '../../../../components/ui/Skeleton';

// The customer's notifications (2026-11-06): what their stores sent them. "This store" is the
// active store only; "All my stores" shows every store with its name on each row. Read state is
// per notification per store, so reading one store's never touches another's.
const PAGE = 30;

// What a message is about -> its icon and colours. Automatic messages say so themselves (rule_key); one a store wrote
// goes by what tapping it opens, else it is an announcement.
const KINDS = [
  [/contest_winners|contest_votes/, 'trophy', '#A06A12', '#FBEFD3'],
  [/contest/, 'ribbon', '#9D122F', '#FBE1E6'],
  [/cart/, 'cart', '#B4581A', '#FDE9D8'],
  [/welcome/, 'storefront', '#156631', '#E0F0E5'],
  [/order/, 'bag-check', '#2F5D8C', '#E1ECF7'],
  [/new_arrivals|product|category/, 'pricetag', '#6B4691', '#EDE5F6'],
  [/win_back/, 'heart', '#9D122F', '#FBE1E6'],
];
const ANNOUNCE = [null, 'megaphone', ECOM.primary, '#F1E3E7'];
const kindOf = (n) => { const k = String(n.rule_key || n.action_type || ''); return KINDS.find((x) => x[0].test(k)) || ANNOUNCE; };
// Automatic titles open with an emoji; the icon already says it, so it is left out here (the message itself keeps it).
const titleOf = (n) => (n.rule_key ? String(n.title || '').replace(/^[\p{Extended_Pictographic}\uFE0F\u200D]+\s*/u, '') : n.title);

const dayOf = (ts) => { const d = new Date(Number(ts) * 1000); return isToday(d) ? 'Today' : isYesterday(d) ? 'Yesterday' : 'Earlier'; };
const timeOf = (ts) => { if (!ts) return ''; const d = new Date(Number(ts) * 1000); return format(d, isToday(d) || isYesterday(d) ? 'h:mm a' : 'dd MMM'); };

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
  const unread = (items || []).filter((n) => !n.is_read).length;
  const sections = useMemo(() => ['Today', 'Yesterday', 'Earlier']
    .map((title) => ({ title, data: (items || []).filter((n) => dayOf(n.sent_ts) === title) }))
    .filter((x) => x.data.length), [items]);

  const renderItem = ({ item }) => {
    const [, icon, color, bg] = kindOf(item);
    return (
      <TouchableOpacity
        style={[styles.card, !item.is_read && styles.cardUnread]}
        activeOpacity={0.85}
        accessibilityLabel={`${item.is_read ? '' : 'Unread. '}${titleOf(item)}, ${item.org_name}`}
        onPress={() => {
          setItems((prev) => (prev || []).map((n) => (n.id === item.id ? { ...n, is_read: 1 } : n)));
          navigation.navigate('MyNotificationDetail', { id: item.id });
        }}
      >
        <View style={[styles.icon, { backgroundColor: bg }]}>
          <Icon name={icon} size={22} color={color} />
        </View>
        <View style={styles.info}>
          <Text style={[styles.title, !item.is_read && styles.titleUnread]} numberOfLines={2}>{titleOf(item)}</Text>
          <Text style={styles.body} numberOfLines={2}>{item.body}</Text>
          {item.image_url ? <Image source={{ uri: resolveImage(item.image_url) }} style={styles.picture} /> : null}
          <View style={styles.foot}>
            {item.org_logo ? <Image source={{ uri: resolveImage(item.org_logo) }} style={styles.logo} /> : <Icon name="storefront-outline" size={13} color={ECOM.accentDark} />}
            <Text style={styles.store} numberOfLines={1}>{item.org_name}</Text>
            <Text style={styles.time}>{timeOf(item.sent_ts)}</Text>
          </View>
        </View>
        {!item.is_read ? <View style={styles.dot} /> : null}
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <BurgundyHeader
        title="Notifications"
        subtitle={!items?.length ? null : unread ? `${unread}${done ? '' : '+'} unread` : 'You are all caught up'}
        onBack={() => navigation.goBack()}
        right={unreadHere ? (
          <TouchableOpacity style={styles.markAll} onPress={markAll} activeOpacity={0.85}>
            <Icon name="checkmark-done" size={15} color="#FFFFFF" />
            <Text style={styles.markAllText}>Mark all read</Text>
          </TouchableOpacity>
        ) : null}
      />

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

      <SectionList
        sections={sections}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        renderSectionHeader={({ section }) => <Text style={styles.day}>{section.title}</Text>}
        keyExtractor={(n) => String(n.id)}
        renderItem={renderItem}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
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
          items === null ? (
            <View style={styles.loading}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} width="100%" height={104} radius={18} />)}</View>
          ) : (
            <PremiumEmpty icon="notifications-outline" title="No notifications yet" text="Offers and updates from your stores will show up here." />
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FBF6EE' },
  markAll: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  markAllText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12.5 },
  scopes: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 14 },
  scope: { borderRadius: 999, borderWidth: 1, borderColor: '#EADFD0', backgroundColor: '#FFFFFF', paddingHorizontal: 15, paddingVertical: 8 },
  scopeOn: { backgroundColor: ECOM.primary, borderColor: ECOM.primary },
  scopeText: { fontSize: 13, fontWeight: '700', color: ECOM.ink },
  scopeTextOn: { color: '#FFFFFF' },
  loading: { gap: 10, paddingTop: 18 },
  day: { fontSize: 15, fontWeight: '800', color: ECOM.ink, marginTop: 18, marginBottom: 10 },
  card: { flexDirection: 'row', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: '#EFE5D8', padding: 14, marginBottom: 10 },
  cardUnread: { backgroundColor: '#FFF7F8', borderColor: '#EBCBD3' },
  icon: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1 },
  title: { fontSize: 15, paddingRight: 12, lineHeight: 20, fontWeight: '600', color: ECOM.ink },
  titleUnread: { fontWeight: '800' },
  dot: { position: 'absolute', top: 14, right: 12, width: 9, height: 9, borderRadius: 5, backgroundColor: '#C52C5E' },
  body: { fontSize: 13, color: '#7D6F70', marginTop: 3, lineHeight: 18.5 },
  picture: { width: '100%', height: 120, borderRadius: 12, marginTop: 10, backgroundColor: '#EEE4D6' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 9 },
  logo: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#EEE4D6' },
  store: { flex: 1, fontSize: 12, fontWeight: '700', color: ECOM.accentDark },
  time: { fontSize: 11.5, color: '#7D6F70' },
});
