import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDispatch } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { showToast } from '../../toast';
import * as rolesApi from '../../../../api/endpoints/roles';
import * as orgsApi from '../../../../api/endpoints/orgs';
import { setActiveEvent } from '../../../../store/slices/authSlice';
import { normalizeCode } from '../../../onboarding/screens/JoinUtsavScreen';
import { MART_ORG_TYPE, SHOW_CREATE_STORE } from '../../../../config/config';
import ExhibitionModeSection from './exhibition/ExhibitionModeSection';

const THEME = {
  primaryGreen: '#262522',
  darkGreen: '#B69562',
  greenText: '#B69562',
  greenCardBg: 'rgba(234, 245, 228, 0.92)',
  greenIconBg: '#F3F3F1',
  orange: '#B69562',
  orangeCardBg: 'rgba(255, 244, 232, 0.95)',
  orangeBorder: '#F4ECDD',
  orangeIconBg: '#F4ECDD',
  textDark: '#262522',
  textGray: '#77736D',
  border: '#EAE3D8',
};

const FEATURES = [
  { icon: 'account-group', label: 'Access\nCustomers' },
  { icon: 'cube-outline', label: 'Sell\nProducts' },
  { icon: 'chart-bar', label: 'Grow\nBusiness' },
];

const CREATE_POINTS = [
  { icon: 'cart', title: 'List Your Products', sub: 'Easily add and manage products' },
  { icon: 'cog', title: 'Manage Orders', sub: 'Handle orders and deliveries' },
  { icon: 'account-group', title: 'Reach More Customers', sub: 'Grow your business locally' },
  { icon: 'chart-bar', title: 'Complete Control', sub: 'Your store, your rules' },
];

// The backend's redeem errors are terse ("invalid or expired code") — say what to do instead.
// Anything else (network, 5xx) keeps the axios message.
const JOIN_ERRORS = {
  400: 'Enter the join code',
  403: "You can't join this store. Please contact the store admin.",
  404: 'Invalid join code. Please check the code and try again.',
  410: 'This join code has reached its limit. Ask the store admin for a new one.',
};

// Join / Create chooser for Super Mart. It's the landing for a user who hasn't joined any
// Super Mart yet (RootNavigator's homeRoute → "MartHome"), and UtsavComingSoon's "Continue
// with Super Mart" also comes here.
//
// Joining redeems the store admin's join code — the org's Member-role invite code, shown on
// the store admin Home's Join Code card — typed, or scanned via the shared ScanCode screen,
// through the same rolesApi.redeem as JoinMartScreen/JoinUtsavScreen. The backend validates
// the code and writes the org_members_t row; this screen never picks the org itself. Browsing
// goes to the shared OrgSearch filtered to Super Marts. Creating hands off to CreateYourStore.
export default function JoinSupermartScreen({ navigation, route }) {
  const dispatch = useDispatch();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // 'store' = the usual Create / Join a store; 'exhibition' = Join an exhibition with a code.
  const [mode, setMode] = useState(route?.params?.mode === 'exhibition' ? 'exhibition' : 'store');
  const autoSubmitted = useRef(null);
  // An Exhibition invite link (RootNavigator via lib/deepLink, incl. the Play install referrer) arrives
  // while this screen may already be open in Store Mode: switch to Exhibition Mode, which shows the
  // code input with the code filled in.
  useEffect(() => {
    if (route?.params?.exhibitionCode || route?.params?.mode === 'exhibition') setMode('exhibition');
  }, [route?.params?.exhibitionCode, route?.params?.mode]);
  // As the landing screen there's nothing to go back to — offer the profile (account/logout)
  // instead, same as MyMarts does when it's the root.
  const isRoot = !navigation.canGoBack();

  const join = async (value) => {
    const c = value ?? code;
    if (!c) {
      setError(JOIN_ERRORS[400]);
      return;
    }
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await rolesApi.redeem(c);
      const { org_id, org_name, role_name, membership_status, already_member, event, is_staff } = res.data;
      // redeem doesn't say which product line the org is — a code isn't Mart-specific — so
      // look it up; the full org also gives SuccessFullyJoined its logo/city.
      let org = { id: org_id, org_name };
      try {
        const orgRes = await orgsApi.getOrg(org_id);
        org = orgRes.data?.org || org;
      } catch (e) {
        // Lookup failed — fall through treating it as a Mart join (this screen's purpose).
      }
      const isMart = org.module_keys
        ? org.module_keys.includes('super_mart')
        : org.org_type === undefined || org.org_type === MART_ORG_TYPE;

      if (!isMart) {
        // A Temple/Utsav code: same as JoinMartScreen — land in its hub via the event.
        showToast(
          membership_status === 2
            ? `You've joined ${org_name} as ${role_name}`
            : `Request sent — pending approval as ${role_name}`,
        );
        if (event) dispatch(setActiveEvent(event.id));
        // As the root screen, setActiveEvent's remount is the navigation (→ UtsavComingSoon).
        if (navigation.canGoBack()) navigation.goBack();
        return;
      }
      if (membership_status !== 2) {
        // Pending approval: not a member yet, so don't make it the active store (the boot
        // resolution only lands on approved memberships either).
        setCode('');
        return showToast(
          is_staff
            ? `Request sent to ${org_name} as ${role_name} — you'll get access once the admin approves`
            : `Request sent to ${org_name} — you'll get access once the admin approves`,
        );
      }
      if (already_member) showToast(`You're already a member of ${org_name}`);
      // SuccessFullyJoined sets activeOrgId on "Continue" (see there for why not here).
      // A store staff role's code: land on the store dashboard with that role's modules.
      navigation.replace('SuccessFullyJoined', is_staff ? { org, staff: true, roleName: role_name } : { org });
    } catch (e) {
      // A Vendor code, or a vendor account using a User code, is refused server-side with a
      // message that already says what's wrong ("This code is valid for Vendors only.").
      setError(e.payload?.reason === 'role_mismatch' ? e.message : JOIN_ERRORS[e.status] || e.message);
    } finally {
      setBusy(false);
    }
  };

  // A code scanned on ScanCodeScreen comes back via route.params.scanned (popTo/merge) —
  // fill the input and auto-submit once per scanned value, as JoinMartScreen does.
  useEffect(() => {
    const scanned = route?.params?.scanned;
    if (scanned && autoSubmitted.current !== scanned) {
      autoSubmitted.current = scanned;
      setCode(normalizeCode(scanned));
      join(normalizeCode(scanned));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params?.scanned]);

  // A /mart/<CODE> invite link (RootNavigator via lib/deepLink, incl. the Play install
  // referrer) arrives as route.params.inviteCode (2026-10-16). Unlike a scan it is only
  // PREFILLED, never submitted: tapping a store's link is not consent to join it, so the user
  // reviews the code and presses Join Super Mart themselves. Scrolled into view because the
  // join card sits below Create.
  const scrollRef = useRef(null);
  const [fromInvite, setFromInvite] = useState(false);
  useEffect(() => {
    const invite = route?.params?.inviteCode;
    if (!invite) return;
    setCode(normalizeCode(invite));
    setError('');
    setFromInvite(true);
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 300);
    return () => clearTimeout(t);
  }, [route?.params?.inviteCode]);

  // Scan option hidden (client, 2026-09-30) -- code entry only. Re-enable by restoring this
  // alongside the scan button in the input row above and the Platform/PermissionsAndroid
  // imports below.
  // const openScanner = async () => {
  //   if (Platform.OS === 'android') {
  //     const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
  //     if (granted !== PermissionsAndroid.RESULTS.GRANTED) return showToast('Camera permission denied');
  //   }
  //   navigation.navigate('ScanCode', { target: 'MartHome' });
  // };

  return (
    <View style={styles.bg}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Header */}
            <View style={styles.headerRow}>
              {isRoot ? (
                <View />
              ) : (
                <TouchableOpacity
                  style={styles.backBtn}
                  activeOpacity={0.7}
                  onPress={() => navigation.goBack()}
                >
                  <Icon name="chevron-back" size={20} color={THEME.textDark} />
                </TouchableOpacity>
              )}
              {/* Profile icon hidden (client, 2026-09-30).
              {isRoot ? (
                <TouchableOpacity
                  style={styles.backBtn}
                  activeOpacity={0.7}
                  onPress={() => navigation.navigate('MartProfile')}
                >
                  <Icon name="person-circle-outline" size={22} color={THEME.textDark} />
                </TouchableOpacity>
              ) : null}
              */}
            </View>

            <View style={styles.hero}>
              <View style={styles.heroText}>
                <Text style={styles.kicker}>STORE</Text>
                <Text style={styles.heroTitle}>Join Store</Text>
                <Text style={styles.heroSub}>Be a part of an existing organization</Text>
              </View>
              <Image
                source={require('../../../../assets/greenmart.png')}
                style={styles.heroImg}
                resizeMode="contain"
              />
            </View>

          

            {/* Store Mode / Exhibition Mode */}
            <View style={styles.modeSwitch}>
              {[
                { key: 'store', label: 'Store Mode', icon: 'storefront-outline' },
                { key: 'exhibition', label: 'Exhibition Mode', icon: 'calendar-star' },
              ].map((m) => (
                <TouchableOpacity
                  key={m.key}
                  style={[styles.modeBtn, mode === m.key && styles.modeBtnOn]}
                  activeOpacity={0.85}
                  onPress={() => setMode(m.key)}
                >
                  <MaterialCommunityIcons name={m.icon} size={18} color={mode === m.key ? '#FFFFFF' : THEME.greenText} />
                  <Text style={[styles.modeText, mode === m.key && styles.modeTextOn]}>{m.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {mode === 'exhibition' ? <ExhibitionModeSection navigation={navigation} initialCode={route?.params?.exhibitionCode} /> : (
            <>
            {/* Create Your Store card + OR divider: shown only when SHOW_CREATE_STORE is true (config.js). */}
            {SHOW_CREATE_STORE && (
            <>
            <View style={styles.createCard}>
              <View style={styles.cardHeader}>
                <View style={[styles.cardIcon, { backgroundColor: THEME.orangeIconBg }]}>
                  <MaterialCommunityIcons name="storefront-outline" size={24} color={THEME.orange} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.cardTitle}>Create Your Store</Text>
                  <Text style={styles.cardSub}>
                    Start your own store and grow your business online.
                  </Text>
                </View>
              </View>

              <View style={styles.createBody}>
                <View style={styles.pointsCol}>
                  {CREATE_POINTS.map((p) => (
                    <View key={p.title} style={styles.point}>
                      <MaterialCommunityIcons
                        name={p.icon}
                        size={16}
                        color={THEME.orange}
                        style={styles.pointIcon}
                      />
                      <View style={styles.flex}>
                        <Text style={styles.pointTitle}>{p.title}</Text>
                        <Text style={styles.pointSub}>{p.sub}</Text>
                      </View>
                    </View>
                  ))}
                </View>
                <Image
                  source={require('../../../../assets/orangemart.png')}
                  style={styles.createImg}
                  resizeMode="contain"
                />
              </View>

              <TouchableOpacity
                style={styles.createBtn}
                activeOpacity={0.85}
                // One store per number is checked on the form's owner-details step (2026-11-03).
                onPress={() => navigation.navigate('CreateYourStore')}
              >
                <Text style={styles.btnText}>Create Store</Text>
                <Icon name="arrow-forward" size={18} color="#FFFFFF" style={styles.btnArrow} />
              </TouchableOpacity>
            </View>

            <View style={styles.orRow}>
              <View style={styles.orLine} />
              <View style={styles.orPill}>
                <Text style={styles.orText}>OR</Text>
              </View>
              <View style={styles.orLine} />
            </View>
            </>
            )}
            <View style={styles.joinCard}>
              <View style={styles.cardHeader}>
                <View style={[styles.cardIcon, { backgroundColor: THEME.greenIconBg }]}>
                  <MaterialCommunityIcons name="office-building" size={24} color={THEME.greenText} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.cardTitle}>Join a Store</Text>
                  <Text style={styles.cardSub}>
                    Enter the join code shared by your store admin.
                  </Text>
                </View>
              </View>

              <View style={[styles.inputRow, !!error && styles.inputRowError]}>
                <MaterialCommunityIcons name="link-variant" size={18} color="#A8A39B" />
                <TextInput
                  style={styles.input}
                  placeholder="Enter join code"
                  placeholderTextColor="#A8A39B"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  value={code}
                  onChangeText={(v) => {
                    setCode(normalizeCode(v));
                    if (error) setError('');
                    if (fromInvite) setFromInvite(false);
                  }}
                  onSubmitEditing={() => join()}
                  returnKeyType="go"
                  editable={!busy}
                />
                {/* Scan option hidden (client, 2026-09-30) -- see openScanner below to restore.
                <TouchableOpacity onPress={openScanner} hitSlop={8} activeOpacity={0.7}>
                  <MaterialCommunityIcons name="qrcode-scan" size={20} color={THEME.greenText} />
                </TouchableOpacity>
                */}
              </View>
              {error ? <Text style={styles.errorText}>{error}</Text> : null}
              {fromInvite && !error ? (
                <Text style={styles.inviteHint}>
                  Code filled in from your invite link. Check it and tap Join Store.
                </Text>
              ) : null}

              <TouchableOpacity
                style={[styles.joinBtn, busy && styles.dim]}
                activeOpacity={0.85}
                onPress={() => join()}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Text style={styles.btnText}>Join Store</Text>
                    <Icon name="arrow-forward" size={18} color="#FFFFFF" style={styles.btnArrow} />
                  </>
                )}
              </TouchableOpacity>

              {/* Contact Admin row hidden (client, 2026-09-30).
              <View style={styles.helpRow}>
                <View style={styles.flex}>
                  <Text style={styles.helpTitle}>Need a join code?</Text>
                  <Text style={styles.helpSub}>Ask your store admin for the code.</Text>
                </View>
                <TouchableOpacity
                  style={styles.contactBtn}
                  activeOpacity={0.7}
                  onPress={() => showToast('Ask your store admin to share the join code')}
                >
                  <MaterialCommunityIcons name="email-outline" size={16} color={THEME.greenText} />
                  <Text style={styles.contactText}>Contact Admin</Text>
                </TouchableOpacity>
              </View>
              */}

              {/* "No code? Browse Super Marts near you" hidden (client, 2026-09-30).
              <TouchableOpacity
                style={styles.browseRow}
                activeOpacity={0.7}
                onPress={() => navigation.navigate('OrgSearch', { orgType: MART_ORG_TYPE })}
              >
                <MaterialCommunityIcons name="store-search-outline" size={18} color={THEME.greenText} />
                <Text style={styles.browseText}>No code? Browse stores near you</Text>
                <Icon name="chevron-forward" size={16} color={THEME.greenText} />
              </TouchableOpacity>
              */}

              {/* "Joining as a vendor? Enter your vendor code" hidden (client, 2026-09-30). The
                  code above is the admin's User code; sellers get a separate Vendor code,
                  redeemed on the vendor registration form (see martInvitesCtrl).
              <TouchableOpacity
                style={styles.browseRow}
                activeOpacity={0.7}
                onPress={() => navigation.navigate('VendorRegistrationForm')}
              >
                <MaterialCommunityIcons name="storefront-outline" size={18} color={THEME.greenText} />
                <Text style={styles.browseText}>Joining as a vendor? Enter your vendor code</Text>
                <Icon name="chevron-forward" size={16} color={THEME.greenText} />
              </TouchableOpacity>
              */}
            </View>
 
            </>
            )}
            {/* OR */}
            

            {/* Create Your Super Mart */}
           
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: '#F7F4EF' },
  flex: { flex: 1 },
  dim: { opacity: 0.7 },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
  },

  // Header
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowColor: '#262522',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
  },
  heroText: { flex: 1 },
  kicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2,
    color: THEME.greenText,
  },
  heroTitle: {
    fontSize: 26,
    fontWeight: '700',
    color: THEME.textDark,
    marginTop: 2,
  },
  heroSub: {
    fontSize: 13,
    color: THEME.textGray,
    marginTop: 2,
  },
  heroImg: {
    width: 128,
    height: 116,
  },
  featuresRow: {
    flexDirection: 'row',
    gap: 22,
    marginTop: 4,
    marginBottom: 16,
  },
  feature: { alignItems: 'center' },
  featureIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: THEME.greenIconBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  featureLabel: {
    fontSize: 10,
    fontWeight: '500',
    color: THEME.textDark,
    textAlign: 'center',
  },

  // Store Mode / Exhibition Mode switch
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: '#EAF1EA',
    borderRadius: 16,
    padding: 4,
    marginTop: 8,
    marginBottom: 16,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: 11,
  },
  modeBtnOn: { backgroundColor: THEME.primaryGreen },
  modeText: { fontSize: 13.5, fontWeight: '700', color: THEME.greenText },
  modeTextOn: { color: '#FFFFFF' },

  // Cards (shared)
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  cardIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: THEME.textDark,
  },
  cardSub: {
    fontSize: 12,
    color: THEME.textGray,
    marginTop: 2,
    lineHeight: 17,
  },
  btnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  btnArrow: { marginLeft: 8 },

  // Join card
  joinCard: {
    backgroundColor: THEME.greenCardBg,
    borderRadius: 20,
    padding: 16,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    paddingHorizontal: 12,
    height: 48,
    marginBottom: 12,
  },
  inputRowError: {
    borderColor: '#B3402F',
    marginBottom: 6,
  },
  errorText: {
    fontSize: 12,
    color: '#B3402F',
    marginBottom: 10,
  },
  inviteHint: {
    fontSize: 12,
    color: THEME.greenText,
    marginBottom: 10,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: THEME.textDark,
    marginLeft: 10,
    padding: 0,
  },
  joinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    borderRadius: 14,
    backgroundColor: THEME.darkGreen,
    marginBottom: 14,
  },
  helpRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  helpTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.textDark,
  },
  helpSub: {
    fontSize: 10,
    color: THEME.textGray,
    marginTop: 1,
  },
  contactBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginLeft: 8,
  },
  contactText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.textDark,
    marginLeft: 6,
  },
  browseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: THEME.border,
  },
  browseText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: THEME.greenText,
    marginLeft: 8,
  },

  // OR
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 14,
  },
  orLine: {
    flex: 1,
    height: 1,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#A8A39B',
  },
  orPill: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 10,
  },
  orText: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.textGray,
  },

  // Create card
  createCard: {
    backgroundColor: THEME.orangeCardBg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: THEME.orangeBorder,
    padding: 16,
  },
  createBody: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  pointsCol: { flex: 1 },
  point: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  pointIcon: {
    marginRight: 10,
    marginTop: 1,
  },
  pointTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME.textDark,
  },
  pointSub: {
    fontSize: 10,
    color: THEME.textGray,
    marginTop: 1,
  },
  createImg: {
    width: 150,
    height: 142,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 48,
    borderRadius: 14,
    backgroundColor: THEME.orange,
  },
});
