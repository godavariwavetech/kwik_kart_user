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
import { t } from '../../../../i18n';
import { confirm } from '../../toast';
import { logout } from '../../../../store/slices/authSlice';

const COLORS = {
  primaryGreen: ECOM.primary,
  textDark: '#641E32',
  textLight: '#EAF1EA',
  border: '#F4EDE4',
  cardBorder: ECOM.primary,
  background: '#FFFFFF',
  chevron: ECOM.primary,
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
  const contact = [user.mobile ? `+91 ${user.mobile}` : null, user.email || null]
    .filter(Boolean)
    .join('  |  ');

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
    return <MaterialCommunityIcons name={iconName} size={22} color={COLORS.primaryGreen} />;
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
        <Icon name="chevron-forward" size={18} color={COLORS.chevron} />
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
              <Text style={styles.userName}>{user.name || 'Guest'}</Text>
              {contact ? <Text style={styles.contactInfo}>{contact}</Text> : null}
              <TouchableOpacity
                style={styles.editProfileBtn}
                activeOpacity={0.7}
                onPress={() => navigation.navigate('MartEditProfile')}
              >
                <Text style={styles.editProfileText}>Edit Profile</Text>
                <Icon name="chevron-forward" size={12} color="#FFFFFF" style={{ marginLeft: 2 }} />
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
          <Text style={styles.sectionHeader}>General</Text>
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
            <Icon name="log-out-outline" size={20} color={COLORS.danger} />
            <Text style={styles.logoutText}>{t("auth.logout")}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    paddingBottom: 32,
  },

  avatarFallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#EAF1EA' },
  avatarInitial: { fontSize: 28, fontWeight: '700', color: ECOM.primary },

  // Header Styles
  headerContainer: {
    backgroundColor: COLORS.primaryGreen,
    paddingHorizontal: 16,
    paddingBottom: 24,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  backButton: {
    alignSelf: 'flex-start',
    marginBottom: 12,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  profileTextCol: {
    flex: 1,
    paddingRight: 12,
  },
  userName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  contactInfo: {
    fontSize: 11,
    color: COLORS.textLight,
    marginBottom: 8,
  },
  editProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  editProfileText: {
    fontSize: 12,
    color: '#FFFFFF',
    fontWeight: '500',
  },
  avatarBorder: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
    backgroundColor: '#EADFD0',
  },
  avatar: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },

  // Body Content
  bodyContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  sectionHeader: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textDark,
    marginBottom: 10,
    marginTop: 6,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.2,
    borderColor: COLORS.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  iconCol: {
    width: 32,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  menuTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.textDark,
  },
  rowDivider: {
    height: 1,
    backgroundColor: COLORS.border,
  },
  logoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderWidth: 1.2,
    borderColor: COLORS.danger,
    borderRadius: 12,
    marginBottom: 16,
  },
  logoutText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.danger,
  },
});