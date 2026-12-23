import React, { useCallback } from 'react';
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
import { useFocusEffect } from '@react-navigation/native';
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
  // Dark status-bar icons on this pale header (the previous screen may have left them white).
  useFocusEffect(useCallback(() => {
    StatusBar.setBarStyle('dark-content');
  }, []));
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
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Header: a centred profile card on the page colour -- avatar in a soft ring, name, contact chips. */}
        <View style={[styles.headerContainer, { paddingTop: insets.top + 10 }]}>
          {/* Opened from the exhibition home (not as a Store Mode tab): needs its own way back. */}
          {route?.params?.showBack ? (
            <TouchableOpacity style={styles.backBtn} activeOpacity={0.8} onPress={() => navigation.goBack()}>
              <Icon name="arrow-back" size={20} color={COLORS.primaryGreen} />
            </TouchableOpacity>
          ) : <View style={styles.backSpacer} />}

          <View style={styles.avatarRing}>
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
            <TouchableOpacity style={styles.avatarEdit} activeOpacity={0.85} onPress={() => navigation.navigate('MartEditProfile')} accessibilityLabel="Edit profile">
              <Icon name="pencil" size={13} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <Text style={styles.userName} numberOfLines={2}>{user.name || 'Guest'}</Text>
          <View style={styles.chipRow}>
            {mobile ? (
              <View style={styles.chip}>
                <Icon name="call" size={12} color={COLORS.gold} />
                <Text style={styles.chipText}>{mobile}</Text>
              </View>
            ) : null}
            {user.email ? (
              <View style={[styles.chip, styles.chipShrink]}>
                <Icon name="mail" size={12} color={COLORS.gold} />
                <Text style={styles.chipText} numberOfLines={1}>{user.email}</Text>
              </View>
            ) : null}
          </View>
          <TouchableOpacity
            style={styles.editProfileBtn}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('MartEditProfile')}
          >
            <Icon name="create-outline" size={15} color="#F4ECDF" />
            <Text style={styles.editProfileText}>Edit Profile</Text>
          </TouchableOpacity>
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
  headerContainer: { alignItems: 'center', paddingHorizontal: 16, paddingBottom: 22, backgroundColor: '#F1E3E7', borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  backBtn: {
    alignSelf: 'flex-start', width: 38, height: 38, borderRadius: 19, backgroundColor: '#FFFFFF',
    alignItems: 'center', justifyContent: 'center', shadowColor: '#2B1A1F', shadowOpacity: 0.1, shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },
  backSpacer: { height: 4 },
  avatarRing: {
    width: 104, height: 104, borderRadius: 52, marginTop: 6, padding: 4, backgroundColor: '#FFFFFF',
    borderWidth: 2, borderColor: COLORS.gold, shadowColor: '#641E32', shadowOpacity: 0.18, shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 }, elevation: 5,
  },
  avatarBorder: { flex: 1, borderRadius: 48, overflow: 'hidden', backgroundColor: '#EADFD0' },
  avatar: { width: '100%', height: '100%', resizeMode: 'cover' },
  avatarEdit: {
    position: 'absolute', right: -2, bottom: 2, width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.primaryGreen,
    borderWidth: 3, borderColor: '#F4ECDF', alignItems: 'center', justifyContent: 'center',
  },
  userName: { fontSize: 21, fontWeight: '700', color: '#2B1A1F', letterSpacing: 0.2, marginTop: 12, textAlign: 'center' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 10 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FFFFFF', borderRadius: 999,
    paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: '#EADFD0',
  },
  chipShrink: { flexShrink: 1 },
  chipText: { fontSize: 12, color: '#2B1A1F', flexShrink: 1 },
  editProfileBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14, paddingHorizontal: 22, paddingVertical: 9,
    borderRadius: 999, backgroundColor: COLORS.primaryGreen,
  },
  editProfileText: { fontSize: 13, color: '#F4ECDF', fontWeight: '600', letterSpacing: 0.4 },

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
