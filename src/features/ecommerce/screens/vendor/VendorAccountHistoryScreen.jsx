import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, StatusBar } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { format } from 'date-fns';
import VendorHeader from './components/VendorHeader';
import VendorTabBar from './components/VendorTabBar';
import VendorCalendarModal from './components/VendorCalendarModal';
import { VENDOR_GREEN } from './vendorMock';
import * as vendorPortalApi from '../../../../api/endpoints/vendorPortal';
import * as vendorsApi from '../../../../api/endpoints/vendors';
import { showToast } from '../../toast';

// "Accounts > History" (design ref: iPhone 16 - 75, 2026-09-19) — a date-range lookup for a
// single settlement, pushed from VendorAccountsScreen's "History" link. GET
// /vendors/:id/settlement?from&to (2026-09-21) backs the figure grid directly (same field
// names); the date fields drive that range (DateField/DateTimePicker, same pattern as
// VendorHistoryScreen) — Search re-fetches rather than filtering a client-side list, since
// there's one settlement per lookup here, not a set of orders.

function DateField({ label, value, onPress }) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TouchableOpacity style={styles.fieldBox} activeOpacity={0.8} onPress={onPress}>
        <Text style={styles.fieldValue}>{format(value, 'dd/MM/yyyy')}</Text>
        <Icon name="calendar-outline" size={18} color="#6B6B6B" />
      </TouchableOpacity>
    </View>
  );
}

function FigureCell({ label, value, color }) {
  return (
    <View style={styles.figureCell}>
      <Text style={styles.figureLabel}>{label}</Text>
      <Text style={[styles.figureValue, { color }]}>{value}</Text>
    </View>
  );
}

export default function VendorAccountHistoryScreen({ navigation }) {
  const [vendor, setVendor] = useState(null);
  const [settlement, setSettlement] = useState(null);
  const [fromDate, setFromDate] = useState(new Date(2025, 0, 1));
  const [toDate, setToDate] = useState(new Date());
  const [picker, setPicker] = useState(null); // "from" | "to"
  const [range, setRange] = useState({ from: fromDate, to: toDate });

  const fetchSettlement = (v, r) => {
    vendorsApi
      .settlement(v.id, { from: format(r.from, 'yyyy-MM-dd'), to: format(r.to, 'yyyy-MM-dd') })
      .then((res) => setSettlement(res.data))
      .catch((e) => showToast(e.message));
  };

  useEffect(() => {
    vendorPortalApi
      .myVendor()
      .then((res) => {
        setVendor(res.data.vendor);
        fetchSettlement(res.data.vendor, range);
      })
      .catch((e) => showToast(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const search = () => {
    const r = { from: fromDate, to: toDate };
    setRange(r);
    if (vendor) fetchSettlement(vendor, r);
  };

  if (!vendor) return <View style={styles.container} />;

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
        <DateField label="From Date" value={fromDate} onPress={() => setPicker('from')} />
        <DateField label="Today Date" value={toDate} onPress={() => setPicker('to')} />

        <TouchableOpacity style={styles.searchBtn} activeOpacity={0.85} onPress={search}>
          <Text style={styles.searchBtnText}>Search</Text>
        </TouchableOpacity>

        <View style={styles.card}>
          <View style={styles.who}>
            <View style={styles.logo}>
              <Icon name="storefront-outline" size={24} color={VENDOR_GREEN} />
            </View>
            <View style={styles.whoText}>
              <Text style={styles.name}>{vendor.business_name}</Text>
              <Text style={styles.category}>{vendor.category}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.pairRow}>
            <Text style={styles.pairText}>Phone Number: <Text style={styles.pairValue}>{vendor.mobile}</Text></Text>
            <Text style={styles.pairText}>Orders: <Text style={styles.pairValue}>{settlement ? settlement.order_count : '—'}</Text></Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.fullRow}>
            <Text style={styles.pairText}>Payment Data:</Text>
            <Text style={styles.pairValue}>{format(range.from, 'dd, yyyy MMM')}</Text>
          </View>
          <View style={styles.fullRow}>
            <Text style={styles.pairText}>Settlement:</Text>
            <Text style={styles.pairValue}>{format(range.to, 'dd, yyyy MMM')}</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.figureRow}>
            <FigureCell label="Total Amount" value={settlement ? `₹${settlement.total_amount}` : '—'} color="#E07720" />
            <FigureCell label="Admin Share" value={settlement ? `₹${settlement.admin_share}` : '—'} color="#E07720" />
          </View>
          <View style={styles.figureRow}>
            <FigureCell label="GST Charges" value={settlement ? `₹${settlement.gst_charges}` : '—'} color="#E07720" />
            <FigureCell label="Online Charges" value={settlement ? `₹${settlement.online_charges}` : '—'} color="#E07720" />
          </View>
          <View style={styles.figureRow}>
            <FigureCell label="MiscDeductions" value={settlement ? `₹${settlement.misc_deductions}` : '—'} color="#E07720" />
            <FigureCell label="Total Paid" value={settlement ? `₹${settlement.total_paid}` : '—'} color={VENDOR_GREEN} />
          </View>
        </View>
      </ScrollView>

      {picker ? (
        <VendorCalendarModal
          value={picker === 'from' ? fromDate : toDate}
          title={picker === 'from' ? 'From Date' : 'Today Date'}
          maximumDate={picker === 'from' ? toDate : undefined}
          minimumDate={picker === 'to' ? fromDate : undefined}
          onSelect={picker === 'from' ? setFromDate : setToDate}
          onClose={() => setPicker(null)}
        />
      ) : null}

      <VendorTabBar navigation={navigation} active="accounts" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  scroll: { padding: 16, paddingBottom: 32 },

  historyText: { fontSize: 15, fontWeight: '700', color: '#FF6B57' },

  fieldWrap: { marginTop: 10, marginBottom: 8 },
  fieldLabel: {
    position: 'absolute',
    top: -8,
    left: 12,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 4,
    fontSize: 12,
    fontWeight: '600',
    color: '#1A1A1A',
    zIndex: 1,
  },
  fieldBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#D9D9D9',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  fieldValue: { fontSize: 14, color: '#1A1A1A' },

  searchBtn: {
    backgroundColor: VENDOR_GREEN,
    borderRadius: 25,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 20,
  },
  searchBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EAEAEA',
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  who: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EAF7EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  whoText: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700', color: '#1A1A1A' },
  category: { fontSize: 12, color: '#8A8A8A', marginTop: 2 },

  divider: { height: 1, backgroundColor: '#EAEAEA', marginVertical: 12 },

  pairRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fullRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  pairText: { fontSize: 13, color: '#1A1A1A' },
  pairValue: { fontWeight: '700', color: '#1A1A1A' },

  figureRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  figureCell: { flex: 1 },
  figureLabel: { fontSize: 12, color: '#8A8A8A' },
  figureValue: { fontSize: 15, fontWeight: '700', marginTop: 2 },
});
