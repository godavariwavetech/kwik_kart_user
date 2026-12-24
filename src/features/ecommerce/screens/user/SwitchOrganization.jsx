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
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useDispatch, useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import * as orgsApi from '../../../../api/endpoints/orgs';
import * as eventsApi from '../../../../api/endpoints/events';
import { ORG_TYPES } from '../../../orgs/components/OrgCard';
import { setActiveOrg, setActiveEvent, setAdminMode, setLastCanManage, clearActiveOrg, enterVisitorMode } from '../../../../store/slices/authSlice';
import { SHOW_DISCOVERY_HOME } from '../../featureFlags';
import { showToast, confirm } from '../../toast';
import { MART_ORG_TYPE, SHOW_CREATE_STORE } from '../../../../config/config';
import { MyOrgsSkeleton } from '../../components/StoreSkeletons';
import { resolveOrgLanding, landingFor } from '../../orgLanding';
import { primeFashionFlag } from '../../fashionStore';
import ExhibitionOrgsSection from './exhibition/ExhibitionOrgsSection';
import { reopenLabel } from '../../storeStatus';

const { width } = Dimensions.get('window');

const COLORS = {
  primaryGreen: '#641E32',
  activeGreen: '#BD96A1',
  lightGreenCardBg: '#EEE4D6',
  lightGreenBorder: '#EEE4D6',
  activeBadgeBg: '#EAF1EA',
  activeBadgeText: '#4E7D5B',
  switchBorder: '#4E7D5B',
  switchText: '#4E7D5B',
  background: '#FFFFFF',
  cardBg: '#FFFFFF',
  textDark: '#641E32',
  textSecondary: '#7D6F70',
  textMuted: '#7D6F70',
  border: '#EEE4D6',
  circleGreenBg: '#EEE4D6',
  circleBlueBg: '#F1E3E7',
};

// Short badge labels for org_members_t's role_key (roles_t.role_name is more formal —
// "Organization Admin", "Member / Devotee" — too long for a card pill). Any org-specific
// custom role (getroleslistfororg on the dashboard lets an org_admin create one) falls back to
// its own role_name since its key won't be in this map.
const ROLE_LABELS = {
  org_admin: 'Admin',
  vendor: 'Vendor',
  member: 'Member',
  volunteer: 'Volunteer',
  committee_member: 'Committee',
  // The built-in Staff role (staff invite code, 2026-10-31). A store's own staff roles
  // (staff_*) aren't listed, so they show their own name ("Product Manager").
  security_staff: 'Staff',
  // Joined through a friend's shared Try & Buy (2026-11-17): Try & Buy only in that store.
  try_buy_guest: 'Try & Buy',
};

// Real orgs (from GET /my/orgs, every type — Temple/Utsav and Super Mart side by side, later
// Matrimony too) are mapped onto this card's existing visual fields rather than rebuilding the
// card layout: name/location/tags come straight off organizations_t, and the logo box falls
// back to an initial letter (same convention as OrgCard.jsx's placeholder) since most orgs
// have no logo yet. orgType is kept (not just folded into the tags string) because switching
// TO an org needs it: a Super Mart org sets activeOrgId, anything else resolves and sets an
// activeEventId instead (client, 2026-09-25 — see handleSwitchOrg).
const toCardOrg = (o) => ({
  id: o.id,
  orgType: o.org_type,
  name: o.org_name,
  location: [o.city, o.state].filter(Boolean).join(', '),
  tags: [ORG_TYPES[o.org_type], o.is_verified ? 'Verified' : null].filter(Boolean).join(' • '),
  image: o.banner_image || o.logo || null,
  initial: (o.org_name || '?').charAt(0).toUpperCase(),
  // The role this login holds in this org (org_members_t.role_id -> roles_t), so the list can
  // show Admin/Vendor/Member etc. per card (client, 2026-09-30).
  role: ROLE_LABELS[o.role_key] || o.role_name || 'Member',
  // Raw key for resolveOrgLanding (orgLanding.js) -- the label above is display-only.
  roleKey: o.role_key || null,
  // Every seller switched Inactive (2026-11-30, GET /my/orgs store_status) -> "Unavailable · Opens
  // again today at 6:00 PM" on the card. null while open (or from an older server).
  closedLine:
    o.store_status && o.store_status.open === false
      ? `Unavailable · ${reopenLabel(o.store_status.reopen_at) || 'Check back later'}`
      : null,
  // Platform Modules (Super Admin-granted, per org) — which of this org's product lines are
  // actually switchable to right now. See uapi/database/2026-09-28-platform-modules.sql.
  moduleKeys: o.module_keys || [],
});

export default function MyOrganizationsScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const activeOrgId = useSelector((s) => s.auth.activeOrgId);
  const activeEventId = useSelector((s) => s.auth.activeEventId);
  const [orgs, setOrgs] = useState(null); // null = loading
  // A Temple/Utsav org has no id of its own to compare against activeOrgId with — it's
  // reached via its event — so without this every such org showed "Switch", even the one the
  // user is actually sitting in right now (client, 2026-09-28). One lookup, not one per row.
  const [activeEventOrgId, setActiveEventOrgId] = useState(null);
  // Which card's "Switch" is mid-flight — a Temple/Utsav switch needs a network round trip
  // (resolve the org's current event, then its manage rights) where a Mart switch used to be
  // a bare synchronous dispatch, so this both disables the tapped button and stops a second
  // tap re-firing the lookup (client, 2026-09-25).
  const [switchingId, setSwitchingId] = useState(null);

  useFocusEffect(
    useCallback(() => {
      orgsApi
        .myOrgs()
        .then((res) => {
          // Super Mart-enabled orgs only (client, 2026-10-14): this is the Super Mart switcher, so a
          // Temple/Utsav org -- or a mart whose Super Mart access is switched off -- isn't listed.
          // Same check as JoinSupermart: the Super Admin 'super_mart' grant, falling back to the
          // mart org type for an older backend that doesn't send module_keys.
          const isMart = (o) =>
            o.module_keys ? o.module_keys.includes('super_mart') : o.org_type === MART_ORG_TYPE;
          // Member-side orgs only (2026-12-15): stores where this login is Admin, Seller (vendor) or
          // Staff are managed in the Admin/Vendor app, so they aren't listed here. Members and
          // Try & Buy guests are.
          const isSellerSideRole = (k) =>
            k === 'org_admin' || k === 'vendor' || k === 'security_staff' || (k || '').startsWith('staff_');
          const mine = (res.data.orgs || []).filter(
            (o) => o.membership_status === 2 && isMart(o) && !isSellerSideRole(o.role_key),
          );
          setOrgs(mine.map(toCardOrg));
        })
        .catch((e) => {
          showToast(e.message);
          setOrgs((prev) => prev || []);
        });
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      if (!activeEventId) {
        setActiveEventOrgId(null);
        return;
      }
      let cancelled = false;
      eventsApi
        .getEvent(activeEventId)
        .then((res) => {
          if (!cancelled) setActiveEventOrgId(res.data?.event?.org_id ?? null);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [activeEventId]),
  );

  const landOn = (route) => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.replace(route);
  };

  // Mart orgs are switched to directly (activeOrgId is the org itself). Every other org type
  // (Temple/Utsav today, Matrimony later) is switched to via its EVENT — org membership alone
  // isn't enough to land anywhere, the way it is for Mart — so this resolves that org's current
  // event and manage rights first, exactly like RootNavigator's own boot resolution does.
  const handleSwitchOrg = async (org) => {
    if (org.orgType === MART_ORG_TYPE) {
      // A role is per store (2026-11-06): the same login can be Admin in one store and Staff in
      // another, so the role and permissions are re-read for THIS store before landing --
      // admin/staff -> EcommerceAdmin (staff see only what their role grants), seller ->
      // VendorHome, member -> storefront. The stack is reset, not pushed onto, so nothing from
      // the previous store's dashboard stays reachable with Back. Ecommerce gets explicit null
      // params so it reads the new activeOrgId rather than a stale forwarded orgId (2026-09-30).
      setSwitchingId(org.id);
      try {
        const role = await resolveOrgLanding(org.id, org.roleKey, dispatch);
        await primeFashionFlag(org.id); // so the new store's tabs are right on arrival
        dispatch(setActiveOrg(org.id));
        navigation.reset({ index: 0, routes: [landingFor(role, org.id)] });
      } catch (e) {
        showToast(e.message);
      } finally {
        setSwitchingId(null);
      }
      return;
    }

    setSwitchingId(org.id);
    try {
      const res = await eventsApi.myEvents();
      const forThisOrg = (res.data || []).filter((e) => e.org_id === org.id);
      const chosen =
        forThisOrg.find((e) => e.status === 2) || forThisOrg.find((e) => e.status === 1);
      if (!chosen) {
        showToast("This organization doesn't have an event yet");
        return;
      }
      dispatch(setActiveEvent(chosen.id));
      let canManage = false;
      try {
        const detail = await eventsApi.getEvent(chosen.id);
        canManage = !!detail.data?.can_manage_any;
      } catch (e) {
        // Offline or slow — land on the member hub, the safe default either way.
      }
      dispatch(setAdminMode(canManage));
      dispatch(setLastCanManage(canManage));
      landOn(canManage ? 'AdminDashboard' : 'Main');
    } catch (e) {
      showToast(e.message);
    } finally {
      setSwitchingId(null);
    }
  };

  // Exit an organization: only the membership is switched off server-side (POST /orgs/:id/leave
  // sets org_members_t.status = 4 -- nothing is deleted), so it drops out of this list and
  // rejoining restores everything. If it was the active org, the active org is cleared so the app
  // doesn't keep pointing at a store the user is no longer in.
  const handleExitOrg = async (org) => {
    const ok = await confirm({
      title: 'Exit organization?',
      message: `You will no longer see ${org.name} in your organizations. Your data is kept, and it will all be back if you join again.`,
      confirmText: 'Yes, Exit',
      cancelText: 'Cancel',
      destructive: true,
    });
    if (!ok) return;
    setSwitchingId(org.id);
    try {
      await orgsApi.leaveOrg(org.id);
      setOrgs((prev) => (prev || []).filter((o) => o.id !== org.id));
      if (org.orgType === MART_ORG_TYPE && activeOrgId === org.id) dispatch(clearActiveOrg());
      showToast(`You've exited ${org.name}`);
    } catch (e) {
      showToast(e.message);
    } finally {
      setSwitchingId(null);
    }
  };

  const canClose = navigation.canGoBack();

  // "Visitor Home" (2026-12-29): leave the current org for Discovery Home, and reopen there next time.
  const goVisitorHome = () => {
    dispatch(enterVisitorMode());
    try {
      navigation.reset({ index: 0, routes: [{ name: 'DiscoveryHome' }] });
    } catch (e) {
      // the navigator re-mounts on the activeOrgId change and lands on Discovery Home by itself
    }
  };
  // The card is never disabled: with no store/event active the user can still be inside an exhibition
  // (its Home is a route, not stored state), so "no active org" doesn't mean they're on Discovery Home.
  // Tapping it while already there just resets to Discovery Home again.

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      {/* Top Modal Drag Indicator & Close Header */}
      <View style={styles.dragIndicatorWrapper}>
        <View style={styles.dragIndicator} />
      </View>

      <View style={styles.header}>
        <View style={styles.headerTextGroup}>
          <Text style={styles.headerTitle}>My Organizations</Text>
          <Text style={styles.headerSubtitle}>
            Switch between your organizations, or join/create a new one.
          </Text>
        </View>

        <View style={styles.headerActions}>
          {/* This is the FIRST screen an org-less (or not-yet-approved) member lands on — with
              no back stack and no tab bar, it had no way to reach account/logout at all
              (client, 2026-09-25). */}
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={() => navigation?.navigate('MartProfile')}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Icon name="person-circle-outline" size={22} color="#2B1A1F" />
          </TouchableOpacity>

          {canClose ? (
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={() => navigation?.goBack()}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Icon name="close" size={20} color="#2B1A1F" />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 20) + 10 }]}
      >
        {/* Organizations List */}
        {orgs === null ? (
          <MyOrgsSkeleton />
        ) : (
        <View style={styles.orgList}>
          {SHOW_DISCOVERY_HOME ? (
            <TouchableOpacity
              activeOpacity={0.85}
              style={[styles.orgCard, !activeOrgId && styles.activeOrgCard, styles.visitorCard]}
              onPress={goVisitorHome}
            >
              <View style={[styles.orgLogoBox, styles.visitorIcon]}>
                <Icon name="compass-outline" size={22} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.visitorTitle}>Visitor Home</Text>
                <Text style={styles.visitorSub}>Discover stores, exhibitions and fashion contests</Text>
              </View>
              {!activeOrgId ? <Text style={styles.visitorCurrent}>Current</Text> : <Icon name="chevron-forward" size={18} color="#FFFFFF" />}
            </TouchableOpacity>
          ) : null}
          {orgs.map((org) => {
            // Mart: activeOrgId names the org directly. Everything else (Temple/Utsav) is
            // reached via its event, so it's compared against activeEventOrgId — the org
            // behind whichever event is currently active — resolved once above instead of
            // per row. An account can hold both a Mart org and a Temple/Utsav event at once
            // (RootNavigator's mart-boot resolution runs regardless of which one homeRoute
            // picks), but only one can be "the" active org shown here — mirror homeRoute's own
            // priority (activeOrgId wins) so a leftover activeEventId from an earlier session
            // doesn't also mark a Temple/Utsav org Active after switching Mart orgs (2026-09-30).
            const isCurrent =
              org.orgType === MART_ORG_TYPE
                ? activeOrgId === org.id
                : !activeOrgId && activeEventOrgId === org.id;

            return (
              <View
                key={org.id}
                style={[
                  styles.orgCard,
                  isCurrent && styles.activeOrgCard,
                ]}
              >
                {/* Logo Box */}
                <View style={styles.orgLogoBox}>
                  {org.image ? (
                    <Image source={{ uri: org.image }} style={styles.orgLogoImage} />
                  ) : (
                    <Text style={[styles.leafLogoBrand, { color: COLORS.primaryGreen, fontSize: 22 }]}>
                      {org.initial}
                    </Text>
                  )}
                </View>

                {/* Details */}
                <View style={styles.orgInfo}>
                  <Text style={styles.orgName}>{org.name}</Text>
                  <View style={styles.locationRow}>
                    <Icon name="location-sharp" size={12} color={COLORS.textSecondary} style={{ marginRight: 3 }} />
                    <Text style={styles.locationText}>{org.location}</Text>
                  </View>
                  <Text style={styles.tagsText} numberOfLines={1}>
                    {org.tags}
                  </Text>
                  {org.closedLine ? (
                    <View style={styles.closedRow}>
                      <Icon name="time-outline" size={12} color="#8C5A69" style={{ marginRight: 3 }} />
                      <Text style={styles.closedText} numberOfLines={2}>{org.closedLine}</Text>
                    </View>
                  ) : null}
                </View>

                {/* Status / Switch Action */}
                <View style={styles.actionCol}>
                  <View style={styles.roleBadge}>
                    <Text style={styles.roleBadgeText}>{org.role}</Text>
                  </View>
                  {isCurrent ? (
                    <View style={styles.activeBadge}>
                      <Icon name="checkmark-circle" size={13} color={COLORS.activeBadgeText} style={{ marginRight: 4 }} />
                      <Text style={styles.activeBadgeText}>Active</Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.switchButton}
                      activeOpacity={0.75}
                      disabled={switchingId === org.id}
                      onPress={() => handleSwitchOrg(org)}
                    >
                      <Text style={styles.switchButtonText}>
                        {switchingId === org.id ? 'Switching…' : 'Switch'}
                      </Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    disabled={switchingId === org.id}
                    onPress={() => handleExitOrg(org)}
                    hitSlop={{ top: 6, bottom: 6, left: 10, right: 10 }}
                  >
                    <Text style={styles.exitText}>Exit</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
          {orgs.length === 0 ? (
            <Text style={styles.tagsText}>You haven't joined any store yet.</Text>
          ) : null}
        </View>
        )}

        {/* Discovery Action Tiles */}
        {/* Join with a Code -- shown again; opens JoinMart (enter or scan the store's join code). */}
        <TouchableOpacity
          style={styles.actionTile}
          activeOpacity={0.8}
          onPress={() => navigation?.navigate('JoinMart')}
        >
          <View style={[styles.tileIconCircle, { backgroundColor: COLORS.circleGreenBg }]}>
            <MaterialCommunityIcons name="pound" size={20} color={COLORS.primaryGreen} />
          </View>
          <View style={styles.tileTextCol}>
            <Text style={styles.tileTitle}>Join with a Code</Text>
            <Text style={styles.tileSubtitle}>Have an invite code? Enter or scan it to join instantly.</Text>
          </View>
          <Icon name="chevron-forward" size={16} color="#B3A6A1" />
        </TouchableOpacity>

        {/* Join Another Organization tile hidden (client, 2026-09-30).
        <TouchableOpacity
          style={styles.actionTile}
          activeOpacity={0.8}
          onPress={() => navigation?.navigate('OrgSearch')}
        >
          <View style={[styles.tileIconCircle, { backgroundColor: COLORS.circleGreenBg }]}>
            <MaterialCommunityIcons name="plus" size={20} color={COLORS.primaryGreen} />
          </View>
          <View style={styles.tileTextCol}>
            <Text style={styles.tileTitle}>Join Another Organization</Text>
            <Text style={styles.tileSubtitle}>Search for an organization and request to join.</Text>
          </View>
          <Icon name="chevron-forward" size={16} color="#B3A6A1" />
        </TouchableOpacity>
        */}

        {/* Explore Nearby Stores tile hidden (client, 2026-09-30).
        <TouchableOpacity
          style={styles.actionTile}
          activeOpacity={0.8}
          onPress={() => navigation?.navigate('OrgSearch', { orgType: MART_ORG_TYPE })}
        >
          <View style={[styles.tileIconCircle, { backgroundColor: COLORS.circleGreenBg }]}>
            <Icon name="location-sharp" size={18} color={COLORS.primaryGreen} />
          </View>
          <View style={styles.tileTextCol}>
            <Text style={styles.tileTitle}>Explore Nearby Stores</Text>
            <Text style={styles.tileSubtitle}>Find and join supermarkets near you.</Text>
          </View>
          <Icon name="chevron-forward" size={16} color="#B3A6A1" />
        </TouchableOpacity>
        */}

        {/* Join a friend's shared Try & Buy with its code (2026-11-17). */}
        <TouchableOpacity
          style={styles.actionTile}
          activeOpacity={0.8}
          onPress={() => navigation?.navigate('SharedTryBuyJoin')}
        >
          <View style={[styles.tileIconCircle, { backgroundColor: COLORS.circleGreenBg }]}>
            <MaterialCommunityIcons name="account-group-outline" size={18} color={COLORS.primaryGreen} />
          </View>
          <View style={styles.tileTextCol}>
            <Text style={styles.tileTitle}>Join shared Try & Buy</Text>
            <Text style={styles.tileSubtitle}>Got a Try & Buy code from a friend? Enter it to add your items.</Text>
          </View>
          <Icon name="chevron-forward" size={16} color="#B3A6A1" />
        </TouchableOpacity>

        {/* Exhibitions this login created, sells in or joined (Exhibition Mode). */}
        <ExhibitionOrgsSection navigation={navigation} />

        {/* Join Exhibition with a Code (2026-12-15): replaces Create Your Own Store in the user app. */}
        <TouchableOpacity
          style={styles.actionTile}
          activeOpacity={0.8}
          onPress={() => navigation?.navigate('JoinExhibition')}
        >
          <View style={[styles.tileIconCircle, { backgroundColor: COLORS.circleGreenBg }]}>
            <MaterialCommunityIcons name="calendar-star" size={18} color={COLORS.primaryGreen} />
          </View>
          <View style={styles.tileTextCol}>
            <Text style={styles.tileTitle}>Join Exhibition with a Code</Text>
            <Text style={styles.tileSubtitle}>Have an exhibition code? Enter it to join.</Text>
          </View>
          <Icon name="chevron-forward" size={16} color="#B3A6A1" />
        </TouchableOpacity>

        {/* Create Your Own Store tile: shown only when SHOW_CREATE_STORE is true (config.js). */}
        {SHOW_CREATE_STORE && (
        <TouchableOpacity
          style={styles.actionTile}
          activeOpacity={0.8}
          onPress={() => navigation?.navigate('CreateYourStore')}
        >
          <View style={[styles.tileIconCircle, { backgroundColor: COLORS.circleGreenBg }]}>
            <MaterialCommunityIcons name="storefront-outline" size={18} color={COLORS.primaryGreen} />
          </View>
          <View style={styles.tileTextCol}>
            <Text style={styles.tileTitle}>Create Your Own Store</Text>
            <Text style={styles.tileSubtitle}>Register your business as a new store.</Text>
          </View>
          <Icon name="chevron-forward" size={16} color="#B3A6A1" />
        </TouchableOpacity>
        )}

        {/* Create a Temple / Utsav tile hidden (client, 2026-09-30).
        */}

        {/* Manage Section hidden (client, 2026-09-30).
        {activeOrgId ? (
        <View style={styles.manageSection}>
          <Text style={styles.manageLabel}>MANAGE</Text>

          <TouchableOpacity
            style={styles.settingsTile}
            activeOpacity={0.8}
            onPress={() => navigation?.navigate('OrgDetails', { orgId: activeOrgId })}
          >
            <View style={[styles.tileIconCircle, { backgroundColor: COLORS.circleBlueBg }]}>
              <MaterialCommunityIcons name="cog" size={18} color="#2B1A1F" />
            </View>
            <View style={styles.tileTextCol}>
              <Text style={styles.tileTitle}>Organization Settings</Text>
              <Text style={styles.tileSubtitle}>
                Manage your joined organizations, notifications and preferences.
              </Text>
            </View>
            <Icon name="chevron-forward" size={16} color="#B3A6A1" />
          </TouchableOpacity>
        </View>
        ) : null}
        */}

        {/* Bottom Banner Section */}
        <View style={styles.bottomBanner}>
          <View style={styles.bannerTextCol}>
            <Text style={styles.bannerHeadline}>More Stores</Text>
            <Text style={styles.bannerHeadline}>More Choices</Text>
            <Text style={styles.bannerHeadlineGreen}>A Healthier You</Text>
          </View>

          <View style={styles.bannerGraphicCol}>
            <Image
              source={require('../../../../assets/mystore.png')}
              style={styles.bannerShopImage}
              resizeMode="contain"
            />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // Visitor Home row (2026-12-29)
  // Solid brand colour so the card always reads as tappable (the pale tint looked disabled).
  visitorCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#641E32', borderColor: '#641E32' },
  visitorIcon: { backgroundColor: 'rgba(255,255,255,0.2)', borderColor: 'rgba(255,255,255,0.3)', alignItems: 'center', justifyContent: 'center' },
  visitorTitle: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  visitorSub: { fontSize: 12, color: '#F1DDE3', marginTop: 2 },
  visitorCurrent: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  dragIndicatorWrapper: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 4,
  },
  dragIndicator: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#EADFD0',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
  },
  headerTextGroup: {
    flex: 1,
    paddingRight: 12,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textDark,
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  closeBtn: {
    padding: 4,
    marginTop: 2,
  },

  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },

  // Organizations List
  orgList: {
    gap: 10,
    marginBottom: 14,
  },
  orgCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  activeOrgCard: {
    backgroundColor: COLORS.lightGreenCardBg,
    borderColor: COLORS.lightGreenBorder,
  },
  orgLogoBox: {
    width: 58,
    height: 58,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EADFD0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    padding: 2,
    overflow: 'hidden',
  },
  orgLogoImage: { width: '100%', height: '100%', borderRadius: 6 },
  leafLogoContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  leafLogoBrand: {
    fontSize: 8.5,
    fontWeight: '700',
    marginTop: 1,
  },
  leafLogoSub: {
    fontSize: 5,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  orgInfo: {
    flex: 1,
    paddingRight: 8,
  },
  orgName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textDark,
    marginBottom: 2,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 3,
  },
  locationText: {
    fontSize: 10.5,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  tagsText: {
    fontSize: 9.5,
    color: COLORS.textMuted,
  },
  closedRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  closedText: { flexShrink: 1, fontSize: 11, fontWeight: '700', color: '#8C5A69' },
  actionCol: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 6,
  },
  roleBadge: {
    backgroundColor: COLORS.circleBlueBg,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  roleBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#2B1A1F',
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.activeBadgeBg,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 16,
  },
  activeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.activeBadgeText,
  },
  switchButton: {
    paddingVertical: 5,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.switchBorder,
    backgroundColor: '#FFFFFF',
  },
  exitText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#B3402F',
  },
  switchButtonText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.switchText,
  },

  // Action Tiles
  actionTile: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.lightGreenCardBg,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.lightGreenBorder,
  },
  tileIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  tileTextCol: {
    flex: 1,
    paddingRight: 8,
  },
  tileTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textDark,
    marginBottom: 2,
  },
  tileSubtitle: {
    fontSize: 10.5,
    color: COLORS.textSecondary,
    lineHeight: 14,
  },

  // Manage Section
  manageSection: {
    marginTop: 8,
    marginBottom: 16,
  },
  manageLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 0.8,
    marginBottom: 8,
    marginLeft: 2,
  },
  settingsTile: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cardBg,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  // Bottom Banner
  bottomBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    marginTop: 4,
  },
  bannerTextCol: {
    flex: 1.1,
  },
  bannerHeadline: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textDark,
    lineHeight: 21,
  },
  bannerHeadlineGreen: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.primaryGreen,
    lineHeight: 21,
  },
  bannerGraphicCol: {
    flex: 0.9,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerShopImage: {
    width: '100%',
    height: '100%',
  },
});