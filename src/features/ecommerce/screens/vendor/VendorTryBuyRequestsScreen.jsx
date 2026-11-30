import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  StatusBar,
  Image,
  Linking,
  Modal,
  Pressable,
  TextInput,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import VendorHeader from './components/VendorHeader';
import VendorTabBar from './components/VendorTabBar';
import { VENDOR_GREEN } from './vendorMock';
import * as tryBuyApi from '../../../../api/endpoints/tryBuy';
import { showToast, confirm } from '../../toast';
import { resolveImage } from '../../imageUrl';
import { dayLabel } from '../../tryBuySlots';
import { splitMeetNote } from '../../meetLink';

// The seller's Try & Buy requests (2026-11-22), grouped by booked slot. A request starts
// 'requested'; the seller accepts or rejects it (forward only -- the server refuses anything
// else). Rejecting frees the slot place. Reached from Profile's Try & Buy card, the Orders
// screen and each slot on Delivery Slots (pre-filtered to that date + slot).

const C = { green: VENDOR_GREEN, bg: '#F8F9FA', card: '#FFFFFF', ink: '#1A1A1A', gray: '#7A7A7A', border: '#ECEEF2' };

const TABS = [
  { key: 'requested', label: 'To accept' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'closed', label: 'Declined / cancelled' },
];

const STATUS = {
  requested: { label: 'New', fg: '#5925DC', bg: '#F4F3FF' },
  accepted: { label: 'Accepted', fg: '#067647', bg: '#ECFDF3' },
  rejected: { label: 'Declined', fg: '#B42318', bg: '#FEF3F2' },
  cancelled: { label: 'Cancelled by customer', fg: '#6B6B6B', bg: '#F1F1F1' },
};

const money = (n) => {
  const v = Math.round(Number(n || 0) * 100) / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
};

export default function VendorTryBuyRequestsScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { vendorId, label = 'Try & Buy' } = route?.params || {};
  const [filter, setFilter] = useState({ date: route?.params?.date || null, slotId: route?.params?.slotId || null });
  const [tab, setTab] = useState('requested');
  const [list, setList] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(null);
  const [rejecting, setRejecting] = useState(null); // { req, reason }

  const load = useCallback(() => {
    if (!vendorId) return Promise.resolve();
    const params = {};
    if (filter.date) params.date = filter.date;
    if (filter.slotId) params.slot_id = filter.slotId;
    return tryBuyApi
      .vendorRequests(vendorId, params)
      .then((r) => setList(r.data.requests || []))
      .catch((e) => {
        showToast(e.message);
        setList((l) => l || []);
      });
  }, [vendorId, filter.date, filter.slotId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const counts = useMemo(() => {
    const c = { requested: 0, accepted: 0, closed: 0 };
    (list || []).forEach((r) => {
      if (r.status === 'requested') c.requested += 1;
      else if (r.status === 'accepted') c.accepted += 1;
      else c.closed += 1;
    });
    return c;
  }, [list]);

  const shown = (list || []).filter((r) =>
    tab === 'closed' ? r.status === 'rejected' || r.status === 'cancelled' : r.status === tab,
  );

  const accept = async (req) => {
    const ok = await confirm({
      title: `Accept this ${label} booking?`,
      message: `${req.customer_name || 'The customer'} will be told you accepted it${
        req.slot_label ? ` for ${dayLabel(req.slot_date)}, ${req.slot_label}` : ''
      }.`,
      confirmText: 'Accept',
      accentColor: C.green,
    });
    if (!ok) return;
    setBusy(req.id);
    try {
      await tryBuyApi.respondRequest(vendorId, req.id, 'accepted');
      showToast('Booking accepted');
      load();
    } catch (e) {
      showToast(e.message);
      load();
    } finally {
      setBusy(null);
    }
  };

  const reject = async () => {
    const { req, reason } = rejecting;
    setBusy(req.id);
    try {
      await tryBuyApi.respondRequest(vendorId, req.id, 'rejected', reason.trim() || undefined);
      showToast('Booking declined');
      setRejecting(null);
      load();
    } catch (e) {
      showToast(e.message);
      load();
    } finally {
      setBusy(null);
    }
  };

  const renderItem = ({ item: r }) => {
    const st = STATUS[r.status] || STATUS.cancelled;
    const address = [r.address_line, r.city, r.pincode].filter(Boolean).join(', ');
    return (
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.reqNo}>{r.order_number ? `Order #${r.order_number}` : `Booking #${r.id}`}</Text>
          <View style={[styles.pill, { backgroundColor: st.bg }]}>
            <Text style={[styles.pillText, { color: st.fg }]}>{st.label}</Text>
          </View>
        </View>

        {r.slot_label ? (
          <View style={styles.slotBox}>
            <Icon name="time-outline" size={15} color={C.green} />
            <Text style={styles.slotText}>
              {dayLabel(r.slot_date)} · {r.slot_label}
            </Text>
          </View>
        ) : null}

        <View style={styles.customerRow}>
          <Icon name="person-outline" size={15} color={C.gray} />
          <Text style={styles.customer} numberOfLines={1}>
            {r.contact_name || r.customer_name || 'Customer'}
          </Text>
          {r.contact_phone || r.customer_mobile ? (
            <TouchableOpacity
              style={styles.callBtn}
              onPress={() => Linking.openURL(`tel:${r.contact_phone || r.customer_mobile}`)}
            >
              <Icon name="call-outline" size={14} color={C.green} />
              <Text style={styles.callText}>{r.contact_phone || r.customer_mobile}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        {address ? (
          <View style={styles.customerRow}>
            <Icon name="location-outline" size={15} color={C.gray} />
            <Text style={styles.meta} numberOfLines={2}>
              {address}
            </Text>
          </View>
        ) : null}

        <View style={styles.items}>
          {r.items.map((it, i) => (
            <View key={`${it.product_id}-${it.variant_id}-${i}`} style={styles.itemRow}>
              <Image source={{ uri: resolveImage(it.image_url) }} style={styles.itemImg} />
              <View style={styles.flex1}>
                <Text style={styles.itemName} numberOfLines={2}>
                  {it.product_name}
                </Text>
                <Text style={styles.meta}>
                  {[it.variant_name && `Size ${it.variant_name}`, it.color && `Colour ${it.color}`, `Qty ${it.qty}`]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <Text style={styles.itemPrice}>₹{money(it.price)}</Text>
            </View>
          ))}
        </View>

        {(() => {
          const { link, text } = splitMeetNote(r.note);
          return (
            <>
              {link && r.status !== 'rejected' && r.status !== 'cancelled' ? (
                <TouchableOpacity
                  style={styles.joinBtn}
                  activeOpacity={0.85}
                  onPress={() => Linking.openURL(link).catch(() => showToast('Could not open the link'))}
                >
                  <Icon name="videocam" size={16} color="#FFFFFF" />
                  <Text style={styles.joinText}>Join video call</Text>
                </TouchableOpacity>
              ) : null}
              {text ? <Text style={styles.meta}>Customer note: {text}</Text> : null}
            </>
          );
        })()}
        {r.status === 'rejected' && r.rejected_reason ? <Text style={styles.meta}>Your reason: {r.rejected_reason}</Text> : null}
        <View style={styles.rowBetween}>
          <Text style={styles.meta}>Items value ₹{money(r.items_value)} (not charged)</Text>
          <Text style={styles.charge}>
            {label} delivery {r.delivery_charge > 0 ? `₹${money(r.delivery_charge)}` : 'Free'}
          </Text>
        </View>

        {r.status === 'requested' ? (
          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.rejectBtn}
              disabled={busy === r.id}
              onPress={() => setRejecting({ req: r, reason: '' })}
            >
              <Text style={styles.rejectText}>Reject</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.acceptBtn} disabled={busy === r.id} onPress={() => accept(r)}>
              {busy === r.id ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.acceptText}>Accept</Text>}
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <VendorHeader navigation={navigation} title={`${label} Bookings`} />

      <View style={styles.tabs}>
        {TABS.map((t) => (
          <TouchableOpacity key={t.key} style={styles.tab} onPress={() => setTab(t.key)}>
            <Text style={[styles.tabText, tab === t.key && styles.tabTextOn]} numberOfLines={1}>
              {t.label} ({counts[t.key]})
            </Text>
            {tab === t.key ? <View style={styles.tabLine} /> : null}
          </TouchableOpacity>
        ))}
      </View>

      {filter.date || filter.slotId ? (
        <View style={styles.filterBar}>
          <Icon name="funnel-outline" size={14} color={C.green} />
          <Text style={styles.filterText}>
            {filter.date ? dayLabel(filter.date) : ''}
            {filter.slotId ? ' · one slot' : ''}
          </Text>
          <TouchableOpacity onPress={() => setFilter({ date: null, slotId: null })} hitSlop={8}>
            <Text style={styles.clearText}>Show all</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {list === null ? (
        <ActivityIndicator color={C.green} style={styles.loading} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(r) => String(r.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load().finally(() => setRefreshing(false));
              }}
            />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>
              {tab === 'requested'
                ? `No new ${label} bookings.`
                : tab === 'accepted'
                  ? 'No accepted bookings.'
                  : 'Nothing declined or cancelled.'}
            </Text>
          }
        />
      )}

      <VendorTabBar navigation={navigation} active="home" />

      <Modal visible={!!rejecting} transparent animationType="slide" onRequestClose={() => setRejecting(null)}>
        <Pressable style={styles.backdrop} onPress={() => setRejecting(null)} />
        {rejecting ? (
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <Text style={styles.sheetTitle}>Reject booking #{rejecting.req.id}?</Text>
            <Text style={styles.meta}>The customer is told, and the slot place is freed for someone else.</Text>
            <TextInput
              style={styles.input}
              value={rejecting.reason}
              onChangeText={(t) => setRejecting((x) => ({ ...x, reason: t }))}
              placeholder="Reason (optional), e.g. Size out of stock"
              placeholderTextColor="#A0A0A0"
              maxLength={200}
              multiline
            />
            <View style={styles.actions}>
              <TouchableOpacity style={styles.rejectBtn} onPress={() => setRejecting(null)}>
                <Text style={styles.rejectText}>Keep</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.acceptBtn, styles.dangerBtn]} onPress={reject} disabled={busy === rejecting.req.id}>
                {busy === rejecting.req.id ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.acceptText}>Reject</Text>}
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  flex1: { flex: 1 },
  loading: { marginTop: 40 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },

  tabs: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#EAEAEA' },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 12 },
  tabText: { fontSize: 12.5, fontWeight: '600', color: C.gray },
  tabTextOn: { color: C.green, fontWeight: '800' },
  tabLine: { position: 'absolute', bottom: 0, left: 16, right: 16, height: 3, borderRadius: 2, backgroundColor: C.green },

  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#EAF7EC',
  },
  filterText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#24543A' },
  clearText: { fontSize: 12, fontWeight: '700', color: C.green },

  listContent: { padding: 16, paddingBottom: 40 },
  empty: { textAlign: 'center', color: C.gray, marginTop: 40, fontSize: 13 },
  card: {
    backgroundColor: C.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    padding: 14,
    marginBottom: 12,
    gap: 8,
  },
  reqNo: { fontSize: 14, fontWeight: '800', color: C.ink },
  pill: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  pillText: { fontSize: 11, fontWeight: '800' },
  slotBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EAF7EC',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  slotText: { fontSize: 13, fontWeight: '700', color: '#24543A' },
  customerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  customer: { flex: 1, fontSize: 13, fontWeight: '700', color: C.ink },
  callBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  callText: { fontSize: 12, fontWeight: '700', color: C.green },
  meta: { flexShrink: 1, fontSize: 12, color: C.gray, lineHeight: 17 },
  joinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: 10,
    backgroundColor: VENDOR_GREEN,
    marginTop: 8,
  },
  joinText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  items: { borderTopWidth: 1, borderTopColor: '#F2F2F2', paddingTop: 8, gap: 8 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemImg: { width: 44, height: 52, borderRadius: 6, backgroundColor: '#EEEEEE' },
  itemName: { fontSize: 12.5, fontWeight: '700', color: C.ink },
  itemPrice: { fontSize: 12.5, fontWeight: '700', color: C.ink },
  charge: { fontSize: 12, fontWeight: '700', color: C.ink },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  rejectBtn: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#D5D5D5',
    borderRadius: 8,
    alignItems: 'center',
    paddingVertical: 11,
  },
  rejectText: { fontSize: 13.5, fontWeight: '700', color: C.ink },
  acceptBtn: { flex: 1, backgroundColor: C.green, borderRadius: 8, alignItems: 'center', paddingVertical: 11 },
  dangerBtn: { backgroundColor: '#D32F2F' },
  acceptText: { fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 16,
    gap: 10,
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: C.ink },
  input: {
    borderWidth: 1,
    borderColor: '#E3E3E3',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 60,
    textAlignVertical: 'top',
    fontSize: 13,
    color: C.ink,
  },
});
