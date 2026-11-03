import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  StatusBar,
  Dimensions,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useDispatch } from 'react-redux';
import { setActiveOrg, setActiveOrgJustCreated } from '../../../../store/slices/authSlice';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const { width } = Dimensions.get('window');

const COLORS = {
  primaryGreen: '#005D28',
  brightGreen: '#23C148',
  textDark: '#12301D',
  textSecondary: '#5A6E60',
  textMuted: '#687E71',
  cardGreenBg: '#F3FAF5',
  cardBorder: '#E5F3EB',
  actionCircleBg: '#D5F3DF',
  white: '#FFFFFF',
};

const USER_ACTIONS = [
  {
    id: '1',
    title: 'Shop\nProducts',
    icon: 'basket-outline',
    type: 'mci',
  },
  {
    id: '2',
    title: 'Get Exclusive\nOffers',
    icon: 'tag-outline',
    type: 'mci',
  },
  {
    id: '3',
    title: 'Home\nDelivery',
    icon: 'truck-fast-outline',
    type: 'mci',
  },
  {
    id: '4',
    title: 'Customer\nSupport',
    icon: 'headphones',
    type: 'feather',
  },
];

export default function SuccessfullyJoinedScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const org = route?.params?.org || {};
  // true when reached from CreateYourStore (the user owns this store) rather than a join.
  const created = !!route?.params?.created;
  // true when they joined with a store staff role's code (2026-11-02) -- lands on the store
  // dashboard, which shows only their role's modules.
  const staff = !!route?.params?.staff;
  const orgName = org.org_name || 'your Super Mart';

  // The org is made active HERE, not by the join/create screen before navigating: activeOrgId
  // is part of RootNavigator's NavigationContainer key, so setting it while this screen was
  // still being pushed remounted the navigator straight onto Ecommerce and this screen was
  // never seen. Now the remount (when activeOrgId goes null → set) IS the landing on Ecommerce
  // (or EcommerceAdmin, for `created` — see justCreatedStoreOrgId); replace() covers the case
  // where it was already set and no remount happens.
  const continueToMart = () => {
    // setActiveOrgJustCreated is what makes homeRoute land on EcommerceAdmin after the remount.
    if (org.id) dispatch(created || staff ? setActiveOrgJustCreated(org.id) : setActiveOrg(org.id));
    // `created` used to branch to the admin dashboard; that lives in Kwik Kart Partner now.
    if (staff) navigation?.replace('EcommerceAdmin', { orgId: org.id });
    else navigation?.replace('Ecommerce');
  };
  const orgLocation = [org.city, org.state].filter(Boolean).join(', ');
  const orgInitial = (org.org_name || '?').charAt(0).toUpperCase();

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      {/* Background (gradient — no local background asset shipped for this screen) */}
      <LinearGradient colors={['#EAF7EE', '#FFFFFF']} style={styles.backgroundImage}>
        <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Top Confetti & Success Checkmark */}
            <View style={styles.headerGraphicArea}>
              <View style={styles.checkCircle}>
                <Feather name="check" size={44} color={COLORS.white} />
              </View>
            </View>

            {/* Headline */}
            <View style={styles.headlineArea}>
              <Text style={styles.mainTitle}>{created ? 'Store Created!' : 'Successfully Joined!'}</Text>
              <Text style={styles.subTitle}>
                {created
                  ? 'Your Super Mart is ready'
                  : staff
                    ? `You are now ${route?.params?.roleName || 'staff'} at`
                    : 'You are now a part of'}
              </Text>
            </View>

            {/* Organization / Store Card */}
            <View style={styles.storeCard}>
              <View style={styles.storeLogoBox}>
                {org.logo || org.banner_image ? (
                  <Image
                    source={{ uri: org.logo || org.banner_image }}
                    style={styles.storeIllustrationImage}
                    resizeMode="cover"
                  />
                ) : (
                  <Text style={[styles.logoNameText, { fontSize: 22 }]}>{orgInitial}</Text>
                )}
              </View>

              <View style={styles.storeInfoTextCol}>
                <Text style={styles.storeHeading}>{orgName}</Text>
                {orgLocation ? (
                  <View style={styles.locationPinRow}>
                    <Icon name="location-sharp" size={13} color={COLORS.textSecondary} />
                    <Text style={styles.locationText}>{orgLocation}</Text>
                  </View>
                ) : null}
                <Text style={styles.storeMotto} numberOfLines={1}>
                  Fresh Products • Better Living • Together
                </Text>
              </View>
            </View>

            {/* 3D Store Illustration */}
            <View style={styles.storeIllustrationContainer}>
              <Image
                source={require('../../../../assets/supermart.png')}
                style={styles.storeIllustrationImage}
                resizeMode="contain"
              />
            </View>

            {/* Script Signature: Happy Shopping! */}
            <View style={styles.happyShoppingRow}>
              <Text style={styles.happyShoppingText}>Happy Shopping!</Text>
            </View>

            {/* "You can now" Actions Card */}
            <View style={styles.actionsCard}>
              <Text style={styles.actionsCardHeading}>You can now</Text>
              <View style={styles.actionsGrid}>
                {USER_ACTIONS.map((item) => (
                  <View key={item.id} style={styles.actionItem}>
                    <View style={styles.actionIconCircle}>
                      {item.type === 'mci' ? (
                        <MaterialCommunityIcons
                          name={item.icon}
                          size={22}
                          color={COLORS.primaryGreen}
                        />
                      ) : (
                        <Feather
                          name={item.icon}
                          size={20}
                          color={COLORS.primaryGreen}
                        />
                      )}
                    </View>
                    <Text style={styles.actionLabel}>{item.title}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* CTA Button */}
            <TouchableOpacity
              style={styles.continueButton}
              activeOpacity={0.88}
              onPress={continueToMart}
            >
              <Text style={styles.continueButtonText}>Continue to Super Mart</Text>
              <Feather name="arrow-right" size={20} color={COLORS.white} style={styles.btnArrow} />
            </TouchableOpacity>

            {/* Sub-note with Users Icon */}
            <View style={styles.bottomNoteRow}>
              <MaterialCommunityIcons
                name="account-group"
                size={20}
                color={COLORS.primaryGreen}
                style={styles.bottomNoteIcon}
              />
              <Text style={styles.bottomNoteText}>
                Explore fresh products, great offers and more from {orgName}.
              </Text>
            </View>
          </ScrollView>
        </SafeAreaView>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  backgroundImage: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 28,
    alignItems: 'center',
  },

  // Checkmark Badge
  headerGraphicArea: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: 12,
  },
  checkCircle: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: COLORS.brightGreen,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: COLORS.brightGreen,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },

  // Headlines
  headlineArea: {
    alignItems: 'center',
    marginBottom: 16,
  },
  mainTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.textDark,
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  subTitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    fontWeight: '500',
  },

  // Store Meta Card
  storeCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cardGreenBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 14,
  },
  storeLogoBox: {
    width: 66,
    height: 66,
    borderRadius: 8,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    borderWidth: 1,
    borderColor: '#E6EFEA',
    padding: 2,
  },
  logoNameText: {
    fontSize: 9,
    fontWeight: '900',
    color: COLORS.primaryGreen,
    marginTop: 1,
  },
  logoSubText: {
    fontSize: 5.5,
    fontWeight: '700',
    color: COLORS.primaryGreen,
    letterSpacing: 0.3,
  },
  storeInfoTextCol: {
    flex: 1,
  },
  storeHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textDark,
    marginBottom: 2,
  },
  locationPinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  locationText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: '500',
    marginLeft: 3,
  },
  storeMotto: {
    fontSize: 10,
    color: COLORS.textMuted,
  },

  // Store Illustration
  storeIllustrationContainer: {
    width: width - 40,
    height: (width - 40) * 0.58,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  storeIllustrationImage: {
    width: '100%',
    height: '100%',
  },

  // Happy Shopping Script
  happyShoppingRow: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  happyShoppingText: {
    fontSize: 26,
    fontStyle: 'italic',
    fontWeight: '600',
    color: '#288846',
    letterSpacing: 0.5,
  },

  // Action Items Card
  actionsCard: {
    width: '100%',
    backgroundColor: COLORS.cardGreenBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 14,
    marginBottom: 18,
  },
  actionsCardHeading: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textDark,
    marginBottom: 12,
  },
  actionsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  actionItem: {
    width: '23%',
    alignItems: 'center',
  },
  actionIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.actionCircleBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  actionLabel: {
    fontSize: 10,
    color: COLORS.textDark,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 13,
  },

  // Continue CTA Button
  continueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: 52,
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 10,
    elevation: 3,
    shadowColor: COLORS.primaryGreen,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    marginBottom: 14,
  },
  continueButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.white,
  },
  btnArrow: {
    marginLeft: 8,
  },

  // Bottom Explanatory Note
  bottomNoteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    width: '90%',
    paddingHorizontal: 4,
  },
  bottomNoteIcon: {
    marginRight: 8,
    marginTop: 2,
  },
  bottomNoteText: {
    flex: 1,
    fontSize: 11,
    color: COLORS.textMuted,
    lineHeight: 15,
  },
});