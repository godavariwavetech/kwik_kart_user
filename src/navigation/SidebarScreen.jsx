import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDispatch } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { ECOM } from '../features/ecommerce/palette';
import { t } from '../i18n';
import { confirm } from '../features/ecommerce/toast';
import { logout } from '../store/slices/authSlice';
import { unregisterPush } from '../lib/push';
import useStoreAccess from '../hooks/useStoreAccess';
import { SHOW_SELLER_ADMIN_VIEW } from '../features/ecommerce/featureFlags';

// Opened off EcommerceScreen's hamburger icon, as a bottom sheet (user, 2026-09-25 — was a
// left-slide panel; same scrim+sheet shape as JoinMartScreen/JoinUtsavScreen elsewhere in the
// app). Scoped entirely to the ecommerce flow: no link out to any Temple/Utsav screen from
// here. Admin Dashboard (org_admin) and Vendor Dashboard (approved vendor) are two DIFFERENT
// people's destinations, not two views of the same one — an org_admin who is not themselves a
// vendor has nothing to manage in the vendor module (VendorHome/VendorTabBar), and a vendor who
// doesn't run the org has no business in StoreAdminTabNavigator. Switching to a Temple/Utsav
// org entirely is still possible, but only via "My Organizations" (SwitchOrganization.jsx), a
// deliberate act, not a standing link sitting in this menu.
//
// Also opened off the Admin Home (ModeHeader) and Vendor Home avatars (client, 2026-09-29), with
// the same items. `from` ('user' | 'vendor' | 'admin', default 'user') is the home it was opened
// on: that home's own item is left out of the list entirely, since it's just where you already
// are (fix, 2026-09-30 — it used to still show and only close the sheet on tap).
export default function SidebarScreen({ navigation, route }) {
  const dispatch = useDispatch();
  const { orgId, isOrgAdmin, isVendor, from = 'user' } = route?.params || {};
  // Store staff with any permission (2026-11-02) -- asked of the backend, which also enforces it.
  const access = useStoreAccess(orgId, { fetchIfMissing: !!orgId && !isOrgAdmin });
  const staffDashboard = !isOrgAdmin && !access.isAdmin && access.isStaff && access.any;
  useEffect(() => {
    if (orgId && !isOrgAdmin) access.refresh();
    // once per open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, isOrgAdmin]);

  const go = (screen, params) => {
    navigation.goBack();
    // Let the close animation start before pushing the next screen, same beat JoinUtsavScreen's
    // goBack-then-navigate callers use elsewhere in this app.
    requestAnimationFrame(() => navigation.navigate(screen, params));
  };

  // Same confirm() + logout() action as UserProfile.jsx's — this shared modal (Admin/Vendor Home
  // avatars, not just the Store tab) had no way to sign out at all before (2026-09-30).
  const confirmLogout = async () => {
    if (await confirm({
      message: t('auth.logoutConfirm'),
      confirmText: t('auth.logout'),
      destructive: true,
    })) {
      navigation.goBack();
      await unregisterPush();
      dispatch(logout());
    }
  };

  const Item = ({ icon, mci, label, onPress }) => (
    <TouchableOpacity style={styles.item} activeOpacity={0.7} onPress={onPress}>
      <View style={styles.itemIconCircle}>
        {mci ? (
          <MaterialCommunityIcons name={icon} size={20} color={ECOM.primary} />
        ) : (
          <Icon name={icon} size={20} color={ECOM.primary} />
        )}
      </View>
      <Text style={styles.itemLabel}>{label}</Text>
      <Icon name="chevron-forward" size={16} color="#B3A6A1" />
    </TouchableOpacity>
  );

  return (
    <View style={styles.backdrop}>
      <Pressable style={styles.scrim} onPress={() => navigation.goBack()} />
      <SafeAreaView style={styles.sheet} edges={['bottom']}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Menu</Text>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Icon name="close" size={22} color="#2B1A1F" />
          </TouchableOpacity>
        </View>

        <View style={styles.section}>
          {from !== 'user' ? (
            <Item icon="storefront-outline" mci label="Store" onPress={() => go('Ecommerce')} />
          ) : null}

          {SHOW_SELLER_ADMIN_VIEW && isOrgAdmin && from !== 'admin' ? (
            <Item
              icon="view-dashboard-outline"
              mci
              label="Admin Dashboard"
              onPress={() => go('EcommerceAdmin', { orgId })}
            />
          ) : null}

          {SHOW_SELLER_ADMIN_VIEW && isVendor && from !== 'vendor' ? (
            // VendorHome is the Home tab of the vendor module's own footer nav
            // (VendorTabBar.jsx — plain Stack screens under the hood, no separate
            // Tab.Navigator; this app only has one of those, per that file's own comment).
            // isVendor being true here already means "approved" (see EcommerceScreen's
            // check), so there's no pending/rejected branch to worry about, unlike
            // vendorFlow.js's openVendorDashboard. orgId is the same one isVendor was scoped
            // to, so VendorHomeScreen resolves the same vendor record, not an arbitrary one
            // from some other org this login also has a vendors_t row in (2026-09-30).
            <Item
              icon="storefront-outline"
              mci
              label="Seller Dashboard"
              onPress={() => go('VendorHome', { orgId })}
            />
          ) : null}

          {/* Store staff (2026-11-02): their role's modules live on the store dashboard -- the
              same EcommerceAdmin the owner uses, showing only what the role allows. */}
          {SHOW_SELLER_ADMIN_VIEW && staffDashboard && from !== 'admin' ? (
            <Item
              icon="view-dashboard-outline"
              mci
              label="Store Dashboard"
              onPress={() => go('EcommerceAdmin', { orgId })}
            />
          ) : null}

          {/* My Organizations is hidden on the User Home menu (2026-12-28): User Home and Visitor Home
              switch with their own header buttons. To restore it, drop the `from` check. */}
          {from !== 'user' ? (
            <Item
              icon="swap-horizontal"
              mci
              label="My Organizations"
              onPress={() => go('MyMarts')}
            />
          ) : null}

          <Item icon="face-agent" mci label="Help & Support" onPress={() => go('HelpSupport')} />
        </View>

        <View style={styles.logoutSection}>
          <TouchableOpacity style={styles.logoutRow} activeOpacity={0.7} onPress={confirmLogout}>
            <Icon name="log-out-outline" size={20} color="#B3402F" />
            <Text style={styles.logoutText}>{t('auth.logout')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  scrim: { ...StyleSheet.absoluteFillObject },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    elevation: 12,
    shadowColor: '#2B1A1F',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#EADFD0',
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#2B1A1F' },
  section: { paddingHorizontal: 16, paddingBottom: 16, gap: 2 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
  },
  itemIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 20,
    backgroundColor: '#F8E9E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: '#2B1A1F' },
  logoutSection: {
    paddingHorizontal: 16,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#EEE4D6',
  },
  logoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderWidth: 1.2,
    borderColor: '#B3402F',
    borderRadius: 12,
    marginTop: 8,
    marginBottom: 8,
  },
  logoutText: { fontSize: 14, fontWeight: '700', color: '#B3402F' },
});
