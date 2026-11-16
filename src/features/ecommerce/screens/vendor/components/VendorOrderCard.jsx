import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { STATUS_META, VENDOR_GREEN, fmtVendorDate } from '../vendorMock';
import { dayLabel } from '../../../tryBuySlots';

// Order card shared by VendorOrdersScreen (New Orders / Orders in Process) and
// VendorHistoryScreen (Confirm/Cancel/Reject) — same thumbnail+id+date+price+address
// layout throughout the reference designs, so it's one component instead of two
// near-identical FlatList renderItems. `showStatus` draws the status pill (Orders'
// New tab has nothing to show one of yet; History always does).
export default function VendorOrderCard({ item, onPress, showStatus = false }) {
  const meta = STATUS_META[item.status] || STATUS_META.new;
  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.85} onPress={onPress}>
      <View style={styles.cardTop}>
        <View style={styles.thumb}>
          <Icon name={item.icon || 'fast-food-outline'} size={26} color={VENDOR_GREEN} />
        </View>
        <View style={styles.cardInfo}>
          <Text style={styles.orderId}>#{item.order_number}</Text>
          <Text style={styles.dateText}>{fmtVendorDate(item.placed_at)}</Text>
        </View>
        <View style={styles.cardTopRight}>
          <Text style={styles.priceText}>₹{Number(item.grand_total).toFixed(2)}</Text>
          {item.locked ? (
            <View style={[styles.statusPill, styles.lockedPill]}>
              <Icon name="lock-closed" size={10} color="#DC2626" />
              <Text style={[styles.statusPillText, styles.lockedPillText]}>Subscribe to accept</Text>
            </View>
          ) : showStatus ? (
            <View style={[styles.statusPill, { backgroundColor: meta.pillBg }]}>
              <Text style={[styles.statusPillText, { color: meta.pillText }]}>{meta.label}</Text>
            </View>
          ) : null}
        </View>
      </View>
      {item.try_buy_request_id ? (
        <View style={styles.tryRow}>
          <View style={styles.tryBadge}>
            <Text style={styles.tryBadgeText}>Try & Buy</Text>
          </View>
          {item.try_buy?.slot_label ? (
            <Text style={styles.trySlot} numberOfLines={1}>
              {dayLabel(item.try_buy.slot_date)} · {item.try_buy.slot_label}
            </Text>
          ) : null}
        </View>
      ) : null}
      {/* Normal order: the delivery slot the customer booked at checkout (2026-11-24). */}
      {!item.try_buy_request_id && item.delivery_slot?.slot_label ? (
        <View style={styles.slotRow}>
          <Icon name="time-outline" size={13} color="#067647" style={styles.metaIcon} />
          <Text style={styles.slotText} numberOfLines={1}>
            Deliver {dayLabel(item.delivery_slot.slot_date)} · {item.delivery_slot.slot_label}
          </Text>
        </View>
      ) : null}
      <View style={styles.metaRow}>
        <Icon name="location-outline" size={13} color="#8A8A8A" style={styles.metaIcon} />
        <Text style={styles.metaText}>{item.city}</Text>
      </View>
      <View style={styles.metaRow}>
        <Icon name="navigate-outline" size={13} color="#8A8A8A" style={styles.metaIcon} />
        <Text style={styles.metaText} numberOfLines={1}>{item.address}</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EAEAEA',
    padding: 14,
    marginBottom: 14,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EAF7EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  cardInfo: { flex: 1 },
  orderId: { fontSize: 13, fontWeight: '700', color: '#1A1A1A' },
  dateText: { fontSize: 11, color: '#8A8A8A', marginTop: 2 },
  cardTopRight: { alignItems: 'flex-end', gap: 4 },
  priceText: { fontSize: 14, fontWeight: '700', color: VENDOR_GREEN },
  statusPill: { borderRadius: 20, paddingHorizontal: 8, paddingVertical: 3 },
  statusPillText: { fontSize: 10, fontWeight: '700' },
  // A new order locked behind the seller's ended trial/plan (2026-10-15, GET /my/vendor/orders locked).
  lockedPill: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#FEECEC' },
  lockedPillText: { color: '#DC2626' },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  // Try & Buy order (2026-11-23): bills only the Try & Buy delivery charge; booked slot shown.
  tryRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, flexWrap: 'wrap' },
  tryBadge: { backgroundColor: '#F4F3FF', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  tryBadgeText: { fontSize: 10.5, fontWeight: '800', color: '#5925DC' },
  trySlot: { fontSize: 11.5, color: '#3E1C96', fontWeight: '600', flexShrink: 1 },
  slotRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  slotText: { fontSize: 12, color: '#067647', fontWeight: '600', flexShrink: 1 },
  metaIcon: { marginRight: 6 },
  metaText: { fontSize: 12, color: '#8A8A8A', flexShrink: 1 },
});
