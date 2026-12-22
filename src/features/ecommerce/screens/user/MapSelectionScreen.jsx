import React, { useEffect, useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  FlatList,
  Keyboard,
  PermissionsAndroid,
  Platform,
  Alert,
} from 'react-native';

import MapView, { PROVIDER_GOOGLE } from 'react-native-maps';
import Icon from 'react-native-vector-icons/Ionicons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
// This crashed on-device with java.lang.IncompatibleClassChangeError ("Found interface
// FusedLocationProviderClient, but class was expected") the first time this screen shipped —
// react-native-maps 1.29.0 pulls play-services-maps 19.1.0, a newer Play Services generation
// than this library's own hardcoded play-services-location 18.0.0 default, and mixing the two
// generations' shared base classes broke the ABI. Root-caused by comparing against
// kisaankart_seller (same library, same version, works fine there — on react-native-maps 1.20.1
// / play-services-maps 18.2.0, no generation mismatch). Fixed at the source in
// android/build.gradle (`ext.playServicesLocationVersion = "21.3.0"`, aligning every consumer on
// one Play Services generation) rather than worked around here — @react-native-community/
// geolocation was tried as a same-crash-avoidance swap, but it falls back to Android's plain
// LocationManager instead of the FusedLocationProviderClient, which is slower and far less
// reliable at actually getting a fix (that was the "can't fetch current location" report).
import Geolocation from 'react-native-geolocation-service';
import { GOOGLE_MAPS_API_KEY } from '@env';
import { ECOM } from '../../palette';
import { showToast } from '../../toast';
import * as orgsApi from '../../../../api/endpoints/orgs';

const THEME_COLOR = ECOM.primary;

// Super Mart copy of matrimony/screens/MapSelectionScreen.jsx in the ecommerce green (route
// "EcommerceMapSelection"). Same drag-the-map-to-pick-a-point behaviour: reached with
// { initialCoordinates?, targetRoute }, and Confirm Location merges selectedAddress/
// selectedCoordinates/selectedCity/selectedState/selectedPincode back into targetRoute's route.params via
// navigation.navigate(..., { merge: true, pop: true }) rather than pushing a new instance of it.
export default function EcommerceMapSelectionScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const mapRef = useRef(null);

  const passedCoordinates = route.params?.initialCoordinates;
  const initialCoords = passedCoordinates || {
    latitude: 17.385, // Hyderabad — every current CITIES/STATES option in this app is Telangana/AP
    longitude: 78.4867,
  };

  const [coordinates, setCoordinates] = useState(initialCoords);
  const [address, setAddress] = useState('');
  const [cityState, setCityState] = useState({ city: '', state: '', pincode: '' });
  const [loading, setLoading] = useState(false);

  // Pulls city (locality) + state (administrative_area_level_1) + pincode (postal_code, added
  // 2026-10-03 for AddressFormScreen) out of a Places/Geocode address_components array, so the
  // form's fields can be pre-filled from wherever the pin lands — they stay plain editable text
  // after that, this is just the seed.
  const extractCityState = (components) => {
    if (!components) return { city: '', state: '', pincode: '' };
    const find = (type) => components.find((c) => c.types?.includes(type))?.long_name || '';
    return { city: find('locality'), state: find('administrative_area_level_1'), pincode: find('postal_code') };
  };

  // SEARCH STATES
  const [searchText, setSearchText] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [isSearching, setIsSearching] = useState(false);

  // REQUEST LOCATION PERMISSION (Android)
  const requestLocationPermission = async () => {
    if (Platform.OS === 'android') {
      try {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        );
        return granted === PermissionsAndroid.RESULTS.GRANTED;
      } catch (err) {
        console.warn(err);
        return false;
      }
    }
    return true;
  };

  // FETCH ADDRESS FROM LAT LNG (Reverse Geocoding)
  const fetchAddressFromCoordinates = async (latitude, longitude) => {
    // Skip fetching address automatically if the user is actively selecting a place manually
    if (isSearching) return;

    setLoading(true);
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${latitude},${longitude}&key=${GOOGLE_MAPS_API_KEY}`;
      const response = await fetch(url);
      const data = await response.json();

      if (data.status === 'OK' && data.results?.length > 0) {
        setAddress(data.results[0].formatted_address);
        setCityState(extractCityState(data.results[0].address_components));
      } else {
        setAddress('Address not found');
        console.log('Geocode status failure:', data.status, data.error_message);
      }
    } catch (error) {
      console.log('Reverse geocoding error:', error);
      setAddress('Failed to fetch address');
    } finally {
      setLoading(false);
    }
  };

  // FETCH CURRENT LOCATION AND CENTER MAP ON IT
  const goToCurrentLocation = async () => {
    const hasPermission = await requestLocationPermission();
    if (!hasPermission) {
      Alert.alert(
        'Permission Denied',
        'Location permission is required to detect your current location.',
      );
      return;
    }

    Geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        setCoordinates({ latitude, longitude });
        mapRef.current?.animateToRegion(
          { latitude, longitude, latitudeDelta: 0.005, longitudeDelta: 0.005 },
          1000,
        );
        fetchAddressFromCoordinates(latitude, longitude);
      },
      (error) => {
        console.log('Geolocation error:', error);
        // error.code is the standard W3C PositionError code (@react-native-community/geolocation
        // native module always sends one of these) — a single generic "try again" alert here
        // hid the real cause. POSITION_UNAVAILABLE (both GPS and network providers off, or the
        // one available provider's permission wasn't granted) is by far the most likely case on
        // a device the app has never run location on before.
        if (error.code === 1) {
          Alert.alert(
            'Permission Denied',
            'Location permission is required to detect your current location.',
          );
        } else if (error.code === 3) {
          Alert.alert(
            'Taking too long',
            'Could not get your location in time. You can try again, or search for the address instead.',
          );
        } else {
          Alert.alert(
            'Location is off',
            'Turn on Location in your phone\'s settings, or search for the address instead.',
          );
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
    );
  };

  // On first open with no location chosen yet, center on the device's live GPS position, same
  // as the reference flow this was built from. But "Change Location" on an ALREADY-set venue
  // passes initialCoordinates in — that case must show the venue that's already picked (with
  // its address filled in) instead of silently jumping to wherever the device currently is,
  // which would blank out a perfectly good existing pin before the user even sees it.
  useEffect(() => {
    if (passedCoordinates) {
      fetchAddressFromCoordinates(passedCoordinates.latitude, passedCoordinates.longitude);
    } else {
      goToCurrentLocation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // MAP REGION CHANGE
  const handleRegionChangeComplete = (newRegion) => {
    const newCoords = {
      latitude: newRegion.latitude,
      longitude: newRegion.longitude,
    };

    setCoordinates(newCoords);
    fetchAddressFromCoordinates(newRegion.latitude, newRegion.longitude);
  };

  // FETCH AUTOCOMPLETE SUGGESTIONS
  const fetchSuggestions = async (text) => {
    setSearchText(text);

    if (text.trim().length < 2) {
      setSuggestions([]);
      return;
    }

    try {
      const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(
        text,
      )}&key=${GOOGLE_MAPS_API_KEY}&components=country:in`;

      const response = await fetch(url);
      const data = await response.json();

      if (data.status === 'OK') {
        setSuggestions(data.predictions);
      } else {
        setSuggestions([]);
        console.log('Autocomplete failed:', data.error_message || data.status);
      }
    } catch (error) {
      console.log('Autocomplete error:', error);
    }
  };

  // HANDLE PLACE SELECT
  const handlePlaceSelect = async (item) => {
    try {
      setIsSearching(true); // Lock auto reverse-geocoding temporarily
      setSearchText(item.description);
      setSuggestions([]);
      Keyboard.dismiss();

      const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${item.place_id}&key=${GOOGLE_MAPS_API_KEY}`;
      const response = await fetch(detailsUrl);
      const data = await response.json();

      if (data.status === 'OK' && data.result?.geometry?.location) {
        const lat = data.result.geometry.location.lat;
        const lng = data.result.geometry.location.lng;

        setCoordinates({ latitude: lat, longitude: lng });
        setAddress(data.result.formatted_address || item.description);
        setCityState(extractCityState(data.result.address_components));

        mapRef.current?.animateToRegion(
          {
            latitude: lat,
            longitude: lng,
            latitudeDelta: 0.005,
            longitudeDelta: 0.005,
          },
          1000,
        );
      } else {
        console.log('Place details failed:', data.error_message || data.status);
      }
    } catch (error) {
      console.log('Place details error:', error);
    } finally {
      // Release auto lock after allowing animation space
      setTimeout(() => setIsSearching(false), 1200);
    }
  };

  // CONFIRM LOCATION
  const [savingStore, setSavingStore] = useState(false);
  const handleConfirmLocation = async () => {
    // Store-location mode (2026-10-03, admin dashboard): save the pick straight onto the store --
    // its pin is the delivery origin for every vendor's radius -- then go back.
    const storeOrgId = route.params?.storeOrgId;
    if (storeOrgId) {
      if (savingStore) return;
      setSavingStore(true);
      try {
        await orgsApi.updateOrg(storeOrgId, {
          latitude: coordinates.latitude,
          longitude: coordinates.longitude,
          ...(address ? { address } : {}),
          ...(cityState.city ? { city: cityState.city } : {}),
          ...(cityState.state ? { state: cityState.state } : {}),
          ...(cityState.pincode ? { pincode: cityState.pincode } : {}),
        });
        showToast('Store location saved');
        navigation.goBack();
      } catch (e) {
        showToast(e.message || 'Could not save the store location');
      } finally {
        setSavingStore(false);
      }
      return;
    }

    const targetRoute = route.params?.targetRoute || 'EcommerceAddressForm';

    // Go back to the existing target screen instance and merge in the selected location.
    // `merge: true` alone does NOT do this in React Navigation v7's StackRouter — NAVIGATE only
    // reuses an existing route if it's the CURRENT route, or if `pop` is also set; without `pop`
    // it falls through to pushing a brand new instance of targetRoute (verified by reading
    // StackRouter.js directly), which is exactly why "Change Location" was coming back to a
    // freshly-mounted CreateMatrimonyMeetupScreen — step reset to 0, every typed field gone.
    // `pop: true` truncates the stack back down to the existing targetRoute entry (popping
    // MapSelectionScreen off) and reuses its route key, so the same component instance survives
    // with its state intact — merge then only has to fold the new params into it.
    navigation.navigate(
      targetRoute,
      {
        selectedAddress: address,
        selectedCoordinates: coordinates,
        selectedCity: cityState.city,
        selectedState: cityState.state,
        selectedPincode: cityState.pincode,
      },
      { merge: true, pop: true },
    );
  };

  return (
    <View style={styles.container}>
      {/* HEADER */}
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Icon name="arrow-back" color="#2B1A1F" size={24} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Select Location</Text>
      </View>

      {/* SEARCH BOX OVERLAY CONTAINER */}
      <View style={[styles.searchOverlay, { top: insets.top + 75 }]}>
        <TextInput
          placeholder="Search area, street, landmark"
          value={searchText}
          onChangeText={fetchSuggestions}
          placeholderTextColor="#7D6F70"
          style={styles.searchInput}
        />

        {suggestions.length > 0 && (
          <FlatList
            data={suggestions}
            keyExtractor={(item) => item.place_id}
            style={styles.suggestionList}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.suggestionItem}
                onPress={() => handlePlaceSelect(item)}
              >
                <Text style={styles.suggestionText}>{item.description}</Text>
              </TouchableOpacity>
            )}
          />
        )}
      </View>

      {/* MAP SECTION */}
      <View style={styles.mapWrapper}>
        <MapView
          ref={mapRef}
          provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
          style={styles.map}
          initialRegion={{
            ...initialCoords,
            latitudeDelta: 0.005,
            longitudeDelta: 0.005,
          }}
          onRegionChangeComplete={handleRegionChangeComplete}
          showsUserLocation={true}
        />

        {/* CENTER MARKER */}
        <View style={styles.fixedMarker} pointerEvents="none">
          <Icon name="location" size={46} color={THEME_COLOR} />
        </View>

        {/* CURRENT LOCATION BUTTON */}
        <TouchableOpacity
          style={styles.currentLocationButton}
          onPress={goToCurrentLocation}
          activeOpacity={0.8}
        >
          <Icon name="locate" size={22} color={THEME_COLOR} />
        </TouchableOpacity>
      </View>

      {/* BOTTOM CARD */}
      <View style={[styles.bottomCard, { paddingBottom: 20 + insets.bottom }]}>
        <Text style={styles.bottomCardTitle}>Selected Location</Text>

        <View style={styles.addressRow}>
          <Icon name="location" size={24} color={THEME_COLOR} />
          <Text style={styles.addressText} numberOfLines={3}>
            {loading ? 'Fetching address...' : address || 'Move map to select exact location'}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.confirmButton, (!address || loading) && styles.disabledButton]}
          onPress={handleConfirmLocation}
          disabled={!address || loading}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text style={styles.confirmButtonText}>Confirm Location</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4ECDF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1E3E7',
    zIndex: 20, // Raised above standard overlay layers
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#2B1A1F',
    marginLeft: 12,
  },
  mapWrapper: {
    flex: 1,
    zIndex: 1, // Keep map below dropdown mechanics
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  searchOverlay: {
    position: 'absolute',
    top: 75, // Placed dynamically below header layout
    left: 16,
    right: 16,
    zIndex: 999, // Super elevated to catch clicks on both OS platforms
    elevation: 10,
  },
  searchInput: {
    backgroundColor: '#FFFFFF',
    height: 50,
    borderRadius: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#EAF1EA',
    color: '#2B1A1F',
    fontSize: 15,
    shadowColor: '#2B1A1F',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 3,
  },
  suggestionList: {
    backgroundColor: '#FFFFFF',
    marginTop: 6,
    borderRadius: 12,
    maxHeight: 220,
    borderWidth: 1,
    borderColor: '#EADFD0',
    shadowColor: '#2B1A1F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 5,
    elevation: 5,
  },
  suggestionItem: {
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#EADFD0',
  },
  suggestionText: {
    color: '#2B1A1F',
    fontSize: 14,
  },
  fixedMarker: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginTop: -40,
    marginLeft: -23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  currentLocationButton: {
    position: 'absolute',
    right: 16,
    bottom: 24,
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2B1A1F',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 6,
  },
  bottomCard: {
    backgroundColor: '#FFFFFF',
    padding: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    shadowColor: '#2B1A1F',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 15,
    zIndex: 10,
  },
  bottomCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#7D6F70',
    marginBottom: 12,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  addressText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: '#2B1A1F',
    marginLeft: 12,
    lineHeight: 22,
  },
  confirmButton: {
    backgroundColor: THEME_COLOR,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  disabledButton: {
    backgroundColor: '#B3A6A1',
  },
  confirmButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
