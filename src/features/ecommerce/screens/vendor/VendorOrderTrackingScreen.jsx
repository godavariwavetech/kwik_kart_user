import React, { useCallback, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, StatusBar, Image, Linking,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import Feather from 'react-native-vector-icons/Feather';
import { confirm, showToast } from '../../toast';
import VendorHeader from './components/VendorHeader';
import VendorTabBar from './components/VendorTabBar';
import VendorEditQtyModal from './components/VendorEditQtyModal';
import VendorAssignPartnerModal from './components/VendorAssignPartnerModal';
import { STATUS_META, VENDOR_GREEN, fmtVendorDate, toUiStatus } from './vendorMock';
import * as vendorPortalApi from '../../../../api/endpoints/vendorPortal';
import { resolveImage } from '../../imageUrl';
import { dayLabel } from '../../tryBuySlots';
import { splitMeetNote } from '../../meetLink';
import { effectiveQty, isRevised, isAdded, fmtQty, amountFor, fmtMoney } from '../../orderQty';

// Single-order tracking + Accept/Reject, pushed from VendorOrdersScreen (order arrives
// pre-mapped via vendorMock.mapOrder — route params). Accept/Reject (2026-09-21) call
// PUT /my/vendor/orders/:id/status directly and pop back; VendorOrdersScreen refetches
// on focus rather than this screen reporting the decision back through a callback.
//
// Delivery Partner card (2026-10-30): once accepted, the seller can offer the order to one of
// their delivery partners (VendorAssignPartnerModal); the partner accepts or rejects it in the
// Delivery Partner app. detail.assignment is the latest offer (GET /my/vendor/orders/:id):
// pending -> waiting + Withdraw, accepted -> partner + Withdraw until picked up, rejected/
// withdrawn -> assign again. The seller can still deliver it themselves with the buttons below.
//
// Card visibility is purely a function of order.status:
//   new               -> Accept/Reject bar
//   accepted          -> Delivery Partner card (assign), Mark Out for Delivery bar -- not once
//                        a partner has accepted it (they mark the pickup in their app)
//   out_for_delivery  -> Delivery Partner card (if one accepted), Mark as Delivered bar
//   delivered         -> Delivery Partner card (if one accepted)
// (Order OTP card removed 2026-09-24 -- see showOtp/otp comment below; these are
// self-delivery orders, the vendor is their own delivery partner, so there's no separate
// handoff to verify with a code.)
const COLORS = {
  textDark: '#1A1A1A',
  textGray: '#8A8A8A',
  borderColor: '#EAEAEA',
  badgeGreen: VENDOR_GREEN,
  stepDone: VENDOR_GREEN,
  stepPending: '#D9D9D9',
};

const STEPS = [
  { key: 'new', icon: 'location', label: 'Order Placed' },
  { key: 'accepted', icon: 'checkmark', label: 'Accepted' },
  { key: 'out_for_delivery', icon: 'bicycle', label: 'Out for Delivery' },
  { key: 'delivered', icon: 'home', label: 'Delivered' },
];
const STEP_KEYS = STEPS.map((s) => s.key);

export default function VendorOrderTrackingScreen({ navigation, route }) {
  const order = route?.params?.order;
  const [busy, setBusy] = useState(false);
  // The list row only carries the first item's name — GET /my/vendor/orders/:id adds every
  // line item plus the buyer's contact/address, rendered the same way as the admin's
  // EcommerceAdminOrderDetailScreen. Its numeric status is ignored; `order.status` is the
  // already-mapped UI key the stepper and action bar read.
  const [detail, setDetail] = useState(null);
  // Edit Quantities (2026-10-22): the vendor is short on stock and lowers what they can supply.
  // The draft itself lives in VendorEditQtyModal.
  const [editing, setEditing] = useState(false);
  // One key per edit attempt: a retry after a dropped response is recognised server-side.
  const editKey = useRef(null);
  const [assigning, setAssigning] = useState(false);

  const loadDetail = useCallback(() => {
    if (!order?.id) return;
    vendorPortalApi
      .myOrderDetail(order.id)
      .then((res) => setDetail(res.data.order))
      .catch((e) => showToast(e.message));
  }, [order?.id]);

  useFocusEffect(loadDetail);

  if (!order) return <View style={styles.container} />;

  const items = detail?.items || [];
  const totalQty = items.reduce((n, it) => n + (effectiveQty(it) || 0), 0);
  const itemsTotal = Number(detail?.items_total ?? order.grand_total);
  const discount = Number(detail?.discount_amount) || 0;
  // The route param is the list row from before any edit -- the fetched detail is current.
  const grandTotal = Number(detail?.grand_total ?? order.grand_total);
  const pay = detail?.payment_summary;
  const modified = !!detail?.original_grand_total;
  const addressText = detail
    ? [detail.house_no, detail.address_line, detail.landmark, detail.city, detail.state].filter(Boolean).join(', ') +
      (detail.pincode ? ` - ${detail.pincode}` : '')
    : '';
  // Pinned lat/lng when the buyer picked the address on the map, else Google geocodes the text.
  const hasPin = detail?.latitude != null && detail?.longitude != null;
  const mapsTarget = hasPin ? `${detail.latitude},${detail.longitude}` : addressText;

  // Route from the store to the buyer -- the vendor is their own delivery partner (file header).
  // The store's pin (else its address text) is the origin; with neither saved, Google starts
  // from the phone's current location.
  const storeOrigin =
    detail?.store_latitude != null && detail?.store_longitude != null
      ? `${detail.store_latitude},${detail.store_longitude}`
      : [detail?.store_address, detail?.store_city].filter(Boolean).join(', ');
  const openMaps = () => {
    const origin = storeOrigin ? `&origin=${encodeURIComponent(storeOrigin)}` : '';
    Linking.openURL(
      `https://www.google.com/maps/dir/?api=1${origin}&destination=${encodeURIComponent(mapsTarget)}&travelmode=driving`,
    ).catch(() => showToast('Could not open Google Maps'));
  };

  // WhatsApp's own picker lets the vendor forward the drop details to whoever is delivering.
  const shareOnWhatsApp = () => {
    const message = [
      `Order #${order.order_number}`,
      `Customer: ${detail.contact_name}`,
      `Phone: +91${detail.contact_phone}`,
      `Address: ${addressText}`,
      `Location: https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsTarget)}`,
    ].join('\n');
    const text = encodeURIComponent(message);
    Linking.openURL(`whatsapp://send?text=${text}`)
      .catch(() => Linking.openURL(`https://wa.me/?text=${text}`))
      .catch(() => showToast('WhatsApp is not installed'));
  };

  const status = order.status || 'new';
  const meta = STATUS_META[status] || STATUS_META.new;
  const stepIndex = Math.max(0, STEP_KEYS.indexOf(status));
  // Order OTP card disabled (client, 2026-09-24) -- not needed for these self-delivery
  // orders (the vendor is their own delivery partner, no separate handoff to verify).
  // Left commented rather than deleted in case a real delivery-partner OTP flow is added later.
  // const showOtp = status === 'accepted' || status === 'out_for_delivery';
  // const otp = showOtp ? String(1000 + (order.id % 9000)) : null;
  // Latest delivery partner offer; open = still waiting on them or accepted by them.
  const assignment = detail?.assignment || null;
  const aKey = assignment?.status_key;
  const partnerOpen = aKey === 'pending' || aKey === 'accepted';
  // The fetched status, not the route param's -- the partner's pickup moves the order to 4
  // without this screen's list row knowing.
  const liveStatus = detail ? toUiStatus(detail) : status;
  // Assign while it's confirmed/packed; afterwards the card only shows who delivered it.
  const showPartnerCard = !!detail && (liveStatus === 'accepted' || aKey === 'accepted') &&
    liveStatus !== 'cancelled' && liveStatus !== 'rejected';
  // Locked (2026-10-15): a new order that came in after this seller's trial/plan ended -- Accept
  // becomes Subscribe (the server refuses it with 402 subscription_required); Reject stays.
  const locked = status === 'new' && !!(detail ? detail.locked : order.locked);
  const openPlans = () => navigation.navigate('SubscriptionPlans', { orgId: detail?.org_id ?? order.org_id });
  // Only while the order is new (client, 2026-11-16; was until out for delivery) -- quantities are
  // fixed before accepting, never after -- and an online order only once its payment is confirmed
  // (the server enforces both; this just hides a button that would be refused).
  const canEdit =
    !!detail && !locked && status === 'new' &&
    (detail.payment_method !== 'online' || detail.parent_payment_status === 2);

  const startEdit = () => {
    editKey.current = `${order.id}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    setEditing(true);
  };

  // From the Edit Quantities sheet. On a new order its primary button also accepts: the cuts
  // are saved first, then the status moves to 2. If the accept fails after the save, the
  // refreshed detail already carries the cuts, so a retry from the sheet is a plain accept.
  // `added`: other sizes of ordered products the vendor puts in instead (2026-10-24).
  const submitEdit = async ({ changes, added, reason }) => {
    setBusy(true);
    try {
      let credited = 0;
      if (changes.length || added.length) {
        const res = await vendorPortalApi.modifyOrderItems(order.id, {
          items: changes, add: added, reason, idempotencyKey: editKey.current,
        });
        setDetail(res.data.order);
        credited = Number(res.data.order?.payment_summary?.wallet_credit_amount) || 0;
      }
      const coins = credited > 0 ? `. ${fmtMoney(credited)} credited to the customer as coins` : '';
      if (status === 'new') {
        await vendorPortalApi.updateOrderStatus(order.id, 2);
        setEditing(false);
        showToast(`${changes.length || added.length ? 'Order updated and accepted' : 'Order accepted'}${coins}`);
        navigation.goBack();
        return;
      }
      setEditing(false);
      setBusy(false);
      showToast(`Order updated${coins}`);
    } catch (e) {
      setBusy(false);
      showToast(e.message);
      if (e.status === 402) {
        setEditing(false);
        openPlans();
      }
    }
  };

  const accept = async () => {
    setBusy(true);
    try {
      await vendorPortalApi.updateOrderStatus(order.id, 2);
      showToast('Order accepted');
      navigation.goBack();
    } catch (e) {
      setBusy(false);
      showToast(e.message);
      // The plan ran out while this screen was open -- same as the locked button.
      if (e.status === 402) openPlans();
    }
  };

  const reject = async () => {
    if (
      await confirm({
        message: 'Reject this order? This cannot be undone.',
        confirmText: 'Reject',
        destructive: true,
      })
    ) {
      setBusy(true);
      try {
        await vendorPortalApi.updateOrderStatus(order.id, 6);
        showToast('Order rejected');
        navigation.goBack();
      } catch (e) {
        setBusy(false);
        showToast(e.message);
      }
    }
  };

  // These orders have no separate rider/delivery-partner flow (see file header) -- the vendor
  // does their own delivery end to end, so they're also the one who advances status 4 (Out for
  // Delivery) and 5 (Delivered), same PUT /my/vendor/orders/:id/status endpoint accept()/
  // reject() already use above.
  const markOutForDelivery = async () => {
    setBusy(true);
    try {
      await vendorPortalApi.updateOrderStatus(order.id, 4);
      showToast('Order marked out for delivery');
      navigation.goBack();
    } catch (e) {
      setBusy(false);
      showToast(e.message);
      // 409 partner_pending / partner_accepted: a partner picked it up in the meantime -- show them.
      loadDetail();
    }
  };

  // Takes the order back from the partner (no answer yet, or accepted but not picked up) so it can
  // be assigned again.
  const withdrawPartner = async () => {
    if (
      !(await confirm({
        message: `Take this order back from ${assignment.partner_name}? You can assign it to someone else after.`,
        confirmText: 'Withdraw',
        destructive: true,
      }))
    ) return;
    setBusy(true);
    try {
      await vendorPortalApi.unassignDeliveryPartner(order.id);
      showToast('Order withdrawn from the delivery partner');
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(false);
      loadDetail();
    }
  };

  const markDelivered = async () => {
    // A delivery partner holds it: they confirm delivery with the customer's OTP. The seller can
    // still close it (e.g. OTP trouble, partner unreachable) -- the partner is told (backend push).
    const partnerHolds = aKey === 'accepted';
    if (
      await confirm({
        message: partnerHolds
          ? `${assignment.partner_name} is delivering this order and will confirm it with the customer's OTP. ` +
            'Mark it delivered yourself only if the customer has received it. This cannot be undone.'
          : 'Mark this order as delivered? This cannot be undone.',
        confirmText: 'Mark Delivered',
        destructive: partnerHolds,
      })
    ) {
      setBusy(true);
      try {
        await vendorPortalApi.updateOrderStatus(order.id, 5);
        showToast('Order marked as delivered');
        navigation.goBack();
      } catch (e) {
        setBusy(false);
        showToast(e.message);
      }
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <VendorHeader navigation={navigation} title="Order Tracking" />

      <ScrollView
        style={styles.scrollFlex}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        <View style={styles.card}>
          <View style={styles.statusRow}>
            <View>
              <Text style={styles.orderId}>#{order.order_number}</Text>
              <Text style={styles.dateText}>{fmtVendorDate(order.placed_at)}</Text>
            </View>
            <View style={styles.statusRight}>
              <View style={[styles.statusPill, { backgroundColor: meta.pillBg }]}>
                <Text style={[styles.statusPillText, { color: meta.pillText }]}>{meta.label}</Text>
              </View>
              <Text style={styles.priceText}>₹{grandTotal.toFixed(2)}</Text>
            </View>
          </View>

          {detail?.try_buy_request_id || order.try_buy_request_id ? (
            <View style={styles.tryBox}>
              <Text style={styles.tryBoxTitle}>Try & Buy order</Text>
              {(detail?.try_buy || order.try_buy)?.slot_label ? (
                <Text style={styles.tryBoxText}>
                  Delivery slot: {dayLabel((detail?.try_buy || order.try_buy).slot_date)},{' '}
                  {(detail?.try_buy || order.try_buy).slot_label}
                </Text>
              ) : null}
              {splitMeetNote((detail?.try_buy || order.try_buy)?.note).link ? (
                <>
                  <Text style={styles.tryBoxText}>
                    Video conference: the customer joins a video call to see the items. No delivery and no charge.
                  </Text>
                  <TouchableOpacity
                    style={styles.meetBtn}
                    activeOpacity={0.85}
                    onPress={() =>
                      Linking.openURL(splitMeetNote((detail?.try_buy || order.try_buy)?.note).link).catch(() => {})
                    }
                  >
                    <Text style={styles.meetBtnText}>Join video call</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <Text style={styles.tryBoxText}>
                  The customer tries the items at home. Collect only the Try & Buy delivery charge
                  (₹{grandTotal.toFixed(2)}). Items are not billed.
                </Text>
              )}
            </View>
          ) : null}

          {/* Normal order: the delivery slot the customer booked at checkout (2026-11-24). */}
          {!(detail?.try_buy_request_id || order.try_buy_request_id) && (detail?.delivery_slot || order.delivery_slot)?.slot_label ? (
            <View style={styles.slotBox}>
              <Icon name="time-outline" size={16} color="#067647" />
              <Text style={styles.slotBoxText}>
                Delivery slot: {dayLabel((detail?.delivery_slot || order.delivery_slot).slot_date)},{' '}
                {(detail?.delivery_slot || order.delivery_slot).slot_label}
              </Text>
            </View>
          ) : null}

          <View style={styles.stepperRow}>
            {STEPS.map((step, i) => (
              <React.Fragment key={step.key}>
                <View style={styles.stepIconCol}>
                  <View
                    style={[
                      styles.stepDisc,
                      i <= stepIndex ? styles.stepDiscDone : styles.stepDiscPending,
                    ]}
                  >
                    <Icon name={step.icon} size={16} color={i <= stepIndex ? '#FFFFFF' : COLORS.textGray} />
                  </View>
                </View>
                {i < STEPS.length - 1 ? (
                  <View style={[styles.stepLine, i < stepIndex && styles.stepLineDone]} />
                ) : null}
              </React.Fragment>
            ))}
          </View>
        </View>

        {locked ? (
          <TouchableOpacity style={styles.lockedCard} activeOpacity={0.85} onPress={openPlans}>
            <Icon name="lock-closed" size={22} color="#DC2626" />
            <View style={styles.lockedTextBox}>
              <Text style={styles.lockedTitle}>You're missing this order!</Text>
              <Text style={styles.lockedBody}>
                Your free trial has ended. Subscribe to accept this order and keep receiving new ones.
              </Text>
            </View>
          </TouchableOpacity>
        ) : null}

        <View style={styles.card}>
          <View style={styles.sectionHeadRow}>
            <Text style={[styles.sectionTitle, styles.sectionTitleInline]}>Order Items {items.length || ''}</Text>
            {canEdit ? (
              <TouchableOpacity style={styles.editBtn} activeOpacity={0.8} onPress={startEdit} disabled={busy}>
                <Feather name="edit-2" size={13} color={COLORS.badgeGreen} />
                <Text style={styles.editBtnText}>Edit Quantities</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          {!detail ? (
            <Text style={styles.metaText}>Loading items…</Text>
          ) : (
            items.map((item, index) => {
              const amount = amountFor(effectiveQty(item), item.weight_label);
              return (
                <View key={item.id}>
                  <View style={styles.productRow}>
                    <View style={styles.productDetails}>
                      <Text style={styles.productTitle}>{item.product_name}</Text>
                      {item.weight_label ? <Text style={styles.metaText}>{item.weight_label}</Text> : null}
                      <View style={styles.priceRow}>
                        <Text style={styles.unitPrice}>₹{item.unit_price}</Text>
                        {item.mrp && Number(item.mrp) > Number(item.unit_price) ? (
                          <Text style={styles.mrpText}>₹{item.mrp}</Text>
                        ) : null}
                        {isRevised(item) ? <Text style={styles.qtyOld}>× {fmtQty(item.qty)}</Text> : null}
                        <Text style={styles.qtyText}>× {fmtQty(effectiveQty(item))}</Text>
                      </View>
                      {isRevised(item) ? (
                        <Text style={styles.revisedNote}>
                          Revised{amount ? ` to ${amount}` : ''} · {fmtMoney(item.original_line_total)} → {fmtMoney(item.line_total)}
                        </Text>
                      ) : null}
                      {isAdded(item) ? (
                        <Text style={styles.revisedNote}>Added by you as a substitute · {fmtMoney(item.line_total)}</Text>
                      ) : null}
                    </View>
                    <Image source={{ uri: resolveImage(item.image_url) }} style={styles.productImage} />
                  </View>
                  {index < items.length - 1 && <View style={styles.divider} />}
                </View>
              );
            })
          )}
        </View>

        {detail ? (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Shipping Details</Text>

            <View style={styles.infoRow}>
              <Feather name="user" size={16} color={COLORS.badgeGreen} style={styles.infoIcon} />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>NAME</Text>
                <Text style={styles.infoValue}>{detail.contact_name}</Text>
              </View>
            </View>

            <View style={styles.infoRow}>
              <Feather name="phone-call" size={16} color={COLORS.badgeGreen} style={styles.infoIcon} />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>PH NO</Text>
                <Text style={styles.infoValue}>+91{detail.contact_phone}</Text>
              </View>
            </View>

            <View style={[styles.infoRow, styles.infoRowLast]}>
              <Feather name="map-pin" size={16} color={COLORS.badgeGreen} style={styles.infoIcon} />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>ADDRESS</Text>
                <Text style={styles.infoValue}>{addressText}</Text>
              </View>
            </View>

            <View style={styles.shareRow}>
              <TouchableOpacity style={[styles.shareBtn, styles.whatsappBtn]} activeOpacity={0.85} onPress={shareOnWhatsApp}>
                <Icon name="logo-whatsapp" size={18} color="#FFFFFF" />
                <Text style={styles.shareBtnText}>Share on WhatsApp</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.shareBtn, styles.mapsBtn]} activeOpacity={0.85} onPress={openMaps}>
                <Icon name="navigate" size={18} color="#FFFFFF" />
                <Text style={styles.shareBtnText}>Open in Maps</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.paymentTitle}>Payment Details</Text>
          <View style={styles.divider} />
          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Total Items</Text>
            <Text style={styles.billValue}>{detail ? totalQty : order.item_count || 1}</Text>
          </View>
          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Items Total</Text>
            <Text style={styles.billValue}>₹{itemsTotal.toFixed(2)}</Text>
          </View>
          {/* The seller's own coupon (2026-11-19) on its own line; the rest is the platform's share. */}
          {Number(detail?.seller_discount_amount) > 0 ? (
            <View style={styles.billRow}>
              <Text style={styles.billLabel}>Your coupon ({detail.seller_coupon_code})</Text>
              <Text style={styles.billValue}>-₹{Number(detail.seller_discount_amount).toFixed(2)}</Text>
            </View>
          ) : null}
          {discount - (Number(detail?.seller_discount_amount) || 0) > 0.004 ? (
            <View style={styles.billRow}>
              <Text style={styles.billLabel}>Discount</Text>
              <Text style={styles.billValue}>-₹{(discount - (Number(detail?.seller_discount_amount) || 0)).toFixed(2)}</Text>
            </View>
          ) : null}
          {Number(detail?.delivery_charge) > 0 ? (
            <View style={styles.billRow}>
              <Text style={styles.billLabel}>Delivery</Text>
              <Text style={styles.billValue}>{fmtMoney(detail.delivery_charge)}</Text>
            </View>
          ) : null}
          <View style={styles.divider} />
          {modified ? (
            <View style={styles.billRow}>
              <Text style={styles.billLabel}>Original amount</Text>
              <Text style={[styles.billValue, styles.struck]}>{fmtMoney(detail.original_grand_total)}</Text>
            </View>
          ) : null}
          <View style={styles.billRow}>
            <Text style={styles.billLabelBold}>{modified ? 'Revised Grand' : 'Grand'}</Text>
            <Text style={styles.billValueBold}>₹{grandTotal.toFixed(2)}</Text>
          </View>
          {pay ? (
            <>
              <View style={styles.divider} />
              <View style={styles.billRow}>
                <Text style={styles.billLabel}>Payment</Text>
                <Text style={styles.billValue}>
                  {detail.payment_method === 'online'
                    ? detail.parent_payment_status === 2 ? 'Paid online' : 'Online (pending)'
                    : 'Cash on delivery'}
                </Text>
              </View>
              {pay.wallet_amount > 0 ? (
                <View style={styles.billRow}>
                  <Text style={styles.billLabel}>Paid with coins (the store pays you)</Text>
                  <Text style={styles.billValue}>{fmtMoney(pay.wallet_amount)}</Text>
                </View>
              ) : null}
              {pay.wallet_credit_amount > 0 ? (
                <View style={styles.billRow}>
                  <Text style={styles.billLabel}>Credited to customer as coins</Text>
                  <Text style={styles.billValue}>{fmtMoney(pay.wallet_credit_amount)}</Text>
                </View>
              ) : null}
              <View style={styles.billRow}>
                <Text style={styles.billLabelBold}>Collect on delivery</Text>
                <Text style={styles.billValueBold}>{fmtMoney(pay.payable_on_delivery)}</Text>
              </View>
            </>
          ) : null}
        </View>

        {/* Order OTP card disabled (client, 2026-09-24) -- see showOtp/otp comment above.
        {showOtp ? (
          <View style={styles.card}>
            <Text style={styles.paymentTitle}>Order OTP</Text>
            <View style={styles.divider} />
            <View style={styles.otpRow}>
              {otp.split('').map((digit, i) => (
                <Text key={i} style={styles.otpDigit}>{digit}</Text>
              ))}
            </View>
          </View>
        ) : null}
        */}

        {showPartnerCard ? (
          <View style={styles.card}>
            <Text style={styles.paymentTitle}>Delivery Partner</Text>
            <View style={styles.divider} />
            {partnerOpen ? (
              <>
              <View style={styles.riderRow}>
                <View style={styles.riderAvatar}>
                  <Icon name="bicycle" size={22} color="#FFFFFF" />
                </View>
                <View style={styles.riderInfo}>
                  <Text style={styles.riderName}>{assignment.partner_name}</Text>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() =>
                      Linking.openURL(`tel:${assignment.partner_mobile}`).catch(() => showToast('Could not start the call'))
                    }
                  >
                    <Text style={styles.partnerPhone}>+91 {assignment.partner_mobile}</Text>
                  </TouchableOpacity>
                  <Text style={styles.dateText}>
                    {aKey === 'pending'
                      ? `Assigned ${fmtVendorDate(assignment.assigned_at)}`
                      : `Accepted ${fmtVendorDate(assignment.responded_at)}`}
                  </Text>
                </View>
                <View style={styles.riderRight}>
                  <View
                    style={[
                      styles.statusPill,
                      { backgroundColor: aKey === 'pending' ? STATUS_META.accepted.pillBg : STATUS_META.delivered.pillBg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        { color: aKey === 'pending' ? STATUS_META.accepted.pillText : STATUS_META.delivered.pillText },
                      ]}
                    >
                      {aKey === 'pending' ? 'Waiting to accept' : 'Accepted'}
                    </Text>
                  </View>
                  {liveStatus === 'accepted' ? (
                    <TouchableOpacity onPress={withdrawPartner} disabled={busy}>
                      <Text style={styles.withdrawText}>Withdraw</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
              {/* Suspended after picking it up (earlier offers are released automatically): he
                  can't use the Delivery app any more, so the seller closes the order. */}
              {assignment.partner_account_key === 'suspended' && liveStatus !== 'delivered' ? (
                <Text style={[styles.partnerNote, styles.partnerWarn]}>
                  {assignment.partner_name}'s delivery account is suspended. Call them, and mark the order
                  delivered once the customer has it.
                </Text>
              ) : null}
              </>
            ) : (
              <>
                {aKey === 'rejected' ? (
                  <Text style={styles.partnerNote}>
                    {assignment.partner_name} rejected this order
                    {assignment.reject_reason ? `: "${assignment.reject_reason}"` : ''}. Assign another delivery partner.
                  </Text>
                ) : aKey === 'expired' ? (
                  <Text style={styles.partnerNote}>
                    {assignment.partner_name} didn't respond in time. Assign another delivery partner.
                  </Text>
                ) : (
                  <Text style={styles.partnerNote}>
                    Send this order to one of your delivery partners, or deliver it yourself.
                  </Text>
                )}
                <TouchableOpacity
                  style={[styles.actionBtn, styles.acceptBtn]}
                  activeOpacity={0.85}
                  disabled={busy}
                  onPress={() => setAssigning(true)}
                >
                  <Icon name="bicycle" size={18} color="#FFFFFF" />
                  <Text style={styles.actionText}>Assign Delivery Partner</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        ) : null}
      </ScrollView>

      {status === 'new' ? (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.rejectBtn]}
            activeOpacity={0.85}
            disabled={busy}
            onPress={reject}
          >
            <Icon name="close" size={18} color="#FFFFFF" />
            <Text style={styles.actionText}>Reject Order</Text>
          </TouchableOpacity>
          {locked ? (
            <TouchableOpacity
              style={[styles.actionBtn, styles.subscribeBtn]}
              activeOpacity={0.85}
              disabled={busy}
              onPress={openPlans}
            >
              <Icon name="lock-open" size={18} color="#FFFFFF" />
              <Text style={styles.actionText}>Subscribe to Accept</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.actionBtn, styles.acceptBtn]}
              activeOpacity={0.85}
              disabled={busy}
              onPress={accept}
            >
              <Icon name="checkmark" size={18} color="#FFFFFF" />
              <Text style={styles.actionText}>Accept Order</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : liveStatus === 'accepted' && !partnerOpen ? (
        // Hidden while a delivery partner holds an offer -- waiting to accept (2026-11-01: sending
        // it out then orphaned the offer) or accepted (2026-10-31, client: the partner marks it out
        // for delivery by confirming pickup in the Delivery app). Shown again once the offer is
        // withdrawn, rejected or expired. The backend refuses it too (409 partner_pending/_accepted).
        // liveStatus, not the route param: the list row may be stale.
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.outForDeliveryBtn]}
            activeOpacity={0.85}
            disabled={busy}
            onPress={markOutForDelivery}
          >
            <Icon name="bicycle" size={18} color="#FFFFFF" />
            <Text style={styles.actionText}>Mark Out for Delivery</Text>
          </TouchableOpacity>
        </View>
      ) : liveStatus === 'out_for_delivery' ? (
        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.acceptBtn]}
            activeOpacity={0.85}
            disabled={busy}
            onPress={markDelivered}
          >
            <Icon name="checkmark-done" size={18} color="#FFFFFF" />
            <Text style={styles.actionText}>Mark as Delivered</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <VendorEditQtyModal
        visible={editing}
        orderNumber={order.order_number}
        items={items}
        variantOptions={detail?.variant_options || {}}
        agreedTotal={Number(detail?.original_items_total ?? detail?.items_total) || 0}
        mode={status === 'new' ? 'accept' : 'save'}
        tryBuy={!!(detail?.try_buy_request_id || order.try_buy_request_id)}
        busy={busy}
        onClose={() => setEditing(false)}
        onSubmit={submitEdit}
      />

      <VendorAssignPartnerModal
        visible={assigning}
        orderId={order.id}
        onClose={() => setAssigning(false)}
        onAssigned={() => {
          setAssigning(false);
          loadDetail();
        }}
      />

      <VendorTabBar navigation={navigation} active="home" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },

  scrollFlex: { flex: 1 },
  scroll: { padding: 16 },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderColor,
    padding: 16,
    marginBottom: 16,
  },

  statusRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  orderId: { fontSize: 13, fontWeight: '700', color: COLORS.textDark },
  tryBox: { backgroundColor: '#F4F3FF', borderRadius: 10, padding: 10, marginTop: 10, gap: 3 },
  tryBoxTitle: { fontSize: 12.5, fontWeight: '800', color: '#5925DC' },
  tryBoxText: { fontSize: 12, color: '#3E1C96', lineHeight: 17 },
  meetBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    height: 40,
    borderRadius: 10,
    backgroundColor: VENDOR_GREEN,
    marginTop: 8,
  },
  meetBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  slotBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF3',
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
  },
  slotBoxText: { flex: 1, fontSize: 12.5, color: '#067647', fontWeight: '600', lineHeight: 17 },
  dateText: { fontSize: 11, color: COLORS.textGray, marginTop: 2 },
  statusRight: { alignItems: 'flex-end' },
  statusPill: {
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 6,
  },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  priceText: { fontSize: 14, fontWeight: '700', color: COLORS.badgeGreen },

  stepperRow: { flexDirection: 'row', alignItems: 'center', marginTop: 24 },
  stepIconCol: { alignItems: 'center' },
  stepDisc: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  stepDiscDone: { backgroundColor: COLORS.stepDone },
  stepDiscPending: { backgroundColor: '#F0F0F0' },
  stepLine: { flex: 1, height: 2, backgroundColor: COLORS.stepPending, marginHorizontal: 4 },
  stepLineDone: { backgroundColor: COLORS.stepDone },

  sectionTitle: { fontSize: 13, fontWeight: '700', color: COLORS.textDark, marginBottom: 14 },
  metaText: { fontSize: 12, color: COLORS.textGray, flexShrink: 1 },

  productRow: { flexDirection: 'row', justifyContent: 'space-between' },
  productDetails: { flex: 1, paddingRight: 12 },
  productTitle: { fontSize: 12, fontWeight: '600', color: COLORS.textDark, lineHeight: 18, marginBottom: 4 },
  priceRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  unitPrice: { fontSize: 12, fontWeight: '700', color: COLORS.badgeGreen, marginRight: 6 },
  mrpText: { fontSize: 10, color: COLORS.textGray, textDecorationLine: 'line-through', marginRight: 6 },
  qtyText: { fontSize: 12, fontWeight: '600', color: COLORS.textDark },
  qtyOld: { fontSize: 12, color: COLORS.textGray, textDecorationLine: 'line-through', marginRight: 6 },
  revisedNote: { fontSize: 11, color: '#DB8827', marginTop: 4 },
  sectionHeadRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  sectionTitleInline: { marginBottom: 0 },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.badgeGreen,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  editBtnText: { fontSize: 11, fontWeight: '700', color: COLORS.badgeGreen },
  struck: { textDecorationLine: 'line-through', color: COLORS.textGray },
  productImage: { width: 64, height: 64, borderRadius: 8, backgroundColor: '#EEEEEE' },

  infoRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 16 },
  infoRowLast: { marginBottom: 0 },
  infoIcon: { marginTop: 2, marginRight: 12 },
  infoTextContainer: { flex: 1 },
  infoLabel: { fontSize: 10, color: COLORS.textGray, marginBottom: 2 },
  infoValue: { fontSize: 12, color: COLORS.textDark, lineHeight: 18 },
  shareRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  shareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    paddingVertical: 10,
  },
  whatsappBtn: { backgroundColor: '#25D366' },
  mapsBtn: { backgroundColor: '#2F6FE4' },
  shareBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },

  paymentTitle: { fontSize: 14, fontWeight: '700', color: COLORS.badgeGreen, textAlign: 'center' },
  divider: { height: 1, backgroundColor: COLORS.borderColor, marginVertical: 12 },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  billLabel: { fontSize: 13, color: COLORS.textDark },
  billValue: { fontSize: 13, fontWeight: '600', color: COLORS.badgeGreen },
  billLabelBold: { fontSize: 14, fontWeight: '700', color: COLORS.textDark },
  billValueBold: { fontSize: 15, fontWeight: '700', color: COLORS.badgeGreen },

  otpRow: { flexDirection: 'row', justifyContent: 'center', gap: 20 },
  otpDigit: { fontSize: 28, fontWeight: '700', color: COLORS.badgeGreen },

  riderRow: { flexDirection: 'row', alignItems: 'center' },
  riderAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#B9B9B9',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  riderInfo: { flex: 1 },
  riderName: { fontSize: 14, fontWeight: '700', color: COLORS.textDark },
  riderRight: { alignItems: 'flex-end' },
  partnerPhone: { fontSize: 12, fontWeight: '600', color: '#2F6FE4', marginTop: 3, marginBottom: 3 },
  partnerNote: { fontSize: 12, color: COLORS.textGray, lineHeight: 18, marginBottom: 12, textAlign: 'center' },
  partnerWarn: { color: '#D32F2F', fontWeight: '600', marginTop: 12, marginBottom: 0 },
  withdrawText: { fontSize: 12, fontWeight: '700', color: '#DC2626', marginTop: 4 },

  actionsRow: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderColor,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    paddingVertical: 13,
  },
  rejectBtn: { backgroundColor: '#DC2626' },
  acceptBtn: { backgroundColor: COLORS.badgeGreen },
  subscribeBtn: { backgroundColor: '#EA580C' },

  lockedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FEECEC',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  lockedTextBox: { flex: 1 },
  lockedTitle: { fontSize: 14, fontWeight: '700', color: '#DC2626' },
  lockedBody: { fontSize: 12, color: '#555555', marginTop: 2, lineHeight: 17 },
  // Same blue as STATUS_META.out_for_delivery's pill (vendorMock.js) -- the button that puts
  // the order into that state reads as the same colour as the state itself.
  outForDeliveryBtn: { backgroundColor: '#2F6FE4' },
  actionText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
});
