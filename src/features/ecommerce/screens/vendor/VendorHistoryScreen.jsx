import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, StatusBar } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { format } from 'date-fns';
import VendorHeader from './components/VendorHeader';
import VendorTabBar from './components/VendorTabBar';
import VendorOrderCard from './components/VendorOrderCard';
import VendorCalendarModal from './components/VendorCalendarModal';
import { VENDOR_GREEN, mapOrder } from './vendorMock';
import * as vendorPortalApi from '../../../../api/endpoints/vendorPortal';
import { showToast } from '../../toast';

// "History" (design ref: iPhone 16 - 80, 2026-09-19) — past orders grouped by outcome
// (Confirm/Cancel/Reject) with a date-range filter above. GET /my/vendor/orders
// (2026-09-21); Search filters the fetched list client-side by `placed_at`, same as
// before. Confirm = delivered (status 5); Cancel/Reject both come from status 6
// (cancelled), split by whether confirmed_at was ever set — see vendorMock.toUiStatus.
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const endOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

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

export default function VendorHistoryScreen({ navigation }) {
  const [fromDate, setFromDate] = useState(new Date(2025, 0, 1));
  const [toDate, setToDate] = useState(new Date());
  const [picker, setPicker] = useState(null); // "from" | "to"
  const [range, setRange] = useState({ from: startOfDay(fromDate), to: endOfDay(toDate) });
  const [tab, setTab] = useState('confirm');
  const [orders, setOrders] = useState([]);

  useFocusEffect(
    useCallback(() => {
      vendorPortalApi
        .myOrders()
        .then((res) => setOrders(res.data.orders || []))
        .catch((e) => showToast(e.message));
    }, []),
  );

  const search = () => setRange({ from: startOfDay(fromDate), to: endOfDay(toDate) });

  const filtered = (data) =>
    data.filter((o) => {
      const t = new Date(o.placed_at).getTime();
      return t >= range.from.getTime() && t <= range.to.getTime();
    });

  const TABS = [
    { key: 'confirm', label: 'Confirm Order', data: orders.filter((o) => o.status === 5) },
    { key: 'cancel', label: 'Cancel Order', data: orders.filter((o) => o.status === 6 && o.confirmed_at) },
    { key: 'reject', label: 'Reject Order', data: orders.filter((o) => o.status === 6 && !o.confirmed_at) },
  ];

  const activeTab = TABS.find((t) => t.key === tab);
  const data = filtered(activeTab.data).map(mapOrder);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <VendorHeader navigation={navigation} title="History" />

      <View style={styles.filters}>
        <DateField label="From Date" value={fromDate} onPress={() => setPicker('from')} />
        <DateField label="Today Date" value={toDate} onPress={() => setPicker('to')} />

        <TouchableOpacity style={styles.searchBtn} activeOpacity={0.85} onPress={search}>
          <Text style={styles.searchBtnText}>Search</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.tabsRow}>
        {TABS.map((t) => (
          <TouchableOpacity
            key={t.key}
            style={styles.tabBtn}
            activeOpacity={0.7}
            onPress={() => setTab(t.key)}
          >
            <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]} numberOfLines={1}>
              {t.label} ({filtered(t.data).length})
            </Text>
            {tab === t.key ? <View style={styles.tabUnderline} /> : null}
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        style={styles.list}
        data={data}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <VendorOrderCard item={item} showStatus onPress={() => navigation.navigate('VendorOrderTracking', { order: item })} />
        )}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={<Text style={styles.emptyText}>No orders in this range.</Text>}
      />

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

      <VendorTabBar navigation={navigation} active="history" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },

  filters: { padding: 16, paddingBottom: 4 },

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
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 8,
  },
  searchBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },

  tabsRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#EAEAEA',
    marginTop: 12,
  },
  tabBtn: { flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 4 },
  tabText: { fontSize: 12, fontWeight: '600', color: '#8A8A8A' },
  tabTextActive: { color: '#1A1A1A' },
  tabUnderline: {
    marginTop: 8,
    height: 2,
    width: '80%',
    backgroundColor: VENDOR_GREEN,
    borderRadius: 1,
  },

  list: { flex: 1 },
  listContainer: { padding: 16 },
  emptyText: { textAlign: 'center', color: '#8A8A8A', marginTop: 40, fontSize: 13 },
});
