import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, StatusBar, Image } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { format } from 'date-fns';
import VendorHeader from './components/VendorHeader';
import VendorTabBar from './components/VendorTabBar';
import { VENDOR_GREEN } from './vendorMock';
import * as vendorPortalApi from '../../../../api/endpoints/vendorPortal';
import { showToast } from '../../toast';
import { resolveImage } from '../../imageUrl';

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

  useFocusEffect(
    useCallback(() => {
      vendorPortalApi
        .myVendor(orgId)
        .then((res) => setVendor(res.data.vendor))
        .catch((e) => showToast(e.message));
    }, [orgId]),
  );

  if (!vendor) return <View style={styles.container} />;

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
          {!!vendor.category && <Text style={styles.category}>{vendor.category}</Text>}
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
          <InfoRow label="Business Category:" value={vendor.category || '—'} />
          <InfoRow label="What Do You Sell?:" value={vendor.products_offered || '—'} />
          <InfoRow
            label="Free Home Delivery:"
            value={vendor.free_delivery === 1 ? 'Yes' : vendor.free_delivery === 0 ? 'No' : '—'}
          />
          <InfoRow
            label="Delivery Radius:"
            value={vendor.delivery_radius_km != null ? `${vendor.delivery_radius_km} km` : '—'}
          />
          <InfoRow
            label="Delivery Charge:"
            value={vendor.free_delivery === 1 ? 'Free' : vendor.delivery_charge != null ? `₹${vendor.delivery_charge}` : '—'}
          />
          <InfoRow label="Timings:" value={vendor.open_time && vendor.close_time ? `${vendor.open_time} - ${vendor.close_time}` : '—'} />
        </View>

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
  cardDivider: { height: 1, backgroundColor: '#F0F0F0', marginVertical: 10 },

  infoRow: { flexDirection: 'row', marginBottom: 10, alignItems: 'flex-start' },
  infoLabel: { width: 140, fontSize: 12, color: COLORS.textLight },
  infoValue: { flex: 1, fontSize: 12, fontWeight: '600', color: COLORS.textDark, lineHeight: 17 },
});
