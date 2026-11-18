import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Feather from 'react-native-vector-icons/Feather';
import { showToast } from '../../toast';
import * as vendorsApi from '../../../../api/endpoints/vendors';
import { ECOM } from '../../palette';
import { resolveImage } from '../../imageUrl';
import { TRY_COLORS, TRY_LABEL, isTryBuyOrder, formatCharge } from '../../components/TryAtHomeCard';
import { dayLabel } from '../../tryBuySlots';

// Try & Buy booking (2026-11-18): the request's own state, set by the seller (accept / decline)
// or the customer (cancel). Same wording as the customer's TryBuyRequestsScreen.
const TRY_STATUS = {
  requested: { label: 'Waiting for seller', fg: TRY_COLORS.main, bg: TRY_COLORS.soft },
  accepted: { label: 'Accepted by seller', fg: '#067647', bg: '#ECFDF3' },
  rejected: { label: 'Declined by seller', fg: '#B42318', bg: '#FEF3F2' },
  cancelled: { label: 'Cancelled by customer', fg: '#6B6B6B', bg: '#F1F1F1' },
};

// Same layout as the member-facing OrderDetailsScreen (user, 2026-09-24: "copy those use in
// admin") — org-scoped instead of user-scoped (GET /orgs/:id/ecommerce/orders/:orderId), with
// Vendor/Customer identity cards added (an admin viewing across every vendor needs both; the
// member's own detail screen never needs either) and the rate-this-order section dropped
// entirely -- submitting a review as the customer isn't something an admin does.
const COLORS = {
  headerGreen: ECOM.primary,
  primaryGreen: ECOM.primary,
  textDark: '#1A1A1A',
  textLight: '#8A8A8A',
  textGray: '#555555',
  borderColor: '#E8E8E8',
  background: '#FFFFFF',
  cardBg: '#FFFFFF',
  priceGreen: ECOM.primary,
};

// Timeline is read directly off ecommerce_orders_t's milestone *_at columns — there's no
// separate status-history table in the live schema, so a non-null column IS a completed step.
const TIMELINE_DEFS = [
  { key: 'placed_at', title: 'Order Placed', icon: 'text-box-check-outline' },
  { key: 'confirmed_at', title: 'Order Confirmed', icon: 'check-circle-outline' },
  { key: 'packed_at', title: 'Packed', icon: 'lock-outline' },
  { key: 'out_for_delivery_at', title: 'Out For Delivery', icon: 'airplane' },
  { key: 'delivered_at', title: 'Delivered', icon: 'check-circle-outline' },
];

export default function EcommerceAdminOrderDetailScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const { orgId, orderId } = route.params || {};
  const [order, setOrder] = useState(null);

  const load = useCallback(() => {
    if (!orgId || !orderId) return;
    vendorsApi
      .orgOrderDetail(orgId, orderId)
      .then((res) => setOrder(res.data.order))
      .catch((e) => showToast(e.message));
  }, [orgId, orderId]);

  useFocusEffect(load);

  if (!order) return <View style={styles.container} />;

  // A Try & Buy order bills only the delivery charge: its items are on trial at unit_price 0 with
  // their price kept in mrp, so they're shown at that price and nothing reads "₹0".
  const isTry = isTryBuyOrder(order);
  const tb = order.try_buy || null;
  const tbStatus = tb ? TRY_STATUS[tb.status] || { label: tb.status, fg: '#444', bg: '#EEE' } : null;
  const trialValue = tb
    ? Number(tb.items_value) || 0
    : order.items.reduce((sum, it) => sum + (Number(it.mrp) || 0) * (Number(it.qty) || 0), 0);
  const slotText = tb
    ? [tb.slot_date ? dayLabel(tb.slot_date) : null, tb.slot_label].filter(Boolean).join(', ')
    : '';

  const timelineSteps = TIMELINE_DEFS.filter((step) => order[step.key]).map((step) => ({
    ...step,
    time: order[step.key] ? new Date(order[step.key]).toLocaleString() : '',
  }));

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
        <Text style={styles.headerTitle}>Order Details</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}
      >
        <View style={styles.topInfoContainer}>
          <Text style={styles.orderIdText}>Order ID - {order.order_number}</Text>
          {isTry ? (
            <Text style={styles.tryOrderText}>{TRY_LABEL} order · customer pays for what they keep after the trial</Text>
          ) : null}
          {/* One vendor's share of a multi-vendor checkout: the buyer's order and its size. */}
          {order.parent_order_number && Number(order.parent_vendor_count) > 1 ? (
            <Text style={styles.orderIdText}>
              Part of order #{order.parent_order_number} · {order.parent_vendor_count} stores · ₹
              {Number(order.parent_grand_total).toFixed(2)} total
            </Text>
          ) : null}
          <View style={styles.dividerFull} />
          <Text style={styles.itemsCountText}>Order Items {order.items.length}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Seller</Text>
          <View style={styles.infoRow}>
            <Feather name="shopping-bag" size={16} color={COLORS.primaryGreen} style={styles.infoIcon} />
            <View style={styles.infoTextContainer}>
              <Text style={styles.infoLabel}>STORE</Text>
              <Text style={styles.infoValue}>{order.vendor_name}</Text>
            </View>
          </View>
        </View>

        {order.customer_name || order.customer_mobile ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Customer</Text>
            {order.customer_name ? (
              <View style={styles.infoRow}>
                <Feather name="user" size={16} color={COLORS.primaryGreen} style={styles.infoIcon} />
                <View style={styles.infoTextContainer}>
                  <Text style={styles.infoLabel}>NAME</Text>
                  <Text style={styles.infoValue}>{order.customer_name}</Text>
                </View>
              </View>
            ) : null}
            {order.customer_mobile ? (
              <View style={styles.infoRow}>
                <Feather name="phone-call" size={16} color={COLORS.primaryGreen} style={styles.infoIcon} />
                <View style={styles.infoTextContainer}>
                  <Text style={styles.infoLabel}>PH NO</Text>
                  <Text style={styles.infoValue}>+91{order.customer_mobile}</Text>
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {tb ? (
          <View style={styles.card}>
            <View style={styles.tryHead}>
              <Text style={[styles.cardTitle, styles.tryHeadTitle]}>{TRY_LABEL} booking</Text>
              <View style={[styles.tryStatusPill, { backgroundColor: tbStatus.bg }]}>
                <Text style={[styles.tryStatusText, { color: tbStatus.fg }]}>{tbStatus.label}</Text>
              </View>
            </View>
            {slotText ? (
              <View style={styles.infoRow}>
                <Feather name="clock" size={16} color={TRY_COLORS.main} style={styles.infoIcon} />
                <View style={styles.infoTextContainer}>
                  <Text style={styles.infoLabel}>DELIVERY SLOT</Text>
                  <Text style={styles.infoValue}>{slotText}</Text>
                </View>
              </View>
            ) : null}
            {tb.share_id ? (
              <View style={styles.infoRow}>
                <Feather name="users" size={16} color={TRY_COLORS.main} style={styles.infoIcon} />
                <View style={styles.infoTextContainer}>
                  <Text style={styles.infoLabel}>BOOKING</Text>
                  <Text style={styles.infoValue}>Shared {TRY_LABEL} · includes friends' items</Text>
                </View>
              </View>
            ) : null}
            {tb.note ? (
              <View style={styles.infoRow}>
                <Feather name="message-square" size={16} color={TRY_COLORS.main} style={styles.infoIcon} />
                <View style={styles.infoTextContainer}>
                  <Text style={styles.infoLabel}>NOTE</Text>
                  <Text style={styles.infoValue}>{tb.note}</Text>
                </View>
              </View>
            ) : null}
            {tb.status === 'rejected' && tb.rejected_reason ? (
              <View style={styles.infoRow}>
                <Feather name="x-circle" size={16} color="#B42318" style={styles.infoIcon} />
                <View style={styles.infoTextContainer}>
                  <Text style={styles.infoLabel}>SELLER'S REASON</Text>
                  <Text style={styles.infoValue}>{tb.rejected_reason}</Text>
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.card}>
          {order.items.map((item, index) => (
            <View key={item.id}>
              <View style={styles.productRow}>
                <View style={styles.productDetails}>
                  <Text style={styles.productTitle}>{item.product_name}</Text>
                  <View style={styles.priceRow}>
                    {isTry ? (
                      <>
                        <Text style={styles.priceText}>₹{item.mrp}</Text>
                        <Text style={styles.tryItemTag}>on trial</Text>
                      </>
                    ) : (
                      <>
                        <Text style={styles.priceText}>₹{item.unit_price}</Text>
                        {item.mrp && Number(item.mrp) > Number(item.unit_price) ? (
                          <Text style={styles.mrpText}>₹{item.mrp}</Text>
                        ) : null}
                      </>
                    )}
                    {/* Quantity, same "× n" as VendorOrderTrackingScreen. */}
                    <Text style={styles.qtyText}>× {item.qty}</Text>
                  </View>
                </View>
                <View style={styles.productImageCol}>
                  <Image source={{ uri: resolveImage(item.image_url) }} style={styles.productImage} />
                </View>
              </View>
              {index < order.items.length - 1 && <View style={styles.divider} />}
            </View>
          ))}
        </View>

        {order.address ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Shipping Details</Text>

            <View style={styles.infoRow}>
              <Feather name="user" size={16} color={COLORS.primaryGreen} style={styles.infoIcon} />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>NAME</Text>
                <Text style={styles.infoValue}>{order.address.contact_name}</Text>
              </View>
            </View>

            <View style={styles.infoRow}>
              <Feather name="phone-call" size={16} color={COLORS.primaryGreen} style={styles.infoIcon} />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>PH NO</Text>
                <Text style={styles.infoValue}>+91{order.address.contact_phone}</Text>
              </View>
            </View>

            <View style={styles.infoRow}>
              <Feather name="map-pin" size={16} color={COLORS.primaryGreen} style={styles.infoIcon} />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>ADDRESS</Text>
                <Text style={styles.infoValue}>
                  {order.address.address_line}, {order.address.city}, {order.address.state} -{' '}
                  {order.address.pincode}
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        {order.delivery_partner_name ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Delivery Partner</Text>

            <View style={styles.infoRow}>
              <Feather name="user" size={16} color={COLORS.primaryGreen} style={styles.infoIcon} />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>NAME</Text>
                <Text style={styles.infoValue}>{order.delivery_partner_name}</Text>
              </View>
            </View>

            <View style={styles.infoRow}>
              <Feather name="phone-call" size={16} color={COLORS.primaryGreen} style={styles.infoIcon} />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>PH NO</Text>
                <Text style={styles.infoValue}>{order.delivery_partner_phone}</Text>
              </View>
            </View>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Order Status</Text>
          <View style={styles.timelineContainer}>
            {timelineSteps.map((step, index) => (
              <View key={step.key} style={styles.timelineRow}>
                <View style={styles.timelineIconCol}>
                  <View style={styles.timelineIconContainer}>
                    <MaterialCommunityIcons name={step.icon} size={14} color={COLORS.primaryGreen} />
                  </View>
                  {index < timelineSteps.length - 1 && (
                    <View style={styles.timelineLineContainer}>
                      <View style={styles.timelineDashedLine} />
                    </View>
                  )}
                </View>
                <View style={styles.timelineTextCol}>
                  <Text style={styles.timelineTitle}>{step.title}</Text>
                  {step.time ? <Text style={styles.timelineTime}>{step.time}</Text> : null}
                </View>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Bill details</Text>

          {isTry ? (
            <>
              <View style={styles.billRow}>
                <View style={styles.billRowLeft}>
                  <MaterialCommunityIcons name="hanger" size={14} color={COLORS.textLight} />
                  <Text style={styles.billRowLabel}>Items on trial (not charged)</Text>
                </View>
                <Text style={styles.billRowValue}>₹{trialValue.toFixed(2)}</Text>
              </View>
              <View style={styles.billRow}>
                <View style={styles.billRowLeft}>
                  <MaterialCommunityIcons name="bike" size={14} color={COLORS.textLight} />
                  <Text style={styles.billRowLabel}>{TRY_LABEL} delivery</Text>
                </View>
                <Text style={styles.billRowValue}>{formatCharge(order.delivery_charge)}</Text>
              </View>
            </>
          ) : (
            <View style={styles.billRow}>
              <View style={styles.billRowLeft}>
                <MaterialCommunityIcons name="basket-outline" size={14} color={COLORS.textLight} />
                <Text style={styles.billRowLabel}>Items total</Text>
              </View>
              <Text style={styles.billRowValue}>₹{Number(order.items_total).toFixed(2)}</Text>
            </View>
          )}

          {Number(order.discount_amount) > 0 ? (
            <View style={styles.billRow}>
              <View style={styles.billRowLeft}>
                <MaterialCommunityIcons name="brightness-percent" size={14} color={COLORS.primaryGreen} />
                <Text style={styles.discountLabel}>Discount</Text>
              </View>
              <Text style={styles.discountValue}>-₹{Number(order.discount_amount).toFixed(2)}</Text>
            </View>
          ) : null}

          <View style={styles.divider} />
          <View style={styles.billRow}>
            <Text style={[styles.billRowLabel, { fontWeight: '700', color: COLORS.textDark }]}>
              {isTry ? 'Collect on delivery' : 'Grand total'}
            </Text>
            <Text style={[styles.billRowValue, { fontWeight: '700' }]}>
              ₹{Number(order.grand_total).toFixed(2)}
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  tryOrderText: { fontSize: 12, fontWeight: '700', color: TRY_COLORS.main, marginTop: -6, marginBottom: 12 },
  tryHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  tryHeadTitle: { flexShrink: 1 },
  tryStatusPill: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3, marginBottom: 12 },
  tryStatusText: { fontSize: 11, fontWeight: '700' },
  tryItemTag: { fontSize: 11, fontWeight: '700', color: TRY_COLORS.main, marginLeft: 6 },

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
  headerTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },

  scrollContent: {
    paddingBottom: 40,
  },

  topInfoContainer: {
    paddingTop: 16,
    paddingHorizontal: 16,
  },
  orderIdText: {
    fontSize: 12,
    color: COLORS.textGray,
    marginBottom: 12,
  },
  dividerFull: {
    height: 1,
    backgroundColor: COLORS.borderColor,
    marginHorizontal: -16,
    marginBottom: 12,
  },
  itemsCountText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.textDark,
    marginBottom: 12,
  },

  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderColor,
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 16,
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.textDark,
    marginBottom: 16,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderColor,
    marginVertical: 16,
  },

  productRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  productDetails: {
    flex: 1,
    paddingRight: 12,
  },
  productTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textDark,
    lineHeight: 18,
    marginBottom: 8,
  },
  qtyText: { fontSize: 12, fontWeight: '600', color: COLORS.textDark, marginLeft: 6 },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  priceText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.priceGreen,
    marginRight: 6,
  },
  mrpText: {
    fontSize: 10,
    color: COLORS.textLight,
    textDecorationLine: 'line-through',
  },
  productImageCol: {
    alignItems: 'center',
    width: 64,
  },
  productImage: {
    width: 64,
    height: 64,
    borderRadius: 8,
    backgroundColor: '#EEEEEE',
  },

  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  infoIcon: {
    marginTop: 2,
    marginRight: 12,
  },
  infoTextContainer: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 10,
    color: COLORS.textLight,
    marginBottom: 2,
    textTransform: 'uppercase',
  },
  infoValue: {
    fontSize: 12,
    color: COLORS.textDark,
    lineHeight: 18,
  },

  timelineContainer: {
    paddingTop: 4,
  },
  timelineRow: {
    flexDirection: 'row',
  },
  timelineIconCol: {
    width: 24,
    alignItems: 'center',
  },
  timelineIconContainer: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.primaryGreen,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    zIndex: 2,
  },
  timelineLineContainer: {
    flex: 1,
    width: 2,
    alignItems: 'center',
  },
  timelineDashedLine: {
    width: 1,
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.textLight,
    borderStyle: 'dashed',
    marginVertical: 2,
  },
  timelineTextCol: {
    flex: 1,
    paddingLeft: 12,
    paddingBottom: 24,
  },
  timelineTitle: {
    fontSize: 12,
    color: COLORS.textDark,
    marginBottom: 2,
    marginTop: 2,
  },
  timelineTime: {
    fontSize: 10,
    color: COLORS.textLight,
    lineHeight: 14,
    marginTop: 2,
  },

  billRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  billRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  billRowLabel: {
    fontSize: 12,
    color: COLORS.textLight,
    marginLeft: 8,
  },
  billRowValue: {
    fontSize: 13,
    color: COLORS.textDark,
    fontWeight: '500',
  },
  discountLabel: {
    fontSize: 12,
    color: COLORS.primaryGreen,
    fontWeight: '600',
    marginLeft: 8,
  },
  discountValue: {
    fontSize: 13,
    color: COLORS.primaryGreen,
    fontWeight: '600',
  },
});
