import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Switch, StatusBar, ActivityIndicator, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import VendorHeader from './components/VendorHeader';
import { VENDOR_GREEN } from './vendorMock';
import * as vendorPortalApi from '../../../../api/endpoints/vendorPortal';
import { showToast } from '../../toast';

// Seller coupons (2026-11-19) -- the seller's own coupons, GET /my/vendor/coupons. Each coupon
// only ever discounts this seller's products in a customer's cart (the server enforces it).
const SWITCH_ON = '#DC2626';

const fmtDate = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d) ? null : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};
const rupees = (n) => `₹${Number(n) % 1 === 0 ? Number(n) : Number(n).toFixed(2)}`;

function appliesText(c) {
  if (c.applies_to === 4) return `Combo: ${c.combo_text || 'products'}${c.max_sets ? ` · max ${c.max_sets} per order` : ''}`;
  if (c.applies_to === 2) return `${c.product_ids.length} selected product${c.product_ids.length === 1 ? '' : 's'}`;
  if (c.applies_to === 3) {
    const n = c.category_ids.length + c.subcategory_ids.length;
    return `${n} selected categor${n === 1 ? 'y' : 'ies'}`;
  }
  return 'All your products';
}

function statusOf(c) {
  const now = Date.now();
  if (!c.is_active) return { text: 'Inactive', color: '#8A8A8A', bg: '#F1F1F1' };
  if (c.valid_to && new Date(c.valid_to).getTime() < now) return { text: 'Expired', color: '#B91C1C', bg: '#FDECEC' };
  if (c.valid_from && new Date(c.valid_from).getTime() > now) return { text: 'Scheduled', color: '#B45309', bg: '#FFF4E0' };
  if (c.usage_limit && c.used_count >= c.usage_limit) return { text: 'Used up', color: '#B91C1C', bg: '#FDECEC' };
  return { text: 'Live', color: VENDOR_GREEN, bg: '#EAF6E3' };
}

export default function VendorCouponsScreen({ navigation }) {
  const [coupons, setCoupons] = useState(null);

  const load = useCallback(() => {
    vendorPortalApi
      .myCoupons()
      .then((res) => setCoupons(res.data.coupons || []))
      .catch((e) => {
        setCoupons([]);
        showToast(e.message);
      });
  }, []);
  useFocusEffect(load);

  // Optimistic, rolled back if the server refuses.
  const toggle = (c) => {
    const next = !c.is_active;
    setCoupons((cur) => cur.map((x) => (x.id === c.id ? { ...x, is_active: next ? 1 : 0 } : x)));
    vendorPortalApi.setCouponActive(c.id, next).catch((e) => {
      setCoupons((cur) => cur.map((x) => (x.id === c.id ? { ...x, is_active: next ? 0 : 1 } : x)));
      showToast(e.message);
    });
  };

  const remove = (c) =>
    Alert.alert('Delete coupon', `Delete ${c.code}? Customers won't be able to use it any more.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          vendorPortalApi
            .deleteCoupon(c.id)
            .then(() => {
              setCoupons((cur) => cur.filter((x) => x.id !== c.id));
              showToast('Coupon deleted');
            })
            .catch((e) => showToast(e.message)),
      },
    ]);

  const renderItem = ({ item: c }) => {
    const st = statusOf(c);
    const from = fmtDate(c.valid_from);
    const to = fmtDate(c.valid_to);
    const limits = [
      c.min_order_amount ? `Min ${rupees(c.min_order_amount)}` : null,
      c.usage_limit ? `${c.used_count}/${c.usage_limit} used` : `${c.used_count} used`,
      c.per_user_limit ? `${c.per_user_limit} per customer` : null,
    ].filter(Boolean);
    return (
      <View style={styles.card}>
        <View style={styles.topRow}>
          <View style={styles.codeBox}>
            <Icon name="pricetag" size={14} color={VENDOR_GREEN} />
            <Text style={styles.code}>{c.code}</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: st.bg }]}>
            <Text style={[styles.badgeText, { color: st.color }]}>{st.text}</Text>
          </View>
          <View style={{ flex: 1 }} />
          <Switch
            value={!!c.is_active}
            onValueChange={() => toggle(c)}
            trackColor={{ false: '#D9D9D9', true: SWITCH_ON }}
            thumbColor="#FFFFFF"
          />
        </View>
        <Text style={styles.title} numberOfLines={1}>{c.title}</Text>
        <Text style={styles.offer}>{c.offer_text} · {appliesText(c)}</Text>
        <Text style={styles.meta}>{limits.join('  ·  ')}</Text>
        {from || to ? (
          <Text style={styles.meta}>{from ? `From ${from}` : 'Starts now'}{to ? `  ·  Till ${to}` : '  ·  No expiry'}</Text>
        ) : null}
        <View style={styles.actions}>
          <TouchableOpacity style={styles.actionBtn} activeOpacity={0.7} onPress={() => navigation.navigate('VendorCouponForm', { coupon: c })}>
            <Icon name="create-outline" size={15} color={VENDOR_GREEN} />
            <Text style={styles.actionText}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionBtn} activeOpacity={0.7} onPress={() => remove(c)}>
            <Icon name="trash-outline" size={15} color="#DC2626" />
            <Text style={[styles.actionText, { color: '#DC2626' }]}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <VendorHeader
        navigation={navigation}
        title="Coupons"
        right={
          <TouchableOpacity activeOpacity={0.7} onPress={() => navigation.navigate('VendorCouponForm')}>
            <Text style={styles.addText}>Create</Text>
          </TouchableOpacity>
        }
      />
      {coupons === null ? (
        <View style={styles.center}><ActivityIndicator color={VENDOR_GREEN} /></View>
      ) : (
        <FlatList
          data={coupons}
          keyExtractor={(c) => String(c.id)}
          renderItem={renderItem}
          contentContainerStyle={coupons.length ? styles.list : styles.center}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Icon name="pricetags-outline" size={40} color="#C4C4C4" />
              <Text style={styles.emptyTitle}>No coupons yet</Text>
              <Text style={styles.emptyText}>
                Create a coupon for your products. It only discounts your items in a customer's cart.
              </Text>
              <TouchableOpacity style={styles.emptyBtn} activeOpacity={0.8} onPress={() => navigation.navigate('VendorCouponForm')}>
                <Text style={styles.emptyBtnText}>Create Coupon</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  center: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  list: { padding: 16, paddingBottom: 32 },
  addText: { fontSize: 15, fontWeight: '700', color: VENDOR_GREEN, paddingHorizontal: 6 },
  card: { borderWidth: 1, borderColor: '#EAEAEA', borderRadius: 12, padding: 14, marginBottom: 12, backgroundColor: '#FFFFFF' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  codeBox: {
    flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderStyle: 'dashed', borderColor: VENDOR_GREEN,
    borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: '#F4FAF0',
  },
  code: { fontSize: 13, fontWeight: '800', color: VENDOR_GREEN, letterSpacing: 0.5 },
  badge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  title: { fontSize: 15, fontWeight: '700', color: '#1A1A1A', marginTop: 10 },
  offer: { fontSize: 13, color: '#333333', marginTop: 4 },
  meta: { fontSize: 12, color: '#8A8A8A', marginTop: 4 },
  actions: { flexDirection: 'row', gap: 18, marginTop: 10, borderTopWidth: 1, borderTopColor: '#F1F1F1', paddingTop: 10 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionText: { fontSize: 13, fontWeight: '700', color: VENDOR_GREEN },
  empty: { alignItems: 'center', paddingHorizontal: 24 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#1A1A1A', marginTop: 12 },
  emptyText: { fontSize: 13, color: '#8A8A8A', textAlign: 'center', marginTop: 6, lineHeight: 19 },
  emptyBtn: { backgroundColor: VENDOR_GREEN, borderRadius: 8, paddingHorizontal: 20, paddingVertical: 10, marginTop: 16 },
  emptyBtnText: { color: '#FFFFFF', fontWeight: '700' },
});
