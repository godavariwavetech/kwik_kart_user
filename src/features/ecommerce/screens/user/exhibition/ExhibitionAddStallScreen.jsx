import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useSelector } from 'react-redux';
import { Dropdown } from 'react-native-element-dropdown';
import { showToast } from '../../../toast';
import * as exhibitionsApi from '../../../../../api/endpoints/exhibitions';
import * as orgsApi from '../../../../../api/endpoints/orgs';
import * as vendorsApi from '../../../../../api/endpoints/vendors';
import * as ecommerceApi from '../../../../../api/endpoints/ecommerce';
import { MART_ORG_TYPE } from '../../../../../config/config';
import { Btn, Field, Page, X, inputStyle } from './exhibitionUi';
import { StoreChoicesSkeleton } from './ExhibitionSkeletons';

// Add my stall: a store admin asks the Exhibition Admin to put their EXISTING store in this exhibition.
// All the store's products (or one seller's) then appear in the stall by themselves, so nothing is
// entered twice. A person with no store yet creates one first (Create Your Store), then comes back.
export default function ExhibitionAddStallScreen({ navigation, route }) {
  const { exhibitionId, title } = route?.params || {};
  const [stores, setStores] = useState(null);
  const [orgId, setOrgId] = useState(null);
  const [sellers, setSellers] = useState([]);
  const [vendorId, setVendorId] = useState(null);
  const [storeTypes, setStoreTypes] = useState([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  // No store of their own: the stall is requested as a new seller (shop name + type), same login number.
  const user = useSelector((s) => s.auth.user);
  const [shopName, setShopName] = useState('');
  const [newTypeId, setNewTypeId] = useState(null);
  const [city, setCity] = useState('');
  const [ownerName, setOwnerName] = useState(user?.name || '');
  const [sentOwn, setSentOwn] = useState(false);

  useEffect(() => {
    orgsApi.myOrgs().then((r) => {
      setStores((r.data.orgs || []).filter(
        (o) => o.org_type === MART_ORG_TYPE && o.membership_status === 2 && o.role_key === 'org_admin' && o.module_keys?.includes('super_mart'),
      ));
    }).catch((e) => { showToast(e.message); setStores([]); });
  }, []);

  useEffect(() => {
    ecommerceApi.listStoreTypes().then((r) => setStoreTypes(r.data.store_types || [])).catch(() => {});
  }, []);

  useEffect(() => {
    setSellers([]);
    setVendorId(null);
    if (!orgId) return;
    vendorsApi.list(orgId).then((r) => setSellers((r.data.vendors || []).filter((v) => v.approval_status === 2 && v.status === 1))).catch(() => {});
  }, [orgId]);

  // The chosen store's type (Kirana, Fashion, ...): taken from its sellers, not asked again.
  const typeId = sellers.map((v) => v.catalog_store_type_id || v.store_type_id).find(Boolean);
  const storeTypeName = (storeTypes.find((t) => t.id === typeId) || {}).name || (orgId ? 'Not set' : '');

  const submit = async () => {
    if (!orgId) return showToast('Choose the store to add');
    setBusy(true);
    try {
      await exhibitionsApi.requestStall(exhibitionId, { org_id: orgId, vendor_id: vendorId || undefined, note: note.trim() || undefined });
      setSent(true);
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(false);
    }
  };

  // No store yet: ask for a stall as a new seller. Goes to the Exhibition Admin as pending; once approved the
  // same login number opens the Seller app on this exhibition's stall.
  const submitOwn = async () => {
    if (shopName.trim().length < 2) return showToast('Enter your shop name');
    if (!newTypeId) return showToast('Choose your store type');
    setBusy(true);
    try {
      await exhibitionsApi.requestOwnStall(exhibitionId, {
        shop_name: shopName.trim(), store_type_id: newTypeId, city: city.trim() || undefined,
        contact_name: ownerName.trim() || user?.name || undefined, note: note.trim() || undefined,
      });
      setSentOwn(true);
      setSent(true);
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <Page navigation={navigation} title="Add my stall" subtitle={title}>
        <ScrollView contentContainerStyle={styles.sent} showsVerticalScrollIndicator={false}>
          <View style={styles.sentIcon}><Icon name="hourglass-outline" size={34} color="#8C5A69" /></View>
          <Text style={styles.sentTitle}>Request sent</Text>
          <Text style={styles.sentSub}>
            {sentOwn
              ? 'The Exhibition Admin will review your request. Once it is approved your stall appears here, and you log in to the Seller app with this same mobile number to add your products and manage the stall.'
              : 'The Exhibition Admin will review your store. Once it is approved it appears here as a stall with all its products, and you manage it in the Admin/Vendor app (My Organizations, Exhibitions) with this same mobile number.'}
          </Text>
          <Btn label="Done" color={X.orange} style={styles.doneBtn} onPress={() => navigation.goBack()} />
        </ScrollView>
      </Page>
    );
  }

  const Choice = ({ on, label, onPress }) => (
    <TouchableOpacity style={[styles.choice, on && styles.choiceOn]} activeOpacity={0.85} onPress={onPress}>
      <Icon name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? X.orange : '#B3A6A1'} />
      <Text style={styles.choiceText} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <Page navigation={navigation} title="Add my stall" subtitle={title}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {stores === null ? <StoreChoicesSkeleton /> : !stores.length ? (
            <>
              <View style={styles.info}>
                <Text style={styles.infoText}>
                  You don't have a store yet, so tell us about your shop. The Exhibition Admin reviews your request; once approved you log in to the
                  Seller app with this same number to add products and manage your stall.
                </Text>
              </View>
              <Field label="Mobile number">
                <TextInput style={[inputStyle, { color: '#7D6F70' }]} value={String(user?.mobile || '')} editable={false} placeholder="Your login number" placeholderTextColor="#B3A6A1" />
              </Field>
              <Field label="Shop name" required>
                <TextInput
                  style={inputStyle}
                  value={shopName}
                  onChangeText={setShopName}
                  maxLength={255}
                  placeholder="e.g. Rang Boutique"
                  placeholderTextColor="#B3A6A1"
                />
              </Field>
              {/* Store type: a searchable dropdown (type to filter the long list). */}
              <Field label="Store type" required>
                <Dropdown
                  style={[inputStyle, styles.dropdown]}
                  selectedTextStyle={styles.dropdownText}
                  placeholderStyle={styles.dropdownPlaceholder}
                  itemTextStyle={styles.dropdownText}
                  inputSearchStyle={styles.dropdownSearch}
                  containerStyle={styles.dropdownList}
                  data={storeTypes}
                  labelField="name"
                  valueField="id"
                  value={newTypeId}
                  search
                  searchPlaceholder="Search store type"
                  placeholder={storeTypes.length ? 'Select store type' : 'Loading store types...'}
                  disable={!storeTypes.length}
                  maxHeight={300}
                  onChange={(t) => setNewTypeId(t.id)}
                  renderRightIcon={() => <Icon name="chevron-down" size={18} color="#7D6F70" />}
                />
                <Text style={styles.typeHint}>It decides the categories you see when adding products.</Text>
              </Field>
              <Field label="Owner name">
                <TextInput
                  style={inputStyle}
                  value={ownerName}
                  onChangeText={setOwnerName}
                  maxLength={100}
                  placeholder="Optional"
                  placeholderTextColor="#B3A6A1"
                />
              </Field>
              <Field label="City">
                <TextInput
                  style={inputStyle}
                  value={city}
                  onChangeText={setCity}
                  maxLength={100}
                  placeholder="Optional"
                  placeholderTextColor="#B3A6A1"
                />
              </Field>
              <Field label="Note to the organiser">
                <TextInput
                  style={[inputStyle, { height: 90, paddingTop: 12 }]}
                  value={note}
                  onChangeText={setNote}
                  multiline
                  maxLength={500}
                  placeholder="What will you sell?"
                  placeholderTextColor="#B3A6A1"
                  textAlignVertical="top"
                />
              </Field>
              <Btn label={busy ? 'Sending...' : 'Send request'} color={X.orange} onPress={submitOwn} disabled={busy} />
              <TouchableOpacity style={styles.altLink} onPress={() => navigation.navigate('CreateYourStore')}>
                <Text style={styles.altLinkText}>Prefer your own independent store? Create your store instead</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Field label="Which store do you want to add?" required>
                {stores.map((o) => <Choice key={o.id} on={orgId === o.id} label={o.org_name} onPress={() => setOrgId(orgId === o.id ? null : o.id)} />)}
              </Field>
              {orgId ? (
                <Field label="Store type">
                  <View style={[inputStyle, { justifyContent: 'center' }]}>
                    <Text style={styles.choiceText}>{storeTypeName}</Text>
                  </View>
                </Field>
              ) : null}
              {orgId && sellers.length > 1 ? (
                <Field label="Show products of">
                  {[{ id: null, business_name: 'All sellers of this store' }, ...sellers].map((v) => (
                    <Choice key={String(v.id)} on={vendorId === v.id} label={v.business_name} onPress={() => setVendorId(v.id)} />
                  ))}
                </Field>
              ) : null}
              <Field label="Note to the organiser">
                <TextInput
                  style={[inputStyle, { height: 100, paddingTop: 12 }]}
                  value={note}
                  onChangeText={setNote}
                  multiline
                  maxLength={500}
                  placeholder="What will you sell? Anything the admin should know"
                  placeholderTextColor="#B3A6A1"
                  textAlignVertical="top"
                />
              </Field>
              <View style={styles.info}>
                <Text style={styles.infoText}>The Exhibition Admin reviews your request and gives you a stall number. Your store's products carry over, so you don't add them again.</Text>
              </View>
              <Btn label={busy ? 'Sending...' : 'Send request'} color={X.orange} onPress={submit} disabled={busy} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 32 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: X.border, borderRadius: 14, paddingHorizontal: 12, height: 46, marginBottom: 8 },
  choiceOn: { borderColor: X.orange, backgroundColor: X.orangeBg },
  choiceText: { flex: 1, fontSize: 14, fontWeight: '600', color: '#2B1A1F' },
  info: { backgroundColor: X.orangeBg, borderRadius: 14, padding: 12, marginBottom: 16 },
  infoText: { fontSize: 12.5, color: '#8C5A69', lineHeight: 18 },
  dropdown: { justifyContent: 'center', paddingHorizontal: 12 },
  dropdownText: { fontSize: 14, color: '#2B1A1F' },
  dropdownPlaceholder: { fontSize: 14, color: '#B3A6A1' },
  dropdownSearch: { height: 42, fontSize: 14, borderRadius: 8 },
  dropdownList: { borderRadius: 14, overflow: 'hidden' },
  typeHint: { fontSize: 12, color: X.gray, marginTop: 6 },
  altLink: { alignItems: 'center', paddingVertical: 16 },
  altLinkText: { fontSize: 12.5, color: X.gray, textDecorationLine: 'underline' },
  sent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, paddingTop: 24, paddingBottom: 32 },
  doneBtn: { alignSelf: 'stretch', marginTop: 12, paddingHorizontal: 16 },
  sentIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#F1E3E7', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  sentTitle: { fontSize: 18, fontWeight: '700', color: '#2B1A1F' },
  sentSub: { fontSize: 13, color: X.gray, textAlign: 'center', lineHeight: 19, marginVertical: 10 },
});
