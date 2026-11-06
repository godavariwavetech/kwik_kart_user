import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  StatusBar,
  Dimensions,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import * as vendorsApi from '../../../../api/endpoints/vendors';
import * as vendorPortalApi from '../../../../api/endpoints/vendorPortal';
import { showToast } from '../../toast';

// Local asset reference as provided
import storeVendorImage from '../../../../assets/store/storevendor.png';

const { width } = Dimensions.get('window');

const COLORS = {
  primaryGreen: '#44A114',
  circleBg: '#F0F9EC',
  background: '#FFFFFF',
  textDark: '#1A1A1A',
  textLight: '#666666',
  cardBorder: '#8AD265',
};

const BENEFITS = [
  {
    id: '1',
    title: 'Reach customers',
    description: 'Get discovered by thousands of customers near you',
    icon: 'account-group',
    iconType: 'mci',
  },
  {
    id: '2',
    title: 'Manage inventory',
    description: 'Easily add and manage your products',
    icon: 'archive',
    iconType: 'mci',
  },
  {
    id: '3',
    title: 'Receive orders',
    description: 'Get notified and manage orders in real-time',
    icon: 'package-variant-closed',
    iconType: 'mci',
  },
  {
    id: '4',
    title: 'Track payments',
    description: 'View earnings and settlement details',
    icon: 'wallet',
    iconType: 'mci',
  },
];

export default function BecomeASellerScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  // Passed by vendorFlow.js's openVendorDashboard when it was opened while browsing/managing
  // one specific org (StoreUserTabNavigator's "+", admin Home's shop card) -- scopes the check
  // below to that org, so an org_admin of org A who is ALSO a vendor of org B sees THIS org's
  // registration state, not org B's (2026-09-30). Omitted when reached cross-org (EventHubScreen's
  // account-menu row) -- falls back to the old whichever-org-first behaviour.
  const orgId = route?.params?.orgId;
  // The user's latest registration (vendors_t.approval_status: 1 pending, 2 approved, 3 rejected).
  // undefined while loading, null when they have never registered.
  const [latest, setLatest] = useState(undefined);

  useFocusEffect(
    useCallback(() => {
      // Checked first, by vendors_t.user_id (see vendorFlow.js's openVendorDashboard for the
      // full reasoning) -- a vendor an org admin registered on this person's behalf has
      // created_by = the admin, not this login, so the created_by-based /my/vendors list
      // below would otherwise miss them even though they're the actual registered vendor.
      vendorPortalApi
        .myVendor(orgId)
        .then((res) => setLatest(res.data.vendor))
        .catch(() =>
          vendorsApi
            .mine()
            .then((res) => setLatest((orgId ? res.data.vendors.find((v) => v.org_id === orgId) : res.data.vendors[0]) || null))
            .catch(() => setLatest(null)),
        );
    }, [orgId]),
  );

  const approved = latest?.approval_status === 2;
  const onCta = () => {
    if (approved) {
      // First time only: remember it server-side so "+"/Vendor Dashboard skip this page from
      // now on. VendorHomeScreen (not VendorOrders, which is now just a sub-screen reached
      // from there) is the real dashboard -- see VendorHomeScreen.jsx's own header comment.
      if (!latest.welcomed_at) vendorsApi.markWelcomed(latest.id).catch(() => {});
      // latest.org_id, not the (possibly undefined) orgId param -- always the vendor record
      // just resolved, so VendorHomeScreen doesn't re-resolve an arbitrary one (2026-09-30).
      showToast('You are an approved seller — open the Kwik Kart Partner app to manage your store');
    }
    else if (latest && latest.approval_status !== 3) navigation.navigate('VendorApprovalStatus', { vendorId: latest.id, orgId: latest.org_id });
    // Opened for a store (the store tab's "+"): the same form as the admin's Create Seller, for
    // that store, pending its approval (2026-11-06). Reached without a store (cross-org entry
    // points): the seller-code form, which works out the store from the code.
    else if (orgId) navigation.navigate('SellerSelfRegister', { orgId });
    else navigation.navigate('VendorRegistrationForm');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation?.goBack()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Icon name="arrow-back" size={20} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Become a Seller</Text>
        <TouchableOpacity hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Icon name="ellipsis-vertical" size={20} color={COLORS.textDark} />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Title & Headline */}
        <View style={styles.headlineContainer}>
          <View style={styles.titleRow}>
            <Text style={styles.titleDark}>Become a </Text>
            <Text style={styles.titleGreen}>Seller</Text>
            <Text style={styles.lightning}>⚡</Text>
          </View>
          <Text style={styles.subtitle}>Start selling your products online</Text>
        </View>

        {/* Store Illustration */}
        <View style={styles.imageContainer}>
          <Image
            source={storeVendorImage}
            style={styles.bannerImage}
            resizeMode="contain"
          />
        </View>

        {/* Benefits Card */}
        <View style={styles.benefitsCard}>
          {BENEFITS.map((item, index) => (
            <View
              key={item.id}
              style={[
                styles.benefitRow,
                index === BENEFITS.length - 1 && styles.benefitRowLast,
              ]}
            >
              <View style={styles.iconCircle}>
                <MaterialCommunityIcons
                  name={item.icon}
                  size={24}
                  color={COLORS.primaryGreen}
                />
              </View>
              <View style={styles.benefitTextCol}>
                <Text style={styles.benefitTitle}>{item.title}</Text>
                <Text style={styles.benefitDesc}>{item.description}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      {/* Bottom Sticky Button */}
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <TouchableOpacity
          style={styles.ctaButton}
          activeOpacity={0.85}
          onPress={onCta}
          disabled={latest === undefined}
        >
          {latest === undefined ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.ctaButtonText}>{approved ? 'Start Selling →' : 'Register →'}</Text>
          )}
        </TouchableOpacity>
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
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#EAEAEA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textDark,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },

  // Headline
  headlineContainer: {
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleDark: {
    fontSize: 26,
    fontWeight: '800',
    color: '#222222',
  },
  titleGreen: {
    fontSize: 26,
    fontWeight: '800',
    fontStyle: 'italic',
    color: COLORS.primaryGreen,
  },
  lightning: {
    fontSize: 24,
    marginLeft: 4,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textLight,
    marginTop: 6,
    fontWeight: '500',
  },

  // Banner
  imageContainer: {
    width: '100%',
    height: width * 0.65,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: -16,
    zIndex: 1,
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },

  // Benefits Card
  benefitsCard: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 18,
    paddingTop: 22,
    paddingBottom: 16,
    paddingHorizontal: 16,
    zIndex: 2,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  benefitRowLast: {
    marginBottom: 0,
  },
  iconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.circleBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  benefitTextCol: {
    flex: 1,
  },
  benefitTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textDark,
    marginBottom: 3,
  },
  benefitDesc: {
    fontSize: 11,
    color: COLORS.textLight,
    lineHeight: 16,
  },

  // Footer CTA
  footer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    backgroundColor: COLORS.background,
  },
  ctaButton: {
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.primaryGreen,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  ctaButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});