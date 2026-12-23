import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { ECOM } from '../../palette';
import { DiscoverNav } from '../../../discover/DiscoverUi';
import GlowTabBar from '../../../../components/ui/GlowTabBar';
import { t } from '../../../../i18n';
import { confirm } from '../../toast';
import { logout } from '../../../../store/slices/authSlice';

const COLORS = {
  primaryGreen: ECOM.primary,
  textDark: '#2B1A1F',
  textMuted: '#7D6F70',
  textLight: '#EADFD0',
  gold: '#BD96A1',
  goldDeep: '#8C5A69',
  border: '#F1E8DC',
  cardBorder: '#EADFD0',
  background: '#F4ECDF',
  iconBg: '#F3E6EA',
  chevron: '#BD96A1',
  danger: '#B3402F',
};

// Top-level (RootNavigator) route names, not the StoreUserTabNavigator tab names — navigate()
// bubbles up to the parent Stack when this screen is nested as the StoreProfile tab, but these
// are the only names that also resolve when it's pushed standalone (MartProfile route, reached
// straight from MartHome, which has no tab bar of its own).
const GENERAL_MENU = [
  // { id: '1', title: 'My Account', icon: 'account', type: 'mci', go: ['Profile'] },
  { id: '2', title: 'My Orders', icon: 'cube-outline', type: 'mci', go: ['EcommerceYourOrders'] },
  // My Wallet hidden (2026-12-15). Uncomment to restore.
  // { id: '6', title: 'My Wallet', icon: 'wallet-outline', type: 'mci', go: ['EcommerceWallet'] },
  // { id: '3', title: 'Saved Lists', icon: 'bookmark', type: 'mci' },
  { id: '4', title: 'Wishlist', icon: 'heart-outline', type: 'mci', go: ['EcommerceWishlist'] },
  { id: '5', title: 'Address', icon: 'map-marker', type: 'mci', go: ['EcommerceAddresses'] },
  { id: '7', title: 'My video calls', icon: 'video-outline', type: 'mci', go: ['EcommerceVideoCalls'] },
];

// Screens that can show one exhibition's data only (they read route.params.exhibitionId).
const EXHIBITION_AWARE = ['EcommerceYourOrders', 'EcommerceWishlist'];

const SUPPORT_MENU = [
  { id: '1', title: 'Help & Support', icon: 'face-agent', type: 'mci' },
  { id: '2', title: 'About Us', icon: 'information-outline', type: 'mci' },
  { id: '3', title: 'Terms & Conditions', icon: 'file-document-outline', type: 'mci' },
  { id: '4', title: 'Privacy Policy', icon: 'shield-check-outline', type: 'mci' },
  { id: '5', title: 'Language', icon: 'translate', type: 'mci' },
  { id: '6', title: 'Settings', icon: 'cog', type: 'mci' },
];

export default function ProfileScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const user = useSelector((st) => st.auth.user) || {};
  // Set when this profile was opened from an exhibition's home (Store Mode's Profile tab has none).
  const exhibitionId = route?.params?.exhibitionId || null;
  const mobile = user.mobile ? `+91 ${user.mobile}` : null;

  // Same confirm() + logout() action as the main app's ProfileScreen -- this store-tab
  // profile had no way to sign out at all before (client, 2026-09-23).
  const confirmLogout = async () => {
    if (await confirm({
      message: t("auth.logoutConfirm"),
      confirmText: t("auth.logout"),
      destructive: true,
    })) dispatch(logout());
  };

  const renderIcon = (iconName, type) => {
    return <MaterialCommunityIcons name={iconName} size={17} color={COLORS.primaryGreen} />;
  };

  const renderMenuItem = (item, index, array) => (
    <View key={item.id}>
      <TouchableOpacity
        style={styles.menuRow}
        activeOpacity={0.7}
        onPress={() => item.go && navigation.navigate(
          item.go[0],
          // From an exhibition, My Orders and Wishlist show only THAT exhibition's data (Wallet and Address
          // belong to the person, not to a store, so they stay as they are).
          exhibitionId && EXHIBITION_AWARE.includes(item.go[0]) ? { ...(item.go[1] || {}), exhibitionId } : item.go[1],
        )}
      >
        <View style={styles.iconCol}>{renderIcon(item.icon, item.type)}</View>
        <Text style={styles.menuTitle}>{item.title}</Text>
        <Icon name="chevron-forward" size={16} color={COLORS.chevron} />
      </TouchableOpacity>
      {index < array.length - 1 && <View style={styles.rowDivider} />}
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primaryGreen} translucent />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Curved Header */}
        <View style={[styles.headerContainer, { paddingTop: insets.top + 8 }]}>
          {/* Opened from the exhibition home (not as a Store Mode tab): needs its own way back. */}
          {route?.params?.showBack ? (
            <TouchableOpacity style={{ alignSelf: 'flex-start', padding: 6, marginBottom: 6 }} activeOpacity={0.7} onPress={() => navigation.goBack()}>
              <Icon name="chevron-back" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          ) : null}
          <View style={styles.profileRow}>
            <View style={styles.profileTextCol}>
              <Text style={styles.userName} numberOfLines={2}>{user.name || 'Guest'}</Text>
              {mobile ? (
                <View style={styles.contactRow}>
                  <Icon name="call-outline" size={13} color={COLORS.gold} />
                  <Text style={styles.contactInfo}>{mobile}</Text>
                </View>
              ) : null}
              {user.email ? (
                <View style={styles.contactRow}>
                  <Icon name="mail-outline" size={13} color={COLORS.gold} />
                  <Text style={styles.contactInfo} numberOfLines={1}>{user.email}</Text>
                </View>
              ) : null}
              <TouchableOpacity
                style={styles.editProfileBtn}
                activeOpacity={0.7}
                onPress={() => navigation.navigate('MartEditProfile')}
              >
                <Icon name="create-outline" size={14} color={COLORS.gold} />
                <Text style={styles.editProfileText}>Edit Profile</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.avatarBorder}>
              {user.profile_image ? (
                <Image source={{ uri: user.profile_image }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.avatarFallback]}>
                  <Text style={styles.avatarInitial}>
                    {(user.name || '?').charAt(0).toUpperCase()}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </View>

        {/* Content Section */}
        <View style={styles.bodyContent}>
          {/* General Section */}
          <Text style={styles.sectionHeader}>GENERAL</Text>
          <View style={styles.card}>
            {GENERAL_MENU.map((item, index) => renderMenuItem(item, index, GENERAL_MENU))}
          </View>

          {/* Help & Support Section — hidden until these screens exist
          <Text style={styles.sectionHeader}>Help & Support</Text>
          <View style={styles.card}>
            {SUPPORT_MENU.map((item, index) => renderMenuItem(item, index, SUPPORT_MENU))}
          </View>
          */}

          <TouchableOpacity style={styles.logoutRow} activeOpacity={0.7} onPress={confirmLogout}>
            <Icon name="log-out-outline" size={19} color={COLORS.danger} />
            <Text style={styles.logoutText}>{t("auth.logout")}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      {/* Opened as its own screen (the Profile tab of the visitor home / an exhibition), so it keeps
          that flow's bottom bar with Profile highlighted. As Store Mode's Profile tab it has none here. */}
      {route?.name === 'MartProfile' && !exhibitionId ? <DiscoverNav navigation={navigation} active="MartProfile" /> : null}
      {route?.name === 'MartProfile' && exhibitionId ? (
        <GlowTabBar
          activeKey="Profile"
          items={[
            ...(route?.params?.contests ? [{ key: 'Contests', label: 'Contests', icon: 'trophy', inactiveIcon: 'trophy-outline' }] : []),
            { key: 'Stalls', label: 'Stalls', icon: 'storefront', inactiveIcon: 'storefront-outline' },
            { key: 'Cart', label: 'Cart', icon: 'cart', inactiveIcon: 'cart-outline' },
            { key: 'Orders', label: 'Orders', icon: 'receipt', inactiveIcon: 'receipt-outline' },
            { key: 'Profile', label: 'Profile', icon: 'person', inactiveIcon: 'person-outline' },
          ]}
          onPress={(key) => {
            if (key === 'Contests') return navigation.navigate('UserFashionContests', { exhibitionId });
            if (key === 'Stalls') return navigation.navigate('ExhibitionHome', { exhibitionId });
            if (key === 'Cart') return navigation.navigate('EcommerceCheckout', { exhibitionId });
            if (key === 'Orders') return navigation.navigate('EcommerceYourOrders', { exhibitionId });
            return null;
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scrollContent: { paddingBottom: 40 },

  avatarFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#F3E6EA' },
  avatarInitial: { fontSize: 24, fontWeight: '700', color: ECOM.primary },

  // Header
  headerContainer: {
    backgroundColor: COLORS.primaryGreen,
    paddingHorizontal: 16,
    paddingBottom: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  backButton: { alignSelf: 'flex-start', marginBottom: 12 },
  profileRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 2 },
  profileTextCol: { flex: 1, paddingRight: 14 },
  userName: { fontSize: 19, fontWeight: '700', color: '#F4ECDF', letterSpacing: 0.2, marginBottom: 5 },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  contactInfo: { fontSize: 11.5, color: COLORS.textLight, flexShrink: 1 },
  editProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: COLORS.gold,
  },
  editProfileText: { fontSize: 11.5, color: COLORS.gold, fontWeight: '600', letterSpacing: 0.4 },
  avatarBorder: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: COLORS.gold,
    overflow: 'hidden',
    backgroundColor: '#EADFD0',
  },
  avatar: { width: '100%', height: '100%', resizeMode: 'cover' },

  // Body
  bodyContent: { paddingHorizontal: 16, paddingTop: 16 },
  sectionHeader: { fontSize: 11, fontWeight: '700', color: COLORS.goldDeep, letterSpacing: 1.4, marginBottom: 8, marginLeft: 4 },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
    borderRadius: 16,
    paddingHorizontal: 12,
    marginBottom: 14,
    shadowColor: '#2B1A1F',
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  menuRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9 },
  iconCol: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: COLORS.iconBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  menuTitle: { flex: 1, fontSize: 13.5, fontWeight: '500', color: COLORS.textDark },
  rowDivider: { height: 1, backgroundColor: COLORS.border, marginLeft: 42 },
  logoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E8C9C3',
    backgroundColor: '#FFFFFF',
    borderRadius: 99,
    marginBottom: 16,
  },
  logoutText: { fontSize: 13, fontWeight: '600', color: COLORS.danger, letterSpacing: 0.3 },
});
