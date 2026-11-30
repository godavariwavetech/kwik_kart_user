import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
  Linking,
} from 'react-native';
import { splitMeetNote } from '../../meetLink';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import EmptyState from '../../../../components/ui/EmptyState';
import { ECOM } from '../../palette';
import { showToast, confirm } from '../../toast';
import { resolveImage } from '../../imageUrl';
import * as tryBuyApi from '../../../../api/endpoints/tryBuy';
import { TRY_COLORS, TRY_LABEL, formatCharge } from '../../components/TryAtHomeCard';
import { dayLabel } from '../../tryBuySlots';

const money = (n) => {
  const v = Math.round(Number(n || 0) * 100) / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
};

// requested -> accepted / rejected by the seller (2026-11-22), or cancelled by the customer
// while still 'requested'.
const STATUS = {
  requested: { label: 'Waiting for seller', fg: TRY_COLORS.main, bg: TRY_COLORS.soft },
  accepted: { label: 'Accepted', fg: '#067647', bg: '#ECFDF3' },
  rejected: { label: 'Declined', fg: '#B42318', bg: '#FEF3F2' },
  cancelled: { label: 'Cancelled', fg: '#6B6B6B', bg: '#F1F1F1' },
  // An accepted request is an order (2026-11-23): its delivery progress comes from the order.
  out_for_delivery: { label: 'Out for delivery', fg: '#2F6FE4', bg: '#EEF4FF' },
  delivered: { label: 'Delivered', fg: '#067647', bg: '#ECFDF3' },
};
const statusKey = (req) =>
  req.status === 'accepted' && req.order_status === 5
    ? 'delivered'
    : req.status === 'accepted' && req.order_status === 4
      ? 'out_for_delivery'
      : req.status;

const fmtDate = (v) => {
  const d = new Date(v);
  return isNaN(d) ? '' : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

// The customer's own Try & Buy requests (GET /ecommerce/try-buy/requests), one per seller.
export default function TryBuyRequestsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [requests, setRequests] = useState(null); // null = loading
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [cancelling, setCancelling] = useState(null);

  const load = useCallback(async () => {
    try {
      const r = await tryBuyApi.listRequests();
      setRequests(r.data.requests || []);
      setError(null);
    } catch (e) {
      setError(e.message || 'Could not load bookings');
      setRequests((cur) => cur || []);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const cancel = async (req) => {
    const ok = await confirm({
      title: 'Cancel this booking?',
      message: `Your ${TRY_LABEL} booking with ${req.vendor_name} will be cancelled.`,
      confirmText: 'Cancel booking',
      cancelText: 'Keep',
      destructive: true,
    });
    if (!ok) return;
    setCancelling(req.id);
    try {
      await tryBuyApi.cancelRequest(req.id);
      await load();
    } catch (e) {
      showToast(e.message);
      load();
    } finally {
      setCancelling(null);
    }
  };

  const renderItem = ({ item: req }) => {
    const st = STATUS[statusKey(req)] || { label: req.status, fg: '#444', bg: '#EEE' };
    return (
      <View style={styles.card}>
        <View style={styles.cardHead}>
          <MaterialCommunityIcons name="storefront-outline" size={18} color={ECOM.ink} />
          <View style={styles.flex1}>
            <Text style={styles.vendor} numberOfLines={1}>{req.vendor_name}</Text>
            <Text style={styles.meta}>{req.order_number ? `Order #${req.order_number}` : `Booking #${req.id}`} ·{fmtDate(req.created_at)}</Text>
          </View>
          <View style={[styles.status, { backgroundColor: st.bg }]}>
            <Text style={[styles.statusText, { color: st.fg }]}>{st.label}</Text>
          </View>
        </View>

        {req.items.map((it, i) => (
          <View key={`${req.id}-${i}`} style={styles.itemRow}>
            <Image source={{ uri: resolveImage(it.image_url) }} style={styles.itemImage} />
            <View style={styles.flex1}>
              <Text style={styles.itemName} numberOfLines={2}>{it.product_name}</Text>
              <Text style={styles.meta}>
                {[it.variant_name && `Size ${it.variant_name}`, it.color && `Colour ${it.color}`, `Qty ${it.qty}`]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            <Text style={styles.itemPrice}>₹{money(it.price)}</Text>
          </View>
        ))}

        <View style={styles.sumRow}>
          <Text style={styles.sumLabel}>Items value (not charged)</Text>
          <Text style={styles.sumValue}>₹{money(req.items_value)}</Text>
        </View>
        <View style={styles.sumRow}>
          <Text style={styles.sumLabel}>{TRY_LABEL} delivery</Text>
          <Text style={styles.sumValue}>{formatCharge(req.delivery_charge)}</Text>
        </View>
        {req.slot_label ? (
          <Text style={styles.meta}>
            Delivery slot: {req.slot_date ? `${dayLabel(req.slot_date)}, ` : ''}
            {req.slot_label}
          </Text>
        ) : null}
        {req.status === 'rejected' && req.rejected_reason ? (
          <Text style={styles.meta}>Seller's reason: {req.rejected_reason}</Text>
        ) : null}
        {(() => {
          const { link, text } = splitMeetNote(req.note);
          return (
            <>
              {link && req.status !== 'rejected' && req.status !== 'cancelled' ? (
                <TouchableOpacity
                  style={styles.joinBtn}
                  activeOpacity={0.85}
                  onPress={() => Linking.openURL(link).catch(() => showToast('Could not open the link'))}
                >
                  <Icon name="videocam" size={16} color="#FFFFFF" />
                  <Text style={styles.joinText}>Join video call</Text>
                </TouchableOpacity>
              ) : null}
              {text ? <Text style={styles.meta}>Note: {text}</Text> : null}
            </>
          );
        })()}
        {/* Shared Try & Buy (2026-11-17): a friend's booking you're part of -- only its owner
            can cancel it. is_mine is absent on older servers, so treat that as "mine". */}
        {req.share_id && req.is_mine === 0 ? (
          <Text style={styles.meta}>Shared booking · booked by a friend</Text>
        ) : null}

        {req.status === 'requested' && req.is_mine !== 0 ? (
          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={() => cancel(req)}
            disabled={cancelling === req.id}
            activeOpacity={0.85}
          >
            {cancelling === req.id ? (
              <ActivityIndicator size="small" color="#D32F2F" />
            ) : (
              <Text style={styles.cancelText}>Cancel booking</Text>
            )}
          </TouchableOpacity>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Icon name="arrow-back" size={20} color="#1A1A1A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My {TRY_LABEL} bookings</Text>
      </View>

      {requests === null ? (
        <ActivityIndicator style={styles.loading} color={TRY_COLORS.main} />
      ) : (
        <FlatList
          data={requests}
          keyExtractor={(r) => String(r.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListHeaderComponent={
            error ? (
              <TouchableOpacity style={styles.errorBanner} onPress={onRefresh}>
                <Text style={styles.errorText}>{error}. Tap to retry.</Text>
              </TouchableOpacity>
            ) : null
          }
          ListEmptyComponent={
            error ? null : (
              <EmptyState
                icon="receipt-outline"
                title="No bookings yet"
                text={`Your ${TRY_LABEL} bookings will appear here.`}
                accent={TRY_COLORS.main}
                accentSoft={TRY_COLORS.soft}
              />
            )
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  flex1: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  backBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8E8E8',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerTitle: { fontSize: 16, fontWeight: '600', color: '#1A1A1A' },
  loading: { marginTop: 40 },
  list: { padding: 16, paddingBottom: 40 },
  errorBanner: { backgroundColor: '#FEF3F2', borderRadius: 10, padding: 12, marginBottom: 12 },
  errorText: { fontSize: 12, color: '#B42318', fontWeight: '600' },
  card: { borderWidth: 1, borderColor: '#ECECEC', borderRadius: 12, padding: 14, marginBottom: 12 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  vendor: { fontSize: 14, fontWeight: '700', color: ECOM.ink },
  meta: { fontSize: 12, color: '#6B6B6B', marginTop: 2 },
  joinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: 10,
    backgroundColor: TRY_COLORS.main,
    marginTop: 8,
  },
  joinText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  status: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  statusText: { fontSize: 11.5, fontWeight: '800' },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F3F3F3',
  },
  itemImage: { width: 44, height: 52, borderRadius: 8, backgroundColor: '#EEEEEE' },
  itemName: { fontSize: 13, fontWeight: '600', color: '#1A1A1A' },
  itemPrice: { fontSize: 13, fontWeight: '700', color: '#1A1A1A' },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  sumLabel: { fontSize: 12.5, color: '#6B6B6B' },
  sumValue: { fontSize: 12.5, fontWeight: '700', color: '#1A1A1A' },
  cancelBtn: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: '#F4C7C3',
    borderRadius: 8,
    alignItems: 'center',
    paddingVertical: 10,
  },
  cancelText: { color: '#D32F2F', fontWeight: '700', fontSize: 13 },
});
