import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, StatusBar, ImageBackground } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import VendorTabBar from './components/VendorTabBar';
import VendorOrderCard from './components/VendorOrderCard';
import { VENDOR_BLUE, VENDOR_GREEN, mapOrder } from './vendorMock';
import * as vendorPortalApi from '../../../../api/endpoints/vendorPortal';
import { showToast } from '../../toast';

const headerPattern = require('../../../../assets/admin/vendor-header-pattern.png');

// Vendor's own order queue — reached from CreateNewSheet's "Vendor Dashboard" row
// (features/admin/components/CreateNewSheet.jsx). Same green/white palette as the
// devotee-facing ecommerce module (YourOrdersScreen/OrderDetailsScreen COLORS) so this
// reads as the same module, not a different app bolted on.
//
// GET /my/vendor + GET /my/vendor/orders (2026-09-21) — "New Orders" is status 1
// (placed); "Orders in Process" is 2-5 (confirmed through delivered). Accept/Reject on
// VendorOrderTrackingScreen call the real status-update API directly and pop back to
// this screen, which refetches on focus (useFocusEffect) rather than passing an
// onDecide callback through route params.
const COLORS = {
  headerGreen: VENDOR_GREEN,
  background: '#FFFFFF',
  textDark: '#1A1A1A',
  textGray: '#8A8A8A',
  borderColor: '#EAEAEA',
};

export default function VendorOrdersScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [vendor, setVendor] = useState(null);
  const [orders, setOrders] = useState(null);
  const [tab, setTab] = useState('new');

  const load = useCallback(() => {
    vendorPortalApi
      .myVendor()
      .then((res) => setVendor(res.data.vendor))
      .catch((e) => showToast(e.message));
    vendorPortalApi
      .myOrders()
      .then((res) => setOrders(res.data.orders || []))
      .catch((e) => {
        setOrders([]);
        showToast(e.message);
      });
  }, []);

  useFocusEffect(load);

  const businessName = vendor?.business_name || '';
  const category = vendor?.category || '';
  const address = vendor?.address || '';

  const newOrders = (orders || []).filter((o) => o.status === 1).map(mapOrder);
  // Locked (2026-10-15): new orders that came in after this seller's trial/plan ended.
  const lockedCount = newOrders.filter((o) => o.locked).length;
  // 2-4 only (Confirmed/Packed/Out for Delivery), not through 5 -- a Delivered order showing
  // up under "Orders in Process" read as still in progress, which it isn't (fix, 2026-10-02).
  // Delivered has its own place: VendorHistoryScreen's "Confirm Order" tab.
  const processingOrders = (orders || []).filter((o) => o.status >= 2 && o.status <= 4).map(mapOrder);

  const openOrder = (order) => {
    navigation.navigate('VendorOrderTracking', { order });
  };

  const data = tab === 'new' ? newOrders : processingOrders;

  const missingBanner =
    tab === 'new' && lockedCount > 0 ? (
      <TouchableOpacity
        style={styles.missingBanner}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('SubscriptionPlans', { orgId: vendor?.org_id })}
      >
        <Icon name="lock-closed" size={20} color="#DC2626" />
        <View style={styles.missingTextBox}>
          <Text style={styles.missingTitle}>
            You're missing {lockedCount} order{lockedCount === 1 ? '' : 's'}!
          </Text>
          <Text style={styles.missingBody}>Your free trial has ended. Subscribe to accept these orders.</Text>
        </View>
        <Icon name="chevron-forward" size={18} color="#DC2626" />
      </TouchableOpacity>
    ) : null;

  const renderCard = ({ item }) => (
    <VendorOrderCard item={item} onPress={() => openOrder(item)} showStatus={tab === 'processing'} />
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      <ImageBackground
        source={headerPattern}
        resizeMode="repeat"
        style={[styles.header, { paddingTop: insets.top + 14 }]}
        imageStyle={styles.headerPatternImage}
      >
        <View style={styles.headerTopRow}>
          <TouchableOpacity style={styles.backButton} activeOpacity={0.8} onPress={() => navigation?.goBack()}>
            <Icon name="arrow-back" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>{businessName}</Text>
          <TouchableOpacity
            style={styles.profileBadge}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('VendorProfile')}
          >
            <Icon name="person" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <View style={styles.headerBottomSection}>
          <View style={styles.categoryRow}>
            <Icon name="storefront-outline" size={15} color="#FFFFFF" />
            <Text style={styles.headerSubtitle} numberOfLines={1}>{category}</Text>
            <Icon name="chevron-down" size={14} color="#FFFFFF" style={styles.chevronIcon} />
          </View>
          {address ? (
            <Text style={styles.headerAddress} numberOfLines={1}>{address}</Text>
          ) : null}
        </View>
      </ImageBackground>

      <View style={styles.tabsRow}>
        <TouchableOpacity style={styles.tabBtn} activeOpacity={0.7} onPress={() => setTab('new')}>
          <Text style={[styles.tabText, tab === 'new' && styles.tabTextActive]}>
            New Orders ({newOrders.length})
          </Text>
          {tab === 'new' ? <View style={styles.tabUnderline} /> : null}
        </TouchableOpacity>
        <TouchableOpacity style={styles.tabBtn} activeOpacity={0.7} onPress={() => setTab('processing')}>
          <Text style={[styles.tabText, tab === 'processing' && styles.tabTextActive]}>
            Orders in Process
          </Text>
          {tab === 'processing' ? <View style={styles.tabUnderline} /> : null}
        </TouchableOpacity>
      </View>

      <FlatList
        style={styles.list}
        data={data}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderCard}
        ListHeaderComponent={missingBanner}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            {tab === 'new' ? 'No new orders right now.' : 'Nothing in process yet.'}
          </Text>
        }
      />

      <VendorTabBar navigation={navigation} active="home" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },

  header: {
    paddingHorizontal: 12,
    paddingBottom: 16,
    backgroundColor: COLORS.headerGreen,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    overflow: 'hidden',
  },
  // The source pattern tiles as light line-art on transparent — a soft overlay tint keeps
  // it from reading too busy against the solid green fill.
  headerPatternImage: { opacity: 0.16 },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  backButton: { padding: 4, marginRight: 8 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: 'bold', color: '#FFFFFF' },
  profileBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: VENDOR_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBottomSection: { marginLeft: 2 },
  categoryRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerSubtitle: { fontSize: 13, fontWeight: '600', color: '#FFFFFF' },
  chevronIcon: { marginTop: 1 },
  headerAddress: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.85)',
    marginTop: 4,
    marginLeft: 21,
  },

  missingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FEECEC',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  missingTextBox: { flex: 1 },
  missingTitle: { fontSize: 14, fontWeight: '700', color: '#DC2626' },
  missingBody: { fontSize: 12, color: '#555555', marginTop: 2 },

  tabsRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderColor,
  },
  tabBtn: { flex: 1, alignItems: 'center', paddingVertical: 14 },
  tabText: { fontSize: 13, fontWeight: '600', color: COLORS.textGray },
  tabTextActive: { color: COLORS.textDark },
  tabUnderline: {
    marginTop: 10,
    height: 2,
    width: '70%',
    backgroundColor: COLORS.headerGreen,
    borderRadius: 1,
  },

  list: { flex: 1 },
  listContainer: { padding: 16 },
  emptyText: { textAlign: 'center', color: COLORS.textGray, marginTop: 40, fontSize: 13 },
});
