import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Image,
  ImageBackground,
  StatusBar,
  Dimensions,
  ActivityIndicator,
  Platform,
  PermissionsAndroid,
  Keyboard,
  Alert,
} from 'react-native';
import Geolocation from 'react-native-geolocation-service';
import StoreTimePickerModal from '../../components/StoreTimePickerModal';
import DeliveryCoverageField, {
  COVERAGE_INDIA,
  COVERAGE_RADIUS,
  deliveryAreaPayload,
} from '../../components/DeliveryCoverageField';
import IndiaDeliverySettings from '../../components/IndiaDeliverySettings';
import { INDIA_DELIVERY_DAYS, indiaChargeError, usesIndia } from '../../deliveryCoverage';
import MapView, { Marker, Circle, PROVIDER_GOOGLE } from 'react-native-maps';
import { GOOGLE_MAPS_API_KEY } from '@env';
import { launchImageLibrary } from 'react-native-image-picker';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Feather from 'react-native-vector-icons/Feather';
import { Dropdown } from 'react-native-element-dropdown';
import * as orgsApi from '../../../../api/endpoints/orgs';
import * as vendorsApi from '../../../../api/endpoints/vendors';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import * as tryBuyApi from '../../../../api/endpoints/tryBuy';
import TryBuyConfigSection, {
  supportedDepartments,
  validateTryBuy,
  toTryBuySettings,
} from '../../components/TryBuyConfigSection';
import { showToast } from '../../toast';
import ReturnPolicyFields from '../../components/ReturnPolicyFields';
import { emptyReturnSettings, returnSettingsError, returnSettingsPayload } from '../../returnSettings';
import { MART_ORG_TYPE } from '../../../../config/config';
import { showStoreExists, storeForNumber } from '../../createStoreGuard';

const { width } = Dimensions.get('window');

const COLORS = {
  primaryGreen: '#641E32',
  darkGreenBtn: '#641E32',
  lightGreenBg: '#EEE4D6',
  stepCompletedGreen: '#641E32',
  border: '#EADFD0',
  inputBg: '#FFFFFF',
  textDark: '#641E32',
  textSecondary: '#7D6F70',
  textMuted: '#7D6F70',
  white: '#FFFFFF',
};

const MIN_RADIUS = 1;
const MAX_RADIUS = 20;
const RADIUS_MARKS = [1, 5, 10, 15, 20];

// Date (picker) -> "18:30" (server, vendors_t.open_time/close_time) -- same format
// VendorFormScreen's own Shop Timings fields send. Also how the saved draft stores them.
const toHHMM = (d) =>
  d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : null;

// "18:30" (saved draft) -> Date for the picker, or null.
const fromHHMM = (s) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || ''));
  if (!m) return null;
  const d = new Date();
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return d;
};

const isDataUri = (v) => typeof v === 'string' && v.startsWith('data:');

// Date -> "9:30 AM", for display only (the server still gets toHHMM's 24-hour "09:30").
const to12h = (d) => {
  if (!d) return null;
  const h = d.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};

const STEPS = [
  { id: 1, label: 'Store Info' },
  { id: 2, label: 'Business Details' },
  { id: 3, label: 'Delivery Area' },
  { id: 4, label: 'Review' },
];

export default function CreateStoreOnboardingScreen({ navigation }) {
  const insets = useSafeAreaInsets();

  // Keyboard: RN 0.83 forces edge-to-edge on Android, so the manifest's adjustResize is ignored
  // and the keyboard just overlays the form. Same fix as components/ui/FormScreen (window
  // coordinates + a tracked scroll offset), minus its KeyboardAvoidingView -- that would shrink
  // the full-screen ImageBackground on every keyboard open. Instead the scroll content gets the
  // keyboard's height as extra bottom room, and the focused field is scrolled up above it.
  const scrollRef = useRef(null);
  const scrollY = useRef(0);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => {
      setKeyboardHeight(e.endCoordinates.height);
      const focused = TextInput.State.currentlyFocusedInput?.();
      if (focused == null) return;
      const keyboardTop = e.endCoordinates.screenY;
      // Wait a frame-or-two for the extra bottom padding to lay out, or the last fields on a
      // step have nothing below them to scroll into.
      setTimeout(() => {
        focused.measureInWindow?.((_x, y, _w, height) => {
          const overlap = y + height + 24 - keyboardTop;
          if (overlap > 0) {
            scrollRef.current?.scrollTo({ y: scrollY.current + overlap, animated: true });
          }
        });
      }, 60);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // Logged-in profile — prefills the owner details (editable) on the Business Details step.
  const user = useSelector((s) => s.auth.user);
  const [currentStep, setCurrentStep] = useState(1);
  const [creating, setCreating] = useState(false);
  // Saving the current step's draft before moving on (Next) -- see saveDraft below.
  const [savingStep, setSavingStep] = useState(false);
  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [storeTypes, setStoreTypes] = useState([]);
  const [storeTypesLoading, setStoreTypesLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [areaSearch, setAreaSearch] = useState('');
  const [areaSuggestions, setAreaSuggestions] = useState([]);
  const [radiusTrackWidth, setRadiusTrackWidth] = useState(0);

  // Form State
  const [formData, setFormData] = useState({
    storeName: '',
    storeTypeId: null, // store_types_t id -> vendors_t.store_type_id
    storeCategory: '',
    logoUri: null, // data URI, sent as organizations_t.logo after creation
    bannerUri: null, // data URI, sent as organizations_t.banner_image after creation
    businessType: 'Individual', // 'Individual' | 'Company' -- field hidden, kept at its default
    ownerName: user?.name || '',
    phone: String(user?.mobile || '').replace(/\D/g, '').slice(-10),
    email: user?.email || '',
    gstNumber: '',
    businessAddress: '',
    city: '',
    state: '',
    pincode: '',
    latitude: null,
    longitude: null,
    serviceType: 'Home Delivery', // 'Home Delivery' | 'Self Pickup' -- field hidden, kept at its default
    deliveryRadius: '5', // km, typed (text field, 2026-10-15) -- read through radiusKm
    // 'radius' (Within Delivery Radius, the km above) | 'india' (Across India, no radius) -- 2026-12-01.
    deliveryCoverage: COVERAGE_RADIUS,
    // Across India delivery charge (2026-12-18) -- separate from deliveryCharge (Within Radius).
    indiaDeliveryCharge: '',
    deliveryArea: '',
    deliveryLatitude: null,
    deliveryLongitude: null,
    minOrderAmount: '200',
    // Replaces the old Free/Fixed/Distance Based chip-select (client, 2026-09-30) -- a plain
    // ₹ amount instead; empty/0 means free delivery, same as picking "Free Delivery" used to.
    deliveryCharge: '',
    // Delivery/shop timings (2026-10-01) -- same vendors_t.open_time/close_time VendorFormScreen's
    // own Shop Timings fields edit; optional here too, Date | null (see toDate/toHHMM above).
    openTime: null,
    closeTime: null,
    // Return settings -- part of formData so the draft keeps them.
    returns: emptyReturnSettings(),
  });

  // Which of openTime/closeTime the native clock picker below is currently open for -- 'open' |
  // 'close' | null, same pattern as the date-range screens' own `picker` state.
  const [timePicker, setTimePicker] = useState(null);

  // Try & Buy (2026-11-21): the chosen store type's departments, and the per-department on/off +
  // delivery charge. Shown only for departments the server marks as supporting it (their
  // vertical has the Try & Buy attribute). Saved right after the seller row is created.
  const [tryBuyDepts, setTryBuyDepts] = useState([]);
  const [tryBuyLoading, setTryBuyLoading] = useState(false);
  const [tryBuyValue, setTryBuyValue] = useState({});

  useEffect(() => {
    const storeTypeId = formData.storeTypeId;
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
        // Keep what was already entered for departments that are still offered.
        setTryBuyValue((prev) => {
          const next = {};
          supportedDepartments(depts).forEach((d) => {
            next[d.id] = prev[d.id] || { enabled: false, charge: '' };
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
  }, [formData.storeTypeId]);

  // user.email can still be hydrating (fetchMe/verifyOtp) when this screen first mounts, so the
  // formData initializer above can miss it and Step 2's Email field opens blank even though the
  // profile already has one (CompleteProfileScreen). Patch it in once it arrives -- but only if
  // the user hasn't already typed something of their own into the field.
  useEffect(() => {
    if (!user?.email) return;
    setFormData((prev) => (prev.email.trim() ? prev : { ...prev, email: user.email }));
  }, [user?.email]);

  // Platform-wide ecommerce_categories_t — no org exists yet, so the list is unscoped.
  useEffect(() => {
    ecommerceApi
      .listCategories()
      .then((res) => {
        const list = (res.data.categories || []).map((c) => ({ label: c.name, value: c.name }));
        setCategories(list);
        // Default pick disabled while the Store Category field is hidden (it'd be sent unseen).
        // setFormData((prev) => (prev.storeCategory || !list.length ? prev : { ...prev, storeCategory: list[0].value }));
      })
      .catch(() => setCategories([]))
      .finally(() => setCategoriesLoading(false));
  }, []);

  // Super-Admin-managed store_types_t. No default pick -- the owner chooses one.
  useEffect(() => {
    ecommerceApi
      .listStoreTypes()
      .then((res) => setStoreTypes((res.data.store_types || []).map((t) => ({ label: t.name, value: t.id }))))
      .catch(() => setStoreTypes([]))
      .finally(() => setStoreTypesLoading(false));
  }, []);

  const cityFrom = (components = []) =>
    components.find((c) => c.types.includes('locality'))?.long_name ||
    components.find((c) => c.types.includes('administrative_area_level_2'))?.long_name ||
    '';

  // Address fields from one geocode result. Google often puts a plus code first ("27FM+HP3,
  // Bheemasingi, ...") -- useless as a postal address -- so skip plus_code results and strip a
  // leading plus code from whatever is left.
  const addressFrom = (results = []) => {
    const place = results.find((r) => !r.types?.includes('plus_code')) || results[0];
    if (!place) return null;
    const comp = (type) => place.address_components.find((c) => c.types.includes(type))?.long_name || '';
    return {
      businessAddress: place.formatted_address.replace(/^[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3}[,\s]+/i, ''),
      city: cityFrom(place.address_components),
      state: comp('administrative_area_level_1'),
      pincode: comp('postal_code'),
    };
  };

  const geocodeAddress = async (latitude, longitude) => {
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${GOOGLE_MAPS_API_KEY}`,
    );
    const data = await res.json();
    return data.status === 'OK' ? addressFrom(data.results) : null;
  };

  // The store's address follows its Store Location pin (2026-10-14): the Business Address field
  // was removed (2026-10-03), so the only source used to be the GPS prefill on open -- which fails
  // silently (permission denied, location off, resumed draft) and left stores with no address.
  // The pin is always set for a delivery store, and it IS the store's place. Latest pin wins.
  const [addressLookup, setAddressLookup] = useState('idle'); // idle | loading | failed
  const addressSeq = useRef(0);
  useEffect(() => {
    const { deliveryLatitude: lat, deliveryLongitude: lng } = formData;
    if (lat == null || lng == null) return;
    const seq = ++addressSeq.current;
    setAddressLookup('loading');
    // Drop the previous address first: it belonged to another spot, and must never be saved for
    // this pin (createStore looks the pin up again if this one doesn't land).
    setFormData((prev) => ({ ...prev, businessAddress: '', city: '', state: '', pincode: '' }));
    geocodeAddress(lat, lng)
      .then((addr) => {
        if (seq !== addressSeq.current) return;
        if (!addr) return setAddressLookup('failed');
        setFormData((prev) => ({ ...prev, ...addr, latitude: lat, longitude: lng }));
        setAddressLookup('idle');
      })
      .catch(() => seq === addressSeq.current && setAddressLookup('failed'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.deliveryLatitude, formData.deliveryLongitude]);

  // Delivery centre + radius; the area search is Google Places autocomplete, as in
  // matrimony/MapSelectionScreen.
  const setDeliveryCenter = (latitude, longitude, area) =>
    setFormData((prev) => ({ ...prev, deliveryArea: area, deliveryLatitude: latitude, deliveryLongitude: longitude }));

  const searchDeliveryArea = async (text) => {
    setAreaSearch(text);
    if (text.trim().length < 2) return setAreaSuggestions([]);
    try {
      const res = await fetch(
        `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(
          text,
        )}&key=${GOOGLE_MAPS_API_KEY}&components=country:in`,
      );
      const data = await res.json();
      setAreaSuggestions(data.status === 'OK' ? data.predictions : []);
    } catch (e) {
      setAreaSuggestions([]);
    }
  };

  const selectDeliveryArea = async (item) => {
    setAreaSearch(item.description);
    setAreaSuggestions([]);
    Keyboard.dismiss();
    try {
      const res = await fetch(
        `https://maps.googleapis.com/maps/api/place/details/json?place_id=${item.place_id}&fields=geometry,formatted_address&key=${GOOGLE_MAPS_API_KEY}`,
      );
      const data = await res.json();
      const loc = data.result?.geometry?.location;
      if (data.status !== 'OK' || !loc) throw new Error(data.status);
      setDeliveryCenter(loc.lat, loc.lng, item.structured_formatting?.main_text || item.description);
    } catch (e) {
      showToast('Could not load that location, please try another');
    }
  };

  // Same GPS + Google reverse-geocode approach as matrimony/MapSelectionScreen. `silent` is the
  // on-open prefill (fills both the business address and the delivery centre); failures there
  // just leave the fields for the user to fill. `target` picks which one a button press fills.
  const fillCurrentLocation = async ({ silent = false, target = 'business' } = {}) => {
    // Android 12+ lets the user grant "Approximate" instead of "Precise" location -- a valid
    // choice that reads as "I allowed location" to the user, but requesting FINE alone comes
    // back denied in that case even though COARSE was granted, so the fetch silently did
    // nothing. Request both and accept either, only asking for GPS-grade accuracy when FINE
    // actually came through (2026-09-30).
    let hasFineLocation = true;
    if (Platform.OS === 'android') {
      const granted = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
      ]).catch(() => null);
      hasFineLocation = granted?.[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED;
      const hasCoarseLocation = granted?.[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] === PermissionsAndroid.RESULTS.GRANTED;
      if (!hasFineLocation && !hasCoarseLocation) {
        if (!silent) showToast('Location permission is required to detect your location');
        return;
      }
    }
    setLocating(true);
    Geolocation.getCurrentPosition(
      async ({ coords: { latitude, longitude } }) => {
        try {
          const res = await fetch(
            `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${GOOGLE_MAPS_API_KEY}`,
          );
          const data = await res.json();
          const place = data.status === 'OK' ? data.results?.[0] : null;
          if (!place) throw new Error(data.status);
          const addr = addressFrom(data.results);
          const city = addr.city;
          const area =
            place.address_components.find((c) => c.types.includes('sublocality'))?.long_name || city;
          setFormData((prev) => {
            const next = { ...prev };
            if (silent || target === 'business') {
              // On open, never overwrite an address the user already started typing.
              next.businessAddress =
                silent && prev.businessAddress.trim() ? prev.businessAddress : addr.businessAddress;
              next.city = city;
              next.state = addr.state;
              next.pincode = addr.pincode;
              next.latitude = latitude;
              next.longitude = longitude;
            }
            if ((silent && prev.deliveryLatitude == null) || target === 'delivery') {
              next.deliveryArea = area;
              next.deliveryLatitude = latitude;
              next.deliveryLongitude = longitude;
            }
            return next;
          });
          if (target === 'delivery') setAreaSearch('');
        } catch (e) {
          if (!silent) showToast('Could not fetch the address for your location');
        } finally {
          setLocating(false);
        }
      },
      (error) => {
        setLocating(false);
        if (silent) return;
        if (error.code === 1) showToast('Location permission is required to detect your location');
        else if (error.code === 3) showToast('Could not get your location in time, please try again');
        else showToast("Turn on Location in your phone's settings");
      },
      { enableHighAccuracy: hasFineLocation, timeout: 15000, maximumAge: 10000 },
    );
  };

  // Saved progress (2026-10-05): every Next stores the form as a server draft
  // (/ecommerce/store-draft, one per user), so leaving part-way -- app closed, phone switched,
  // network gone -- reopens here at the same step with everything filled. On open, offer to
  // continue it or start over. The on-open GPS prefill only runs for a fresh start: it would
  // otherwise overwrite the saved address/location.
  const restoreDraft = (draft) => {
    const d = draft.data || {};
    setFormData((prev) => {
      const next = { ...prev };
      Object.keys(d).forEach((k) => {
        if (k in prev && d[k] !== undefined) next[k] = d[k];
      });
      next.openTime = fromHHMM(d.openTime);
      next.closeTime = fromHHMM(d.closeTime);
      next.deliveryRadius = Number(d.deliveryRadius) ? String(d.deliveryRadius) : prev.deliveryRadius;
      return next;
    });
    setCurrentStep(Math.min(4, Math.max(1, draft.step || 1)));
  };

  useEffect(() => {
    let alive = true;
    ecommerceApi
      .getStoreDraft()
      .then((res) => {
        const draft = res.data?.draft;
        if (!alive) return;
        if (!draft) return fillCurrentLocation({ silent: true });
        const name = draft.data?.storeName?.trim();
        Alert.alert(
          'Continue setting up your store?',
          `You have unfinished setup${name ? ` for "${name}"` : ''}. Continue where you left off, or start over.`,
          [
            {
              text: 'Start over',
              style: 'destructive',
              onPress: () => {
                ecommerceApi.deleteStoreDraft().catch(() => {});
                fillCurrentLocation({ silent: true });
              },
            },
            { text: 'Continue', onPress: () => restoreDraft(draft) },
          ],
          { cancelable: false },
        );
      })
      // No draft service (offline / old backend): behave exactly as before.
      .catch(() => alive && fillCurrentLocation({ silent: true }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Delivery radius is a typed km value now (client, 2026-10-15) -- the range slider below is
  // commented out for the time being. radiusKm is the number; 0 while the field is empty/invalid.
  const radiusKm = Number(formData.deliveryRadius) > 0 ? Number(formData.deliveryRadius) : 0;
  const mapRadiusKm = radiusKm || MIN_RADIUS; // keeps the map zoom sane while the field is empty
  // Across India (2026-12-01): no radius -- the map shows just the store pin.
  const acrossIndia = formData.deliveryCoverage === COVERAGE_INDIA;
  // Across India on -- alone, or together with the radius (2026-12-19: both at once).
  const indiaOn = usesIndia(formData.deliveryCoverage);
  const bothOn = indiaOn && !acrossIndia;
  const onRadiusText = (val) => {
    // digits and one decimal point, e.g. 2.5
    const clean = val.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
    setFormData((prev) => ({ ...prev, deliveryRadius: clean }));
  };
  // const radiusPct = ((formData.deliveryRadius - MIN_RADIUS) / (MAX_RADIUS - MIN_RADIUS)) * 100;
  // const setRadiusFromX = (x) => {
  //   if (!radiusTrackWidth) return;
  //   const ratio = Math.min(1, Math.max(0, x / radiusTrackWidth));
  //   const km = Math.round(MIN_RADIUS + ratio * (MAX_RADIUS - MIN_RADIUS));
  //   setFormData((prev) => (prev.deliveryRadius === km ? prev : { ...prev, deliveryRadius: km }));
  // };

  // First problem on a step, or null — gates Next per step, and createStore re-checks all of
  // them (jumping back to the offending step) since the Review step can be reached with edits.
  const stepError = (step) => {
    if (step === 1) {
      if (!formData.storeName.trim()) return 'Store name is required';
      // Only enforced once the list has loaded -- a failed load mustn't block creating a store.
      if (storeTypes.length && !formData.storeTypeId) return 'Please select a store type';
      // Store Category field is hidden for now -- see the commented-out block in step 1.
      // if (!formData.storeCategory) return 'Please select a store category';
    }
    if (step === 2) {
      if (!formData.ownerName.trim()) return 'Owner name is required';
      if (!/^[6-9]\d{9}$/.test(formData.phone.trim())) return 'Enter a valid 10-digit phone number';
      if (formData.email.trim() && !/^\S+@\S+\.\S+$/.test(formData.email.trim())) return 'Enter a valid email address';
      // Business address check removed with its field (client, 2026-10-03).
      // if (!formData.businessAddress.trim()) return 'Business address is required';
    }
    if (step === 3 && formData.serviceType === 'Home Delivery' && formData.deliveryLatitude == null) {
      return 'Set your delivery area — search for it or use your current location';
    }
    if (step === 3 && formData.serviceType === 'Home Delivery' && !acrossIndia && !(radiusKm > 0 && radiusKm < 1000)) {
      return 'Enter a delivery radius in km (more than 0)';
    }
    if (step === 3 && formData.serviceType === 'Home Delivery' && indiaOn) {
      const indiaError = indiaChargeError(formData.indiaDeliveryCharge);
      if (indiaError) return indiaError;
    }
    if (step === 3) {
      const tryBuyError = validateTryBuy(tryBuyDepts, tryBuyValue, true);
      if (tryBuyError) return tryBuyError;
      const returnsError = returnSettingsError(formData.returns);
      if (returnsError) return returnsError;
    }
    return null;
  };

  // Stores the whole form as this user's draft, to resume on `resumeStep`. A newly picked
  // logo/banner (still a data URI) goes top-level so the backend uploads it to S3; the saved
  // draft hands back its URL, which replaces the data URI here so it's never uploaded twice.
  const saveDraft = async (resumeStep) => {
    const { logoUri, bannerUri, openTime, closeTime, ...rest } = formData;
    const body = {
      step: resumeStep,
      data: {
        ...rest,
        openTime: toHHMM(openTime),
        closeTime: toHHMM(closeTime),
        logoUri: isDataUri(logoUri) ? undefined : logoUri,
        bannerUri: isDataUri(bannerUri) ? undefined : bannerUri,
      },
    };
    if (isDataUri(logoUri)) body.logo = logoUri;
    if (isDataUri(bannerUri)) body.banner_image = bannerUri;
    const res = await ecommerceApi.saveStoreDraft(body);
    const saved = res.data?.draft?.data || {};
    setFormData((prev) => ({
      ...prev,
      logoUri: prev.logoUri === logoUri && saved.logoUri ? saved.logoUri : prev.logoUri,
      bannerUri: prev.bannerUri === bannerUri && saved.bannerUri ? saved.bannerUri : prev.bannerUri,
    }));
  };

  // Next = validate this step, save the progress, then move on. Nothing is lost if saving
  // fails: the user stays on the step and can retry.
  const nextStep = async () => {
    const err = stepError(currentStep);
    if (err) return showToast(err);
    if (currentStep >= 4 || savingStep) return;
    setSavingStep(true);
    try {
      // One store per mobile number (2026-11-03): the owner number entered on this step must
      // not already have a store. Stays on step 2 so they can change it. If the check itself
      // fails (offline / older backend), carry on -- creating the store re-checks (409).
      if (currentStep === 2) {
        const existing = await storeForNumber(formData.phone.trim()).catch(() => null);
        if (existing) return showStoreExists(existing);
      }
      await saveDraft(currentStep + 1);
      setCurrentStep((prev) => prev + 1);
    } catch (e) {
      // e.status is set only when the server answered -- then its message is the real reason
      // (e.g. a 500 from the DB, 400 bad image), not a connection problem.
      showToast(
        e?.status
          ? `Couldn't save your progress: ${e.message}`
          : "Couldn't save your progress. Check your connection and try again.",
      );
    } finally {
      setSavingStep(false);
    }
  };

  const prevStep = () => {
    if (currentStep > 1) setCurrentStep((prev) => prev - 1);
    else navigation?.goBack();
  };

  const pickImage = async (field) => {
    try {
      const r = await launchImageLibrary({
        mediaType: 'photo',
        includeBase64: true,
        maxWidth: 1080,
        maxHeight: 1080,
        quality: 0.7,
      });
      const asset = r.assets?.[0];
      if (!asset?.base64) return;
      setFormData((prev) => ({
        ...prev,
        [field]: `data:${asset.type || 'image/jpeg'};base64,${asset.base64}`,
      }));
    } catch (e) {
      showToast('Could not open the image picker');
    }
  };

  const createStore = async () => {
    for (const step of [1, 2, 3]) {
      const err = stepError(step);
      if (err) {
        setCurrentStep(step);
        return showToast(err);
      }
    }
    if (creating) return;
    setCreating(true);
    const storeName = formData.storeName.trim();
    const homeDelivery = formData.serviceType === 'Home Delivery';
    // Org map pin: the business address's location, else the delivery centre.
    // Store pin = the Store Location picked on the map in step 3 (2026-10-03): it is the delivery
    // origin every vendor's radius is measured from, so it must be the place the admin chose --
    // not the GPS-derived business address, which is only the fallback when nothing was picked.
    const pinLat = formData.deliveryLatitude ?? formData.latitude;
    const pinLng = formData.deliveryLatitude != null ? formData.deliveryLongitude : formData.longitude;
    try {
      // Last chance for an address (2026-10-14): the pin lookup may still be running or have
      // failed (no network then) -- try once more rather than create a store with none.
      let addr = {
        businessAddress: formData.businessAddress.trim(),
        city: formData.city,
        state: formData.state,
        pincode: formData.pincode,
      };
      if (!addr.businessAddress && pinLat != null) {
        const found = await geocodeAddress(pinLat, pinLng).catch(() => null);
        if (found) addr = found;
      }
      const orgRes = await orgsApi.createOrg({
        org_type: MART_ORG_TYPE,
        org_name: storeName,
        // Store Category is hidden for now -- the store type's name stands in for it.
        about: formData.storeCategory || storeTypes.find((t) => t.value === formData.storeTypeId)?.label || undefined,
        address: addr.businessAddress || undefined,
        city: addr.city || undefined,
        state: addr.state || undefined,
        pincode: addr.pincode || undefined,
        contact_number: formData.phone.trim(),
        contact_email: formData.email.trim() || undefined,
        ...(pinLat != null ? { latitude: pinLat, longitude: pinLng } : {}),
      });
      const org = orgRes.data.org || orgRes.data;
      const orgId = org.id;
      if (formData.logoUri || formData.bannerUri) {
        await orgsApi
          .updateOrg(orgId, {
            ...(formData.logoUri ? { logo: formData.logoUri } : {}),
            ...(formData.bannerUri ? { banner_image: formData.bannerUri } : {}),
          })
          .catch(() => {});
      }
      // The creator is also this store's first seller (vendors_t) — same fields as the
      // vendor self-registration form. `mobile` is required by the backend (it links the
      // vendor to this login); auto-approved since the creator is the org admin.
      const vendorId = await vendorsApi
        .create(orgId, {
          business_name: storeName,
          category: formData.storeCategory || storeTypes.find((t) => t.value === formData.storeTypeId)?.label || undefined,
          products_offered: formData.storeCategory || undefined,
          store_type_id: formData.storeTypeId || undefined,
          // The seller picks their catalogue next (StoreCatalogSetup, pre-ticking the store
          // type's defaults), so the backend's blanket copy of those defaults is skipped.
          skip_auto_populate: formData.storeTypeId ? true : undefined,
          contact_name: formData.ownerName.trim(),
          mobile: formData.phone.trim(),
          email: formData.email.trim() || undefined,
          address: addr.businessAddress || undefined,
          city: addr.city || undefined,
          // The store's map pin is also this seller's shop pin (2026-11-06): the Delivery Partner
          // app's pickup directions go to vendors_t.latitude/longitude, which was left empty.
          ...(pinLat != null ? { latitude: pinLat, longitude: pinLng } : {}),
          // The store logo doubles as the seller's shop photo (VendorProfile/VendorHome show
          // vendors_t.image_url, not the org logo) -- an S3 URL from the draft save, or a data
          // URI the backend uploads, same as VendorFormScreen sends.
          image_url: formData.logoUri || undefined,
          // ...and the store banner its seller banner (2026-11-06, vendors_t.banner_image), so the
          // owner's seller has the same logo + banner as a seller added through Create Seller.
          banner_image: formData.bannerUri || undefined,
          free_delivery: homeDelivery && !Number(formData.deliveryCharge),
          ...(homeDelivery && indiaOn
            ? {
                ...deliveryAreaPayload(formData.deliveryCoverage, radiusKm),
                india_delivery_charge: String(formData.indiaDeliveryCharge ?? '').trim(),
              }
            : { delivery_radius_km: homeDelivery ? radiusKm : 0 }),
          // Across India has no seller delivery charge -- it's calculated from each customer's address.
          delivery_charge:
            homeDelivery && !acrossIndia && Number(formData.deliveryCharge) ? Number(formData.deliveryCharge) : undefined,
          open_time: toHHMM(formData.openTime) || undefined,
          close_time: toHHMM(formData.closeTime) || undefined,
          terms_accepted: true,
          auto_approve: true,
          ...returnSettingsPayload(formData.returns),
        })
        .then((res) => res.data?.id || null)
        .catch((e) => {
          // Shouldn't block the store itself, which now exists — the admin can register as a
          // vendor afterwards from the Sidebar's store admin.
          showToast(`Store created, but seller setup failed: ${e.message}`);
          return null;
        });
      // Try & Buy per department (2026-11-21) -- validated in step 3, re-validated by the server.
      if (vendorId && supportedDepartments(tryBuyDepts).length) {
        await tryBuyApi
          .saveStoreSettings(vendorId, toTryBuySettings(tryBuyDepts, tryBuyValue))
          .catch((e) =>
            showToast(`Store created, but Try & Buy settings weren't saved (${e.message}). Set them from Edit Store.`),
          );
      }
      // The store exists now -- its draft is done with (the backend also drops it on create).
      ecommerceApi.deleteStoreDraft().catch(() => {});
      // SuccessFullyJoined sets activeOrgId on "Continue" (see there for why not here).
      const successParams = {
        created: true,
        org: {
          ...org,
          id: orgId,
          org_name: storeName,
          city: org.city || formData.city,
          state: org.state || formData.state,
          logo: formData.logoUri || org.logo,
        },
      };
      // With a store type and a seller row, the seller first chooses what they sell from that
      // store type's master data; StoreCatalogSetup then continues to SuccessFullyJoined.
      if (vendorId && formData.storeTypeId) {
        navigation.replace('StoreCatalogSetup', { vendorId, onboarding: true, successParams });
      } else {
        navigation.replace('SuccessFullyJoined', successParams);
      }
    } catch (e) {
      // Same KYC gate as creating an Utsav (CreateEventReviewScreen): the first org is free,
      // every later one needs a verified creator.
      // One store per mobile number (2026-11-02; the store's own number since 2026-11-03).
      // Back to the owner-details step to change the number -- the rest of the form is kept.
      if (e.status === 409 && e.payload?.code === 'STORE_EXISTS') {
        return showStoreExists(e.payload.store, () => setCurrentStep(2));
      }
      if (e.status === 403 && e.payload?.code === 'kyc_required') {
        showToast('Verify your identity to create another store');
        return navigation.navigate('KycBasicDetails', {});
      }
      showToast(e.message);
    } finally {
      setCreating(false);
    }
  };

  // Reusable Step Indicator Bar
  const renderStepIndicator = () => (
    <View style={styles.stepIndicatorRow}>
      {STEPS.map((step, index) => {
        const isCompleted = step.id < currentStep;
        const isActive = step.id === currentStep;

        return (
          <React.Fragment key={step.id}>
            <View style={styles.stepItemCol}>
              <View
                style={[
                  styles.stepCircle,
                  (isActive || isCompleted) && styles.stepCircleActive,
                ]}
              >
                {isCompleted ? (
                  <Feather name="check" size={12} color={COLORS.white} />
                ) : (
                  <Text
                    style={[
                      styles.stepCircleNumber,
                      isActive && styles.stepCircleNumberActive,
                    ]}
                  >
                    {step.id}
                  </Text>
                )}
              </View>
              <Text
                style={[
                  styles.stepLabelText,
                  isActive && styles.stepLabelTextActive,
                ]}
                numberOfLines={1}
              >
                {step.label}
              </Text>
            </View>
            {index < STEPS.length - 1 && (
              <View
                style={[
                  styles.stepConnectorLine,
                  step.id < currentStep && styles.stepConnectorLineActive,
                ]}
              />
            )}
          </React.Fragment>
        );
      })}
    </View>
  );

  // --- Step 1: Store Info ---
  const renderStep1 = () => (
    <View style={styles.stepContent}>
      {/* Store Name */}
      <View style={styles.inputFieldGroup}>
        <View style={styles.labelRow}>
          <MaterialCommunityIcons name="storefront-outline" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.inputLabel}>Store Name</Text>
        </View>
        <TextInput
          style={styles.textInput}
          placeholder="Enter store name"
          placeholderTextColor={COLORS.textMuted}
          value={formData.storeName}
          onChangeText={(val) => setFormData({ ...formData, storeName: val })}
        />
      </View>

      {/* Store Logo */}
      <View style={styles.inputFieldGroup}>
        <View style={styles.labelRow}>
          <MaterialCommunityIcons name="image-outline" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.inputLabel}>Store Logo</Text>
        </View>
        <TouchableOpacity style={styles.uploadDashedBox} activeOpacity={0.8} onPress={() => pickImage('logoUri')}>
          {formData.logoUri ? (
            <Image source={{ uri: formData.logoUri }} style={styles.uploadPreviewImg} resizeMode="cover" />
          ) : (
            <>
              <View style={styles.cameraIconWrap}>
                <Feather name="camera" size={18} color={COLORS.primaryGreen} />
              </View>
              <Text style={styles.uploadBoxText}>Upload Logo</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Store Type */}
      <View style={styles.inputFieldGroup}>
        <View style={styles.labelRow}>
          <MaterialCommunityIcons name="storefront-outline" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.inputLabel}>Store Type</Text>
        </View>
        <Dropdown
          style={styles.dropdownInput}
          selectedTextStyle={styles.dropdownText}
          placeholderStyle={styles.dropdownPlaceholder}
          itemTextStyle={styles.dropdownText}
          data={storeTypes}
          labelField="label"
          valueField="value"
          value={formData.storeTypeId}
          placeholder={
            storeTypesLoading ? 'Loading store types...' : storeTypes.length ? 'Select Store Type' : 'No store types available'
          }
          disable={storeTypesLoading || !storeTypes.length}
          maxHeight={280}
          onChange={(t) => setFormData((prev) => ({ ...prev, storeTypeId: t.value }))}
          renderRightIcon={() =>
            storeTypesLoading ? (
              <ActivityIndicator size="small" color={COLORS.primaryGreen} />
            ) : (
              <Icon name="chevron-down" size={16} color={COLORS.textMuted} />
            )
          }
        />
      </View>

      {/* Store Category -- hidden for now (2026-11-05): the store type above decides the catalogue,
          and the seller picks categories on StoreCatalogSetup after creating the store.
      <View style={styles.inputFieldGroup}>
        <View style={styles.labelRow}>
          <MaterialCommunityIcons name="view-grid-outline" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.inputLabel}>Store Category</Text>
        </View>
        <Dropdown
          style={styles.dropdownInput}
          selectedTextStyle={styles.dropdownText}
          placeholderStyle={styles.dropdownPlaceholder}
          itemTextStyle={styles.dropdownText}
          data={categories}
          labelField="label"
          valueField="value"
          value={formData.storeCategory}
          placeholder={
            categoriesLoading ? 'Loading categories...' : categories.length ? 'Select Category' : 'No categories available'
          }
          disable={categoriesLoading || !categories.length}
          maxHeight={280}
          onChange={(c) => setFormData((prev) => ({ ...prev, storeCategory: c.value }))}
          renderRightIcon={() =>
            categoriesLoading ? (
              <ActivityIndicator size="small" color={COLORS.primaryGreen} />
            ) : (
              <Icon name="chevron-down" size={16} color={COLORS.textMuted} />
            )
          }
        />
      </View>
      */}

      {/* Store Banner */}
      <View style={styles.inputFieldGroup}>
        <View style={styles.labelRow}>
          <MaterialCommunityIcons name="image-area" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.inputLabel}>Store Banner (Optional)</Text>
        </View>
        <TouchableOpacity style={styles.uploadDashedBox} activeOpacity={0.8} onPress={() => pickImage('bannerUri')}>
          {formData.bannerUri ? (
            <Image source={{ uri: formData.bannerUri }} style={styles.uploadPreviewImg} resizeMode="cover" />
          ) : (
            <>
              <View style={styles.cameraIconWrap}>
                <Feather name="camera" size={18} color={COLORS.primaryGreen} />
              </View>
              <Text style={styles.uploadBoxText}>Upload Banner</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );

  // --- Step 2: Business Details ---
  const renderStep2 = () => (
    <View style={styles.stepContent}>
      {/* Business Type field hidden (client, 2026-09-30) -- formData.businessType stays at its
          default ('Individual'), not currently sent to the backend either way.
      <View style={styles.inputFieldGroup}>
        <View style={styles.labelRow}>
          <MaterialCommunityIcons name="office-building-outline" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.inputLabel}>Business Type</Text>
        </View>
        <View style={styles.segmentedOptionRow}>
          <TouchableOpacity
            style={[
              styles.segmentChip,
              formData.businessType === 'Individual' && styles.segmentChipActive,
            ]}
            onPress={() => setFormData({ ...formData, businessType: 'Individual' })}
            activeOpacity={0.8}
          >
            <Feather
              name="user"
              size={14}
              color={formData.businessType === 'Individual' ? COLORS.primaryGreen : COLORS.textMuted}
              style={{ marginRight: 6 }}
            />
            <Text
              style={[
                styles.segmentChipText,
                formData.businessType === 'Individual' && styles.segmentChipTextActive,
              ]}
            >
              Individual
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.segmentChip,
              formData.businessType === 'Company' && styles.segmentChipActive,
            ]}
            onPress={() => setFormData({ ...formData, businessType: 'Company' })}
            activeOpacity={0.8}
          >
            <Feather
              name="briefcase"
              size={14}
              color={formData.businessType === 'Company' ? COLORS.primaryGreen : COLORS.textMuted}
              style={{ marginRight: 6 }}
            />
            <Text
              style={[
                styles.segmentChipText,
                formData.businessType === 'Company' && styles.segmentChipTextActive,
              ]}
            >
              Company
            </Text>
          </TouchableOpacity>
        </View>
      </View>
      */}

      {/* Owner Name */}
      <View style={styles.inputFieldGroup}>
        <View style={styles.labelRow}>
          <Feather name="user" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.inputLabel}>Owner Name</Text>
        </View>
        <TextInput
          style={styles.textInput}
          placeholder="Enter owner name"
          placeholderTextColor={COLORS.textMuted}
          value={formData.ownerName}
          onChangeText={(val) => setFormData({ ...formData, ownerName: val })}
        />
      </View>

      {/* Phone Number */}
      <View style={styles.inputFieldGroup}>
        <View style={styles.labelRow}>
          <Feather name="phone" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.inputLabel}>Phone Number</Text>
        </View>
        <View style={styles.phoneInputRow}>
          <View style={styles.countryCodeBadge}>
            <Text style={styles.countryCodeText}>+91</Text>
            <Icon name="chevron-down" size={12} color={COLORS.textDark} />
          </View>
          <TextInput
            style={styles.phoneTextInput}
            placeholder="Enter phone number"
            placeholderTextColor={COLORS.textMuted}
            keyboardType="phone-pad"
            value={formData.phone}
            onChangeText={(val) => setFormData({ ...formData, phone: val.replace(/\D/g, '').slice(0, 10) })}
          />
        </View>
      </View>

      {/* Email Address */}
      <View style={styles.inputFieldGroup}>
        <View style={styles.labelRow}>
          <Feather name="mail" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.inputLabel}>Email Address</Text>
        </View>
        <TextInput
          style={styles.textInput}
          placeholder="Enter email address"
          placeholderTextColor={COLORS.textMuted}
          keyboardType="email-address"
          value={formData.email}
          onChangeText={(val) => setFormData({ ...formData, email: val })}
        />
      </View>

      {/* GST Number */}
      <View style={styles.inputFieldGroup}>
        <View style={styles.labelRow}>
          <Feather name="file-text" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.inputLabel}>GST Number (Optional)</Text>
        </View>
        <TextInput
          style={styles.textInput}
          placeholder="Enter GST number"
          placeholderTextColor={COLORS.textMuted}
          autoCapitalize="characters"
          value={formData.gstNumber}
          onChangeText={(val) => setFormData({ ...formData, gstNumber: val })}
        />
      </View>

      {/* Business Address field hidden (client, 2026-10-03) -- no longer required either (see
          stepError). formData.businessAddress/city/state/pincode are still auto-filled from GPS
          by the silent fillCurrentLocation() on open and sent with the store when available.
      <View style={styles.inputFieldGroup}>
        <View style={styles.labelRow}>
          <Feather name="map-pin" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.inputLabel}>Business Address</Text>
        </View>
        <View style={styles.addressInputContainer}>
          <TextInput
            style={styles.addressTextInput}
            placeholder="Enter full business address"
            placeholderTextColor={COLORS.textMuted}
            multiline
            value={formData.businessAddress}
            onChangeText={(val) => setFormData({ ...formData, businessAddress: val })}
          />
          <TouchableOpacity
            style={styles.locationGpsBtn}
            onPress={() => fillCurrentLocation()}
            disabled={locating}
            activeOpacity={0.8}
          >
            {locating ? (
              <ActivityIndicator size="small" color={COLORS.primaryGreen} />
            ) : (
              <MaterialCommunityIcons name="crosshairs-gps" size={18} color={COLORS.primaryGreen} />
            )}
          </TouchableOpacity>
        </View>
      </View>
      */}
    </View>
  );

  // --- Step 3: Delivery Area ---
  const renderStep3 = () => (
    <View style={styles.stepContent}>
      {/* Service Type field hidden (client, 2026-09-30) -- formData.serviceType stays at its
          default ('Home Delivery'); createStore()'s homeDelivery/stepError checks are unaffected.
      <View style={styles.inputFieldGroup}>
        <View style={styles.labelRow}>
          <MaterialCommunityIcons name="truck-delivery-outline" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.inputLabel}>Service Type</Text>
        </View>
        <View style={styles.segmentedOptionRow}>
          <TouchableOpacity
            style={[
              styles.segmentChip,
              formData.serviceType === 'Home Delivery' && styles.segmentChipActive,
            ]}
            onPress={() => setFormData({ ...formData, serviceType: 'Home Delivery' })}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons
              name="moped"
              size={16}
              color={formData.serviceType === 'Home Delivery' ? COLORS.primaryGreen : COLORS.textMuted}
              style={{ marginRight: 6 }}
            />
            <Text
              style={[
                styles.segmentChipText,
                formData.serviceType === 'Home Delivery' && styles.segmentChipTextActive,
              ]}
            >
              Home Delivery
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.segmentChip,
              formData.serviceType === 'Self Pickup' && styles.segmentChipActive,
            ]}
            onPress={() => setFormData({ ...formData, serviceType: 'Self Pickup' })}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons
              name="store-outline"
              size={16}
              color={formData.serviceType === 'Self Pickup' ? COLORS.primaryGreen : COLORS.textMuted}
              style={{ marginRight: 6 }}
            />
            <Text
              style={[
                styles.segmentChipText,
                formData.serviceType === 'Self Pickup' && styles.segmentChipTextActive,
              ]}
            >
              Self Pickup
            </Text>
          </TouchableOpacity>
        </View>
      </View>
      */}

      {/* Map Mock Section */}
      <View style={styles.inputFieldGroup}>
        <View style={styles.labelRow}>
          <Feather name="map-pin" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.inputLabel}>Store Location</Text>
        </View>
        <Text style={styles.inputHelperDesc}>Set the area where you can deliver orders</Text>

        <View style={styles.mapSearchRow}>
          <Icon name="search-outline" size={16} color={COLORS.textMuted} style={styles.iconGap} />
          <TextInput
            style={styles.mapSearchInput}
            placeholder="Enter street, area, city or pin"
            placeholderTextColor={COLORS.textMuted}
            value={areaSearch}
            onChangeText={searchDeliveryArea}
          />
          {!!areaSearch && (
            <TouchableOpacity onPress={() => searchDeliveryArea('')} hitSlop={8}>
              <Icon name="close-circle" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
          )}
        </View>
        {areaSuggestions.length > 0 && (
          <View style={styles.suggestionList}>
            {areaSuggestions.slice(0, 5).map((item) => (
              <TouchableOpacity
                key={item.place_id}
                style={styles.suggestionItem}
                onPress={() => selectDeliveryArea(item)}
                activeOpacity={0.7}
              >
                <Feather name="map-pin" size={13} color={COLORS.textMuted} style={styles.iconGap} />
                <Text style={styles.suggestionText} numberOfLines={2}>
                  {item.description}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Live map: store pin + delivery radius */}
        <View style={styles.mapCard}>
          {formData.deliveryLatitude != null ? (
            <MapView
              style={StyleSheet.absoluteFill}
              provider={PROVIDER_GOOGLE}
              region={{
                latitude: formData.deliveryLatitude,
                longitude: formData.deliveryLongitude,
                // ~111 km per degree of latitude; leave margin around the circle.
                latitudeDelta: ((acrossIndia ? MIN_RADIUS : mapRadiusKm) * 2.6) / 111,
                longitudeDelta: ((acrossIndia ? MIN_RADIUS : mapRadiusKm) * 2.6) / 111,
              }}
              onPress={(e) => {
                const { latitude, longitude } = e.nativeEvent.coordinate;
                setDeliveryCenter(latitude, longitude, formData.deliveryArea);
              }}
            >
              <Marker
                coordinate={{ latitude: formData.deliveryLatitude, longitude: formData.deliveryLongitude }}
                pinColor={COLORS.primaryGreen}
              />
              {!acrossIndia ? (
                <Circle
                  center={{ latitude: formData.deliveryLatitude, longitude: formData.deliveryLongitude }}
                  radius={mapRadiusKm * 1000}
                  strokeColor={COLORS.primaryGreen}
                  strokeWidth={1.5}
                  fillColor="rgba(100, 30, 50, 0.12)"
                />
              ) : null}
            </MapView>
          ) : (
            <View style={styles.mapCircleGraphic}>
              <View style={styles.mapRadiusIndicator}>
                <Icon name="location-sharp" size={18} color={COLORS.primaryGreen} />
                <Text style={styles.mapRadiusLabel}>Search or use location</Text>
              </View>
            </View>
          )}
          <TouchableOpacity
            style={styles.currentLocationBtn}
            activeOpacity={0.8}
            disabled={locating}
            onPress={() => fillCurrentLocation({ target: 'delivery' })}
          >
            {locating ? (
              <ActivityIndicator size="small" color={COLORS.primaryGreen} />
            ) : (
              <MaterialCommunityIcons name="crosshairs-gps" size={14} color={COLORS.primaryGreen} />
            )}
            <Text style={styles.currentLocationBtnText}>Use Current Location</Text>
          </TouchableOpacity>
        </View>
        {!!formData.deliveryArea && (
          <Text style={styles.deliveryAreaText} numberOfLines={1}>
            {acrossIndia
              ? `Delivering across India from ${formData.deliveryArea}`
              : `Delivering within ${radiusKm || '—'} km of ${formData.deliveryArea}${bothOn ? ', and across India' : ''}`}
          </Text>
        )}
        {/* Read-only: what will be saved as the store's address -- it follows the pin. */}
        {formData.deliveryLatitude != null && (
          <View style={styles.storeAddressRow}>
            <Feather name="home" size={12} color={COLORS.textSecondary} style={styles.iconGap} />
            <Text style={styles.storeAddressText} numberOfLines={2}>
              {addressLookup === 'loading'
                ? 'Finding store address…'
                : formData.businessAddress
                  ? `Store address: ${formData.businessAddress}`
                  : 'Could not find an address for this pin — move the pin or search again'}
            </Text>
          </View>
        )}
      </View>

      {/* Delivery Coverage (2026-12-01): Within Delivery Radius -- the typed km (client,
          2026-10-15; the range slider is commented out below for now) -- or Across India. */}
      <DeliveryCoverageField
        style={styles.inputFieldGroup}
        value={formData.deliveryCoverage}
        onChange={(c) => setFormData((prev) => ({ ...prev, deliveryCoverage: c }))}
        accent={COLORS.primaryGreen}
        indiaChildren={
          <IndiaDeliverySettings
            charge={formData.indiaDeliveryCharge ?? ''}
            onChangeCharge={(v) => setFormData((prev) => ({ ...prev, indiaDeliveryCharge: v }))}
            accent={COLORS.primaryGreen}
          />
        }
        title={
          <View style={styles.labelRow}>
            <MaterialCommunityIcons name="truck-delivery-outline" size={16} color={COLORS.primaryGreen} />
            <Text style={styles.inputLabel}>Delivery Coverage</Text>
          </View>
        }
      >
        <View style={styles.labelRow}>
          <MaterialCommunityIcons name="map-marker-radius-outline" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.inputLabel}>Delivery Radius (km from store)</Text>
        </View>
        <View style={styles.amountInputRow}>
          <TextInput
            style={styles.amountTextInput}
            placeholder="Enter delivery radius"
            placeholderTextColor={COLORS.textMuted}
            keyboardType="decimal-pad"
            value={formData.deliveryRadius}
            onChangeText={onRadiusText}
          />
          <Text style={styles.currencyPrefix}>Km</Text>
        </View>
      </DeliveryCoverageField>

      {/* Delivery Radius range selector -- commented out for now (client, 2026-10-15).
      <View style={styles.radiusRowHeader}>
        <Text style={styles.sliderLabel}>Delivery Radius</Text>
        <Text style={styles.sliderValue}>{formData.deliveryRadius} Km</Text>
      </View>
      <View
        style={styles.sliderTouchArea}
        onLayout={(e) => setRadiusTrackWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(e) => setRadiusFromX(e.nativeEvent.locationX)}
        onResponderMove={(e) => setRadiusFromX(e.nativeEvent.locationX)}
      >
        <View style={styles.sliderTrack} pointerEvents="none">
          <View style={[styles.sliderFill, { width: `${radiusPct}%` }]} />
          <View style={[styles.sliderThumb, { left: `${radiusPct}%` }]} />
        </View>
      </View>
      <View style={styles.sliderScaleValues}>
        {RADIUS_MARKS.map((km) => (
          <TouchableOpacity key={km} onPress={() => setFormData((prev) => ({ ...prev, deliveryRadius: km }))} hitSlop={6}>
            <Text style={[styles.scaleVal, formData.deliveryRadius === km && styles.scaleValActive]}>{km} Km</Text>
          </TouchableOpacity>
        ))}
      </View>
      */}

      {/* Minimum Order Amount */}
      <View style={[styles.inputFieldGroup, { marginTop: 16 }]}>
        <View style={styles.labelRow}>
          <MaterialCommunityIcons name="cart-outline" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.inputLabel}>Minimum Order Amount (Optional)</Text>
        </View>
        <View style={styles.amountInputRow}>
          <Text style={styles.currencyPrefix}>₹</Text>
          <TextInput
            style={styles.amountTextInput}
            placeholder="Enter minimum order amount"
            placeholderTextColor={COLORS.textMuted}
            keyboardType="numeric"
            value={formData.minOrderAmount}
            onChangeText={(val) => setFormData({ ...formData, minOrderAmount: val })}
          />
        </View>
      </View>

      {/* Delivery Charge -- a plain amount instead of the old Free/Fixed/Distance Based
          chip-select (client, 2026-09-30). Empty/0 means free delivery. Within Delivery Radius
          only: Across India's charge is calculated from the customer's address (2026-12-16). */}
      {!acrossIndia ? (
      <View style={styles.inputFieldGroup}>
        <View style={styles.labelRow}>
          <MaterialCommunityIcons name="truck-fast-outline" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.inputLabel}>Delivery Charge (Optional)</Text>
        </View>
        <View style={styles.amountInputRow}>
          <Text style={styles.currencyPrefix}>₹</Text>
          <TextInput
            style={styles.amountTextInput}
            placeholder="Leave blank for free delivery"
            placeholderTextColor={COLORS.textMuted}
            keyboardType="numeric"
            value={formData.deliveryCharge}
            onChangeText={(val) => setFormData({ ...formData, deliveryCharge: val.replace(/[^0-9]/g, '') })}
          />
        </View>
      </View>
      ) : null}

      {/* Try & Buy (2026-11-21) -- only for departments of this store type that support it. */}
      <TryBuyConfigSection
        departments={tryBuyDepts}
        value={tryBuyValue}
        onChange={setTryBuyValue}
        loading={tryBuyLoading}
        accent={COLORS.primaryGreen}
        common
      />

      <ReturnPolicyFields
        value={formData.returns}
        onChange={(returns) => setFormData((prev) => ({ ...prev, returns }))}
        accent={COLORS.primaryGreen}
      />

      {/* Store Timings -- optional; vendors_t.open_time/close_time, the same fields
          VendorFormScreen's own Shop Timings edit, so the admin can set them upfront instead of
          only from Manage Vendors > Edit Vendor afterwards. */}
      <View style={styles.inputFieldGroup}>
        <View style={styles.labelRow}>
          <MaterialCommunityIcons name="clock-outline" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.inputLabel}>Store Timings (Optional)</Text>
        </View>
        <View style={styles.timingsRow}>
          <TouchableOpacity
            style={[styles.textInput, styles.timingField]}
            activeOpacity={0.8}
            onPress={() => setTimePicker('open')}
          >
            <Icon name="time-outline" size={14} color={COLORS.primaryGreen} />
            <Text style={formData.openTime ? styles.timingValue : styles.timingPlaceholder}>
              {formData.openTime ? to12h(formData.openTime) : 'Opening Time'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.textInput, styles.timingField]}
            activeOpacity={0.8}
            onPress={() => setTimePicker('close')}
          >
            <Icon name="time-outline" size={14} color={COLORS.primaryGreen} />
            <Text style={formData.closeTime ? styles.timingValue : styles.timingPlaceholder}>
              {formData.closeTime ? to12h(formData.closeTime) : 'Closing Time'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  // --- Step 4: Review Your Store Details ---
  const renderStep4 = () => (
    <View style={styles.stepContent}>
      <Text style={styles.reviewHeaderTitle}>Review Your Store Details</Text>
      <Text style={styles.reviewHeaderSub}>
        Please check your information before creating the store.
      </Text>

      {/* Section 1: Store Info Review */}
      <View style={styles.reviewCard}>
        <View style={styles.reviewCardHeader}>
          <View style={styles.reviewHeaderLeft}>
            <MaterialCommunityIcons name="storefront-outline" size={16} color={COLORS.primaryGreen} />
            <Text style={styles.reviewCardTitle}>Store Info</Text>
          </View>
          <TouchableOpacity onPress={() => setCurrentStep(1)} activeOpacity={0.7}>
            <Feather name="edit-2" size={14} color={COLORS.primaryGreen} />
          </TouchableOpacity>
        </View>

        <View style={styles.storePreviewRow}>
          <View style={styles.storePreviewLogoBox}>
            {formData.logoUri ? (
              <Image source={{ uri: formData.logoUri }} style={styles.bannerImg} resizeMode="cover" />
            ) : (
              <MaterialCommunityIcons name="cart-outline" size={20} color={COLORS.primaryGreen} />
            )}
          </View>
          <View style={styles.storePreviewTextCol}>
            <Text style={styles.storePreviewName}>{formData.storeName || 'Your Store'}</Text>
            <Text style={styles.storePreviewCat}>
              {[storeTypes.find((t) => t.value === formData.storeTypeId)?.label, formData.storeCategory]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
        </View>

        {formData.bannerUri ? (
          <View style={styles.storeBannerPreview}>
            <Image source={{ uri: formData.bannerUri }} style={styles.bannerImg} resizeMode="cover" />
          </View>
        ) : null}
      </View>

      {/* Section 2: Business Details Review */}
      <View style={styles.reviewCard}>
        <View style={styles.reviewCardHeader}>
          <View style={styles.reviewHeaderLeft}>
            <Feather name="user" size={16} color={COLORS.primaryGreen} />
            <Text style={styles.reviewCardTitle}>Business Details</Text>
          </View>
          <TouchableOpacity onPress={() => setCurrentStep(2)} activeOpacity={0.7}>
            <Feather name="edit-2" size={14} color={COLORS.primaryGreen} />
          </TouchableOpacity>
        </View>

        {/* Business Type row hidden (client, 2026-09-30) -- field itself is hidden in Step 2.
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Business Type</Text>
          <Text style={styles.detailVal}>{formData.businessType}</Text>
        </View>
        */}
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Owner Name</Text>
          <Text style={styles.detailVal}>{formData.ownerName}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Phone Number</Text>
          <Text style={styles.detailVal}>{formData.phone}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Email Address</Text>
          <Text style={styles.detailVal}>{formData.email}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>GST Number</Text>
          <Text style={styles.detailVal}>{formData.gstNumber}</Text>
        </View>
        {/* Business Address row hidden (client, 2026-10-03) -- field itself is hidden in Step 2.
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Business Address</Text>
          <Text style={[styles.detailVal, { flex: 1, textAlign: 'right' }]}>
            {formData.businessAddress}
          </Text>
        </View>
        */}
      </View>

      {/* Section 3: Delivery Area Review */}
      <View style={styles.reviewCard}>
        <View style={styles.reviewCardHeader}>
          <View style={styles.reviewHeaderLeft}>
            <Feather name="map-pin" size={16} color={COLORS.primaryGreen} />
            <Text style={styles.reviewCardTitle}>Delivery Area</Text>
          </View>
          <TouchableOpacity onPress={() => setCurrentStep(3)} activeOpacity={0.7}>
            <Feather name="edit-2" size={14} color={COLORS.primaryGreen} />
          </TouchableOpacity>
        </View>

        {/* Service Type row hidden (client, 2026-09-30) -- field itself is hidden in Step 3.
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Service Type</Text>
          <Text style={styles.detailVal}>{formData.serviceType}</Text>
        </View>
        */}
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Store Location</Text>
          <Text style={styles.detailVal}>
            {acrossIndia ? 'Across India' : `${radiusKm} Km Radius${bothOn ? ' + Across India' : ''}`}
            {formData.deliveryArea || formData.city ? ` (${formData.deliveryArea || formData.city})` : ''}
          </Text>
        </View>
        {/* The address saved for the store -- looked up from the Store Location pin. */}
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Store Address</Text>
          <Text style={styles.detailVal}>
            {addressLookup === 'loading'
              ? 'Finding address…'
              : formData.businessAddress || 'Will be set from your store location'}
          </Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Minimum Order Amount</Text>
          <Text style={styles.detailVal}>₹{formData.minOrderAmount}</Text>
        </View>
        {!acrossIndia ? (
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>{bothOn ? 'Within Radius Delivery Charge' : 'Delivery Charge'}</Text>
            <Text style={styles.detailVal}>
              {Number(formData.deliveryCharge) ? `₹${formData.deliveryCharge}` : 'Free Delivery'}
            </Text>
          </View>
        ) : null}
        {indiaOn ? (
          <>
            {/* Across India (2026-12-18): the seller's Across India charge, 7 days, COD. */}
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{bothOn ? 'Across India Delivery Charge' : 'Delivery Charge'}</Text>
              <Text style={styles.detailVal}>
                {Number(formData.indiaDeliveryCharge) ? `₹${formData.indiaDeliveryCharge}` : 'Free Delivery'}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{bothOn ? 'Across India Delivery' : 'Estimated Delivery'}</Text>
              <Text style={styles.detailVal}>{INDIA_DELIVERY_DAYS} days from order</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>{bothOn ? 'Across India Payment' : 'Payment'}</Text>
              <Text style={styles.detailVal}>Cash on Delivery</Text>
            </View>
          </>
        ) : null}
        {supportedDepartments(tryBuyDepts).slice(0, 1).map((d) => {
          // One common Try & Buy setting for the store (the same row is saved to every department).
          const row = tryBuyValue[d.id] || {};
          return (
            <View key={`tb-${d.id}`} style={styles.detailRow}>
              <Text style={styles.detailLabel}>{d.try_buy_label || 'Try & Buy'}</Text>
              <Text style={styles.detailVal}>
                {row.enabled ? `Enabled · ₹${String(row.charge).trim() || '0'} delivery` : 'Disabled'}
              </Text>
            </View>
          );
        })}
        {formData.openTime || formData.closeTime ? (
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Store Timings</Text>
            <Text style={styles.detailVal}>
              {formData.openTime ? to12h(formData.openTime) : '—'} - {formData.closeTime ? to12h(formData.closeTime) : '—'}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      <ImageBackground
        source={require('../../../../assets/createstorebg.png')}
        style={styles.backgroundImage}
        resizeMode="cover"
      >
        <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
          {/* Header Bar */}
          <View style={styles.header}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={prevStep}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Icon name="chevron-back" size={20} color={COLORS.textDark} />
            </TouchableOpacity>
          </View>

          <ScrollView
            ref={scrollRef}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.scrollContent,
              keyboardHeight > 0 && { paddingBottom: styles.scrollContent.paddingBottom + keyboardHeight },
            ]}
            keyboardShouldPersistTaps="handled"
            onScroll={(e) => {
              scrollY.current = e.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={16}
          >
            {/* Store Top Headline & Graphic */}
            <View style={styles.headlineRow}>
              <View style={styles.headTextCol}>
                <Text style={styles.superMartLabel}>STORE</Text>
                <Text style={styles.mainHeadline}>Create Your Store</Text>
                <Text style={styles.subHeadline}>Set up your store and start selling</Text>
              </View>

              {/* 3D Mart Illustration */}
              <View style={styles.shopIllustrationWrap}>
                <Image
                  source={require('../../../../assets/mystore.png')}
                  style={styles.shopIllustration}
                  resizeMode="contain"
                />
              </View>
            </View>

            {/* Stepper Wizard Indicator */}
            {renderStepIndicator()}

            {/* Dynamic Step View Rendering */}
            {currentStep === 1 && renderStep1()}
            {currentStep === 2 && renderStep2()}
            {currentStep === 3 && renderStep3()}
            {currentStep === 4 && renderStep4()}
          </ScrollView>

          {/* Sticky Bottom Actions */}
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            {currentStep < 4 ? (
              <TouchableOpacity
                style={[styles.nextButton, savingStep && { opacity: 0.7 }]}
                activeOpacity={0.88}
                onPress={nextStep}
                disabled={savingStep}
              >
                {savingStep ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <>
                    <Text style={styles.nextButtonText}>Next</Text>
                    <Feather name="arrow-right" size={16} color={COLORS.white} style={{ marginLeft: 6 }} />
                  </>
                )}
              </TouchableOpacity>
            ) : (
              <View style={styles.reviewButtonsCol}>
                <TouchableOpacity
                  style={[styles.createStoreBtn, creating && { opacity: 0.7 }]}
                  activeOpacity={0.88}
                  onPress={createStore}
                  disabled={creating}
                >
                  {creating ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <>
                      <Text style={styles.createStoreBtnText}>Create Store</Text>
                      <Feather name="arrow-right" size={16} color={COLORS.white} style={{ marginLeft: 6 }} />
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.goBackBtn}
                  activeOpacity={0.7}
                  onPress={() => setCurrentStep(3)}
                >
                  <Text style={styles.goBackBtnText}>Go Back</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          <StoreTimePickerModal
            visible={!!timePicker}
            title={timePicker === 'close' ? 'Store Closing Time' : 'Store Opening Time'}
            value={timePicker === 'close' ? formData.closeTime : formData.openTime}
            color={COLORS.primaryGreen}
            onClose={() => setTimePicker(null)}
            onSelect={(d) => {
              const which = timePicker;
              setFormData((prev) => (which === 'open' ? { ...prev, openTime: d } : { ...prev, closeTime: d }));
            }}
          />

        </SafeAreaView>
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
  backgroundImage: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  safeArea: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 28,
  },

  // Headline
  headlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  headTextCol: {
    flex: 1.2,
    paddingRight: 8,
  },
  superMartLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: COLORS.primaryGreen,
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  mainHeadline: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.textDark,
    marginBottom: 2,
  },
  subHeadline: {
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  shopIllustrationWrap: {
    flex: 0.8,
    height: 110,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopIllustration: {
    width: '100%',
    height: '100%',
  },

  // Stepper Indicator
  stepIndicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    marginBottom: 24,
  },
  stepItemCol: {
    alignItems: 'center',
    width: 64,
  },
  stepCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#EADFD0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stepCircleActive: {
    backgroundColor: COLORS.stepCompletedGreen,
  },
  stepCircleNumber: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  stepCircleNumberActive: {
    color: COLORS.white,
  },
  stepLabelText: {
    fontSize: 9,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  stepLabelTextActive: {
    color: COLORS.textDark,
    fontWeight: '700',
  },
  stepConnectorLine: {
    flex: 1,
    height: 1.5,
    backgroundColor: '#EADFD0',
    marginBottom: 16,
  },
  stepConnectorLineActive: {
    backgroundColor: COLORS.stepCompletedGreen,
  },

  // Common Form Element Styles
  stepContent: {
    marginBottom: 10,
  },
  inputFieldGroup: {
    marginBottom: 16,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textDark,
    marginLeft: 6,
  },
  inputHelperDesc: {
    fontSize: 10,
    color: COLORS.textMuted,
    marginBottom: 8,
  },
  textInput: {
    backgroundColor: COLORS.inputBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 12.5,
    color: COLORS.textDark,
  },
  dropdownInput: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.inputBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  dropdownText: {
    fontSize: 12.5,
    color: COLORS.textDark,
  },
  dropdownPlaceholder: {
    fontSize: 12.5,
    color: COLORS.textMuted,
  },

  // Dashed Upload Box
  uploadDashedBox: {
    height: 90,
    borderWidth: 1.2,
    borderColor: COLORS.border,
    borderStyle: 'dashed',
    borderRadius: 12,
    backgroundColor: '#EAF1EA',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  uploadPreviewImg: { width: '100%', height: '100%' },
  cameraIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.lightGreenBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  uploadBoxText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },

  // Segmented Radio Buttons
  segmentedOptionRow: {
    flexDirection: 'row',
    gap: 12,
  },
  segmentChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.inputBg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 10,
  },
  segmentChipActive: {
    borderColor: COLORS.primaryGreen,
    backgroundColor: COLORS.lightGreenBg,
  },
  segmentChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  segmentChipTextActive: {
    color: COLORS.primaryGreen,
  },

  // Phone Input
  phoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  countryCodeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.inputBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    height: 44,
    marginRight: 8,
  },
  countryCodeText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textDark,
    marginRight: 4,
  },
  phoneTextInput: {
    flex: 1,
    backgroundColor: COLORS.inputBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    height: 44,
    fontSize: 12.5,
    color: COLORS.textDark,
  },

  // Business Address
  addressInputContainer: {
    position: 'relative',
  },
  addressTextInput: {
    backgroundColor: COLORS.inputBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
    paddingRight: 36,
    fontSize: 12,
    color: COLORS.textDark,
    minHeight: 55,
  },
  locationGpsBtn: {
    position: 'absolute',
    right: 10,
    bottom: 12,
  },

  // Step 3 Delivery Components
  mapSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.inputBg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    height: 38,
    marginBottom: 10,
  },
  mapSearchInput: {
    flex: 1,
    fontSize: 11.5,
    color: COLORS.textDark,
    padding: 0,
  },
  mapCard: {
    height: 180,
    borderRadius: 12,
    backgroundColor: '#EAF1EA',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  mapCircleGraphic: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(100, 30, 50, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapRadiusIndicator: {
    alignItems: 'center',
  },
  mapRadiusLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: COLORS.primaryGreen,
  },
  currentLocationBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    elevation: 1,
  },
  currentLocationBtnText: {
    fontSize: 9,
    fontWeight: '600',
    color: COLORS.primaryGreen,
    marginLeft: 4,
  },

  // Slider Mock
  radiusRowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  sliderLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  sliderValue: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textDark,
  },
  sliderTrack: {
    height: 4,
    backgroundColor: '#EADFD0',
    borderRadius: 2,
    position: 'relative',
    justifyContent: 'center',
  },
  sliderFill: {
    height: 4,
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 2,
  },
  sliderTouchArea: {
    paddingVertical: 10,
    justifyContent: 'center',
  },
  sliderThumb: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: COLORS.primaryGreen,
    position: 'absolute',
    marginLeft: -7,
  },
  scaleValActive: {
    color: COLORS.primaryGreen,
    fontWeight: '700',
  },
  iconGap: {
    marginRight: 6,
  },
  suggestionList: {
    backgroundColor: COLORS.white,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: -6,
    marginBottom: 10,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  suggestionText: {
    flex: 1,
    fontSize: 11.5,
    color: COLORS.textDark,
  },
  storeAddressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 6,
  },
  storeAddressText: {
    flex: 1,
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  deliveryAreaText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 6,
  },
  sliderScaleValues: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  scaleVal: {
    fontSize: 9.5,
    color: COLORS.textMuted,
  },

  amountInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.inputBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    height: 44,
  },

  timingsRow: { flexDirection: 'row', gap: 10 },
  timingField: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  timingValue: { fontSize: 12.5, color: COLORS.textDark },
  timingPlaceholder: { fontSize: 12.5, color: COLORS.textMuted },
  currencyPrefix: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textDark,
    marginRight: 6,
  },
  amountTextInput: {
    flex: 1,
    fontSize: 12.5,
    color: COLORS.textDark,
    padding: 0,
  },

  deliveryRadiosRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  radioChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.inputBg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 8,
    paddingHorizontal: 8,
    flex: 1,
  },
  radioChipActive: {
    borderColor: COLORS.primaryGreen,
    backgroundColor: COLORS.lightGreenBg,
  },
  radioCircle: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  radioCircleActive: {
    borderColor: COLORS.primaryGreen,
  },
  radioInnerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.primaryGreen,
  },
  radioText: {
    fontSize: 9.5,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  radioTextActive: {
    color: COLORS.primaryGreen,
    fontWeight: '700',
  },

  // Step 4 Review Styles
  reviewHeaderTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textDark,
    marginBottom: 2,
  },
  reviewHeaderSub: {
    fontSize: 10.5,
    color: COLORS.textMuted,
    marginBottom: 14,
  },
  reviewCard: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    marginBottom: 12,
  },
  reviewCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  reviewHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  reviewCardTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textDark,
    marginLeft: 6,
  },
  storePreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  storePreviewLogoBox: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: COLORS.lightGreenBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  storePreviewTextCol: {
    flex: 1,
  },
  storePreviewName: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textDark,
  },
  storePreviewCat: {
    fontSize: 10,
    color: COLORS.textMuted,
  },
  storeBannerPreview: {
    width: '100%',
    height: 48,
    borderRadius: 6,
    overflow: 'hidden',
  },
  bannerImg: {
    width: '100%',
    height: '100%',
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  detailLabel: {
    fontSize: 10.5,
    color: COLORS.textMuted,
    width: 130,
  },
  // flex: 1 so a long value (the Store Location address) wraps inside the card instead of
  // running off the right edge past the fixed-width label.
  detailVal: {
    flex: 1,
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.textDark,
    textAlign: 'right',
    marginLeft: 8,
  },

  // Bottom Fixed Controls
  footer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  nextButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.darkGreenBtn,
    borderRadius: 8,
    paddingVertical: 13,
  },
  nextButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  reviewButtonsCol: {
    gap: 6,
  },
  createStoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.darkGreenBtn,
    borderRadius: 8,
    paddingVertical: 13,
  },
  createStoreBtnText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  goBackBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingVertical: 11,
    backgroundColor: COLORS.white,
  },
  goBackBtnText: {
    color: COLORS.textDark,
    fontSize: 13,
    fontWeight: '600',
  },
});