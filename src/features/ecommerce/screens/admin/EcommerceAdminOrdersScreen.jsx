import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { showToast } from '../../toast';
import * as vendorsApi from '../../../../api/endpoints/vendors';
import { ECOM } from '../../palette';
import { OrderCardsSkeleton } from '../../components/StoreSkeletons';
import { resolveImage } from '../../imageUrl';
import { TRY_COLORS, TRY_LABEL, isTryBuyOrder } from '../../components/TryAtHomeCard';

// Same card/list shape as the member-facing YourOrdersScreen (user, 2026-09-24: "copy those
// use in admin") — org-scoped instead of user-scoped (GET /orgs/:id/ecommerce/orders, every
// vendor's orders), with a vendor-name line added since an admin viewing across vendors needs
// to know which store an order belongs to (the member's own order list never needs that).
const COLORS = {
  headerGreen: ECOM.primary,
  badgeGreen: ECOM.primary,
  background: '#FFFFFF',
  cardBg: '#FFFFFF',
  textDark: '#1A1A1A',
  textGray: '#8A8A8A',
  borderColor: '#EAEAEA',
  btnGray: '#F7F7F7',
};

// status -> label, matching ecommerce_orders_t.status (1 placed .. 6 cancelled)
const STATUS_LABEL = {
  1: 'Placed', 2: 'Confirmed', 3: 'Packed', 4: 'Out for Delivery', 5: 'Delivered', 6: 'Cancelled',
};

export default function EcommerceAdminOrdersScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const orgId = route.params?.orgId;
  // Home's Total Sales card opens this with { status: 5 }: only delivered orders, the same rows
  // vendorsModel.orgSummary sums into total_sales, so the header total matches the card.
  const statusFilter = route.params?.status;
  const insets = useSafeAreaInsets();
  const [allOrders, setOrders] = useState(null);
  const orders = allOrders && statusFilter ? allOrders.filter((o) => o.status === statusFilter) : allOrders;
  const ordersTotal = (orders || []).reduce((sum, o) => sum + (Number(o.grand_total) || 0), 0);
  // Try & Buy bookings (2026-11-18) are ordinary orders here, badged so they stand out.
  const tryCount = (orders || []).filter(isTryBuyOrder).length;

  useFocusEffect(
    useCallback(() => {
      if (!orgId) return;
      vendorsApi
        .orgOrders(orgId)
        .then((res) => setOrders(res.data.orders))
        .catch((e) => {
          showToast(e.message);
          setOrders((prev) => prev || []);
        });
    }, [orgId]),
  );

  const renderOrderCard = ({ item }) => (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.imageContainer}>
          <Image source={{ uri: resolveImage(item.image_url) }} style={styles.productImage} />
        </View>

        <View style={styles.orderInfo}>
          <View style={styles.labelRow}>
            <Text style={styles.label}>Order ID:</Text>
            {isTryBuyOrder(item) ? (
              <View style={styles.tryBadge}>
                <Icon name="shirt-outline" size={11} color={TRY_COLORS.main} />
                <Text style={styles.tryBadgeText}>{TRY_LABEL}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.orderIdText}>#{item.order_number}</Text>
          <Text style={styles.vendorText} numberOfLines={1}>{item.vendor_name}</Text>
          {/* This row is one vendor's part of a multi-vendor checkout: name the buyer's order. */}
          {item.parent_order_number && item.parent_order_number !== item.order_number ? (
            <Text style={styles.vendorText} numberOfLines={1}>Part of order #{item.parent_order_number}</Text>
          ) : null}

          <View style={styles.statusBadge}>
            <Icon name="checkmark-circle" size={14} color="#FFFFFF" style={styles.statusIcon} />
            <Text style={styles.statusText}>{STATUS_LABEL[item.status] || 'Placed'}</Text>
          </View>
        </View>
      </View>

      <View style={styles.cardMiddle}>
        <View style={styles.middleColLeft}>
          <Text style={styles.label}>Date & Time:</Text>
          <Text style={styles.valueText}>{new Date(item.placed_at).toLocaleString()}</Text>
        </View>
        <View style={styles.middleColRight}>
          <Text style={styles.labelRight}>Total Amount:</Text>
          <Text style={styles.valueTextRight}>₹{Number(item.grand_total).toFixed(2)}/-</Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.viewDetailsBtn}
        activeOpacity={0.7}
        onPress={() => navigation.navigate('EcommerceAdminOrderDetails', { orgId, orderId: item.id })}
      >
        <Text style={styles.viewDetailsText}>View details</Text>
        <MaterialIcons name="play-arrow" size={14} color={COLORS.badgeGreen} style={styles.detailsArrow} />
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.headerGreen} />

      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <TouchableOpacity
          style={styles.backButton}
          activeOpacity={0.8}
          onPress={() => navigation?.goBack()}
        >
          <Icon name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.headerTextContainer}>
          <Text style={styles.headerTitle}>{statusFilter === 5 ? 'Total Sales' : 'Store Orders'}</Text>
          <Text style={styles.headerSubtitle}>
            {statusFilter === 5
              ? `${orders ? orders.length : 0} delivered orders · ₹${ordersTotal.toLocaleString('en-IN')}`
              : `${orders ? orders.length : 0} orders${tryCount ? ` · ${tryCount} ${TRY_LABEL}` : ''}`}
          </Text>
        </View>
      </View>

      <FlatList
        data={orders}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderOrderCard}
        contentContainerStyle={[styles.listContainer, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          orders === null ? (
            <OrderCardsSkeleton />
          ) : (
            <Text style={styles.emptyText}>{statusFilter === 5 ? 'No delivered orders yet.' : 'No orders yet.'}</Text>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: COLORS.headerGreen,
  },
  backButton: {
    marginRight: 16,
    padding: 4,
  },
  headerTextContainer: {
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#FFFFFF',
    opacity: 0.9,
  },

  listContainer: {
    padding: 16,
  },
  emptyText: { textAlign: 'center', color: COLORS.textGray, marginTop: 40, fontSize: 13 },
  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderColor,
    padding: 16,
    marginBottom: 16,
  },

  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  imageContainer: {
    width: 64,
    height: 64,
    borderRadius: 8,
    backgroundColor: '#EEEEEE',
    marginRight: 16,
    overflow: 'hidden',
  },
  productImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  orderInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: TRY_COLORS.soft,
    borderColor: TRY_COLORS.border,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  tryBadgeText: { fontSize: 11, fontWeight: '700', color: TRY_COLORS.main },
  label: {
    fontSize: 11,
    color: COLORS.textGray,
    marginBottom: 2,
  },
  orderIdText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.textDark,
    marginBottom: 2,
  },
  vendorText: {
    fontSize: 11,
    color: COLORS.textGray,
    marginBottom: 8,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.badgeGreen,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    alignSelf: 'flex-start',
  },
  statusIcon: {
    marginRight: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },

  cardMiddle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  middleColLeft: {
    flex: 1,
  },
  middleColRight: {
    alignItems: 'flex-end',
  },
  labelRight: {
    fontSize: 11,
    color: COLORS.textGray,
    marginBottom: 2,
    textAlign: 'right',
  },
  valueText: {
    fontSize: 13,
    color: COLORS.textDark,
    fontWeight: '500',
  },
  valueTextRight: {
    fontSize: 13,
    color: COLORS.textDark,
    fontWeight: '500',
    textAlign: 'right',
  },

  viewDetailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.btnGray,
    borderRadius: 8,
    paddingVertical: 12,
  },
  viewDetailsText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.textDark,
  },
  detailsArrow: {
    marginLeft: 6,
  },
});
