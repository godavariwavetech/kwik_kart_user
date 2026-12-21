import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import * as rentalApi from '../../../api/endpoints/rental';
import { ECOM } from '../palette';
import { tenureLabel } from './RentSelectSheet';
import RentalActions from './RentalActions';

// Rental orders on My Orders and Order Details (2026-12-10). The rows come from the existing
// GET /ecommerce/rentals (one per rented item); the server sets the dates (start = the day the
// order is delivered, end = start + tenure) and days_left -- the app only words them.

const STATUS_TEXT = {
  requested: 'Awaiting Delivery',
  active: 'Rental Active',
  return_requested: 'Return Requested',
  returned: 'Returned',
  cancelled: 'Cancelled',
};
export const rentalStatusText = (r) => STATUS_TEXT[r.status] || r.status_label || r.status;

// Status colours, in the app's own palette.
export const rentalStatusColor = (r) =>
  r.status === 'cancelled' ? '#B3402F' : r.status === 'returned' ? '#77736D' : r.status === 'requested' ? '#8A6D3B' : ECOM.primary;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// "2026-12-10" -> "10 Dec 2026"; anything with a time part (a timestamp) uses its date.
export const fmtRentalDate = (v) => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(String(v).length <= 10 ? `${v}T00:00:00` : v);
  if (Number.isNaN(d.getTime())) return String(v).slice(0, 10);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

// Remaining rental period: only while the item is with the customer (days_left is null otherwise).
export const remainingText = (r) => {
  if (r.days_left == null) return null;
  const n = Number(r.days_left);
  if (n > 1) return `Ends in ${n} days`;
  if (n === 1) return 'Ends tomorrow';
  if (n === 0) return 'Ends today';
  return `Ended ${-n} ${n === -1 ? 'day' : 'days'} ago`;
};

export const returnStatusText = (r) => {
  if (r.status === 'returned') {
    return r.returned_at ? `Picked up on ${fmtRentalDate(r.returned_at)}` : 'Picked up';
  }
  if (r.status === 'return_requested') {
    return r.return_requested_at ? `Pickup requested on ${fmtRentalDate(r.return_requested_at)}` : 'Pickup requested';
  }
  if (r.status === 'active') return 'Not requested yet';
  if (r.status === 'cancelled') return 'Not applicable';
  return 'After delivery';
};

export const rentalName = (r) => `${r.product_name}${r.variant_name ? ` - ${r.variant_name}` : ''}`;

// Order Details: the rental card(s) of these orders (a rented package has one per item).
// Renders nothing until loaded, and nothing when no rental matches -- the rest of the screen
// is unchanged either way.
// inline: inside a block that already has side padding (the Order ID block).
export default function RentalOrderInfo({ orderIds, inline }) {
  const [rentals, setRentals] = useState(null);
  const key = (orderIds || []).join(',');

  // Loads this order's rentals; also called after a rental action so the card shows the new state.
  const load = useCallback(() => {
    let alive = true;
    const ids = key ? key.split(',').map(Number) : [];
    rentalApi
      .myRentals()
      .then((res) => alive && setRentals((res.data.rentals || []).filter((r) => ids.includes(Number(r.order_id)))))
      .catch(() => alive && setRentals((prev) => prev || []));
    return () => {
      alive = false;
    };
  }, [key]);
  useFocusEffect(load);

  if (rentals === null) {
    return (
      <View style={[styles.card, inline && styles.cardInline]}>
        <ActivityIndicator color={ECOM.primary} />
      </View>
    );
  }
  // A rented package is one row per item (same order + package_id from the backend): ONE card with
  // its items and the package-level actions. Single rentals keep their own card, unchanged.
  const entries = [];
  rentals.forEach((r) => {
    const g = r.package_id ? entries.find((e) => e.pkg && e.r.order_id === r.order_id && e.r.package_id === r.package_id) : null;
    if (g) g.items.push(r);
    else entries.push({ pkg: !!r.package_id, r, items: [r] });
  });
  return entries.map(({ pkg, r: first, items }) => {
    const r = pkg ? items.find((x) => x.status === 'active') || first : first;
    const remaining = remainingText(r);
    return (
      <View key={pkg ? `pk${first.order_id}-${first.package_id}` : r.id} style={[styles.card, inline && styles.cardInline]}>
        <View style={styles.head}>
          <MaterialCommunityIcons name="calendar-month-outline" size={18} color={ECOM.primary} />
          <Text style={styles.title}>Rental Details</Text>
        </View>
        {r.package_name ? <Text style={styles.name} numberOfLines={1}>Package: {r.package_name}</Text> : null}
        {!pkg && rentals.length > 1 ? <Text style={styles.name} numberOfLines={2}>{rentalName(r)}</Text> : null}
        <View style={styles.statusRow}>
          <Text style={[styles.status, { color: rentalStatusColor(r) }]}>{rentalStatusText(r)}</Text>
          {remaining ? <Text style={styles.remaining}>{remaining}</Text> : null}
        </View>
        <Row label="Rental Start Date" value={fmtRentalDate(r.start_date) || 'Starts on delivery'} />
        <Row label="Rental Duration" value={tenureLabel(r.tenure_months)} />
        <Row label="Rental End Date" value={fmtRentalDate(r.end_date) || `${tenureLabel(r.tenure_months)} after delivery`} />
        <Row label="Rental Status" value={rentalStatusText(r)} />
        <Row label="Return/Pickup Status" value={returnStatusText(r)} />
        <Row label="Remaining Rental Period" value={remaining || '—'} last={!pkg} />
        {pkg ? (
          <View style={styles.pkgItems}>
            <Text style={styles.name}>Included Items ({items.length})</Text>
            {items.map((x) => (
              <View key={x.id} style={styles.pkgItem}>
                <Text style={styles.pkgItemName} numberOfLines={2}>
                  {rentalName(x)}{x.qty > 1 ? ` × ${x.qty}` : ''}
                </Text>
                <Text style={styles.pkgItemStatus}>{rentalStatusText(x)}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {/* Return / Cancel / Upgrade / Extend (2026-12-11): the same actions as the Rental Orders card. */}
        <RentalActions rental={r} onChanged={load} style={styles.actions} showHistory />
      </View>
    );
  });
}

function Row({ label, value, last }) {
  return (
    <View style={[styles.row, last && styles.rowLast]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // Same card as OrderDetailsScreen's styles.card.
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EAE3D8',
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 16,
  },
  cardInline: { marginHorizontal: 0, marginTop: 12, marginBottom: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  title: { fontSize: 13, fontWeight: 'bold', color: '#262522' },
  name: { fontSize: 13, fontWeight: '600', color: '#262522', marginBottom: 6 },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  status: { fontSize: 15, fontWeight: 'bold' },
  remaining: { fontSize: 13, fontWeight: 'bold', color: '#262522' },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F3F1',
  },
  rowLast: { borderBottomWidth: 0 },
  actions: { marginTop: 10, marginBottom: 0 },
  pkgItems: { marginTop: 10 },
  pkgItem: { paddingVertical: 6, borderTopWidth: 1, borderTopColor: '#F3F3F1' },
  pkgItemName: { fontSize: 12, color: '#262522' },
  pkgItemStatus: { fontSize: 11, color: '#77736D', marginTop: 1 },
  rowLabel: { fontSize: 12, color: '#77736D', flexShrink: 0, marginRight: 12 },
  rowValue: { fontSize: 12, color: '#262522', fontWeight: '600', flex: 1, textAlign: 'right' },
});
