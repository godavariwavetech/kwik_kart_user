import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { format } from 'date-fns';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import useStoreAccess from '../../../../hooks/useStoreAccess';
import { showToast } from '../../toast';
import * as vendorsApi from '../../../../api/endpoints/vendors';
import { deliveryAreaText } from '../../components/DeliveryCoverageField';

const COLORS = {
  primaryGreen: '#327C15',
  lightGreenBtn: '#EAF7EB',
  badgeGreenBg: '#EAF7EB',
  badgeGreenText: '#2D8037',
  badgePendingBg: '#FFF1E0',
  badgePendingText: '#B45F06',
  badgeBlockedBg: '#FBE7E7',
  badgeBlockedText: '#C23B3B',
  background: '#F8F9FA',
  cardBg: '#FFFFFF',
  textDark: '#1A1A1A',
  textLight: '#7A7A7A',
  border: '#ECEEF2',
  tabInactiveBg: '#F1F3F6',
  tabInactiveText: '#555555',
};

const TABS = ['Overview', 'Products', 'Orders', 'Documents', 'Activity'];

// Same approval/status precedence as the Vendors tab list (Super Admin's approval_status wins
// over the operational active/blocked toggle while pending/rejected).
function statusMeta(v) {
  if (v.approval_status === 1) return { label: 'Pending Approval', bg: COLORS.badgePendingBg, text: COLORS.badgePendingText };
  if (v.approval_status === 3) return { label: 'Rejected', bg: COLORS.badgeBlockedBg, text: COLORS.badgeBlockedText };
  return v.status === 1
    ? { label: 'Active', bg: COLORS.badgeGreenBg, text: COLORS.badgeGreenText }
    : { label: 'Inactive', bg: COLORS.badgeBlockedBg, text: COLORS.badgeBlockedText };
}

const InfoRow = ({ label, value }) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={styles.infoValue}>{value}</Text>
  </View>
);

// Reached from Vendors.jsx (Manage Vendors list) with `{ vendor, orgId }` route params. `vendor`
// is a snapshot for the first paint; refetched on every focus so an edit/approve made elsewhere
// (or the Approve button below) shows up immediately, same reasoning as admin/VendorDetailScreen.
export default function VendorDetailsScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const orgId = route.params?.orgId;
  // Store staff (2026-11-02): Edit / Approve follow the role's Sellers actions.
  const { can } = useStoreAccess(orgId);
  const vendorId = route.params?.vendor?.id;
  const insets = useSafeAreaInsets();
  const [vendor, setVendor] = useState(route.params?.vendor || null);
  const [activeTab, setActiveTab] = useState('Overview');
  const [approving, setApproving] = useState(false);

  const reload = useCallback(() => {
    if (!vendorId) return;
    vendorsApi.get(vendorId).then((r) => setVendor(r.data.vendor)).catch((e) => showToast(e.message));
  }, [vendorId]);
  useFocusEffect(reload);

  const approve = async () => {
    setApproving(true);
    try {
      await vendorsApi.approve(vendor.id);
      setVendor((cur) => ({ ...cur, approval_status: 2, rejection_reason: null }));
      showToast('Seller approved');
    } catch (e) {
      showToast(e.message);
    } finally {
      setApproving(false);
    }
  };

  const callVendor = () => {
    if (vendor?.mobile) Linking.openURL(`tel:${vendor.mobile}`);
  };

  const chatOnWhatsApp = () => {
    if (vendor?.mobile) Linking.openURL(`https://wa.me/91${vendor.mobile}`);
  };

  const comingSoon = () => showToast('Coming soon');

  if (!vendor) return null;
  const status = statusMeta(vendor);
  const isApproved = vendor.approval_status === 2;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Icon name="arrow-back" size={20} color={COLORS.textDark} />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Seller Details</Text>

        <View style={styles.headerRightActions}>
          {can('sellers', 'edit') ? (
            <TouchableOpacity
              style={styles.editBtn}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('VendorForm', { orgId, vendor })}
            >
              <Text style={styles.editText}>Edit</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Vendor Header Card */}
        <View style={styles.vendorCard}>
          <View style={styles.avatarCircle}>
            <MaterialCommunityIcons name="basket-outline" size={26} color="#00A86B" />
          </View>

          <View style={styles.vendorHeaderInfo}>
            <Text style={styles.vendorName}>{vendor.business_name}</Text>
            {!!vendor.category && <Text style={styles.vendorCategory}>{vendor.category}</Text>}
            {!!vendor.city && (
              <View style={styles.locationRow}>
                <Icon name="location-sharp" size={13} color={COLORS.textDark} style={styles.locationPin} />
                <Text style={styles.locationText}>{vendor.city}</Text>
              </View>
            )}
          </View>

          <View style={[styles.activeBadge, { backgroundColor: status.bg }]}>
            <View style={[styles.statusDot, { backgroundColor: status.text }]} />
            <Text style={[styles.activeBadgeText, { color: status.text }]}>{status.label}</Text>
          </View>
        </View>

        {/* Tab Navigation */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsContainer}
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab;
            return (
              <TouchableOpacity
                key={tab}
                style={[styles.tabButton, isActive && styles.tabButtonActive]}
                onPress={() => (tab === 'Overview' ? setActiveTab(tab) : comingSoon())}
                activeOpacity={0.8}
              >
                <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                  {tab}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Owner Information Card */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Owner Information</Text>
          <View style={styles.cardDivider} />
          <InfoRow label="Owner Name:" value={vendor.contact_name || '—'} />
          <InfoRow label="Mobile Number:" value={vendor.mobile} />
          <InfoRow label="Email:" value={vendor.email || '—'} />
        </View>

        {/* Business Information Card */}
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
            label="Delivery Coverage:"
            value={deliveryAreaText(vendor) || '—'}
          />
          <InfoRow
            label="Delivery Charge:"
            value={vendor.free_delivery === 1 ? 'Free' : vendor.delivery_charge != null ? `₹${vendor.delivery_charge}` : '—'}
          />
        </View>

        {/* Location Card */}
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Location</Text>
          <View style={styles.cardDivider} />
          <InfoRow label="Area / Locality:" value={vendor.address || '—'} />
          <InfoRow
            label="Full Address:"
            value={[vendor.address, vendor.city].filter(Boolean).join(', ') || '—'}
          />
        </View>

        {/* Registration Card */}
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

      {/* Sticky Bottom Actions */}
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {isApproved ? (
          <>
            <TouchableOpacity style={styles.callButton} activeOpacity={0.85} onPress={callVendor}>
              <Text style={styles.callButtonText}>Call Seller</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.whatsappButton} activeOpacity={0.85} onPress={chatOnWhatsApp}>
              <Text style={styles.whatsappButtonText}>Chat on WhatsApp</Text>
            </TouchableOpacity>
          </>
        ) : can('sellers', 'approve') ? (
          <TouchableOpacity
            style={[styles.approveButton, approving && styles.approveButtonDim]}
            activeOpacity={0.85}
            onPress={approve}
            disabled={approving}
          >
            {approving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.whatsappButtonText}>Approve Seller</Text>
            )}
          </TouchableOpacity>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E4E8',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textDark,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editBtn: {
    backgroundColor: COLORS.lightGreenBtn,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
  },
  editText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryGreen,
  },

  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 20,
  },

  // Vendor Card
  vendorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cardBg,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
  },
  avatarCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1.5,
    borderColor: '#00A86B',
    backgroundColor: '#E8F8F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  vendorHeaderInfo: {
    flex: 1,
  },
  vendorName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textDark,
    marginBottom: 2,
  },
  vendorCategory: {
    fontSize: 11,
    color: COLORS.textLight,
    marginBottom: 4,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  locationPin: {
    marginRight: 2,
  },
  locationText: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.textDark,
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  activeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },

  // Tabs
  tabsContainer: {
    gap: 8,
    marginBottom: 14,
  },
  tabButton: {
    backgroundColor: COLORS.tabInactiveBg,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  tabButtonActive: {
    backgroundColor: COLORS.primaryGreen,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.tabInactiveText,
  },
  tabTextActive: {
    color: '#FFFFFF',
  },

  // Section Cards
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
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primaryGreen,
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#F0F0F0',
    marginVertical: 10,
  },

  // Info Rows
  infoRow: {
    flexDirection: 'row',
    marginBottom: 10,
    alignItems: 'flex-start',
  },
  infoLabel: {
    width: 140,
    fontSize: 11,
    color: COLORS.textLight,
  },
  infoValue: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textDark,
    lineHeight: 16,
  },

  // Footer Actions
  footer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 10,
    backgroundColor: COLORS.background,
    gap: 12,
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  callButton: {
    flex: 1,
    backgroundColor: COLORS.lightGreenBtn,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primaryGreen,
  },
  whatsappButton: {
    flex: 1.2,
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  whatsappButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  approveButton: {
    flex: 1,
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  approveButtonDim: {
    opacity: 0.6,
  },
});
