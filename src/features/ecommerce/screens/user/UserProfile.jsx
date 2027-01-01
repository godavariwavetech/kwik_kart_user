import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  StatusBar,
  Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useDispatch, useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { ECOM } from '../../palette';
import { DiscoverNav } from '../../../discover/DiscoverUi';
import ExhibitionTabBar from '../../components/ExhibitionTabBar';
import { t } from '../../../../i18n';
import { confirm, showToast } from '../../toast';
import { fetchMe, logout, updateProfile } from '../../../../store/slices/authSlice';
import { unregisterPush } from '../../../../lib/push';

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
  { id: '8', title: 'My Score Board', icon: 'trophy-outline', type: 'mci', go: ['D2IScoreboards'] },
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
  // Light status-bar icons on this burgundy header (the previous screen may have left them white).
  useFocusEffect(useCallback(() => {
    StatusBar.setBarStyle('light-content');
    // The email switch may have been changed on another phone.
    dispatch(fetchMe());
  }, [dispatch]));
  // What was just tapped, shown while it saves; otherwise the saved setting (on unless turned off).
  const [emailPending, setEmailPending] = useState(null);
  const emailOn = emailPending ?? user.email_notifications !== false;
  const setEmails = (on) => {
    setEmailPending(on);
    dispatch(updateProfile({ email_notifications: on }))
      .unwrap()
      .catch((message) => showToast(message))
      .finally(() => setEmailPending(null));
  };
  const mobile = user.mobile ? `+91 ${user.mobile}` : null;

  // Same confirm() + logout() action as the main app's ProfileScreen -- this store-tab
  // profile had no way to sign out at all before (client, 2026-09-23).
  const confirmLogout = async () => {
    if (await confirm({
      message: t("auth.logoutConfirm"),
      confirmText: t("auth.logout"),
      destructive: true,
    })) {
      await unregisterPush();
      dispatch(logout());
    }
  };

  const renderIcon = (iconName, type) => {
    return <MaterialCommunityIcons name={iconName} size={20} color={COLORS.primaryGreen} />;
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
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* Header (after the reference): solid burgundy band, avatar left with its name and contacts, and
            a white card straddling the band's bottom edge. */}
        <View style={[styles.headerContainer, { paddingTop: insets.top + 12 }]}>
          <View style={styles.watermark} pointerEvents="none" />
          <View style={styles.topRow}>
            {/* Opened from the exhibition home (not as a Store Mode tab): needs its own way back. */}
            {route?.params?.showBack ? (
              <TouchableOpacity style={styles.backBtn} activeOpacity={0.8} onPress={() => navigation.goBack()}>
                <Icon name="arrow-back" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            ) : <View />}
            <TouchableOpacity
              style={styles.helpBtn}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('HelpSupport')}
              accessibilityRole="button"
            >
              <MaterialCommunityIcons name="face-agent" size={18} color="#FFFFFF" />
              <Text style={styles.helpText}>Help & Support</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.profileRow}>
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
            </View>
            <View style={styles.profileTextCol}>
              <Text style={styles.userName} numberOfLines={2}>{user.name || 'Guest'}</Text>
              {user.email ? <Text style={styles.contactInfo} numberOfLines={1}>{user.email}</Text> : null}
              {mobile ? <Text style={styles.contactInfo}>{mobile}</Text> : null}
            </View>
          </View>
        </View>

        <TouchableOpacity style={styles.editCard} activeOpacity={0.85} onPress={() => navigation.navigate('MartEditProfile')}>
          <View style={styles.editIcon}><Icon name="create-outline" size={20} color={COLORS.primaryGreen} /></View>
          <View style={styles.flex1}>
            <Text style={styles.editTitle}>Edit Profile</Text>
            <Text style={styles.editSub}>Update your name, email and photo</Text>
          </View>
          <Icon name="chevron-forward" size={18} color={COLORS.chevron} />
        </TouchableOpacity>

        {/* Content Section */}
        <View style={styles.bodyContent}>
          {/* General Section */}
          <View style={styles.card}>
            {GENERAL_MENU.map((item, index) => renderMenuItem(item, index, GENERAL_MENU))}
          </View>

          {/* Help & Support Section — hidden until these screens exist
          <Text style={styles.sectionHeader}>Help & Support</Text>
          <View style={styles.card}>
            {SUPPORT_MENU.map((item, index) => renderMenuItem(item, index, SUPPORT_MENU))}
          </View>
          */}

          {/* Only for someone we could email: their own address, or a seller's store address. */}
          {user.has_email || user.email ? (
          <View style={styles.card}>
            <View style={styles.menuRow}>
              <View style={styles.iconCol}>{renderIcon('email-outline')}</View>
              <Text style={styles.menuTitle}>Email notifications</Text>
              <Switch
                value={emailOn}
                onValueChange={setEmails}
                disabled={emailPending !== null}
                trackColor={{ false: '#D8CBCD', true: '#BD96A1' }}
                thumbColor={emailOn ? COLORS.primaryGreen : '#FFFFFF'}
                accessibilityLabel="Email notifications"
              />
            </View>
          </View>
          ) : null}

          <TouchableOpacity style={styles.logoutRow} activeOpacity={0.7} onPress={confirmLogout}>
            <Icon name="log-out-outline" size={19} color={COLORS.danger} />
            <Text style={styles.logoutText}>{t("auth.logout")}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      {/* Opened as its own screen (the Profile tab of the visitor home / an exhibition), so it keeps
          that flow's bottom bar with Profile highlighted. As Store Mode's Profile tab it has none here. */}
      {route?.name === 'MartProfile' && !exhibitionId && !route?.params?.hideTabs ? <DiscoverNav navigation={navigation} active="MartProfile" /> : null}
      {route?.name === 'MartProfile' && exhibitionId ? (
        <ExhibitionTabBar navigation={navigation} exhibitionId={exhibitionId} active="Profile" contests={!!route?.params?.contests} />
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
  flex1: { flex: 1 },
  headerContainer: { backgroundColor: COLORS.primaryGreen, paddingHorizontal: 18, paddingBottom: 60, overflow: 'hidden' },
  watermark: {
    position: 'absolute', right: -60, top: -50, width: 230, height: 230, borderRadius: 115,
    borderWidth: 26, borderColor: 'rgba(244,236,223,0.07)',
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  backBtn: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center', justifyContent: 'center',
  },
  helpBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, borderRadius: 19, paddingHorizontal: 14,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  helpText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingTop: 4 },
  avatarRing: {
    width: 84, height: 84, borderRadius: 42, padding: 3, borderWidth: 2, borderColor: COLORS.gold,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  avatarBorder: { flex: 1, borderRadius: 40, overflow: 'hidden', backgroundColor: '#EADFD0' },
  avatar: { width: '100%', height: '100%', resizeMode: 'cover' },
  profileTextCol: { flex: 1 },
  userName: { fontSize: 22, fontWeight: '700', color: '#F4ECDF', letterSpacing: 0.2, marginBottom: 4 },
  contactInfo: { fontSize: 13, color: '#E6CFD5', marginTop: 2 },
  editCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 20,
    marginHorizontal: 16, marginTop: -36, paddingHorizontal: 14, paddingVertical: 14, borderWidth: 1, borderColor: '#EADFD0',
    shadowColor: '#2B1A1F', shadowOpacity: 0.12, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 5,
  },
  editIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: COLORS.iconBg, alignItems: 'center', justifyContent: 'center' },
  editTitle: { fontSize: 15, fontWeight: '700', color: COLORS.textDark },
  editSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },

  // Body
  bodyContent: { paddingHorizontal: 16, paddingTop: 18 },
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
  menuRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13 },
  iconCol: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: COLORS.iconBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  menuTitle: { flex: 1, fontSize: 15, fontWeight: '500', color: COLORS.textDark },
  rowDivider: { height: 1, backgroundColor: COLORS.border, marginLeft: 54 },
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
