import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, StatusBar } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import VendorHeader from './components/VendorHeader';
import VendorTabBar from './components/VendorTabBar';
import { VendorDetailsSkeleton } from './components/VendorSkeletons';
import { VENDOR_GREEN, fmtTimings } from './vendorMock';
import * as vendorPortalApi from '../../../../api/endpoints/vendorPortal';
import { showToast } from '../../toast';
import StoreCloseSheet from '../../components/StoreCloseSheet';
import useStoreSwitch from '../../useStoreSwitch';
import { sellerClosedLine } from '../../storeStatus';
import { deliveryAreaText } from '../../components/DeliveryCoverageField';

// "Vendor Details" (design ref: iPhone 16 - 86, 2026-09-19) — the design's header/tab
// label read "Shop Details"; renamed to "Vendor" throughout per instruction, since this
// whole module is the vendor's own dashboard, not a devotee-facing shop page.
const COLORS = {
  textDark: '#1A1A1A',
  textGray: '#8A8A8A',
  borderColor: '#EAEAEA',
  badgeGreen: VENDOR_GREEN,
  amber: '#DB8827',
  amberSoft: 'rgba(219, 136, 39, 0.12)',
  red: '#DC2626',
  redSoft: 'rgba(220, 38, 38, 0.12)',
  greenSoft: 'rgba(68, 161, 20, 0.12)',
};

// vendors_t.approval_status: 1 pending, 2 approved, 3 rejected (Super Admin decides — same
// scale as VendorApprovalStatus/the org-admin's VendorDetailScreen).
const APPROVAL_META = {
  1: { label: 'Pending Approval', bg: COLORS.amberSoft, color: COLORS.amber },
  2: { label: 'Approved', bg: COLORS.greenSoft, color: COLORS.badgeGreen },
  3: { label: 'Rejected', bg: COLORS.redSoft, color: COLORS.red },
};

function InfoRow({ icon, label, value }) {
  if (!value) return null;
  return (
    <View style={styles.infoRow}>
      <Icon name={icon} size={13} color={COLORS.textGray} style={styles.metaIcon} />
      <Text style={styles.infoLabel}>{label}:</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

export default function VendorDetailsScreen({ navigation }) {
  const [vendor, setVendor] = useState(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    vendorPortalApi
      .myVendor()
      .then((res) => setVendor(res.data.vendor))
      .catch((e) => {
        showToast(e.message);
        setFailed(true);
      });
  }, []);
  useFocusEffect(load);

  // Open/Closed pill (2026-09-21) — tappable, same PUT /vendors/:id/status the org-admin's
  // own VendorDetailScreen toggle already uses (vendorsCtrl.loadManagedVendor now also
  // passes for the vendor themself, not just an org admin).
  // Closing asks when the store opens again (2026-11-30, StoreCloseSheet).
  const store = useStoreSwitch(vendor, setVendor);

  // Skeleton while loading (2026-11-06) -- it used to be a blank white screen.
  if (!vendor) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <VendorHeader navigation={navigation} title="Seller Details" />
        {failed ? (
          <View style={styles.failed}>
            <Icon name="cloud-offline-outline" size={44} color={COLORS.textGray} />
            <Text style={styles.failedText}>Couldn't load your store details</Text>
            <TouchableOpacity onPress={load} activeOpacity={0.8} style={styles.retryBtn}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <VendorDetailsSkeleton />
        )}
        <VendorTabBar navigation={navigation} active="details" />
      </View>
    );
  }

  const approvalMeta = APPROVAL_META[vendor.approval_status];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <VendorHeader navigation={navigation} title="Seller Details" />

      <View style={styles.body}>
        <View style={styles.card}>
          <View style={styles.cardTop}>
            <View style={styles.logo}>
              <Icon name="storefront-outline" size={24} color={COLORS.badgeGreen} />
            </View>
            <View style={styles.cardInfo}>
              <Text style={styles.name}>{vendor.business_name}</Text>
              <Text style={styles.category}>{vendor.category}</Text>
            </View>
          </View>
          <View style={styles.metaRow}>
            <Icon name="location-outline" size={13} color={COLORS.textGray} style={styles.metaIcon} />
            <Text style={styles.metaText}>{vendor.address}</Text>
          </View>
          <View style={styles.metaRowBetween}>
            <View style={styles.metaRow}>
              <Icon name="time-outline" size={13} color={COLORS.textGray} style={styles.metaIcon} />
              <Text style={styles.metaText}>{fmtTimings(vendor.open_time, vendor.close_time)}</Text>
            </View>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={store.toggle}
              style={[styles.statusPill, store.isOpen ? styles.pillOpen : styles.pillClosed]}
            >
              <Text style={styles.statusPillText}>{store.isOpen ? 'Open' : 'Closed'}</Text>
            </TouchableOpacity>
          </View>
          {!store.isOpen ? (
            <TouchableOpacity style={styles.closedRow} activeOpacity={0.7} onPress={store.editReopen}>
              <Icon name="moon-outline" size={13} color={COLORS.red} style={styles.metaIcon} />
              <Text style={styles.closedText}>{sellerClosedLine(vendor.reopen_at)}</Text>
              <Text style={styles.closedChange}>Change</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Everything the vendor submitted on registration (2026-09-21, client) — the
            business-card style View above only ever showed the org-admin-add-vendor set. */}
        <View style={styles.card}>
          <View style={styles.regHeaderRow}>
            <Text style={styles.sectionTitle}>Registration Details</Text>
            {approvalMeta ? (
              <View style={[styles.statusPill, { backgroundColor: approvalMeta.bg }]}>
                <Text style={[styles.approvalPillText, { color: approvalMeta.color }]}>{approvalMeta.label}</Text>
              </View>
            ) : null}
          </View>
          {vendor.approval_status === 3 && vendor.rejection_reason ? (
            <Text style={styles.rejectionText}>Reason: {vendor.rejection_reason}</Text>
          ) : null}
          <InfoRow icon="person-outline" label="Owner" value={vendor.contact_name} />
          <InfoRow icon="call-outline" label="Mobile" value={vendor.mobile} />
          <InfoRow icon="mail-outline" label="Email" value={vendor.email} />
          <InfoRow icon="pricetags-outline" label="What They Sell" value={vendor.products_offered} />
          <InfoRow
            icon="bicycle-outline"
            label="Free Delivery"
            value={vendor.free_delivery == null ? null : vendor.free_delivery ? 'Yes' : 'No'}
          />
          <InfoRow
            icon="navigate-outline"
            label="Delivery Coverage"
            value={deliveryAreaText(vendor)}
          />
          <InfoRow
            icon="cash-outline"
            label="Delivery Charge"
            value={vendor.free_delivery === false && vendor.delivery_charge ? `₹${vendor.delivery_charge}` : null}
          />
        </View>

        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: COLORS.badgeGreen }]}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('VendorProfile')}
          >
            <Text style={styles.actionText}>PROFILE</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: COLORS.badgeGreen }]}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('VendorProducts')}
          >
            <Text style={styles.actionText}>PRODUCTS</Text>
          </TouchableOpacity>
        </View>
      </View>

      <VendorTabBar navigation={navigation} active="details" />
      <StoreCloseSheet {...store.sheetProps} color={COLORS.badgeGreen} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  body: { flex: 1, padding: 16 },
  failed: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 10 },
  failedText: { fontSize: 14, color: COLORS.textGray, textAlign: 'center' },
  retryBtn: { marginTop: 4, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8, backgroundColor: COLORS.badgeGreen },
  retryText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.borderColor,
    padding: 14,
    marginBottom: 16,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  logo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EAF7EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  cardInfo: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700', color: COLORS.textDark },
  category: { fontSize: 12, color: COLORS.textGray, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  metaRowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  metaIcon: { marginRight: 6 },
  metaText: { fontSize: 12, color: COLORS.textGray, flexShrink: 1 },
  statusPill: { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 5 },
  pillOpen: { backgroundColor: COLORS.badgeGreen },
  pillClosed: { backgroundColor: '#DC2626' },
  statusPillText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  closedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    backgroundColor: COLORS.redSoft,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  closedText: { flex: 1, fontSize: 12, fontWeight: '600', color: COLORS.red },
  closedChange: { fontSize: 12, fontWeight: '700', color: COLORS.badgeGreen, marginLeft: 8 },

  regHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: COLORS.textDark },
  approvalPillText: { fontSize: 11, fontWeight: '700' },
  rejectionText: { fontSize: 12, color: COLORS.red, marginBottom: 10 },
  infoRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6 },
  infoLabel: { fontSize: 12, color: COLORS.textGray, marginLeft: 2, marginRight: 4 },
  infoValue: { fontSize: 12, color: COLORS.textDark, fontWeight: '600', flexShrink: 1 },

  actionsRow: { flexDirection: 'row', gap: 10 },
  actionBtn: { flex: 1, borderRadius: 8, paddingVertical: 12, alignItems: 'center' },
  actionText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
});
