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
import { useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { Dropdown } from 'react-native-element-dropdown';
import { showToast, confirm } from '../../toast';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import * as vendorsApi from '../../../../api/endpoints/vendors';
import { isValidDeliveryRadius } from '../../location';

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

// Same field set/layout as the store tab's "Become a Vendor" self-registration
// (features/ecommerce/screens/vendor/VendorRegistrationForm.jsx), reused here for Manage
// Vendors > Create Vendor. Two differences from that screen: orgId is already known (this org's
// admin is filling it in, not picking one of theirs), and the vendor lands approved immediately
// instead of queued for Super Admin review — the admin is vouching for a vendor they know, not
// a stranger self-registering.
export default function AdminVendorRegistrationForm() {
  const navigation = useNavigation();
  const route = useRoute();
  const orgId = route.params?.orgId;
  const insets = useSafeAreaInsets();
  const [categories, setCategories] = useState([]);

  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [mobile, setMobile] = useState('');
  const [category, setCategory] = useState(null); // ecommerce_categories_t.name
  // store_types_t -- the server copies that type's Master Data products into this seller's
  // catalogue on create (ecommerceModel.autoPopulateDefaultProducts).
  const [storeTypes, setStoreTypes] = useState([]);
  const [storeTypeId, setStoreTypeId] = useState(null);
  const [location, setLocation] = useState('');
  // Store location (2026-10-01) -- set via MapSelection (same generic pick-a-point screen
  // CreateMatrimonyMeetupScreen uses), stored alongside the free-text Location above rather
  // than replacing it, same "seed, stay editable" convention that screen follows for
  // city/state. null until a pin is actually dropped -- optional, not required to submit.
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);
  const [sells, setSells] = useState('');
  const [freeDelivery, setFreeDelivery] = useState(null); // true | false | null
  const [radius, setRadius] = useState('');
  const [charge, setCharge] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [tried, setTried] = useState(false);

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
  // THIS route, so it arrives as route.params -- same consume-then-clear pattern as
  // CreateMatrimonyMeetupScreen's own effect.
  useEffect(() => {
    if (!route?.params?.selectedCoordinates) return;
    const { selectedAddress, selectedCoordinates } = route.params;
    setLatitude(selectedCoordinates.latitude);
    setLongitude(selectedCoordinates.longitude);
    setLocation((cur) => selectedAddress || cur);
    navigation.setParams({
      selectedAddress: undefined,
      selectedCoordinates: undefined,
      selectedCity: undefined,
      selectedState: undefined,
      selectedPincode: undefined,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params?.selectedCoordinates]);

  const mobileDigits = mobile.replace(/\D/g, '');
  const errors = {
    businessName: !businessName.trim(),
    ownerName: !ownerName.trim(),
    mobile: mobileDigits.length !== 10,
    category: !category,
    // Only once the list has loaded -- a failed load mustn't block adding a seller.
    storeType: storeTypes.length > 0 && !storeTypeId,
    location: !location.trim(),
    sells: !sells.trim(),
    radius: !isValidDeliveryRadius(radius), // required (2026-10-05) -- see the field below
    terms: !agreed,
  };
  const invalid = Object.values(errors).some(Boolean);
  const show = (k) => tried && errors[k];

  const submit = async () => {
    setTried(true);
    if (invalid) return showToast('Please fill all required fields');
    setSubmitting(true);
    try {
      await vendorsApi.create(orgId, {
        business_name: businessName.trim(),
        contact_name: ownerName.trim(),
        mobile: mobileDigits,
        category,
        store_type_id: storeTypeId || undefined,
        address: location.trim(),
        latitude: latitude ?? undefined,
        longitude: longitude ?? undefined,
        products_offered: sells.trim(),
        free_delivery: freeDelivery,
        delivery_radius_km: radius.trim() || undefined,
        delivery_charge: freeDelivery === false ? charge.trim() || undefined : undefined,
        terms_accepted: true,
        auto_approve: true,
      });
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
        <Text style={styles.headerTitle}>Create Seller</Text>
        <View style={styles.backButton} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scroll}
        >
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
                style={styles.mobileInput}
                value={mobile}
                onChangeText={(v) => setMobile(v.replace(/\D/g, '').slice(0, 10))}
                placeholder="XXXXX XXXXX"
                placeholderTextColor="#9A9A9A"
                keyboardType="number-pad"
                maxLength={10}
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
            <Label n={5} required>Store Type</Label>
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

          <View style={styles.field}>
            <Label n={6} required>Location</Label>
            <TextInput
              style={[styles.input, show('location') && styles.inputError]}
              value={location}
              onChangeText={setLocation}
              placeholder="Area / Locality"
              placeholderTextColor="#9A9A9A"
            />
            <TouchableOpacity
              style={styles.mapSelectButton}
              activeOpacity={0.7}
              onPress={() =>
                navigation.navigate('EcommerceMapSelection', {
                  targetRoute: 'AdminVendorCreate',
                  initialCoordinates: latitude != null && longitude != null ? { latitude, longitude } : undefined,
                })
              }
            >
              <Icon name="location-outline" size={14} color={COLORS.green} />
              <Text style={styles.mapSelectButtonText}>
                {latitude != null ? 'Store Location Selected — Change' : 'Select Store Location on Maps'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.field}>
            <Label n={7} required>What Do They Sell?</Label>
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
            <Label n={8}>Free Home Delivery</Label>
            <View style={styles.radioGroup}>
              <Radio label="Yes" on={freeDelivery === true} onPress={() => setFreeDelivery(true)} />
              <Radio label="No" on={freeDelivery === false} onPress={() => setFreeDelivery(false)} />
            </View>
          </View>

          <View style={styles.field}>
            {/* Delivery radius (2026-10-05): how far from the STORE's location this seller
                delivers. Required -- it decides Super Mart serviceability (utils/serviceability.js
                on the server, which requires it too: above 0, under 1000 km). */}
            <Label n={9} required>Delivery Radius</Label>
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
          </View>

          {freeDelivery === false ? (
            <View style={styles.field}>
              <Label n={10}>Delivery Charge</Label>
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
            </View>
          ) : null}

          <TouchableOpacity style={styles.termsRow} onPress={() => setAgreed(!agreed)} activeOpacity={0.7}>
            <View style={[styles.checkbox, agreed && styles.checkboxOn, show('terms') && styles.checkboxError]}>
              {agreed ? <Icon name="checkmark" size={14} color="#FFFFFF" /> : null}
            </View>
            <Text style={styles.termsText}>I confirm this seller agrees to Utsav Seller Terms</Text>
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
              <Text style={styles.ctaText}>ADD SELLER</Text>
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
  field: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.dark, marginBottom: 8 },
  star: { color: COLORS.error },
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
  mapSelectButton: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  mapSelectButtonText: { fontSize: 12.5, fontWeight: '600', color: COLORS.green },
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
