import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import { Dropdown } from 'react-native-element-dropdown';
import { showToast } from '../../toast';
import ReturnPolicyFields from '../../components/ReturnPolicyFields';
import { emptyReturnSettings, returnSettingsError, returnSettingsPayload } from '../../returnSettings';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import * as orgsApi from '../../../../api/endpoints/orgs';
import * as vendorsApi from '../../../../api/endpoints/vendors';
import * as martInvitesApi from '../../../../api/endpoints/martInvites';
import { normalizeCode } from '../../../onboarding/screens/JoinUtsavScreen';
import { isValidDeliveryRadius } from '../../location';
import DeliveryCoverageField, { COVERAGE_RADIUS, deliveryAreaPayload } from '../../components/DeliveryCoverageField';
import { indiaChargeError, usesIndia, usesRadius } from '../../deliveryCoverage';

const COLORS = {
  green: '#44A114',
  greenSoft: '#F0F9EC',
  dark: '#1A1A1A',
  light: '#666666',
  border: '#DADADA',
  background: '#FFFFFF',
  error: '#D32F2F',
};

// Shared look for the two dropdowns; `error` outlines the box red after a failed submit.
const dropdownProps = (error) => ({
  style: [styles.input, styles.dropdown, error && styles.inputError],
  placeholderStyle: styles.placeholder,
  selectedTextStyle: styles.selectText,
  itemTextStyle: styles.optText,
  containerStyle: styles.dropdownList,
  activeColor: COLORS.greenSoft,
  labelField: 'label',
  valueField: 'value',
  maxHeight: 260,
});

// Store-tab "Become a Vendor" form, two ways in:
//  - Vendor code (the default for anyone who doesn't run a store): the Super Mart admin's
//    Vendor invite code, from the admin Home's Vendor Invitation card. The backend validates
//    it (martInvitesCtrl — right store, Vendor role, not already a vendor elsewhere), files the
//    vendor under the code's store and approves them, so they land on the vendor dashboard. The
//    store and the mobile number are taken server-side from the code and the login.
//  - Under an org the user administers (vendors_t.org_id), landing pending (approval_status 1)
//    for Super Admin review — the same workflow as vendors added from the org dashboard.
export default function VendorRegistrationForm({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const account = useSelector((s) => s.auth.user);
  const [orgs, setOrgs] = useState(null); // orgs the user administers; null = loading
  const [orgId, setOrgId] = useState(null);
  // The org BecomeAVendor/openVendorDashboard was opened for (StoreUserTabNavigator's "+",
  // admin Home's shop card, while browsing/managing that specific org) -- preferred over the
  // "exactly one org I administer" guess below so registering stays scoped to the org the
  // admin was actually just looking at, not whichever org happens to be their only one
  // (2026-09-30).
  const hintOrgId = route?.params?.orgId;
  const [categories, setCategories] = useState([]);
  // Vendor-code path. useCode: null until orgs load (then true unless they run a store);
  // codeOrg: the store the validated code belongs to — the form shows once it's set.
  const [useCode, setUseCode] = useState(route?.params?.code ? true : null);
  const [vendorCode, setVendorCode] = useState(normalizeCode(route?.params?.code || ''));
  const [codeOrg, setCodeOrg] = useState(null);
  const [codeError, setCodeError] = useState('');
  const [checking, setChecking] = useState(false);

  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [mobile, setMobile] = useState('');
  const [category, setCategory] = useState(null); // ecommerce_categories_t.name
  const [location, setLocation] = useState('');
  const [sells, setSells] = useState('');
  const [freeDelivery, setFreeDelivery] = useState(null); // true | false | null
  const [radius, setRadius] = useState('');
  // Within Delivery Radius (the radius above) or Across India (2026-12-01).
  const [coverage, setCoverage] = useState(COVERAGE_RADIUS);
  const [charge, setCharge] = useState('');
  // Across India delivery charge (2026-12-19) -- separate from the radius charge above.
  const [indiaCharge, setIndiaCharge] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [returns, setReturns] = useState(emptyReturnSettings);
  const [submitting, setSubmitting] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    orgsApi
      .myOrgs()
      .then((res) => {
        const admin = (res.data.orgs || []).filter((o) => o.role_key === 'org_admin');
        setOrgs(admin);
        const hinted = hintOrgId && admin.some((o) => o.id === hintOrgId);
        if (hinted) setOrgId(hintOrgId);
        else if (admin.length === 1) setOrgId(admin[0].id);
        setUseCode((u) => (u === null ? (hinted ? false : admin.length === 0) : u));
      })
      .catch((e) => {
        showToast(e.message);
        setOrgs([]);
        setUseCode(true);
      });
    ecommerceApi
      .listCategories()
      .then((res) => setCategories(res.data.categories.map((c) => ({ label: c.name, value: c.name }))))
      .catch(() => setCategories([]));
  }, []);

  // Code path: the vendor's number is the login's own (the backend uses users_t.mobile), so
  // it's shown read-only rather than typed.
  const mobileDigits = useCode ? String(account?.mobile || '') : mobile.replace(/\D/g, '');
  const errors = {
    org: useCode ? !codeOrg : !orgId,
    businessName: !businessName.trim(),
    ownerName: !ownerName.trim(),
    mobile: !useCode && mobileDigits.length !== 10,
    category: !category,
    location: !location.trim(),
    sells: !sells.trim(),
    // Delivery radius (2026-10-05): km from the store's location (set by the store admin) within
    // which this seller delivers -- it decides Super Mart serviceability, so it's required.
    radius: usesRadius(coverage) && !isValidDeliveryRadius(radius),
    // Across India charge, when there's a charge to enter (Free Home Delivery: No).
    indiaCharge: usesIndia(coverage) && freeDelivery === false && !!indiaChargeError(indiaCharge),
    terms: !agreed,
  };
  const invalid = Object.values(errors).some(Boolean);
  const show = (k) => tried && errors[k];

  // An existing registration in the code's store goes straight to where it stands, same
  // destinations as vendorFlow.js's openVendorDashboard.
  const openExisting = (vendorId, approvalStatus, storeId) => {
    if (approvalStatus === 2)
      showToast('You are an approved seller — open the Kwik Kart Partner app to manage your store');
    else navigation.replace('VendorApprovalStatus', { vendorId, orgId: storeId });
  };

  const checkCode = async () => {
    if (!vendorCode) return setCodeError('Enter the seller code');
    if (checking) return;
    setChecking(true);
    setCodeError('');
    try {
      const { data } = await martInvitesApi.validateVendorCode(vendorCode);
      if (data.already_vendor) {
        showToast(`You're already a seller with ${data.org_name}`);
        return openExisting(data.vendor_id, data.approval_status, data.org_id);
      }
      setCodeOrg({ id: data.org_id, org_name: data.org_name });
      if (!ownerName && account?.name) setOwnerName(account.name);
    } catch (e) {
      // Role mismatch / already a vendor elsewhere / rejected come back with a message that
      // already says what to do; a bare 404 is just an unknown code.
      setCodeError(e.status === 404 ? 'Invalid seller code. Please check the code and try again.' : e.message);
    } finally {
      setChecking(false);
    }
  };

  const submit = async () => {
    setTried(true);
    if (invalid) return showToast('Please fill all required fields');
    const returnsError = returnSettingsError(returns);
    if (returnsError) return showToast(returnsError);
    setSubmitting(true);
    const details = {
      business_name: businessName.trim(),
      contact_name: ownerName.trim(),
      category,
      address: location.trim(),
      products_offered: sells.trim(),
      free_delivery: freeDelivery,
      ...deliveryAreaPayload(coverage, radius),
      delivery_charge: freeDelivery === false && usesRadius(coverage) ? charge.trim() || undefined : undefined,
      // Across India (2026-12-19): free delivery -> 0, else the typed charge.
      ...(usesIndia(coverage) && freeDelivery !== null
        ? { india_delivery_charge: freeDelivery ? '0' : indiaCharge.trim() }
        : {}),
      terms_accepted: true,
      ...returnSettingsPayload(returns),
    };
    try {
      if (useCode) {
        const { data } = await martInvitesApi.joinAsVendor(vendorCode, details);
        showToast(`You've joined ${data.org_name} as a seller`);
        return openExisting(data.vendor_id, data.approval_status, data.org_id);
      }
      const res = await vendorsApi.create(orgId, { ...details, mobile: mobileDigits });
      navigation.replace('VendorApprovalStatus', { vendorId: res.data.id, orgId });
    } catch (e) {
      showToast(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const orgOptions = (orgs || []).map((o) => ({ label: o.org_name, value: o.id }));
  const orgName = useCode ? codeOrg?.org_name : orgOptions.find((o) => o.value === orgId)?.label;

  const Label = ({ n, children, required }) => (
    <Text style={styles.label}>
      {n}. {children}
      {required ? <Text style={styles.star}> *</Text> : null}
    </Text>
  );

  const Radio = ({ label, on, onPress }) => (
    <TouchableOpacity style={styles.radioRow} onPress={onPress} activeOpacity={0.7}>
      <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
      <Text style={styles.radioText}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Icon name="arrow-back" size={20} color={COLORS.dark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Become a Seller</Text>
        <View style={styles.backButton} />
      </View>

      {orgs === null || useCode === null ? (
        <ActivityIndicator style={styles.loader} color={COLORS.green} />
      ) : useCode && !codeOrg ? (
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.codeStep} keyboardShouldPersistTaps="handled">
            <Icon name="storefront-outline" size={44} color={COLORS.green} />
            <Text style={styles.codeTitle}>Join a Store as a Seller</Text>
            <Text style={styles.codeText}>
              Enter the seller code shared by your store admin. You'll be registered as a
              seller of their store.
            </Text>
            <TextInput
              style={[styles.input, styles.codeInput, !!codeError && styles.inputError]}
              value={vendorCode}
              onChangeText={(v) => {
                setVendorCode(normalizeCode(v));
                if (codeError) setCodeError('');
              }}
              placeholder="Enter seller code"
              placeholderTextColor="#9A9A9A"
              autoCapitalize="characters"
              autoCorrect={false}
              onSubmitEditing={checkCode}
              returnKeyType="go"
              editable={!checking}
            />
            {codeError ? <Text style={styles.codeError}>{codeError}</Text> : null}
            <TouchableOpacity
              style={[styles.cta, styles.codeCta, checking && styles.ctaDim]}
              activeOpacity={0.85}
              onPress={checkCode}
              disabled={checking}
            >
              {checking ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.ctaText}>CONTINUE</Text>}
            </TouchableOpacity>
            {orgs.length ? (
              <TouchableOpacity onPress={() => setUseCode(false)} hitSlop={8}>
                <Text style={styles.link}>Register under a store you manage instead</Text>
              </TouchableOpacity>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      ) : (
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scroll}
          >
            {useCode ? (
              <View style={styles.orgNoteRow}>
                <Text style={[styles.orgNote, styles.flex]}>
                  Joining <Text style={styles.orgNoteBold}>{orgName}</Text> as a seller
                </Text>
                <TouchableOpacity onPress={() => setCodeOrg(null)} hitSlop={8}>
                  <Text style={styles.link}>Change</Text>
                </TouchableOpacity>
              </View>
            ) : orgs.length > 1 ? (
              <View style={styles.field}>
                <Label n={0} required>Register under organization</Label>
                <Dropdown
                  {...dropdownProps(show('org'))}
                  data={orgOptions}
                  value={orgId}
                  placeholder="Select organization"
                  onChange={(o) => setOrgId(o.value)}
                />
              </View>
            ) : (
              <Text style={styles.orgNote}>
                Registering under <Text style={styles.orgNoteBold}>{orgName}</Text>
              </Text>
            )}
            {!useCode ? (
              <TouchableOpacity style={styles.useCodeRow} onPress={() => setUseCode(true)} hitSlop={8}>
                <Text style={styles.link}>Joining another store? Use a seller code</Text>
              </TouchableOpacity>
            ) : null}

            <View style={styles.field}>
              <Label n={1} required>Business / Shop Name</Label>
              <TextInput
                style={[styles.input, show('businessName') && styles.inputError]}
                value={businessName}
                onChangeText={setBusinessName}
                placeholder="Enter shop name"
                placeholderTextColor="#9A9A9A"
                maxLength={255}
              />
            </View>

            <View style={styles.field}>
              <Label n={2} required>Owner Name</Label>
              <TextInput
                style={[styles.input, show('ownerName') && styles.inputError]}
                value={ownerName}
                onChangeText={setOwnerName}
                placeholder="Enter owner name"
                placeholderTextColor="#9A9A9A"
                maxLength={100}
              />
            </View>

            <View style={styles.field}>
              <Label n={3} required>Mobile Number</Label>
              <View style={[styles.input, styles.mobileRow, show('mobile') && styles.inputError]}>
                <Text style={styles.prefix}>+91</Text>
                <TextInput
                  style={[styles.mobileInput, useCode && styles.readOnly]}
                  value={useCode ? mobileDigits : mobile}
                  onChangeText={(v) => setMobile(v.replace(/\D/g, '').slice(0, 10))}
                  placeholder="XXXXX XXXXX"
                  placeholderTextColor="#9A9A9A"
                  keyboardType="number-pad"
                  maxLength={10}
                  editable={!useCode}
                />
              </View>
            </View>

            <View style={styles.field}>
              <Label n={4} required>Business Category</Label>
              <Dropdown
                {...dropdownProps(show('category'))}
                data={categories}
                value={category}
                placeholder="Select Category"
                onChange={(c) => setCategory(c.value)}
              />
            </View>

            <View style={styles.field}>
              <Label n={5} required>Location</Label>
              <TextInput
                style={[styles.input, show('location') && styles.inputError]}
                value={location}
                onChangeText={setLocation}
                placeholder="Area / Locality"
                placeholderTextColor="#9A9A9A"
              />
            </View>

            <View style={styles.field}>
              <Label n={6} required>What Do You Sell?</Label>
              <TextInput
                style={[styles.input, styles.multiline, show('sells') && styles.inputError]}
                value={sells}
                onChangeText={setSells}
                placeholder="Products / Services"
                placeholderTextColor="#9A9A9A"
                multiline
                textAlignVertical="top"
              />
            </View>

            <View style={styles.field}>
              <Label n={7}>Free Home Delivery</Label>
              <View style={styles.radioGroup}>
                <Radio label="Yes" on={freeDelivery === true} onPress={() => setFreeDelivery(true)} />
                <Radio label="No" on={freeDelivery === false} onPress={() => setFreeDelivery(false)} />
              </View>
            </View>

            {/* Delivery Radius (2026-10-05, shown again and required): how far from the store's
                location this seller delivers -- what Super Mart serviceability is judged by. */}
            {/* Delivery Coverage (2026-12-01): Within Delivery Radius (the km field, as before)
                or Across India (no radius). */}
            <DeliveryCoverageField
              style={styles.field}
              value={coverage}
              onChange={setCoverage}
              accent={COLORS.green}
              title={<Label n={8} required>Delivery Coverage</Label>}
            >
              <Text style={styles.subLabel}>
                Delivery Radius (km from store)<Text style={styles.star}> *</Text>
              </Text>
              <View style={[styles.input, styles.mobileRow, show('radius') && styles.inputError]}>
                <TextInput
                  style={styles.mobileInput}
                  value={radius}
                  onChangeText={(v) => setRadius(v.replace(/[^0-9.]/g, '').slice(0, 5))}
                  placeholder="e.g. 5"
                  placeholderTextColor="#9A9A9A"
                  keyboardType="decimal-pad"
                />
                <Text style={styles.prefix}>km from store</Text>
              </View>
            </DeliveryCoverageField>

            {/* Delivery Charge (2026-12-19): Within Delivery Radius -> the radius charge; Across
                India -> the Across India charge; both ticked -> one of each. */}
            {freeDelivery === false ? (
              <View style={styles.field}>
                <Label n={9}>Delivery Charge</Label>
                {usesRadius(coverage) ? (
                  <>
                    {usesIndia(coverage) ? <Text style={styles.subLabel}>Within Delivery Radius</Text> : null}
                    <View style={[styles.input, styles.mobileRow]}>
                      <Text style={styles.prefix}>₹</Text>
                      <TextInput
                        style={styles.mobileInput}
                        value={charge}
                        onChangeText={(v) => setCharge(v.replace(/[^0-9.]/g, '').slice(0, 8))}
                        placeholder="0"
                        placeholderTextColor="#9A9A9A"
                        keyboardType="decimal-pad"
                      />
                    </View>
                  </>
                ) : null}
                {usesIndia(coverage) ? (
                  <>
                    {usesRadius(coverage) ? <Text style={[styles.subLabel, styles.subLabelGap]}>Across India</Text> : null}
                    <View style={[styles.input, styles.mobileRow, show('indiaCharge') && styles.inputError]}>
                      <Text style={styles.prefix}>₹</Text>
                      <TextInput
                        style={styles.mobileInput}
                        value={indiaCharge}
                        onChangeText={(v) => setIndiaCharge(v.replace(/[^0-9.]/g, '').slice(0, 8))}
                        placeholder="0"
                        placeholderTextColor="#9A9A9A"
                        keyboardType="decimal-pad"
                      />
                    </View>
                  </>
                ) : null}
              </View>
            ) : null}

            <ReturnPolicyFields value={returns} onChange={setReturns} accent={COLORS.green} />

            <TouchableOpacity style={styles.termsRow} onPress={() => setAgreed(!agreed)} activeOpacity={0.7}>
              <View style={[styles.checkbox, agreed && styles.checkboxOn, show('terms') && styles.checkboxError]}>
                {agreed ? <Icon name="checkmark" size={14} color="#FFFFFF" /> : null}
              </View>
              <Text style={styles.termsText}>I agree to Kwik Kart Seller Terms</Text>
            </TouchableOpacity>
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <TouchableOpacity
              style={[styles.cta, submitting && styles.ctaDim]}
              activeOpacity={0.85}
              onPress={submit}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.ctaText}>REGISTER MY BUSINESS</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      )}

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: COLORS.background },
  loader: { marginTop: 60 },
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
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 16, fontWeight: '700', color: COLORS.dark },
  scroll: { paddingHorizontal: 16, paddingBottom: 24 },
  orgNote: { fontSize: 12, color: COLORS.light, marginBottom: 14 },
  orgNoteBold: { fontWeight: '700', color: COLORS.dark },
  field: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.dark, marginBottom: 8 },
  star: { color: COLORS.error },
  subLabel: { fontSize: 13, fontWeight: '600', color: COLORS.dark, marginBottom: 8 },
  subLabelGap: { marginTop: 12 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.dark,
    backgroundColor: '#FAFAFA',
  },
  inputError: { borderColor: COLORS.error },
  multiline: { minHeight: 80 },
  selectText: { fontSize: 14, color: COLORS.dark },
  placeholder: { color: '#9A9A9A' },
  mobileRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 0 },
  prefix: { fontSize: 14, color: COLORS.dark, fontWeight: '600', marginHorizontal: 4 },
  mobileInput: { flex: 1, fontSize: 14, color: COLORS.dark, paddingVertical: 12 },
  radioGroup: { flexDirection: 'row', gap: 28 },
  radioRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: COLORS.green },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.green },
  radioText: { fontSize: 14, color: COLORS.dark },
  termsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: COLORS.green, borderColor: COLORS.green },
  checkboxError: { borderColor: COLORS.error },
  termsText: { fontSize: 13, color: COLORS.dark },
  footer: { paddingHorizontal: 16, paddingTop: 8, backgroundColor: COLORS.background },
  cta: {
    backgroundColor: COLORS.green,
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  ctaDim: { opacity: 0.6 },
  ctaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700', letterSpacing: 0.5 },
  codeStep: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 24, gap: 10 },
  codeTitle: { fontSize: 17, fontWeight: '800', color: COLORS.dark },
  codeText: { fontSize: 13, color: COLORS.light, textAlign: 'center', lineHeight: 19, marginBottom: 6 },
  codeInput: { alignSelf: 'stretch', textAlign: 'center', fontSize: 18, fontWeight: '700', letterSpacing: 3 },
  codeError: { alignSelf: 'stretch', fontSize: 12, color: COLORS.error, textAlign: 'center' },
  codeCta: { alignSelf: 'stretch', marginTop: 6, marginBottom: 6 },
  link: { fontSize: 13, fontWeight: '600', color: COLORS.green },
  orgNoteRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  useCodeRow: { marginTop: -6, marginBottom: 14 },
  readOnly: { color: COLORS.light },
  dropdown: { paddingVertical: 0, height: 48 },
  dropdownList: { borderRadius: 10, overflow: 'hidden' },
  optText: { fontSize: 14, color: COLORS.dark },
});
