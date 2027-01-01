import React, { useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  StatusBar,
  ActivityIndicator,
  Linking,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Feather from 'react-native-vector-icons/Feather';
import { showToast } from '../../toast';
import { splitMeetNote } from '../../meetLink';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import { downloadInvoice } from '../../invoice';
import { ECOM } from '../../palette';
import { TRY_COLORS, TRY_LABEL, isTryBuyOrder } from '../../components/TryAtHomeCard';
import { shareTryBuyOrder } from './sharedTryBuyUi';
import RentalOrderInfo from '../../components/RentalOrderInfo';

import { resolveImage } from '../../imageUrl';
import { effectiveQty, isRevised, isAdded, fmtQty, amountFor, fmtMoney } from '../../orderQty';
const COLORS = {
  headerGreen: ECOM.primary,
  primaryGreen: ECOM.primary,
  textDark: '#641E32',
  textLight: '#7D6F70',
  textGray: '#7D6F70',
  borderColor: '#EADFD0',
  background: '#FFFFFF',
  cardBg: '#FFFFFF',
  priceGreen: ECOM.primary,
  starGold: '#BD96A1',
  starGray: '#EADFD0',
  inputBg: '#F4ECDF',
};

// Discount lines for an order (2026-11-19): each seller's own coupon on its own line, then any
// other discount (a platform coupon's share). A checkout (parent) lists every seller's coupon.
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
function discountLines(o) {
  const lines = [];
  const sellerOrders = Array.isArray(o.vendor_orders) ? o.vendor_orders : [o];
  sellerOrders.forEach((vo) => {
    if (Number(vo.seller_discount_amount) > 0) {
      const who = Array.isArray(o.vendor_orders) && vo.vendor_name ? `${vo.vendor_name} coupon` : 'Seller coupon';
      lines.push({ key: `s${vo.id}`, label: `${who} (${vo.seller_coupon_code})`, amount: r2(vo.seller_discount_amount) });
    }
  });
  const sellerSum = r2(lines.reduce((sum, l) => sum + l.amount, 0));
  const other = r2(Number(o.discount_amount) - sellerSum);
  if (other > 0) lines.push({ key: 'other', label: lines.length ? 'Other discount' : 'Discount', amount: other });
  return lines;
}

// Timeline is read directly off ecommerce_orders_t's milestone *_at columns — there's no
// separate status-history table in the live schema, so a non-null column IS a completed step.
const TIMELINE_DEFS = [
  { key: 'placed_at', title: 'Order Placed', icon: 'text-box-check-outline' },
  { key: 'confirmed_at', title: 'Order Confirmed', icon: 'check-circle-outline' },
  { key: 'packed_at', title: 'Packed', icon: 'lock-outline' },
  { key: 'out_for_delivery_at', title: 'Out For Delivery', icon: 'airplane' },
  { key: 'delivered_at', title: 'Delivered', icon: 'check-circle-outline' },
];

const StarRating = ({ rating, size = 12, style, onRate }) => (
  <View style={[styles.starsRow, style]}>
    {[1, 2, 3, 4, 5].map((star) => (
      <TouchableOpacity key={star} disabled={!onRate} onPress={() => onRate?.(star)}>
        <Icon
          name="star"
          size={size}
          color={star <= rating ? COLORS.starGold : COLORS.starGray}
          style={{ marginRight: 2 }}
        />
      </TouchableOpacity>
    ))}
  </View>
);

const STATUS_LABEL = {
  1: 'Placed', 2: 'Confirmed', 3: 'Packed', 4: 'Out for Delivery', 5: 'Delivered', 6: 'Cancelled',
};

function getOrderItemMrp(item) {
  return item.variant_id && item.variant_mrp !== null && item.variant_mrp !== undefined
    ? item.variant_mrp
    : item.mrp;
}

// "× 1" as ordered; once the store revised it (2026-10-22), "× 1" struck through and the new
// quantity beside it.
const ItemQty = ({ item }) => (
  <>
    {isRevised(item) ? <Text style={styles.qtyOld}>× {fmtQty(item.qty)}</Text> : null}
    <Text style={styles.qtyText}>× {fmtQty(effectiveQty(item))}</Text>
  </>
);

const RevisedNote = ({ item }) => {
  if (isAdded(item)) {
    return <Text style={styles.revisedNote}>Added by the store in place of an unavailable size · {fmtMoney(item.line_total)}</Text>;
  }
  if (!isRevised(item)) return null;
  const amount = amountFor(effectiveQty(item), item.weight_label);
  return (
    <Text style={styles.revisedNote}>
      Updated by the store{amount ? ` to ${amount}` : ''} · {fmtMoney(item.original_line_total)} → {fmtMoney(item.line_total)}
    </Text>
  );
};

// What changed in money after a store modified the order, and how the rest is settled: coins
// paid, coins credited back, and what's left to pay on delivery. summary is the server's
// payment_summary; `modified` = the totals differ from when it was placed.
function PaymentSummaryRows({ summary, modified }) {
  if (!summary) return null;
  return (
    <>
      {modified ? (
        <>
          <View style={styles.billRow}>
            <Text style={styles.billRowLabel}>Original amount</Text>
            <Text style={[styles.billRowValue, styles.struck]}>{fmtMoney(summary.original_amount)}</Text>
          </View>
          <View style={styles.billRow}>
            <Text style={styles.billRowLabel}>Revised amount</Text>
            <Text style={styles.billRowValue}>{fmtMoney(summary.revised_amount)}</Text>
          </View>
          <View style={styles.billRow}>
            <Text style={styles.discountLabel}>Remaining amount (not charged)</Text>
            <Text style={styles.discountValue}>{fmtMoney(summary.remaining_amount)}</Text>
          </View>
        </>
      ) : null}
      {summary.wallet_amount > 0 ? (
        <View style={styles.billRow}>
          <Text style={styles.billRowLabel}>Paid with coins</Text>
          <Text style={styles.billRowValue}>-{fmtMoney(summary.wallet_amount)}</Text>
        </View>
      ) : null}
      {summary.online_amount > 0 ? (
        <View style={styles.billRow}>
          <Text style={styles.billRowLabel}>Paid online</Text>
          <Text style={styles.billRowValue}>{fmtMoney(summary.online_amount)}</Text>
        </View>
      ) : null}
      {summary.wallet_credit_amount > 0 ? (
        <View style={styles.billRow}>
          <Text style={styles.discountLabel}>Credited to your wallet as coins</Text>
          <Text style={styles.discountValue}>+{fmtMoney(summary.wallet_credit_amount)}</Text>
        </View>
      ) : null}
      {summary.payable_on_delivery > 0 || modified || summary.wallet_amount > 0 ? (
        <View style={styles.billRow}>
          <Text style={[styles.billRowLabel, styles.vendorTotalLabel]}>To pay on delivery</Text>
          <Text style={[styles.billRowValue, styles.vendorTotalLabel]}>{fmtMoney(summary.payable_on_delivery)}</Text>
        </View>
      ) : null}
    </>
  );
}

const ModificationNotes = ({ modifications }) =>
  (modifications || []).filter((m) => m.reason).map((m) => (
    <Text key={m.id} style={styles.revisedNote}>Store note: {m.reason}</Text>
  ));

// Two shapes (multi-vendor, 2026-09-29): { parentId } = one checkout with a section per vendor
// (each vendor delivers separately, with its own status); { id } = a single vendor order — the
// full timeline/partner/rating view, also what a parent section's "Track" opens.
export default function OrderDetailsScreen(props) {
  return props.route?.params?.parentId ? <ParentOrderView {...props} /> : <SingleOrderView {...props} />;
}

function ParentOrderView({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const parentId = route?.params?.parentId;
  const [order, setOrder] = useState(null);
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState(null);
  const [sharingId, setSharingId] = useState(null);
  const me = useSelector((s) => s.auth.user);

  useFocusEffect(
    useCallback(() => {
      ecommerceApi
        .getParentOrderDetail(parentId)
        .then((res) => setOrder(res.data.order))
        .catch((e) => showToast(e.message));
    }, [parentId]),
  );

  if (!order) return <View style={styles.container} />;
  const vendorOrders = order.vendor_orders || [];
  // Try & Buy Share (2026-11-18): one per seller booking in this order (a Try & Buy checkout has one).
  const tryOrders = isTryBuyOrder(order)
    ? vendorOrders.filter((vo) => vo.try_buy_request_id || isTryBuyOrder(vo))
    : [];

  const onShareTryBuy = async (vendorOrder) => {
    if (sharingId != null) return;
    setSharingId(vendorOrder.id);
    try {
      await shareTryBuyOrder({ vendorOrder, ownerName: me?.name || null });
    } catch (e) {
      showToast(e.message || 'Could not share');
    } finally {
      setSharingId(null);
    }
  };

  const onDownloadInvoice = async (vendorOrder) => {
    if (downloadingInvoiceId != null) return;
    setDownloadingInvoiceId(vendorOrder.id);
    try {
      await downloadInvoice(
        vendorOrder.id,
        vendorOrder.order_number || `${order.order_number}-${vendorOrder.id}`,
      );
    } catch (e) {
      showToast(e.message || 'Could not download invoice');
    } finally {
      setDownloadingInvoiceId(null);
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.headerGreen} />
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <TouchableOpacity style={styles.backButton} activeOpacity={0.8} onPress={() => navigation?.goBack()}>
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
          {isTryBuyOrder(order) ? (
            <Text style={styles.tryOrderText}>{TRY_LABEL} order · pay for what you keep after the trial</Text>
          ) : null}
          {tryOrders.map((vo) => (
            <TouchableOpacity
              key={`try-share-${vo.id}`}
              style={[styles.tryShareBtn, sharingId != null && styles.invoiceBtnDisabled]}
              activeOpacity={0.8}
              onPress={() => onShareTryBuy(vo)}
              disabled={sharingId != null}
            >
              {sharingId === vo.id ? (
                <ActivityIndicator size="small" color={TRY_COLORS.main} />
              ) : (
                <Icon name="share-social-outline" size={16} color={TRY_COLORS.main} />
              )}
              <Text style={styles.tryShareText}>
                {tryOrders.length > 1 ? `${TRY_LABEL} Share · ${vo.vendor_name}` : `${TRY_LABEL} Share`}
              </Text>
            </TouchableOpacity>
          ))}
          {/* Rent order (2026-12-10): start / end dates, status, pickup and days left. */}
          {order.is_rental ? <RentalOrderInfo inline orderIds={vendorOrders.map((vo) => vo.id)} /> : null}
          <View style={styles.dividerFull} />
          <Text style={styles.itemsCountText}>
            {vendorOrders.length > 1 ? `Delivered by ${vendorOrders.length} stores` : 'Order Items'}
          </Text>
        </View>

        {vendorOrders.map((vo) => (
          <View key={vo.id} style={styles.card}>
            <View style={styles.vendorHead}>
              <MaterialCommunityIcons name="storefront-outline" size={16} color={COLORS.primaryGreen} />
              <Text style={styles.vendorHeadName} numberOfLines={1}>{vo.vendor_name}</Text>
              <View style={[styles.vendorStatusPill, vo.status === 6 && styles.vendorStatusPillCancelled]}>
                <Text style={[styles.vendorStatusText, vo.status === 6 && styles.vendorStatusTextCancelled]}>
                  {STATUS_LABEL[vo.status] || 'Placed'}
                </Text>
              </View>
            </View>

            {vo.items.map((item, index) => (
              <View key={item.id}>
                <View style={styles.productRow}>
                  <View style={styles.productDetails}>
                    <Text style={styles.productTitle}>{item.product_name}</Text>
                    <View style={styles.priceRow}>
                      <Text style={styles.priceText}>₹{item.unit_price}</Text>
                      {getOrderItemMrp(item) && Number(getOrderItemMrp(item)) > Number(item.unit_price) ? (
                        <Text style={styles.mrpText}>₹{getOrderItemMrp(item)}</Text>
                      ) : null}
                      <ItemQty item={item} />
                    </View>
                    <RevisedNote item={item} />
                  </View>
                  <View style={styles.productImageCol}>
                    <Image source={{ uri: resolveImage(item.image_url) }} style={styles.productImage} />
                  </View>
                </View>
                {index < vo.items.length - 1 && <View style={styles.divider} />}
              </View>
            ))}

            <View style={styles.divider} />
            <View style={styles.billRow}>
              <Text style={styles.billRowLabel}>Items</Text>
              <Text style={styles.billRowValue}>₹{Number(vo.items_total).toFixed(2)}</Text>
            </View>
            {discountLines(vo).map((l) => (
              <View key={l.key} style={styles.billRow}>
                <Text style={styles.discountLabel}>{l.label}</Text>
                <Text style={styles.discountValue}>-₹{l.amount.toFixed(2)}</Text>
              </View>
            ))}
            <View style={styles.billRow}>
              <Text style={styles.billRowLabel}>Delivery</Text>
              <Text style={styles.billRowValue}>
                {Number(vo.delivery_charge) > 0 ? `₹${Number(vo.delivery_charge).toFixed(2)}` : 'FREE'}
              </Text>
            </View>
            <View style={styles.billRow}>
              <Text style={[styles.billRowLabel, styles.vendorTotalLabel]}>Store total</Text>
              <Text style={[styles.billRowValue, styles.vendorTotalLabel]}>₹{Number(vo.grand_total).toFixed(2)}</Text>
            </View>
            {vo.original_grand_total ? (
              <>
                <PaymentSummaryRows summary={vo.payment_summary} modified />
                <ModificationNotes modifications={vo.modifications} />
              </>
            ) : null}

            {/* Read out to the delivery partner at the door; only sent while one holds the order. */}
            {vo.delivery_otp ? (
              <View style={styles.billRow}>
                <Text style={[styles.billRowLabel, styles.vendorTotalLabel]}>Delivery OTP</Text>
                <Text style={[styles.billRowValue, styles.otpInline]}>{vo.delivery_otp}</Text>
              </View>
            ) : null}

            {/* Set once the store's delivery partner accepts the order (2026-10-30). */}
            {vo.delivery_partner_name ? (
              <View style={styles.billRow}>
                <Text style={styles.billRowLabel}>Delivery partner</Text>
                <Text style={styles.billRowValue}>
                  {vo.delivery_partner_name}
                  {vo.delivery_partner_phone ? ` · ${vo.delivery_partner_phone}` : ''}
                </Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={styles.trackBtn}
              activeOpacity={0.8}
              onPress={() => navigation.push('EcommerceOrderDetails', { id: vo.id })}
            >
              <Text style={styles.trackBtnText}>Track this delivery</Text>
              <Icon name="chevron-forward" size={14} color={COLORS.primaryGreen} />
            </TouchableOpacity>
          </View>
        ))}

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

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Bill details</Text>
          <View style={styles.billRow}>
            <View style={styles.billRowLeft}>
              <MaterialCommunityIcons name="basket-outline" size={14} color={COLORS.textLight} />
              <Text style={styles.billRowLabel}>Items total</Text>
            </View>
            <Text style={styles.billRowValue}>₹{Number(order.items_total).toFixed(2)}</Text>
          </View>
          {discountLines(order).map((l) => (
            <View key={l.key} style={styles.billRow}>
              <View style={styles.billRowLeft}>
                <MaterialCommunityIcons name="brightness-percent" size={14} color={COLORS.primaryGreen} />
                <Text style={styles.discountLabel}>{l.label}</Text>
              </View>
              <Text style={styles.discountValue}>-₹{l.amount.toFixed(2)}</Text>
            </View>
          ))}
          {discountLines(order).length > 1 ? (
            <View style={styles.billRow}>
              <View style={styles.billRowLeft}>
                <Text style={styles.discountLabel}>Total discount</Text>
              </View>
              <Text style={styles.discountValue}>-₹{Number(order.discount_amount).toFixed(2)}</Text>
            </View>
          ) : null}
          <View style={styles.billRow}>
            <View style={styles.billRowLeft}>
              <MaterialCommunityIcons name="bike" size={14} color={COLORS.textLight} />
              <Text style={styles.billRowLabel}>Delivery</Text>
            </View>
            <Text style={styles.billRowValue}>
              {Number(order.delivery_charge) > 0 ? `₹${Number(order.delivery_charge).toFixed(2)}` : 'FREE'}
            </Text>
          </View>
          <View style={styles.billRow}>
            <View style={styles.billRowLeft}>
              <MaterialCommunityIcons name="cash" size={14} color={COLORS.textLight} />
              <Text style={styles.billRowLabel}>Payment</Text>
            </View>
            <Text style={styles.billRowValue}>
              {order.payment_method === 'online'
                ? order.payment_status === 2 ? 'Paid online' : order.payment_status === 3 ? 'Payment failed' : 'Online (pending)'
                : 'Cash on delivery'}
            </Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.billRow}>
            <Text style={[styles.billRowLabel, styles.vendorTotalLabel]}>Grand total</Text>
            <Text style={[styles.billRowValue, styles.vendorTotalLabel]}>₹{Number(order.grand_total).toFixed(2)}</Text>
          </View>
          <PaymentSummaryRows summary={order.payment_summary} modified={!!order.original_grand_total} />
        </View>

        {/* Invoice only once that vendor's order is delivered (status 5). */}
        {vendorOrders.filter((vo) => vo.status === 5).map((vo) => (
          <TouchableOpacity
            key={`invoice-${vo.id}`}
            style={[styles.invoiceBtn, downloadingInvoiceId === vo.id && styles.invoiceBtnDisabled]}
            activeOpacity={0.8}
            onPress={() => onDownloadInvoice(vo)}
            disabled={downloadingInvoiceId != null}
          >
            {downloadingInvoiceId === vo.id ? (
              <ActivityIndicator size="small" color={COLORS.primaryGreen} />
            ) : (
              <Feather name="download" size={16} color={COLORS.primaryGreen} />
            )}
            <Text style={styles.invoiceBtnText}>
              {downloadingInvoiceId === vo.id
                ? 'Preparing invoice...'
                : vendorOrders.length > 1
                  ? `Download ${vo.vendor_name} Invoice`
                  : 'Download Invoice'}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

function SingleOrderView({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const orderId = route?.params?.id;
  const [order, setOrder] = useState(null);
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const reviewEdited = useRef(false); // unsent stars / text: a refresh must not wipe them
  const [refreshing, setRefreshing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const me = useSelector((s) => s.auth.user);

  // Returns the request so pull-to-refresh can stop its spinner when it lands -- the delivery
  // partner (2026-10-30) and the status steps change while the customer is on this screen.
  const load = useCallback(() => {
    if (!orderId) return Promise.resolve();
    return ecommerceApi
      .getOrderDetail(orderId)
      .then((res) => {
        setOrder(res.data.order);
        if (res.data.order.review && !reviewEdited.current) {
          setRating(res.data.order.review.rating);
          setFeedback(res.data.order.review.feedback || '');
        }
      })
      .catch((e) => showToast(e.message));
  }, [orderId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const refresh = () => {
    setRefreshing(true);
    load().finally(() => setRefreshing(false));
  };

  // Stars and text are only sent with the Submit button.
  const rate = (stars) => { reviewEdited.current = true; setRating(stars); };
  const writeFeedback = (text) => { reviewEdited.current = true; setFeedback(text); };
  const submitReview = async () => {
    if (submitting) return;
    if (!rating) return showToast('Tap the stars to rate this order');
    setSubmitting(true);
    try {
      const text = feedback.trim();
      await ecommerceApi.submitReview(orderId, rating, text);
      reviewEdited.current = false;
      setFeedback(text);
      setOrder((cur) => ({ ...cur, review: { ...cur.review, rating, feedback: text } }));
      showToast('Thank you for your feedback');
    } catch (e) {
      showToast(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!order) return <View style={styles.container} />;

  const reviewUnchanged = !!order.review && Number(order.review.rating) === rating && (order.review.feedback || '') === feedback.trim();

  const isTry = !!order.try_buy_request_id || isTryBuyOrder(order);
  const meet = splitMeetNote(order.try_buy_note);
  const onShareTryBuy = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      await shareTryBuyOrder({ vendorOrder: order, ownerName: me?.name || null });
    } catch (e) {
      showToast(e.message || 'Could not share');
    } finally {
      setSharing(false);
    }
  };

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
        {/* "Track Order" (2026-10-02), not "Order Details" -- this is SingleOrderView, what
            ParentOrderView's "Track this delivery" button opens, so both screens showing the
            same title back-to-back read as a broken link going nowhere new. */}
        <Text style={styles.headerTitle}>Track Order</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[COLORS.primaryGreen]} />
        }
      >
        <View style={styles.topInfoContainer}>
          <Text style={styles.orderIdText}>Order ID - {order.order_number}</Text>
          {meet.link ? (
            <>
              <Text style={styles.tryOrderText}>Video conference · no delivery charge</Text>
              <TouchableOpacity
                style={styles.meetBtn}
                activeOpacity={0.85}
                onPress={() => Linking.openURL(meet.link).catch(() => showToast('Could not open the link'))}
              >
                <Icon name="videocam" size={16} color="#FFFFFF" />
                <Text style={styles.meetBtnText}>Join video call</Text>
              </TouchableOpacity>
            </>
          ) : isTry ? (
            <>
              <Text style={styles.tryOrderText}>{TRY_LABEL} order · pay for what you keep after the trial</Text>
              <TouchableOpacity
                style={[styles.tryShareBtn, sharing && styles.invoiceBtnDisabled]}
                activeOpacity={0.8}
                onPress={onShareTryBuy}
                disabled={sharing}
              >
                {sharing ? (
                  <ActivityIndicator size="small" color={TRY_COLORS.main} />
                ) : (
                  <Icon name="share-social-outline" size={16} color={TRY_COLORS.main} />
                )}
                <Text style={styles.tryShareText}>{TRY_LABEL} Share</Text>
              </TouchableOpacity>
            </>
          ) : null}
          {/* Rent order (2026-12-10): start / end dates, status, pickup and days left. */}
          {order.is_rental ? <RentalOrderInfo inline orderIds={[order.id]} /> : null}
          <View style={styles.dividerFull} />
          <Text style={styles.itemsCountText}>Order Items {order.items.length}</Text>
        </View>

        <View style={styles.card}>
          {order.items.map((item, index) => (
            <View key={item.id}>
              <View style={styles.productRow}>
                <View style={styles.productDetails}>
                  <Text style={styles.productTitle}>{item.product_name}</Text>
                  <View style={styles.priceRow}>
                    <Text style={styles.priceText}>₹{item.unit_price}</Text>
                    {getOrderItemMrp(item) && Number(getOrderItemMrp(item)) > Number(item.unit_price) ? (
                      <Text style={styles.mrpText}>₹{getOrderItemMrp(item)}</Text>
                    ) : null}
                    {/* Quantity, same "× n" as VendorOrderTrackingScreen — the price alone read as
                        the line total. */}
                    <ItemQty item={item} />
                  </View>
                  <RevisedNote item={item} />
                </View>
                <View style={styles.productImageCol}>
                  <Image source={{ uri: resolveImage(item.image_url) }} style={styles.productImage} />
                </View>
              </View>
              {index < order.items.length - 1 && <View style={styles.divider} />}
            </View>
          ))}

          {order.status === 5 ? (
            <View style={styles.feedbackSection}>
              <View style={styles.feedbackInputContainer}>
                <TextInput
                  style={styles.feedbackInput}
                  placeholder="Feedback on this..."
                  placeholderTextColor={COLORS.textLight}
                  value={feedback}
                  onChangeText={writeFeedback}
                  editable={!submitting}
                  maxLength={1000}
                  multiline
                />
              </View>
              <View style={styles.rateOrderContainer}>
                <StarRating rating={rating} size={20} style={styles.largeStarsRow} onRate={submitting ? undefined : rate} />
                <Text style={styles.rateOrderText}>
                  {order.review ? 'Update your rating' : 'Rate this order now'}
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.feedbackBtn, (!rating || reviewUnchanged || submitting) && styles.feedbackBtnOff]}
                activeOpacity={0.85}
                onPress={submitReview}
                disabled={submitting || reviewUnchanged}
                accessibilityRole="button"
              >
                {submitting ? <ActivityIndicator size="small" color="#FFFFFF" /> : (
                  <Text style={styles.feedbackBtnText}>
                    {reviewUnchanged ? 'Feedback Submitted' : order.review ? 'Update Feedback' : 'Submit Feedback'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          ) : null}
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

        {/* Delivery OTP (2026-10-30): the partner can only mark the order delivered with it. */}
        {order.delivery_otp ? (
          <View style={[styles.card, styles.otpCard]}>
            <Text style={[styles.cardTitle, styles.otpTitle]}>Delivery OTP</Text>
            <View style={styles.otpRow}>
              {String(order.delivery_otp)
                .split('')
                .map((digit, i) => (
                  <View key={i} style={styles.otpBox}>
                    <Text style={styles.otpDigit}>{digit}</Text>
                  </View>
                ))}
            </View>
            <Text style={styles.otpHint}>
              Share this code with the delivery partner only when you receive your order.
            </Text>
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

            <TouchableOpacity
              style={styles.infoRow}
              activeOpacity={0.7}
              disabled={!order.delivery_partner_phone}
              onPress={() =>
                Linking.openURL(`tel:${order.delivery_partner_phone}`).catch(() => showToast('Could not start the call'))
              }
            >
              <Feather name="phone-call" size={16} color={COLORS.primaryGreen} style={styles.infoIcon} />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>PH NO</Text>
                <Text style={styles.infoValue}>{order.delivery_partner_phone}</Text>
              </View>
            </TouchableOpacity>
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

          <View style={styles.billRow}>
            <View style={styles.billRowLeft}>
              <MaterialCommunityIcons name="basket-outline" size={14} color={COLORS.textLight} />
              <Text style={styles.billRowLabel}>Items total</Text>
            </View>
            <Text style={styles.billRowValue}>₹{Number(order.items_total).toFixed(2)}</Text>
          </View>

          {discountLines(order).map((l) => (
            <View key={l.key} style={styles.billRow}>
              <View style={styles.billRowLeft}>
                <MaterialCommunityIcons name="brightness-percent" size={14} color={COLORS.primaryGreen} />
                <Text style={styles.discountLabel}>{l.label}</Text>
              </View>
              <Text style={styles.discountValue}>-₹{l.amount.toFixed(2)}</Text>
            </View>
          ))}
          {discountLines(order).length > 1 ? (
            <View style={styles.billRow}>
              <View style={styles.billRowLeft}>
                <Text style={styles.discountLabel}>Total discount</Text>
              </View>
              <Text style={styles.discountValue}>-₹{Number(order.discount_amount).toFixed(2)}</Text>
            </View>
          ) : null}

          {Number(order.delivery_charge) > 0 ? (
            <View style={styles.billRow}>
              <View style={styles.billRowLeft}>
                <MaterialCommunityIcons name="bike" size={14} color={COLORS.textLight} />
                <Text style={styles.billRowLabel}>Delivery</Text>
              </View>
              <Text style={styles.billRowValue}>{fmtMoney(order.delivery_charge)}</Text>
            </View>
          ) : null}

          <View style={styles.divider} />
          <View style={styles.billRow}>
            <Text style={[styles.billRowLabel, { fontWeight: '800', color: '#2B1A1F', fontSize: 16 }]}>Grand total</Text>
            <Text style={[styles.billRowValue, { fontWeight: '800', fontSize: 18, color: '#641E32' }]}>
              ₹{Number(order.grand_total).toFixed(2)}
            </Text>
          </View>
          <PaymentSummaryRows summary={order.payment_summary} modified={!!order.original_grand_total} />
          <ModificationNotes modifications={order.modifications} />
        </View>

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4ECDF' },

  // ---- parent (multi-vendor) view ----
  vendorHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  vendorHeadName: { flex: 1, fontSize: 15, fontWeight: '800', color: '#2B1A1F' },
  vendorStatusPill: { backgroundColor: '#F1E3E7', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  vendorStatusPillCancelled: { backgroundColor: '#F8E9E6' },
  vendorStatusText: { fontSize: 11, fontWeight: '800', color: '#641E32' },
  vendorStatusTextCancelled: { color: '#B3402F' },
  vendorTotalLabel: { fontWeight: '700', color: COLORS.textDark },
  // Delivery OTP is highlighted in red so the customer spots it when the partner asks.
  otpInline: {
    fontWeight: '700',
    letterSpacing: 3,
    color: '#B3402F',
    backgroundColor: '#F8E9E6',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  otpCard: { borderWidth: 1.5, borderColor: '#B3402F', backgroundColor: '#FBEFEC' },
  otpTitle: { color: '#B3402F' },
  otpRow: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginTop: 4 },
  otpBox: {
    width: 48,
    height: 54,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#B3402F',
    backgroundColor: '#F8E9E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpDigit: { fontSize: 24, fontWeight: '700', color: '#B3402F' },
  otpHint: { fontSize: 12, color: '#B3402F', textAlign: 'center', marginTop: 12, fontWeight: '600' },
  trackBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 10 },
  trackBtnText: { fontSize: 13, fontWeight: '800', color: COLORS.primaryGreen },

  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingBottom: 26,
    backgroundColor: COLORS.headerGreen, borderBottomLeftRadius: 28, borderBottomRightRadius: 28,
  },
  backButton: {
    marginRight: 14, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#F4ECDF', letterSpacing: 0.2 },

  scrollContent: { paddingBottom: 40, paddingTop: 6 },

  topInfoContainer: {
    marginHorizontal: 16, marginTop: 14, marginBottom: 14, backgroundColor: '#FFFFFF', borderRadius: 22,
    paddingTop: 16, paddingHorizontal: 18, paddingBottom: 6,
    shadowColor: '#641E32', shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3,
  },
  tryOrderText: { fontSize: 12, fontWeight: '700', color: TRY_COLORS.main, marginTop: 4 },
  tryShareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: TRY_COLORS.border,
    backgroundColor: TRY_COLORS.soft,
  },
  tryShareText: { fontSize: 13, fontWeight: '700', color: TRY_COLORS.main },
  meetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: 12,
    backgroundColor: TRY_COLORS.main,
    marginTop: 10,
  },
  meetBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  orderIdText: {
    alignSelf: 'flex-start', fontSize: 13, fontWeight: '700', color: '#641E32', backgroundColor: '#F1E3E7',
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, overflow: 'hidden', marginBottom: 14, letterSpacing: 0.3,
  },
  dividerFull: { height: 1, backgroundColor: '#EFE5D8', marginHorizontal: 0, marginBottom: 14 },
  itemsCountText: { fontSize: 12, fontWeight: '800', color: '#8C5A69', marginBottom: 4, letterSpacing: 1.2, textTransform: 'uppercase' },

  card: {
    backgroundColor: '#FFFFFF', borderRadius: 22, marginHorizontal: 16, marginBottom: 14, padding: 18,
    shadowColor: '#641E32', shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3,
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: '#2B1A1F', marginBottom: 16 },
  divider: { height: 1, backgroundColor: '#EFE5D8', marginVertical: 14 },

  productRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  productDetails: {
    flex: 1,
    paddingRight: 12,
  },
  productTitle: { fontSize: 15, fontWeight: '700', color: '#2B1A1F', lineHeight: 21, marginBottom: 8 },
  qtyText: { fontSize: 13, fontWeight: '700', color: '#8C5A69', marginLeft: 8 },
  qtyOld: { fontSize: 12, color: COLORS.textLight, textDecorationLine: 'line-through', marginLeft: 6 },
  revisedNote: { fontSize: 11, color: '#BD96A1', marginTop: 4 },
  struck: { textDecorationLine: 'line-through', color: COLORS.textLight },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  priceText: { fontSize: 16, fontWeight: '800', color: COLORS.priceGreen, marginRight: 8 },
  mrpText: { fontSize: 12, color: COLORS.textLight, textDecorationLine: 'line-through' },
  productImageCol: { alignItems: 'center', width: 78 },
  productImage: { width: 78, height: 78, borderRadius: 16, backgroundColor: '#EEE4D6' },
  starsRow: {
    flexDirection: 'row',
  },

  feedbackSection: {
    marginTop: 16,
  },
  feedbackInputContainer: { backgroundColor: '#F4ECDF', borderRadius: 14, padding: 14, minHeight: 64, marginBottom: 16 },
  feedbackInput: { fontSize: 14, color: '#2B1A1F', padding: 0 },
  rateOrderContainer: {
    alignItems: 'center',
  },
  largeStarsRow: {
    marginBottom: 6,
  },
  feedbackBtn: { height: 46, borderRadius: 12, backgroundColor: COLORS.primaryGreen, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  feedbackBtnOff: { opacity: 0.5 },
  feedbackBtnText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '700' },
  rateOrderText: { fontSize: 12, color: '#8C5A69', fontWeight: '600' },

  infoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  infoIcon: { marginRight: 14, width: 38, height: 38, borderRadius: 12, textAlign: 'center', textAlignVertical: 'center', lineHeight: 38, backgroundColor: '#F1E3E7', overflow: 'hidden' },
  infoTextContainer: {
    flex: 1,
  },
  infoLabel: { fontSize: 10, color: '#8C5A69', marginBottom: 2, textTransform: 'uppercase', letterSpacing: 1, fontWeight: '700' },
  infoValue: { fontSize: 14, color: '#2B1A1F', lineHeight: 20, fontWeight: '500' },

  timelineContainer: {
    paddingTop: 4,
  },
  timelineRow: {
    flexDirection: 'row',
  },
  timelineIconCol: { width: 30, alignItems: 'center' },
  timelineIconContainer: {
    width: 26, height: 26, borderRadius: 13, backgroundColor: '#F1E3E7', borderWidth: 1.5, borderColor: '#BD96A1',
    alignItems: 'center', justifyContent: 'center', zIndex: 2,
  },
  timelineLineContainer: {
    flex: 1,
    width: 2,
    alignItems: 'center',
  },
  timelineDashedLine: { width: 1, flex: 1, borderWidth: 1, borderColor: '#BD96A1', borderStyle: 'dashed', marginVertical: 2 },
  timelineTextCol: { flex: 1, paddingLeft: 14, paddingBottom: 24 },
  timelineTitle: { fontSize: 14, fontWeight: '700', color: '#2B1A1F', marginBottom: 2, marginTop: 3 },
  timelineTime: { fontSize: 12, color: '#7D6F70', lineHeight: 16, marginTop: 2 },

  invoiceBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginHorizontal: 16, marginTop: 12,
    paddingVertical: 14, borderRadius: 999, borderWidth: 1.5, borderColor: COLORS.primaryGreen, backgroundColor: '#FFFFFF',
  },
  invoiceBtnDisabled: { opacity: 0.6 },
  invoiceBtnText: { fontSize: 14, fontWeight: '800', color: COLORS.primaryGreen },

  billRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  billRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  billRowLabel: { fontSize: 14, color: '#7D6F70', marginLeft: 8 },
  billRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  billRowValue: { fontSize: 14, color: '#2B1A1F', fontWeight: '600' },
  discountLabel: { fontSize: 14, color: '#4E7D5B', fontWeight: '600', marginLeft: 8 },
  discountValue: { fontSize: 14, color: '#4E7D5B', fontWeight: '700' },
});
