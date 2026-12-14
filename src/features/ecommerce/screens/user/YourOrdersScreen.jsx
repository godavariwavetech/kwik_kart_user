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
import { useFocusEffect } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { showToast } from '../../toast';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import { ECOM } from '../../palette';
import { OrderCardsSkeleton } from '../../components/StoreSkeletons';

import { resolveImage } from '../../imageUrl';
import { TRY_COLORS, TRY_LABEL, isTryBuyOrder } from '../../components/TryAtHomeCard';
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

export default function YourOrdersScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const activeOrgId = useSelector((s) => s.auth.activeOrgId);
  // Opened from an exhibition's Orders tab: only that exhibition's orders, not the active store's.
  const exhibitionId = route?.params?.exhibitionId || null;
  const [orders, setOrders] = useState(null);

  // Scoped to the active org (2026-09-30) -- re-runs on focus so switching orgs and coming back
  // here shows that org's order history, not whichever org was active when this screen mounted.
  useFocusEffect(
    useCallback(() => {
      ecommerceApi
        .listMyOrders(activeOrgId, exhibitionId)
        .then((res) => setOrders(res.data.orders))
        .catch((e) => {
          showToast(e.message);
          setOrders((prev) => prev || []);
        });
    }, [activeOrgId, exhibitionId]),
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

          {/* status is null when the vendors of this order are at different steps — each
              vendor's own status is listed below instead. */}
          <View style={styles.statusBadge}>
            <Icon name="checkmark-circle" size={14} color="#FFFFFF" style={styles.statusIcon} />
            <Text style={styles.statusText}>
              {item.status != null ? STATUS_LABEL[item.status] || 'Placed' : 'In progress'}
            </Text>
          </View>
        </View>
      </View>

      {/* One checkout, several vendors: each delivers separately, so each shows its own status. */}
      {item.vendor_count > 1 ? (
        <View style={styles.vendorList}>
          {item.vendors.map((v) => (
            <View key={v.order_id} style={styles.vendorRow}>
              <Text style={styles.vendorRowName} numberOfLines={1}>{v.vendor_name}</Text>
              <Text style={styles.vendorRowStatus}>{STATUS_LABEL[v.status] || 'Placed'}</Text>
            </View>
          ))}
        </View>
      ) : null}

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
        onPress={() =>
          navigation.navigate(
            'EcommerceOrderDetails',
            item.parent_order_id ? { parentId: item.parent_order_id } : { id: item.id },
          )
        }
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
          <Text style={styles.headerTitle}>Your orders</Text>
          <Text style={styles.headerSubtitle}>{orders ? orders.length : 0} orders</Text>
        </View>
      </View>

      <FlatList
        data={orders}
        keyExtractor={(item) => (item.parent_order_id ? `p${item.parent_order_id}` : String(item.id))}
        renderItem={renderOrderCard}
        contentContainerStyle={[styles.listContainer, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          orders === null ? (
            <OrderCardsSkeleton />
          ) : (
            <Text style={styles.emptyText}>No orders yet.</Text>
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
  vendorList: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderColor,
    paddingTop: 8,
  },
  vendorRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 3 },
  vendorRowName: { flex: 1, fontSize: 12, color: COLORS.textDark, fontWeight: '600' },
  vendorRowStatus: { fontSize: 12, color: COLORS.badgeGreen, fontWeight: '600' },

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
  label: {
    fontSize: 11,
    color: COLORS.textGray,
    marginBottom: 2,
  },
  orderIdText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.textDark,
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
