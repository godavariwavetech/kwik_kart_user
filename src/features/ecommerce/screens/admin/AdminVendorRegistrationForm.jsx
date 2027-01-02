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
  Image,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import { Dropdown } from 'react-native-element-dropdown';
import DateTimePicker from '@react-native-community/datetimepicker';
import { launchImageLibrary } from 'react-native-image-picker';
import { showToast, confirm } from '../../toast';
import ReturnPolicyFields from '../../components/ReturnPolicyFields';
import { emptyReturnSettings, returnSettingsError, returnSettingsPayload } from '../../returnSettings';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import * as vendorsApi from '../../../../api/endpoints/vendors';
import * as tryBuyApi from '../../../../api/endpoints/tryBuy';
import TryBuyConfigSection, {
  supportedDepartments,
  validateTryBuy,
  toTryBuySettings,
} from '../../components/TryBuyConfigSection';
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

const EMAIL_RE = /^\S+@\S+\.\S+$/;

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

// Shop timings as Date (for the native clock) <-> "HH:MM" (vendors_t.open_time / close_time),
// same conversion CreateYourStore.jsx uses.
const toHHMM = (d) =>
  d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : null;
const to12h = (d) => {
  const h = d.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};
const timeSeed = (h) => {
  const d = new Date();
  d.setHours(h, 0, 0, 0);
  return d;
};

// Manage Sellers > Create Seller: the store admin adds a seller they know, approved at once.
//
// Also the customer's own "Become a Seller" (2026-11-06) -- route "SellerSelfRegister", opened by
// BecomeAVendor's Register for the store being browsed. Same form, except: the mobile is the
// login's own (read-only), and it saves through POST /orgs/:id/vendors/self-register, which
// always lands PENDING until the store admin approves it (Manage Sellers > Pending Approvals).
//
// Fields follow Create Your Store's seller-side fields (2026-11-06): shop name, logo, store type,
// owner name, mobile, email, shop location pin, delivery radius, delivery charge (blank = free)
// and shop timings -- everything that store creation saves onto its seller row (vendors_t).
// The shop location pin is the rider's pickup point in the Delivery Partner app's directions.
export default function AdminVendorRegistrationForm() {
  const navigation = useNavigation();
  const route = useRoute();
  const orgId = route.params?.orgId;
  const selfMode = route.name === 'SellerSelfRegister';
  const account = useSelector((s) => s.auth.user);
  const insets = useSafeAreaInsets();
  const [categories, setCategories] = useState([]);

  const [businessName, setBusinessName] = useState('');
  const [logo, setLogo] = useState(null); // data URI -> vendors_t.image_url (shop photo)
  const [banner, setBanner] = useState(null); // data URI -> vendors_t.banner_image (optional)
  // store_types_t -- the server copies that type's Master Data products into this seller's
  // catalogue on create (ecommerceModel.autoPopulateDefaultProducts).
  const [storeTypes, setStoreTypes] = useState([]);
  const [storeTypeId, setStoreTypeId] = useState(null);
  const [ownerName, setOwnerName] = useState(selfMode ? account?.name || '' : '');
  const [mobile, setMobile] = useState(selfMode ? String(account?.mobile || '') : '');
  const [email, setEmail] = useState(selfMode ? account?.email || '' : '');
  const [category, setCategory] = useState(null); // ecommerce_categories_t.name
  const [sells, setSells] = useState('');
  const [location, setLocation] = useState('');
  const [city, setCity] = useState(null);
  // Shop location pin (MapSelection). Where the rider picks orders up -- the Delivery Partner
  // app's directions go to vendors_t.latitude/longitude.
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);
  const [radius, setRadius] = useState('5');
  // Within Delivery Radius (the radius above) or Across India (2026-12-01).
  const [coverage, setCoverage] = useState(COVERAGE_RADIUS);
  const [charge, setCharge] = useState(''); // blank / 0 = free delivery, as in Create Your Store
  // Across India delivery charge (2026-12-19) -- separate from the radius charge; blank = free.
  const [indiaCharge, setIndiaCharge] = useState('');
  const [openTime, setOpenTime] = useState(null);
  const [closeTime, setCloseTime] = useState(null);
  const [timePicker, setTimePicker] = useState(null); // 'open' | 'close' | null
  const [agreed, setAgreed] = useState(false);
  const [returns, setReturns] = useState(emptyReturnSettings);
  const [submitting, setSubmitting] = useState(false);
  const [tried, setTried] = useState(false);
  // Try & Buy (2026-11-12): same single on/off + delivery charge as Create Your Store, shown only
  // when the chosen store type has departments that support it (server decides). Sent with the
  // create call as try_buy_settings and saved with the new seller.
  const [tryBuyDepts, setTryBuyDepts] = useState([]);
  const [tryBuyLoading, setTryBuyLoading] = useState(false);
  const [tryBuyValue, setTryBuyValue] = useState({});

  useEffect(() => {
    if (!storeTypeId) {
      setTryBuyDepts([]);
      return undefined;
    }
    let cancelled = false;
    setTryBuyLoading(true);
    tryBuyApi
      .storeTypeDepartments(storeTypeId)
      .then((r) => {
        if (cancelled) return;
        const depts = r.data.departments || [];
        setTryBuyDepts(depts);
        // Keep what was already entered when the store type changes.
        setTryBuyValue((prev) => {
          const first = Object.values(prev)[0] || { enabled: false, charge: '' };
          const next = {};
          supportedDepartments(depts).forEach((d) => {
            next[d.id] = prev[d.id] || first;
          });
          return next;
        });
      })
      .catch(() => {
        if (!cancelled) setTryBuyDepts([]);
      })
      .finally(() => {
        if (!cancelled) setTryBuyLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [storeTypeId]);

  useEffect(() => {
    ecommerceApi
      .listCategories()
      .then((res) => setCategories(res.data.categories.map((c) => ({ label: c.name, value: c.name }))))
      .catch(() => setCategories([]));
    ecommerceApi
      .listStoreTypes()
      .then((res) => setStoreTypes((res.data.store_types || []).map((t) => ({ label: t.name, value: t.id }))))
      .catch(() => setStoreTypes([]));
  }, []);

  // MapSelectionScreen's Confirm Location hands the pick back via navigate(..., merge: true) on
  // THIS route, so it arrives as route.params -- consume, then clear.
  useEffect(() => {
    if (!route?.params?.selectedCoordinates) return;
    const { selectedAddress, selectedCoordinates, selectedCity } = route.params;
    setLatitude(selectedCoordinates.latitude);
    setLongitude(selectedCoordinates.longitude);
    setLocation((cur) => selectedAddress || cur);
    if (selectedCity) setCity(selectedCity);
    navigation.setParams({
      selectedAddress: undefined,
      selectedCoordinates: undefined,
      selectedCity: undefined,
      selectedState: undefined,
      selectedPincode: undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params?.selectedCoordinates]);

  // Logo and banner use the same picker settings as Create Your Store.
  const pickImage = async (set) => {
    try {
      const r = await launchImageLibrary({ mediaType: 'photo', includeBase64: true, maxWidth: 1080, maxHeight: 1080, quality: 0.7 });
      const asset = r.assets?.[0];
      if (asset?.base64) set(`data:${asset.type || 'image/jpeg'};base64,${asset.base64}`);
    } catch (e) {
      showToast('Could not open the image picker');
    }
  };

  const onTime = (event, value) => {
    const which = timePicker;
    setTimePicker(Platform.OS === 'ios' ? which : null);
    if (event?.type === 'dismissed' || !value) return;
    if (which === 'open') setOpenTime(value);
    else setCloseTime(value);
  };

  const mobileDigits = mobile.replace(/\D/g, '');
  const chargeNum = Number(charge) || 0;
  const errors = {
    businessName: !businessName.trim(),
    // Only once the list has loaded -- a failed load mustn't block adding a seller.
    storeType: storeTypes.length > 0 && !storeTypeId,
    ownerName: !ownerName.trim(),
    // Self mode uses the login's own number (shown read-only; the server takes it from the login).
    mobile: !selfMode && !/^[6-9]\d{9}$/.test(mobileDigits),
    email: !!email.trim() && !EMAIL_RE.test(email.trim()),
    // Business Category is hidden for now, like Create Your Store's Store Category (2026-11-06).
    // category: !category,
    sells: !sells.trim(),
    location: !location.trim(),
    // The pickup point for riders and the centre of the delivery radius.
    pin: latitude == null,
    radius: usesRadius(coverage) && !isValidDeliveryRadius(radius),
    indiaCharge: usesIndia(coverage) && !!indiaCharge.trim() && !!indiaChargeError(indiaCharge),
    terms: !agreed,
  };
  const invalid = Object.values(errors).some(Boolean);
  const show = (k) => tried && errors[k];

  const submit = async () => {
    setTried(true);
    if (errors.pin && Object.entries(errors).filter(([k, v]) => v && k !== 'pin').length === 0) {
      return showToast('Pick the shop location on the map');
    }
    if (errors.email) return showToast('Enter a valid email address');
    const returnsError = returnSettingsError(returns);
    if (returnsError) return showToast(returnsError);
    if (errors.indiaCharge) return showToast(indiaChargeError(indiaCharge));
    if (invalid) return showToast('Please fill all required fields');
    const tryBuyError = validateTryBuy(tryBuyDepts, tryBuyValue, true);
    if (tryBuyError) return showToast(tryBuyError);
    const tryBuyRows = supportedDepartments(tryBuyDepts).length ? toTryBuySettings(tryBuyDepts, tryBuyValue) : null;
    setSubmitting(true);
    const details = {
      business_name: businessName.trim(),
      contact_name: ownerName.trim(),
      email: email.trim() || undefined,
      image_url: logo || undefined,
      banner_image: banner || undefined,
      // Business Category is hidden: the store type's name stands in for it, the same way Create
      // Your Store fills the seller's category.
      category: category || storeTypes.find((t) => t.value === storeTypeId)?.label || undefined,
      store_type_id: storeTypeId || undefined,
      address: location.trim(),
      city: city || undefined,
      latitude,
      longitude,
      products_offered: sells.trim(),
      free_delivery: chargeNum <= 0,
      ...deliveryAreaPayload(coverage, radius),
      delivery_charge: usesRadius(coverage) && chargeNum > 0 ? chargeNum : undefined,
      // Across India (2026-12-19): blank = free delivery.
      ...(usesIndia(coverage) ? { india_delivery_charge: indiaCharge.trim() || '0' } : {}),
      open_time: toHHMM(openTime) || undefined,
      close_time: toHHMM(closeTime) || undefined,
      terms_accepted: true,
      ...returnSettingsPayload(returns),
      ...(tryBuyRows ? { try_buy_settings: tryBuyRows } : {}),
    };
    if (selfMode) {
      try {
        const res = await vendorsApi.selfRegister(orgId, details);
        if (!res.data.already_vendor) showToast('Registration sent to the store for approval');
        // Pending (or an earlier registration here) -> where it stands.
        navigation.replace('VendorApprovalStatus', { vendorId: res.data.id, orgId });
      } catch (e) {
        showToast(e.message);
      } finally {
        setSubmitting(false);
      }
      return;
    }
    try {
      await vendorsApi.create(orgId, { ...details, mobile: mobileDigits, auto_approve: true });
      await confirm({
        title: 'Seller Added',
        message: `${businessName.trim()} has been added and approved.`,
        confirmText: 'OK',
        blocking: true,
      });
      navigation.goBack();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const Label = ({ n, children, required, optional }) => (
    <Text style={styles.label}>
      {n}. {children}
      {required ? <Text style={styles.star}> *</Text> : null}
      {optional ? <Text style={styles.optional}> (Optional)</Text> : null}
    </Text>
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
        <Text style={styles.headerTitle}>{selfMode ? 'Become a Seller' : 'Create Seller'}</Text>
        <View style={styles.backButton} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scroll}
        >
          {selfMode ? (
            <View style={styles.notice}>
              <Icon name="information-circle-outline" size={18} color={COLORS.green} />
              <Text style={styles.noticeText}>
                Fill in your shop details. The store admin will review your registration — you can start
                selling once it is approved.
              </Text>
            </View>
          ) : null}

          {/* ---- Shop info (Create Your Store: Store Info) ---- */}
          <Text style={styles.section}>Shop Info</Text>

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
            <Label n={2} optional>Shop Logo</Label>
            <TouchableOpacity style={styles.uploadBox} activeOpacity={0.8} onPress={() => pickImage(setLogo)}>
              {logo ? (
                <Image source={{ uri: logo }} style={styles.uploadPreview} resizeMode="cover" />
              ) : (
                <>
                  <Icon name="image-outline" size={22} color={COLORS.green} />
                  <Text style={styles.uploadText}>Upload Logo</Text>
                </>
              )}
            </TouchableOpacity>
            {logo ? (
              <TouchableOpacity onPress={() => setLogo(null)} hitSlop={8}>
                <Text style={styles.removeLink}>Remove logo</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.field}>
            <Label n={3} optional>Business Banner</Label>
            <TouchableOpacity style={styles.uploadBox} activeOpacity={0.8} onPress={() => pickImage(setBanner)}>
              {banner ? (
                <Image source={{ uri: banner }} style={styles.uploadPreview} resizeMode="cover" />
              ) : (
                <>
                  <Icon name="images-outline" size={22} color={COLORS.green} />
                  <Text style={styles.uploadText}>Upload Banner</Text>
                </>
              )}
            </TouchableOpacity>
            {banner ? (
              <TouchableOpacity onPress={() => setBanner(null)} hitSlop={8}>
                <Text style={styles.removeLink}>Remove banner</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.field}>
            <Label n={4} required>Store Type</Label>
            <Dropdown
              {...dropdownProps(show('storeType'))}
              data={storeTypes}
              value={storeTypeId}
              placeholder={storeTypes.length ? 'Select Store Type' : 'No store types available'}
              disable={!storeTypes.length}
              onChange={(t) => setStoreTypeId(t.value)}
            />
            <Text style={styles.hint}>Products for this store type are added to the seller automatically.</Text>
          </View>

          {/* Business Category hidden for now (2026-11-06), same as Create Your Store's Store
              Category -- the store type's name is sent in its place (see submit).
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
          */}

          <View style={styles.field}>
            <Label n={5} required>{selfMode ? 'What Do You Sell?' : 'What Do They Sell?'}</Label>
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

          {/* ---- Owner details (Create Your Store: Business Details) ---- */}
          <Text style={styles.section}>Owner Details</Text>

          <View style={styles.field}>
            <Label n={6} required>Owner Name</Label>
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
            <Label n={7} required>Mobile Number</Label>
            <View style={[styles.input, styles.mobileRow, show('mobile') && styles.inputError]}>
              <Text style={styles.prefix}>+91</Text>
              <TextInput
                style={[styles.mobileInput, selfMode && styles.readOnly]}
                value={mobile}
                onChangeText={(v) => setMobile(v.replace(/\D/g, '').slice(0, 10))}
                placeholder="XXXXX XXXXX"
                placeholderTextColor="#9A9A9A"
                keyboardType="number-pad"
                maxLength={10}
                editable={!selfMode}
              />
            </View>
            {selfMode ? <Text style={styles.hint}>Your login number is used as the seller's number.</Text> : null}
          </View>

          <View style={styles.field}>
            <Label n={8} optional>Email Address</Label>
            <TextInput
              style={[styles.input, show('email') && styles.inputError]}
              value={email}
              onChangeText={setEmail}
              placeholder="Enter email address"
              placeholderTextColor="#9A9A9A"
              keyboardType="email-address"
              autoCapitalize="none"
              maxLength={255}
            />
          </View>

          {/* ---- Delivery area (Create Your Store: Delivery Area) ---- */}
          <Text style={styles.section}>Delivery Area</Text>

          <View style={styles.field}>
            <Label n={9} required>Shop Location</Label>
            <TextInput
              style={[styles.input, show('location') && styles.inputError]}
              value={location}
              onChangeText={setLocation}
              placeholder="Area / Locality"
              placeholderTextColor="#9A9A9A"
            />
            <TouchableOpacity
              style={[styles.mapSelectButton, show('pin') && styles.mapSelectError]}
              activeOpacity={0.7}
              onPress={() =>
                navigation.navigate('EcommerceMapSelection', {
                  // Back to whichever route this form is mounted as (Create Seller or self-register).
                  targetRoute: route.name,
                  initialCoordinates: latitude != null && longitude != null ? { latitude, longitude } : undefined,
                })
              }
            >
              <Icon name="location-outline" size={16} color={show('pin') ? COLORS.error : COLORS.green} />
              <Text style={[styles.mapSelectButtonText, show('pin') && { color: COLORS.error }]}>
                {latitude != null ? 'Shop location pinned — Change' : 'Pin the shop location on Maps *'}
              </Text>
            </TouchableOpacity>
            <Text style={styles.hint}>
              Riders get directions to this pin for pickup, and the delivery radius is measured from it.
            </Text>
          </View>

          {/* Delivery Coverage (2026-12-01): Within Delivery Radius (the km field, as before)
              or Across India (no radius). */}
          <DeliveryCoverageField
            style={styles.field}
            value={coverage}
            onChange={setCoverage}
            accent={COLORS.green}
            title={<Label n={10} required>Delivery Coverage</Label>}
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
              <Text style={styles.prefix}>km from shop</Text>
            </View>
          </DeliveryCoverageField>

          {/* Delivery Charge (2026-12-19): Within Delivery Radius -> the radius charge; Across
              India -> the Across India charge; both ticked -> one of each. */}
          <View style={styles.field}>
            <Label n={11} optional>Delivery Charge</Label>
            {usesRadius(coverage) ? (
              <>
                {usesIndia(coverage) ? <Text style={styles.subLabel}>Within Delivery Radius</Text> : null}
                <View style={[styles.input, styles.mobileRow]}>
                  <Text style={styles.prefix}>₹</Text>
                  <TextInput
                    style={styles.mobileInput}
                    value={charge}
                    onChangeText={(v) => setCharge(v.replace(/[^0-9.]/g, '').slice(0, 8))}
                    placeholder="Leave blank for free delivery"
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
                    placeholder="Leave blank for free delivery"
                    placeholderTextColor="#9A9A9A"
                    keyboardType="decimal-pad"
                  />
                </View>
              </>
            ) : null}
          </View>

          {/* Try & Buy -- renders nothing unless this store type supports it. */}
          <TryBuyConfigSection
            departments={tryBuyDepts}
            value={tryBuyValue}
            onChange={setTryBuyValue}
            loading={tryBuyLoading}
            accent={COLORS.green}
            common
          />

          <View style={styles.field}>
            <Label n={12} optional>Shop Timings</Label>
            <View style={styles.timingsRow}>
              <TouchableOpacity style={[styles.input, styles.timingField]} activeOpacity={0.8} onPress={() => setTimePicker('open')}>
                <Icon name="time-outline" size={16} color={COLORS.light} />
                <Text style={openTime ? styles.timingValue : styles.placeholder}>
                  {openTime ? to12h(openTime) : 'Opening Time'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.input, styles.timingField]} activeOpacity={0.8} onPress={() => setTimePicker('close')}>
                <Icon name="time-outline" size={16} color={COLORS.light} />
                <Text style={closeTime ? styles.timingValue : styles.placeholder}>
                  {closeTime ? to12h(closeTime) : 'Closing Time'}
                </Text>
              </TouchableOpacity>
            </View>
            {timePicker ? (
              <DateTimePicker
                value={(timePicker === 'open' ? openTime : closeTime) || timeSeed(timePicker === 'open' ? 9 : 21)}
                mode="time"
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={onTime}
              />
            ) : null}
          </View>

          <ReturnPolicyFields value={returns} onChange={setReturns} accent={COLORS.green} />

          <TouchableOpacity style={styles.termsRow} onPress={() => setAgreed(!agreed)} activeOpacity={0.7}>
            <View style={[styles.checkbox, agreed && styles.checkboxOn, show('terms') && styles.checkboxError]}>
              {agreed ? <Icon name="checkmark" size={14} color="#FFFFFF" /> : null}
            </View>
            <Text style={styles.termsText}>
              {selfMode ? 'I agree to Kwik Kart Seller Terms' : 'I confirm this seller agrees to Kwik Kart Seller Terms'}
            </Text>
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
              <Text style={styles.ctaText}>{selfMode ? 'REGISTER MY BUSINESS' : 'ADD SELLER'}</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: COLORS.background },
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
  section: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.green,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 6,
    marginBottom: 12,
  },
  field: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.dark, marginBottom: 8 },
  star: { color: COLORS.error },
  subLabel: { fontSize: 13, fontWeight: '600', color: COLORS.dark, marginBottom: 8 },
  subLabelGap: { marginTop: 12 },
  optional: { color: COLORS.light, fontWeight: '500' },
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
  hint: { fontSize: 12, color: COLORS.light, marginTop: 6 },
  readOnly: { color: COLORS.light },
  notice: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: COLORS.greenSoft,
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  noticeText: { flex: 1, fontSize: 12.5, color: COLORS.dark, lineHeight: 18 },
  uploadBox: {
    height: 110,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.green,
    borderRadius: 10,
    backgroundColor: COLORS.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    overflow: 'hidden',
  },
  uploadPreview: { width: '100%', height: '100%' },
  uploadText: { color: COLORS.green, fontWeight: '700', fontSize: 13 },
  removeLink: { color: COLORS.error, fontWeight: '600', fontSize: 12.5, marginTop: 8 },
  mapSelectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.green,
    backgroundColor: COLORS.greenSoft,
  },
  mapSelectError: { borderColor: COLORS.error, backgroundColor: '#FDECEC' },
  mapSelectButtonText: { fontSize: 13, fontWeight: '700', color: COLORS.green },
  multiline: { minHeight: 80 },
  selectText: { fontSize: 14, color: COLORS.dark },
  placeholder: { color: '#9A9A9A', fontSize: 14 },
  mobileRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 0 },
  prefix: { fontSize: 14, color: COLORS.dark, fontWeight: '600', marginHorizontal: 4 },
  mobileInput: { flex: 1, fontSize: 14, color: COLORS.dark, paddingVertical: 12 },
  timingsRow: { flexDirection: 'row', gap: 10 },
  timingField: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  timingValue: { fontSize: 14, color: COLORS.dark, fontWeight: '600' },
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
  termsText: { fontSize: 13, color: COLORS.dark, flex: 1 },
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
  dropdown: { paddingVertical: 0, height: 48 },
  dropdownList: { borderRadius: 10, overflow: 'hidden' },
  optText: { fontSize: 14, color: COLORS.dark },
});
