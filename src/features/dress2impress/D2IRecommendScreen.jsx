import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { GOOGLE_MAPS_API_KEY } from '@env';
import * as visitorApi from '../../api/endpoints/visitor';
import { showToast } from '../ecommerce/toast';
import { D, SERIF } from './d2i';
import { D2IHeader, PrimaryButton, Wave } from './D2IUi';

// Google Places type -> a store type, by keyword on the store type's name.
const TYPE_HINTS = [
  [/supermarket|grocery_or_supermarket/, /super ?market/i], [/grocery|convenience_store/, /grocery/i], [/clothing|shoe|jewelry|department_store/, /fashion|cloth/i],
  [/pharmacy|drugstore|hospital|doctor/, /medical/i], [/bakery/, /bakery|sweet/i], [/furniture|home_goods/, /furniture/i], [/electronics/, /electronic/i],
  [/hardware/, /hardware/i], [/beauty|hair_care|spa/, /beauty/i], [/pet_store/, /pet/i],
];

const Field = ({ icon, label, required, value, onChangeText, keyboardType, maxLength, onFocus }) => (
  <View style={styles.field}>
    <Icon name={icon} size={20} color={D.ink} style={{ width: 28 }} />
    <TextInput
      style={styles.input}
      value={value}
      onChangeText={onChangeText}
      placeholder={`${label}${required ? ' *' : ''}`}
      placeholderTextColor={D.muted}
      keyboardType={keyboardType}
      maxLength={maxLength}
      onFocus={onFocus}
    />
  </View>
);

// "Recommend a Store": search the business on Google Places (the same Places calls the address map and Create Your
// Store already make), the details fill the form, and Submit saves the recommendation for the team.
export default function D2IRecommendScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const user = useSelector((s) => s.auth.user);
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [place, setPlace] = useState(null); // { place_id, name, address, lat, lng, types }
  const [types, setTypes] = useState([]);
  const [phone, setPhone] = useState('');
  const [store, setStore] = useState('');
  const [business, setBusiness] = useState('');
  const [contact, setContact] = useState(user?.name || '');
  const [mobile, setMobile] = useState(String(user?.mobile || user?.phone || '').replace(/^\+?91/, ''));
  const [busy, setBusy] = useState(false);
  const scroller = useRef(null);
  const timer = useRef(null);
  const seq = useRef(0);

  useEffect(() => { visitorApi.myStores().then((r) => setTypes(r.data?.store_types || [])).catch(() => {}); }, []);

  const onQuery = (t) => {
    setQ(t);
    setPlace(null);
    clearTimeout(timer.current);
    if (t.trim().length < 3) { setResults([]); setSearching(false); return; }
    setSearching(true);
    const mine = ++seq.current;
    timer.current = setTimeout(async () => {
      try {
        const url = `https://maps.googleapis.com/maps/api/place/autocomplete/json?input=${encodeURIComponent(t.trim())}&types=establishment&key=${GOOGLE_MAPS_API_KEY}&components=country:in`;
        const j = await (await fetch(url)).json();
        if (mine !== seq.current) return;
        if (j.status && j.status !== 'OK' && j.status !== 'ZERO_RESULTS') showToast(j.error_message ? 'Store search is unavailable right now' : 'Could not search stores');
        setResults(j.predictions || []);
      } catch {
        if (mine === seq.current) { setResults([]); showToast('Check your internet connection'); }
      }
      if (mine === seq.current) setSearching(false);
    }, 350);
  };

  const pick = async (p) => {
    Keyboard.dismiss();
    setResults([]);
    setQ(p.structured_formatting?.main_text || p.description);
    setSearching(true);
    try {
      const url = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${p.place_id}&fields=name,formatted_address,formatted_phone_number,international_phone_number,geometry,types,place_id&key=${GOOGLE_MAPS_API_KEY}`;
      const j = await (await fetch(url)).json();
      const r = j.result;
      if (!r) throw new Error('no details');
      setPlace({ place_id: r.place_id || p.place_id, name: r.name, address: r.formatted_address, lat: r.geometry?.location?.lat, lng: r.geometry?.location?.lng, types: r.types || [] });
      // Fill what Google knows; the customer can still edit every field.
      if (r.name) { setStore(r.name); setBusiness(r.name); }
      const tel = r.international_phone_number || r.formatted_phone_number || '';
      if (tel) setPhone(tel.replace(/[^\d+]/g, '').replace(/^\+91/, ''));
    } catch {
      showToast('Could not load that business. Fill in the details yourself.');
      setPlace({ place_id: p.place_id, name: p.structured_formatting?.main_text || p.description, address: p.description, types: p.types || [] });
      setStore(p.structured_formatting?.main_text || '');
      setBusiness(p.structured_formatting?.main_text || '');
    }
    setSearching(false);
    setTimeout(() => scroller.current?.scrollTo({ y: 260, animated: true }), 120);
  };

  const storeTypeId = useMemo(() => {
    const kinds = (place?.types || []).join(' ');
    const name = `${place?.name || ''} ${kinds}`;
    for (const [rx, label] of TYPE_HINTS) {
      if (rx.test(kinds) || rx.test(name.toLowerCase())) {
        const hit = types.find((t) => label.test(t.name));
        if (hit) return hit.id;
      }
    }
    return route.params?.typeId || null;
  }, [place, types, route.params?.typeId]);

  const submit = async () => {
    if (busy) return;
    const m = mobile.replace(/\D/g, '');
    if (!store.trim()) return showToast('Enter the merchant / store name');
    if (!business.trim()) return showToast('Enter the business name');
    if (!contact.trim()) return showToast('Enter the contact person');
    if (m.length < 10) return showToast('Enter a valid 10-digit mobile number');
    setBusy(true);
    try {
      await visitorApi.recommendStore({
        store_name: store.trim(), business_name: business.trim(), contact_person: contact.trim(), mobile: m.slice(-10), phone: phone.trim() || undefined,
        place_id: place?.place_id, place_name: place?.name, formatted_address: place?.address, latitude: place?.lat, longitude: place?.lng, store_type_id: storeTypeId || undefined,
      });
      navigation.replace('D2IThankYou');
    } catch (e) {
      if (e.status === 409) {
        showToast('You have already recommended this store.');
        navigation.popTo('VisitorHome', { tab: 'stores' });
      } else {
        showToast(e.message || 'Could not submit. Please try again.');
      }
    }
    setBusy(false);
  };

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <D2IHeader onBack={() => navigation.goBack()} title="Add Favorite Store" paddingTop={insets.top + 6} />
      <ScrollView ref={scroller} contentContainerStyle={{ paddingBottom: 150 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={styles.illu}>
            <MaterialCommunityIcons name="map-marker" size={34} color={D.danger} style={{ position: 'absolute', top: -4, alignSelf: 'center' }} />
            <MaterialCommunityIcons name="storefront" size={76} color={D.danger} style={{ marginTop: 24 }} />
          </View>
          <View style={styles.bubble}>
            <Text style={styles.bubbleTitle}>Oh! We are not{'\n'}yet at your location</Text>
            <Text style={styles.bubbleText}>Recommend a store near you and get <Text style={styles.off}> 25% OFF </Text> on your first order.</Text>
          </View>
        </View>

        <View style={styles.searchWrap}>
          <Icon name="search" size={22} color={D.ink} />
          <TextInput style={styles.search} value={q} onChangeText={onQuery} placeholder="Search Store Here" placeholderTextColor={D.muted} autoCorrect={false} returnKeyType="search" />
          {searching ? <ActivityIndicator color={D.burgundy} /> : q ? <TouchableOpacity onPress={() => { onQuery(''); }}><Icon name="close-circle" size={20} color={D.muted} /></TouchableOpacity> : null}
        </View>
        {results.length ? (
          <View style={styles.results}>
            {results.slice(0, 6).map((p) => (
              <TouchableOpacity key={p.place_id} style={styles.result} onPress={() => pick(p)} activeOpacity={0.8}>
                <Icon name="location-outline" size={20} color={D.crimson} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.resName} numberOfLines={1}>{p.structured_formatting?.main_text || p.description}</Text>
                  <Text style={styles.resSub} numberOfLines={1}>{p.structured_formatting?.secondary_text || ''}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
        {place?.address ? <View style={styles.picked}><Icon name="checkmark-circle" size={18} color={D.ok} /><Text style={styles.pickedText} numberOfLines={2}>{place.address}</Text></View> : null}

        <Text style={styles.sec}>Store Details</Text>
        <View style={{ paddingHorizontal: 16, gap: 12 }}>
          <Field icon="call-outline" label="Phone Number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={15} />
          <Field icon="storefront-outline" label="Merchant / Store Name" required value={store} onChangeText={setStore} maxLength={150} />
          <Field icon="business-outline" label="Business Name" required value={business} onChangeText={setBusiness} maxLength={150} />
          <Field icon="person-outline" label="Contact Person" required value={contact} onChangeText={setContact} maxLength={150} />
          <Field icon="phone-portrait-outline" label="Mobile Number" required value={mobile} onChangeText={setMobile} keyboardType="phone-pad" maxLength={13} />
        </View>
        <View style={{ paddingHorizontal: 16, marginTop: 22 }}>
          <PrimaryButton label="Submit" icon="send-outline" onPress={submit} busy={busy} />
        </View>
      </ScrollView>
      <View style={styles.wave} pointerEvents="none"><Wave height={56} /></View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: D.paper },
  hero: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginTop: 6, backgroundColor: D.tint2, borderRadius: 22, padding: 12, gap: 10 },
  illu: { width: 120, height: 120, alignItems: 'center', justifyContent: 'center' },
  bubble: { flex: 1, backgroundColor: D.white, borderRadius: 18, padding: 14 },
  bubbleTitle: { fontSize: 18, fontWeight: '800', color: D.ink, lineHeight: 23 },
  bubbleText: { fontSize: 13, color: D.ink, marginTop: 6, lineHeight: 20 },
  off: { backgroundColor: D.burgundy, color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  searchWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: D.white, borderRadius: 99, borderWidth: 1, borderColor: D.border, marginHorizontal: 16, marginTop: 16, paddingHorizontal: 16 },
  search: { flex: 1, fontSize: 15.5, color: D.ink, paddingVertical: 13 },
  results: { marginHorizontal: 16, marginTop: 8, backgroundColor: D.white, borderRadius: 16, borderWidth: 1, borderColor: D.border, overflow: 'hidden' },
  result: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: D.border },
  resName: { fontSize: 14.5, fontWeight: '700', color: D.ink },
  resSub: { fontSize: 12, color: D.muted, marginTop: 1 },
  picked: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 20, marginTop: 10 },
  pickedText: { flex: 1, fontSize: 12.5, color: D.muted },
  sec: { fontSize: 22, fontWeight: '800', color: D.ink, marginTop: 22, marginBottom: 12, paddingHorizontal: 16 },
  field: { flexDirection: 'row', alignItems: 'center', backgroundColor: D.white, borderRadius: 14, borderWidth: 1, borderColor: D.border, paddingHorizontal: 14 },
  input: { flex: 1, fontSize: 15.5, color: D.ink, paddingVertical: 14 },
  wave: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
