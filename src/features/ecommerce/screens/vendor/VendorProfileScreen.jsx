import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, StatusBar, Image } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { format } from 'date-fns';
import VendorHeader from './components/VendorHeader';
import VendorTabBar from './components/VendorTabBar';
import { VENDOR_GREEN } from './vendorMock';
import * as vendorPortalApi from '../../../../api/endpoints/vendorPortal';
import * as tryBuyApi from '../../../../api/endpoints/tryBuy';
import * as deliverySlotsApi from '../../../../api/endpoints/deliverySlots';
import { supportedDepartments } from '../../tryBuyConfig';
import { showToast } from '../../toast';
import { resolveImage } from '../../imageUrl';
import { SHOW_DELIVERY_CHARGE_EDIT } from '../../featureFlags';
import { deliveryAreaText } from '../../components/DeliveryCoverageField';
import { COVERAGE_INDIA, INDIA_DELIVERY_DAYS, coverageOf, indiaChargeOf, usesIndia } from '../../deliveryCoverage';

// Same section set as the admin's VendorDetails screen (Owner/Business/Location/Registration)
// plus an Edit button reusing the same VendorFormScreen the admin edits from — this used to be
// a UI-only password-gate mock with no real data or edit path at all (client, 2026-09-24: "in
// admin view we have vendor details page place those details in vendor profile details in
// vendor view", "edit for vendor... must needed").
const COLORS = {
  badgeGreen: VENDOR_GREEN,
  background: '#F8F9FA',
  cardBg: '#FFFFFF',
  textDark: '#1A1A1A',
  textLight: '#7A7A7A',
  border: '#ECEEF2',
  editBtnBg: '#EAF7EC',
};

const InfoRow = ({ label, value }) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={styles.infoValue}>{value}</Text>
  </View>
);

export default function VendorProfileScreen({ navigation, route }) {
  const [vendor, setVendor] = useState(null);
  // Scoped to the org VendorHome is showing: without it /my/vendor returns whichever of this
  // login's vendor rows comes first, so a seller in two marts edited (and saw the new store
  // image land on) a different store than the one on their dashboard (2026-10-12).
  const orgId = route?.params?.orgId;

  // Try & Buy (2026-11-12): this store's saved setting per department (GET /vendors/:id/try-buy-
  // settings, the same one Edit Store saves), refetched on focus so an edit shows on return.
  const [tryBuyDepts, setTryBuyDepts] = useState([]);
  // Delivery slots + requests waiting for an answer (2026-11-22), for the same card.
  const [slotInfo, setSlotInfo] = useState(null); // { active, total, pending }
  // Normal-order delivery slots (2026-11-24) -- a separate list from the Try & Buy slots above.
  const [orderSlotInfo, setOrderSlotInfo] = useState(null); // { active, total }

  useFocusEffect(
    useCallback(() => {
      let active = true;
      vendorPortalApi
        .myVendor(orgId)
        .then((res) => {
          if (!active) return;
          const v = res.data.vendor;
          setVendor(v);
          if (v?.id) {
            tryBuyApi
              .getStoreSettings(v.id)
              .then((r) => active && setTryBuyDepts(supportedDepartments(r.data.departments)))
              .catch(() => active && setTryBuyDepts([]));
            Promise.all([
              tryBuyApi.getSlots(v.id).then((r) => r.data.slots || []),
              tryBuyApi.vendorRequests(v.id, { status: 'requested' }).then((r) => (r.data.requests || []).length),
            ])
              .then(([slots, pending]) =>
                active && setSlotInfo({ active: slots.filter((s) => s.is_active).length, total: slots.length, pending }),
              )
              .catch(() => active && setSlotInfo(null));
            deliverySlotsApi
              .getSlots(v.id)
              .then((r) => {
                const slots = r.data.slots || [];
                if (active) setOrderSlotInfo({ active: slots.filter((s) => s.is_active).length, total: slots.length });
              })
              .catch(() => active && setOrderSlotInfo(null));
          }
        })
        .catch((e) => showToast(e.message));
      return () => {
        active = false;
      };
    }, [orgId]),
  );

  if (!vendor) return <View style={styles.container} />;
  // Across India only (no radius), or with both coverages on (2026-12-19).
  const acrossIndia = coverageOf(vendor) === COVERAGE_INDIA;
  const indiaOn = usesIndia(coverageOf(vendor));
  const bothOn = indiaOn && !acrossIndia;
  const radiusChargeText = vendor.free_delivery === 1 ? 'Free' : vendor.delivery_charge != null ? `₹${vendor.delivery_charge}` : '—';
  const savedIndiaCharge = indiaChargeOf(vendor);
  const indiaChargeText = savedIndiaCharge === '' ? '—' : Number(savedIndiaCharge) > 0 ? `₹${savedIndiaCharge}` : 'Free';

  const tryLabel = tryBuyDepts[0]?.try_buy_label || 'Try & Buy';
  const chargeText = (d) => (d.enabled ? (Number(d.delivery_charge) > 0 ? `₹${Number(d.delivery_charge)}` : 'Free') : 'Off');
  // One line when every department has the same setting (how Create / Edit Store save it).
  const tryBuySame = tryBuyDepts.every((d) => chargeText(d) === chargeText(tryBuyDepts[0]));

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <VendorHeader
        navigation={navigation}
        title="Profile"
        right={
          <TouchableOpacity
            style={styles.editBtn}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('VendorForm', { vendor })}
          >
            <Text style={styles.editText}>Edit</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <View style={styles.vendorCard}>
          <View style={styles.logo}>
            {vendor.image_url ? (
              <Image source={{ uri: resolveImage(vendor.image_url) }} style={styles.logoImg} />
            ) : (
              <Icon name="storefront-outline" size={30} color={COLORS.badgeGreen} />
            )}
          </View>
          <Text style={styles.name}>{vendor.business_name}</Text>
          {!!(vendor.store_type_name || vendor.category) && <Text style={styles.category}>{vendor.store_type_name || vendor.category}</Text>}
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Owner Information</Text>
          <View style={styles.cardDivider} />
          <InfoRow label="Owner Name:" value={vendor.contact_name || '—'} />
          <InfoRow label="Mobile Number:" value={vendor.mobile} />
          <InfoRow label="Email:" value={vendor.email || '—'} />
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Business Information</Text>
          <View style={styles.cardDivider} />
          <InfoRow label="Business / Shop Name:" value={vendor.business_name} />
          <InfoRow label="Business Category:" value={vendor.store_type_name || vendor.category || '—'} />
          <InfoRow label="What Do You Sell?:" value={vendor.products_offered || '—'} />
          <InfoRow
            label="Free Home Delivery:"
            value={vendor.free_delivery === 1 ? 'Yes' : vendor.free_delivery === 0 ? 'No' : '—'}
          />
          <InfoRow
            label="Delivery Coverage:"
            value={deliveryAreaText(vendor) || '—'}
          />
          {/* Across India (2026-12-16): charge from the customer's address, COD only, no slots. */}
          {/* The saved delivery charges (2026-12-19): each coverage the seller has on shows its own. */}
          {!acrossIndia ? (
            <InfoRow label={bothOn ? 'Within Radius Delivery Charge:' : 'Delivery Charge:'} value={radiusChargeText} />
          ) : null}
          {indiaOn ? (
            <>
              <InfoRow label={bothOn ? 'Across India Delivery Charge:' : 'Delivery Charge:'} value={indiaChargeText} />
              <InfoRow
                label={bothOn ? 'Across India Delivery:' : 'Estimated Delivery:'}
                value={`${INDIA_DELIVERY_DAYS} days from order`}
              />
              <InfoRow label={bothOn ? 'Across India Payment:' : 'Payment:'} value="Cash on Delivery" />
            </>
          ) : null}
          <InfoRow label="Timings:" value={vendor.open_time && vendor.close_time ? `${vendor.open_time} - ${vendor.close_time}` : '—'} />
          {/* Seller's Edit Delivery Charges (2026-11-30) -- VendorDeliveryChargeScreen. */}
          {SHOW_DELIVERY_CHARGE_EDIT ? (
          <View style={styles.tryActions}>
            <TouchableOpacity
              style={styles.tryActionBtn}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('VendorDeliveryCharge', { vendor })}
            >
              <Icon name="bicycle-outline" size={16} color={COLORS.badgeGreen} />
              <Text style={styles.tryActionText}>Edit Delivery Charges</Text>
            </TouchableOpacity>
          </View>
          ) : null}
        </View>

        {/* Delivery slots for normal orders (2026-11-24) -- what customers pick at checkout.
            Not for Across India sellers (2026-12-16): customers see an expected delivery date range. */}
        {!acrossIndia ? (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Delivery Slots</Text>
          <View style={styles.cardDivider} />
          <InfoRow
            label="Order Delivery Slots:"
            value={
              orderSlotInfo
                ? orderSlotInfo.total
                  ? `${orderSlotInfo.active} of ${orderSlotInfo.total} on`
                  : 'None yet -- customers order without choosing a time'
                : '—'
            }
          />
          <View style={styles.tryActions}>
            <TouchableOpacity
              style={styles.tryActionBtn}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('VendorDeliverySlots', { vendorId: vendor.id })}
            >
              <Icon name="time-outline" size={16} color={COLORS.badgeGreen} />
              <Text style={styles.tryActionText}>Manage Delivery Slots</Text>
            </TouchableOpacity>
          </View>
        </View>
        ) : null}

        {tryBuyDepts.length ? (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeadRow}>
              <Text style={styles.sectionTitle}>{tryLabel}</Text>
              <TouchableOpacity
                style={styles.editBtn}
                activeOpacity={0.8}
                onPress={() => navigation.navigate('VendorForm', { vendor })}
                accessibilityLabel={`Edit ${tryLabel} delivery charge`}
              >
                <Text style={styles.editText}>Edit</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.cardDivider} />
            {tryBuySame ? (
              <>
                <InfoRow label="Status:" value={tryBuyDepts[0].enabled ? 'Enabled' : 'Disabled'} />
                {tryBuyDepts[0].enabled ? (
                  <InfoRow label={`${tryLabel} Delivery Charge:`} value={chargeText(tryBuyDepts[0])} />
                ) : null}
              </>
            ) : (
              tryBuyDepts.map((d) => (
                <InfoRow key={d.id} label={`${d.name}:`} value={d.enabled ? `${chargeText(d)} delivery` : 'Disabled'} />
              ))
            )}
            {slotInfo ? (
              <InfoRow
                label="Delivery Slots:"
                value={
                  slotInfo.total
                    ? `${slotInfo.active} of ${slotInfo.total} on`
                    : `None yet -- customers can't see ${tryLabel} until you add one`
                }
              />
            ) : null}
            <View style={styles.tryActions}>
              <TouchableOpacity
                style={styles.tryActionBtn}
                activeOpacity={0.8}
                onPress={() => navigation.navigate('VendorTryBuySlots', { vendorId: vendor.id, label: tryLabel })}
              >
                <Icon name="time-outline" size={16} color={COLORS.badgeGreen} />
                <Text style={styles.tryActionText}>Manage Delivery Slots</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.tryActionBtn}
                activeOpacity={0.8}
                onPress={() => navigation.navigate('VendorTryBuyRequests', { vendorId: vendor.id, label: tryLabel })}
              >
                <Icon name="receipt-outline" size={16} color={COLORS.badgeGreen} />
                <Text style={styles.tryActionText}>
                  Bookings{slotInfo?.pending ? ` (${slotInfo.pending} new)` : ''}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Location</Text>
          <View style={styles.cardDivider} />
          <InfoRow label="Area / Locality:" value={vendor.address || '—'} />
          <InfoRow
            label="Full Address:"
            value={[vendor.address, vendor.city].filter(Boolean).join(', ') || '—'}
          />
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Registration</Text>
          <View style={styles.cardDivider} />
          <InfoRow
            label="Registered On:"
            value={vendor.i_ts ? format(new Date(vendor.i_ts), 'dd MMM yyyy, h:mm a') : '—'}
          />
          <InfoRow label="Seller ID:" value={`SEL-${String(vendor.id).padStart(5, '0')}`} />
        </View>
      </ScrollView>

      <VendorTabBar navigation={navigation} active="details" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scrollContent: { padding: 16, paddingBottom: 32 },

  editBtn: {
    backgroundColor: COLORS.editBtnBg,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
  },
  editText: { fontSize: 12, fontWeight: '700', color: COLORS.badgeGreen },

  vendorCard: {
    alignItems: 'center',
    backgroundColor: COLORS.cardBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 18,
    marginBottom: 14,
  },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EAF7EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    overflow: 'hidden',
  },
  logoImg: { width: '100%', height: '100%' },
  name: { fontSize: 16, fontWeight: '700', color: COLORS.textDark, marginBottom: 2 },
  category: { fontSize: 12, color: COLORS.textLight },

  sectionCard: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 14,
    marginBottom: 14,
  },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: COLORS.badgeGreen },
  sectionHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tryActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  tryActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.editBtnBg,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  tryActionText: { fontSize: 12, fontWeight: '700', color: COLORS.badgeGreen, flexShrink: 1 },
  cardDivider: { height: 1, backgroundColor: '#F0F0F0', marginVertical: 10 },

  infoRow: { flexDirection: 'row', marginBottom: 10, alignItems: 'flex-start' },
  infoLabel: { width: 140, fontSize: 12, color: COLORS.textLight },
  infoValue: { flex: 1, fontSize: 12, fontWeight: '600', color: COLORS.textDark, lineHeight: 17 },
});
