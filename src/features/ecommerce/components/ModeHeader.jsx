import React, { useState } from 'react';
import { View, Text, Image, TouchableOpacity, StyleSheet, Modal, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../toast';
import { t } from '../../../i18n';
import { ECOM } from '../palette';

const RUPEE_ICON = require('../../../assets/rupee.png');

// Shared green header (design ref, 2026-09-25): avatar + name, a "<Mode> ▾" pill that opens a
// picker for switching between the User/Vendor/Admin views this account actually has, and a
// notification bell + settings icon (both stubbed — no notifications screen or settings screen
// exists yet, same "coming soon" fallback the rest of the ecommerce admin module uses).
// `mode` is which of the three this screen IS (so that entry is excluded from its own picker).
export default function ModeHeader({ navigation, orgId, mode, isOrgAdmin, isVendor, onShare }) {
  const insets = useSafeAreaInsets();
  const user = useSelector((s) => s.auth.user);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [subscriptionOpen, setSubscriptionOpen] = useState(false);

  const MODE_LABEL = { user: 'User Mode', vendor: 'Seller Mode', admin: 'Admin Mode' };

  // Every mode a plain member always has User; Vendor/Admin are only real destinations if this
  // account is actually approved for them — same checks EcommerceScreen's Sidebar gates on.
  const MODES = [
    { key: 'user', go: () => navigation.replace('Ecommerce') },
    // orgId is the same one isVendor was scoped to (whichever screen rendered this header), so
    // VendorHomeScreen resolves that same vendor record rather than an arbitrary one from some
    // other org this login also has a vendors_t row in (2026-09-30).
    ...(isVendor ? [{ key: 'vendor', go: () => navigation.replace('VendorHome', { orgId }) }] : []),
    ...(isOrgAdmin ? [{ key: 'admin', go: () => navigation.replace('EcommerceAdmin', { orgId }) }] : []),
  ].filter((m) => m.key !== mode);

  const switchTo = (m) => {
    setPickerOpen(false);
    m.go();
  };

  return (
    <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
      {/* The avatar opens the same bottom-sheet menu as the User home's avatar (client, 2026-09-29). */}
      <TouchableOpacity
        style={styles.avatarCircle}
        activeOpacity={0.8}
        onPress={() => navigation.navigate('Sidebar', { orgId, isOrgAdmin, isVendor, from: mode })}
      >
        {user?.profile_image ? (
          <Image source={{ uri: user.profile_image }} style={styles.avatarImg} />
        ) : (
          <Icon name="person" size={20} color="#FFFFFF" />
        )}
      </TouchableOpacity>

      <View style={styles.textCol}>
        <Text style={styles.name} numberOfLines={1}>
          {user?.name || 'Guest'}
        </Text>
        <TouchableOpacity
          style={styles.modePill}
          activeOpacity={0.8}
          onPress={() => MODES.length > 0 && setPickerOpen(true)}
        >
          {/* No chevron (client, 2026-09-29) — tapping the label still opens the picker. */}
          <Text style={styles.modeText}>{MODE_LABEL[mode]}</Text>
        </TouchableOpacity>
      </View>

      {/* Notifications / Settings icons still hidden (client, 2026-09-30) -- both were stubs
          anyway (no notifications screen or settings screen exists yet).
      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.iconBtn}
          activeOpacity={0.8}
          onPress={() => showToast(t('admin.comingSoon'))}
        >
          <Icon name="notifications-outline" size={22} color="#FFFFFF" />
          <View style={styles.badge}>
            <Text style={styles.badgeText}>3</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.iconBtn}
          activeOpacity={0.8}
          onPress={() => showToast(t('admin.comingSoon'))}
        >
          <Icon name="settings-outline" size={22} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
      */}

      {/* Customer invite share icon (2026-10-01, client) -- replaces the admin home's old
          "Super Mart Invitations" customer card; onShare is only passed by admin/Home.jsx, so
          this never shows on the User/Vendor headers. */}
      {/* Subscription icon hidden (client, 2026-10-15) -- plans are live now and reached from the
          home's subscription status card; this only opened the old "coming soon" popup below.
      {mode === 'admin' ? (
        <TouchableOpacity style={styles.iconBtn} activeOpacity={0.8} onPress={() => setSubscriptionOpen(true)}>
          <Image source={RUPEE_ICON} style={styles.subscriptionIcon} />
        </TouchableOpacity>
      ) : null}
      */}
      {onShare ? (
        <View style={styles.actions}>
          {onShare ? (
            <TouchableOpacity style={styles.iconBtn} activeOpacity={0.8} onPress={onShare}>
              <Icon name="share-social-outline" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      <Modal
        visible={subscriptionOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSubscriptionOpen(false)}
      >
        <Pressable style={styles.popupScrim} onPress={() => setSubscriptionOpen(false)}>
          <Pressable style={styles.popupCard}>
            <View style={styles.popupIconCircle}>
              <Image source={RUPEE_ICON} style={styles.popupIcon} />
            </View>
            <Text style={styles.popupTitle}>Subscription</Text>
            <Text style={styles.popupText}>
              You are currently using the Free Trial plan. Subscription plans are coming soon! Stay
              tuned for more updates.
            </Text>
            <TouchableOpacity style={styles.popupBtn} activeOpacity={0.85} onPress={() => setSubscriptionOpen(false)}>
              <Text style={styles.popupBtnText}>OK</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={() => setPickerOpen(false)}>
        <Pressable style={styles.pickerScrim} onPress={() => setPickerOpen(false)}>
          <View style={[styles.pickerSheet, { marginTop: insets.top + 70 }]}>
            {MODES.map((m) => (
              <TouchableOpacity key={m.key} style={styles.pickerRow} activeOpacity={0.75} onPress={() => switchTo(m)}>
                <Text style={styles.pickerLabel}>{MODE_LABEL[m.key]}</Text>
                <Icon name="chevron-forward" size={16} color="#B3A6A1" />
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: ECOM.primary,
    gap: 10,
  },
  avatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(182,149,98,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: '100%', height: '100%' },
  textCol: { flex: 1 },
  name: { fontSize: 17, fontWeight: '700', color: '#F9F3EA', letterSpacing: 0.2 },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
    alignSelf: 'flex-start',
  },
  modeText: { fontSize: 12, fontWeight: '600', color: '#C2A266', letterSpacing: 0.4 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  iconBtn: { padding: 2 },
  // The source PNG is black line art -- tinted white for the green header.
  subscriptionIcon: { width: 22, height: 22, tintColor: '#FFFFFF' },

  popupScrim: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  popupCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 18,
    alignItems: 'center',
  },
  popupIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: ECOM.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  popupIcon: { width: 28, height: 28, tintColor: ECOM.primary },
  popupTitle: { fontSize: 17, fontWeight: '700', color: '#2B1A1F' },
  popupText: { fontSize: 14, lineHeight: 20, color: '#7D6F70', marginTop: 6, textAlign: 'center' },
  popupBtn: {
    marginTop: 18,
    alignSelf: 'stretch',
    backgroundColor: ECOM.primary,
    borderRadius: 16,
    paddingVertical: 11,
    alignItems: 'center',
  },
  popupBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  badge: {
    position: 'absolute',
    top: -3,
    right: -4,
    minWidth: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: '#B3402F',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  badgeText: { fontSize: 9, fontWeight: '700', color: '#FFFFFF' },

  pickerScrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  pickerSheet: {
    marginHorizontal: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 4,
    elevation: 8,
    shadowColor: '#2B1A1F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F4EDE4',
  },
  pickerLabel: { fontSize: 14, fontWeight: '600', color: '#2B1A1F' },
});
