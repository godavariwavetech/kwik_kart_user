import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, StatusBar, Linking } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../../toast';
import * as vendorsApi from '../../../../api/endpoints/vendors';
import { ECOM } from '../../palette';
import { OrderCardsSkeleton } from '../../components/StoreSkeletons';

// Ecommerce Admin Home "Customer Users" card — every buyer who has ordered from this org
// (GET /orgs/:id/ecommerce/customers). Same rows the dashboard's customer_users counter counts,
// so the header count here always equals the card. Header/list chrome mirrors
// EcommerceAdminOrdersScreen, the screen beside it.
const COLORS = {
  headerGreen: ECOM.primary,
  background: '#FFFFFF',
  cardBg: '#FFFFFF',
  textDark: '#1A1A1A',
  textGray: '#8A8A8A',
  borderColor: '#EAEAEA',
  avatarBg: '#EAF8EE',
};

const initialOf = (name) => (name || '?').trim().charAt(0).toUpperCase() || '?';

export default function EcommerceAdminCustomersScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const orgId = route.params?.orgId;
  const insets = useSafeAreaInsets();
  const [customers, setCustomers] = useState(null);

  useFocusEffect(
    useCallback(() => {
      if (!orgId) return;
      vendorsApi
        .orgCustomers(orgId)
        .then((res) => setCustomers(res.data.customers || []))
        .catch((e) => {
          showToast(e.message);
          setCustomers((prev) => prev || []);
        });
    }, [orgId]),
  );

  const renderCustomer = ({ item }) => (
    <View style={styles.card}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initialOf(item.name)}</Text>
      </View>
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>{item.name || 'Customer'}</Text>
        {item.mobile ? (
          <TouchableOpacity onPress={() => Linking.openURL(`tel:${item.mobile}`)} activeOpacity={0.7}>
            <Text style={styles.mobile}>{item.mobile}</Text>
          </TouchableOpacity>
        ) : null}
        <Text style={styles.meta}>
          {Number(item.order_count)} {Number(item.order_count) === 1 ? 'order' : 'orders'}
          {item.last_order_at ? ` · Last on ${new Date(item.last_order_at).toLocaleDateString()}` : ''}
        </Text>
      </View>
      <View style={styles.amountCol}>
        <Text style={styles.amountLabel}>Delivered</Text>
        <Text style={styles.amount}>₹{(Number(item.delivered_total) || 0).toLocaleString('en-IN')}</Text>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.headerGreen} />

      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <TouchableOpacity style={styles.backButton} activeOpacity={0.8} onPress={() => navigation?.goBack()}>
          <Icon name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View>
          <Text style={styles.headerTitle}>Customer Users</Text>
          <Text style={styles.headerSubtitle}>{customers ? customers.length : 0} customers</Text>
        </View>
      </View>

      <FlatList
        data={customers}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderCustomer}
        contentContainerStyle={[styles.listContainer, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          customers === null ? (
            <OrderCardsSkeleton />
          ) : (
            <Text style={styles.emptyText}>No customers have ordered yet.</Text>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: COLORS.headerGreen,
  },
  backButton: { marginRight: 16, padding: 4 },
  headerTitle: { fontSize: 16, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 2 },
  headerSubtitle: { fontSize: 12, color: '#FFFFFF', opacity: 0.9 },
  listContainer: { padding: 16 },
  emptyText: { textAlign: 'center', color: COLORS.textGray, marginTop: 40, fontSize: 13 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cardBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderColor,
    padding: 14,
    marginBottom: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.avatarBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: { fontSize: 18, fontWeight: 'bold', color: COLORS.headerGreen },
  info: { flex: 1 },
  name: { fontSize: 14, fontWeight: 'bold', color: COLORS.textDark, marginBottom: 2 },
  mobile: { fontSize: 12, color: COLORS.headerGreen, marginBottom: 2 },
  meta: { fontSize: 11, color: COLORS.textGray },
  amountCol: { alignItems: 'flex-end', marginLeft: 8 },
  amountLabel: { fontSize: 11, color: COLORS.textGray, marginBottom: 2 },
  amount: { fontSize: 13, fontWeight: '600', color: COLORS.textDark },
});
