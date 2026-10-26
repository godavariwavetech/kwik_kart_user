import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, StatusBar } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import VendorHeader from './components/VendorHeader';
import VendorTabBar from './components/VendorTabBar';
import * as vendorPortalApi from '../../../../api/endpoints/vendorPortal';
import * as vendorsApi from '../../../../api/endpoints/vendors';
import { showToast } from '../../toast';

// "Accounts" (design ref: iPhone 16 - 22, 2026-09-19) — the vendor's payout-cycle summary,
// reached from the 4th tab (previously Products, now Billing Account — Products stays
// reachable from Vendor Details' PRODUCTS button). The "History" link pushes
// VendorAccountHistoryScreen (iPhone 16 - 75), which carries its own date-range lookup.
//
// GET /vendors/:id/analytics + /settlement (2026-09-21, all-time — this screen has no
// date-range control of its own, unlike History) back Total Orders and the B/C/D money
// rows. There's no "payout cycle" schedule or bank-verification-OTP concept anywhere in
// the backend (checked vendors_t/vendor_bank_accounts_t) — the cycle date labels and
// "Investments in Growth Services"/"Verify OTP" rows stay as placeholders rather than
// inventing data that isn't modeled, per this screen's own design (four numbers, one of
// which — OTP — was never a real payments figure even in the mock).

function GroupRow({ title, from, to, valueLabel, value }) {
  return (
    <View style={styles.row}>
      <Text style={styles.groupTitle}>{title}</Text>
      <Text style={styles.groupDates}>{from} - {to}</Text>
      <View style={styles.valueLine}>
        <Text style={styles.valueLabel}>{valueLabel}</Text>
        <Text style={styles.value}>{value}</Text>
      </View>
    </View>
  );
}

function SimpleRow({ label, value, bold }) {
  return (
    <View style={[styles.row, styles.simpleRow]}>
      <Text style={[styles.valueLabel, bold && styles.bold]}>{label}</Text>
      <Text style={[styles.value, bold && styles.bold]}>{value}</Text>
    </View>
  );
}

const Divider = () => <View style={styles.divider} />;

export default function VendorAccountsScreen({ navigation }) {
  const [stats, setStats] = useState(null);
  const [settlement, setSettlement] = useState(null);

  useFocusEffect(
    useCallback(() => {
      vendorPortalApi
        .myVendor()
        .then((res) => {
          const vendor = res.data.vendor;
          return Promise.all([vendorsApi.analytics(vendor.id), vendorsApi.settlement(vendor.id, {})]);
        })
        .then(([a, s]) => {
          setStats(a.data);
          setSettlement(s.data);
        })
        .catch((e) => showToast(e.message));
    }, []),
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <VendorHeader
        navigation={navigation}
        title="Accounts"
        right={
          <TouchableOpacity activeOpacity={0.7} onPress={() => navigation.navigate('VendorAccountHistory')}>
            <Text style={styles.historyText}>History</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <GroupRow
            title="Payout Cycle"
            from="All time"
            to="Today"
            valueLabel="Total Orders"
            value={stats ? stats.total_orders : '—'}
          />
          <Divider />
          <GroupRow
            title="Customer Payout ( A )"
            from="All time"
            to="Today"
            valueLabel="Delivered Orders"
            value={stats ? stats.delivered : '—'}
          />
          <Divider />
          <SimpleRow label="Service Fees & Payment Fees ( B )" value={settlement ? `₹${settlement.admin_share}` : '—'} />
          <Divider />
          <SimpleRow label="Government Charges (C)" value={settlement ? `₹${settlement.gst_charges}` : '—'} />
          <Divider />
          <SimpleRow label="Online Charges (D)" value={settlement ? `₹${settlement.online_charges}` : '—'} />
          <Divider />
          <SimpleRow label="Investments in Growth Services (E)" value="—" />
          <Divider />
          {/* Customers paid part of these orders with wallet coins (2026-10-22) -- Super Mart
              owes that part and pays it with the regular payout. */}
          <SimpleRow
            label="Coins redeemed – payable by Super Mart"
            value={settlement ? `₹${Number(settlement.coin_settlement_pending || 0).toFixed(2)}` : '—'}
          />
          <Divider />
          <SimpleRow
            label="Coins settled to you"
            value={settlement ? `₹${Number(settlement.coin_settlement_paid || 0).toFixed(2)}` : '—'}
          />
          <Divider />
          <SimpleRow label="Verify OTP" value="—" bold />
        </View>
      </ScrollView>

      <VendorTabBar navigation={navigation} active="accounts" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  scroll: { padding: 16 },

  historyText: { fontSize: 15, fontWeight: '700', color: '#FF6B57' },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EAEAEA',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  row: { paddingHorizontal: 16, paddingVertical: 14 },
  simpleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  divider: { height: 1, backgroundColor: '#EAEAEA' },

  groupTitle: { fontSize: 14, fontWeight: '700', color: '#1A1A1A' },
  groupDates: { fontSize: 12, color: '#8A8A8A', marginTop: 4 },
  valueLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  valueLabel: { fontSize: 14, color: '#1A1A1A' },
  value: { fontSize: 14, fontWeight: '700', color: '#1A1A1A' },
  bold: { fontWeight: '700' },
});
