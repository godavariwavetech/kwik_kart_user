import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, FlatList, TextInput, StatusBar } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ECOM } from '../../palette';

// Static build: no Google Maps (it needs an API key tied to the app), so the location is picked
// from a list of delivery areas instead. Same contract as the map version -- reached with
// { targetRoute }, and Confirm merges selectedAddress / selectedCoordinates / selectedCity /
// selectedState / selectedPincode back into targetRoute's params ({ merge: true, pop: true }).
const AREAS = [
  { area: 'Tarnaka', pincode: '500017', latitude: 17.4278, longitude: 78.54 },
  { area: 'Secunderabad', pincode: '500003', latitude: 17.4399, longitude: 78.4983 },
  { area: 'Ameerpet', pincode: '500016', latitude: 17.4375, longitude: 78.4482 },
  { area: 'Banjara Hills', pincode: '500034', latitude: 17.4156, longitude: 78.4347 },
  { area: 'Jubilee Hills', pincode: '500033', latitude: 17.4326, longitude: 78.4071 },
  { area: 'Madhapur', pincode: '500081', latitude: 17.4483, longitude: 78.3915 },
  { area: 'Gachibowli', pincode: '500032', latitude: 17.4401, longitude: 78.3489 },
  { area: 'Kukatpally', pincode: '500072', latitude: 17.4849, longitude: 78.4138 },
  { area: 'Begumpet', pincode: '500016', latitude: 17.4447, longitude: 78.4664 },
  { area: 'Habsiguda', pincode: '500007', latitude: 17.4062, longitude: 78.5391 },
  { area: 'Uppal', pincode: '500039', latitude: 17.4058, longitude: 78.5591 },
  { area: 'Dilsukhnagar', pincode: '500060', latitude: 17.3688, longitude: 78.5247 },
  { area: 'Kondapur', pincode: '500084', latitude: 17.4697, longitude: 78.3576 },
  { area: 'Miyapur', pincode: '500049', latitude: 17.4969, longitude: 78.3548 },
];

export default function EcommerceMapSelectionScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);

  const q = query.trim().toLowerCase();
  const areas = q ? AREAS.filter((a) => a.area.toLowerCase().includes(q) || a.pincode.includes(q)) : AREAS;

  const confirm = () => {
    if (!selected) return;
    navigation.navigate(
      route.params?.targetRoute || 'EcommerceAddressForm',
      {
        selectedAddress: `${selected.area}, Hyderabad`,
        selectedCoordinates: { latitude: selected.latitude, longitude: selected.longitude },
        selectedCity: 'Hyderabad',
        selectedState: 'Telangana',
        selectedPincode: selected.pincode,
      },
      { merge: true, pop: true },
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Icon name="arrow-back" color="#0f172a" size={24} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Select Location</Text>
      </View>

      <View style={styles.searchBox}>
        <Icon name="search" size={18} color="#94A3B8" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search area or pincode"
          placeholderTextColor="#94A3B8"
          value={query}
          onChangeText={setQuery}
        />
      </View>

      <Text style={styles.sectionLabel}>Delivery areas in Hyderabad</Text>

      <FlatList
        data={areas}
        keyExtractor={(a) => a.area}
        contentContainerStyle={{ paddingBottom: 120 }}
        renderItem={({ item }) => {
          const active = selected?.area === item.area;
          return (
            <TouchableOpacity
              style={[styles.row, active && styles.rowActive]}
              activeOpacity={0.75}
              onPress={() => setSelected(item)}
            >
              <View style={[styles.pin, active && styles.pinActive]}>
                <Icon name="location" size={18} color={active ? '#FFFFFF' : ECOM.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.areaName}>{item.area}</Text>
                <Text style={styles.areaSub}>Hyderabad, Telangana {item.pincode}</Text>
              </View>
              {active ? <Icon name="checkmark-circle" size={22} color={ECOM.primary} /> : null}
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={<Text style={styles.empty}>We don't deliver there yet.</Text>}
      />

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <TouchableOpacity
          style={[styles.confirmBtn, !selected && styles.confirmBtnDisabled]}
          activeOpacity={0.85}
          disabled={!selected}
          onPress={confirm}
        >
          <Text style={styles.confirmText}>Confirm Location</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12 },
  backButton: { padding: 4, marginRight: 12 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  searchInput: { flex: 1, paddingVertical: 10, marginLeft: 8, fontSize: 14, color: '#0f172a' },
  sectionLabel: { marginTop: 18, marginBottom: 6, marginHorizontal: 16, fontSize: 13, fontWeight: '600', color: '#64748B' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EEF2F6',
  },
  rowActive: { borderColor: ECOM.primary, backgroundColor: ECOM.primarySoft },
  pin: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: ECOM.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  pinActive: { backgroundColor: ECOM.primary },
  areaName: { fontSize: 15, fontWeight: '600', color: '#0f172a' },
  areaSub: { marginTop: 2, fontSize: 12, color: '#64748B' },
  empty: { textAlign: 'center', marginTop: 32, color: '#64748B' },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EEF2F6',
  },
  confirmBtn: { backgroundColor: ECOM.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  confirmBtnDisabled: { opacity: 0.5 },
  confirmText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
