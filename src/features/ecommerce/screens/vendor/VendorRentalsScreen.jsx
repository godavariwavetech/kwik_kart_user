import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, StatusBar, ActivityIndicator, Image, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import VendorHeader from './components/VendorHeader';
import { VENDOR_GREEN } from './vendorMock';
import * as rentalApi from '../../../../api/endpoints/rental';
import { showToast } from '../../toast';
import { resolveImage } from '../../imageUrl';
import { tenureLabel } from '../../components/RentSelectSheet';
import { fmtRentalDate, rentalName } from '../../components/RentalOrderInfo';

// Seller > Rentals (2026-12-11): the store's rented furniture and the customers' requests on it
// (cancel / return / extend), to act on in Rental Request (VendorRentalManageScreen). The server
// decides which rentals need the store (GET /my/vendor/rental-board).

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'requests', label: 'Requests' },
  { key: 'pickups', label: 'Pickups' },
];

const TYPE_TEXT = { cancel: 'Cancellation', return: 'Return', extend: 'Extension' };

// What the store has to do next on this rental, if anything.
export function nextStep(r) {
  const a = r.seller_actions || {};
  const o = r.open_request;
  if (a.review_request && o) return `${TYPE_TEXT[o.type] || 'Request'} request · review`;
  if (a.extension_mark_paid) return 'Extension approved · collect payment';
  if (a.picked_up) return 'Pickup scheduled · confirm pickup';
  if (a.settle) return 'Picked up · inspect & settle';
  if (a.complete_settlement) return 'Settlement pending · mark paid';
  return null;
}

export default function VendorRentalsScreen({ navigation }) {
  const [tab, setTab] = useState('all');
  const [data, setData] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    (t = tab) =>
      rentalApi
        .vendorRentalBoard(t)
        .then((res) => setData(res.data))
        .catch((e) => {
          showToast(e.message || 'Could not load rentals');
          setData((prev) => prev || { rentals: [], counts: {} });
        }),
    [tab],
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const switchTab = (t) => {
    if (t === tab) return;
    setTab(t);
    setData(null);
    load(t);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const counts = data?.counts || {};

  // A rented package comes as one rental per item: items of the same package order are shown
  // together under a package header. Single-item rentals stay as they were.
  const entries = [];
  (data?.rentals || []).forEach((r) => {
    if (r.package_id) {
      const g = entries.find((e) => e.pkg && e.orderId === r.order_id);
      if (g) {
        g.rentals.push(r);
        return;
      }
      entries.push({ pkg: true, key: `pkg-${r.order_id}`, orderId: r.order_id, rentals: [r] });
      return;
    }
    entries.push({ pkg: false, key: `r-${r.id}`, rentals: [r] });
  });

  const renderEntry = ({ item: e }) => {
    if (!e.pkg) return renderRental(e.rentals[0]);
    const first = e.rentals[0];
    const needs = e.rentals.filter((x) => nextStep(x)).length;
    return (
      <View style={styles.pkgBox}>
        <View style={styles.pkgHead}>
          <View style={styles.pkgIcon}>
            <Icon name="albums" size={18} color="#F57C00" />
          </View>
          <View style={styles.info}>
            <Text style={styles.name} numberOfLines={2}>{first.package_name || 'Rental package'}</Text>
            <Text style={styles.sub}>
              #{first.order_number} · {e.rentals.length} {e.rentals.length === 1 ? 'item' : 'items'}
              {first.customer_name ? ` · ${first.customer_name}` : ''}
            </Text>
          </View>
          {needs ? <Text style={styles.pkgNeeds}>{needs} to review</Text> : null}
        </View>
        {e.rentals.map((x) => renderRental(x, true))}
      </View>
    );
  };

  const renderRental = (r, nested) => {
    const step = nextStep(r);
    return (
      <TouchableOpacity
        key={r.id}
        style={[styles.card, nested && styles.cardNested]}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('VendorRentalManage', { rentalId: r.id })}
      >
        <View style={styles.cardTop}>
          <View style={styles.imageWrap}>
            {r.image_url ? (
              <Image source={{ uri: resolveImage(r.image_url) }} style={styles.image} />
            ) : (
              <Icon name="image-outline" size={22} color="#B0B0B0" />
            )}
          </View>
          <View style={styles.info}>
            <Text style={styles.name} numberOfLines={2}>{rentalName(r)}</Text>
            <Text style={styles.sub}>
              {nested ? '' : `#${r.order_number} · `}{tenureLabel(r.tenure_months)}{r.qty > 1 ? ` · Qty ${r.qty}` : ''}
            </Text>
            {nested ? null : (
              <Text style={styles.sub} numberOfLines={1}>
                {r.customer_name || 'Customer'}{r.city ? ` · ${r.city}` : ''}
              </Text>
            )}
          </View>
          <Text style={styles.status}>{r.status_label || r.status}</Text>
        </View>
        <View style={styles.dates}>
          <Text style={styles.dateText}>Start {fmtRentalDate(r.start_date) || '—'}</Text>
          <Text style={styles.dateText}>End {fmtRentalDate(r.end_date) || '—'}</Text>
        </View>
        {step ? (
          <View style={styles.stepRow}>
            <Icon name="alert-circle" size={15} color="#E08A00" />
            <Text style={styles.stepText}>{step}</Text>
            <Icon name="chevron-forward" size={16} color="#9E9E9E" />
          </View>
        ) : null}
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <VendorHeader navigation={navigation} title="Rental Orders" />
      <View style={styles.tabs}>
        {TABS.map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.tab, tab === t.key && styles.tabActive]}
            onPress={() => switchTab(t.key)}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>
              {t.label}
              {counts[t.key] ? ` (${counts[t.key]})` : ''}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      {data === null ? (
        <ActivityIndicator color={VENDOR_GREEN} style={styles.loading} />
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(e) => e.key}
          renderItem={renderEntry}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[VENDOR_GREEN]} />}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {tab === 'requests'
                ? 'No requests waiting for you.'
                : tab === 'pickups'
                  ? 'No pickups or settlements in progress.'
                  : 'No rented furniture yet.'}
            </Text>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FA' },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 12,
    padding: 4,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EAEAEA',
  },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 8 },
  tabActive: { backgroundColor: VENDOR_GREEN },
  tabText: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  tabTextActive: { color: '#FFFFFF', fontWeight: 'bold' },
  loading: { marginTop: 40 },
  list: { padding: 16, paddingBottom: 32 },
  empty: { textAlign: 'center', color: '#8A8A8A', marginTop: 40, fontSize: 13 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EAEAEA',
    padding: 12,
    marginBottom: 12,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start' },
  imageWrap: {
    width: 56,
    height: 56,
    borderRadius: 8,
    backgroundColor: '#F2F2F2',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginRight: 12,
  },
  image: { width: '100%', height: '100%', resizeMode: 'cover' },
  info: { flex: 1 },
  name: { fontSize: 14, fontWeight: 'bold', color: '#1A1A1A' },
  sub: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  status: { fontSize: 11, fontWeight: '700', color: VENDOR_GREEN, marginLeft: 8 },
  dates: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  dateText: { fontSize: 12, color: '#1A1A1A' },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    backgroundColor: '#FFF6E5',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pkgBox: {
    backgroundColor: '#FFF8EE',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F6D9B0',
    padding: 10,
    marginBottom: 14,
  },
  pkgHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4, paddingBottom: 10 },
  pkgIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FDE7C8',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  pkgNeeds: { fontSize: 11, fontWeight: '700', color: '#8A5A00', marginLeft: 8 },
  cardNested: { marginBottom: 8 },
  stepText: { flex: 1, fontSize: 12, fontWeight: '700', color: '#8A5A00' },
});
