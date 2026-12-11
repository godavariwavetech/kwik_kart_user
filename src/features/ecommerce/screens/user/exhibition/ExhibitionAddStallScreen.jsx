import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform, StyleSheet, ActivityIndicator } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../../../toast';
import * as exhibitionsApi from '../../../../../api/endpoints/exhibitions';
import * as orgsApi from '../../../../../api/endpoints/orgs';
import * as vendorsApi from '../../../../../api/endpoints/vendors';
import * as ecommerceApi from '../../../../../api/endpoints/ecommerce';
import { MART_ORG_TYPE } from '../../../../../config/config';
import { Btn, Field, Page, X, inputStyle } from './exhibitionUi';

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

  if (sent) {
    return (
      <Page navigation={navigation} title="Add my stall" subtitle={title}>
        <View style={styles.sent}>
          <View style={styles.sentIcon}><Icon name="hourglass-outline" size={34} color="#B7791F" /></View>
          <Text style={styles.sentTitle}>Request sent</Text>
          <Text style={styles.sentSub}>
            The Exhibition Admin will review your store. Once it is approved it appears here as a stall with all its products, and you manage it in the
            Admin/Vendor app (My Organizations, Exhibitions) with this same mobile number.
          </Text>
          <Btn label="Done" color={X.orange} onPress={() => navigation.goBack()} />
        </View>
      </Page>
    );
  }

  const Choice = ({ on, label, onPress }) => (
    <TouchableOpacity style={[styles.choice, on && styles.choiceOn]} activeOpacity={0.85} onPress={onPress}>
      <Icon name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? X.orange : '#9AA4B2'} />
      <Text style={styles.choiceText} numberOfLines={1}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <Page navigation={navigation} title="Add my stall" subtitle={title}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {stores === null ? <ActivityIndicator color={X.orange} style={{ marginTop: 30 }} /> : !stores.length ? (
            <View style={styles.noStore}>
              <Icon name="storefront-outline" size={40} color="#B5B5B5" />
              <Text style={styles.noStoreTitle}>You don't have a store yet</Text>
              <Text style={styles.noStoreSub}>A stall is your store. Create it first, then add it to this exhibition.</Text>
              <Btn label="Create your store" color={X.orange} onPress={() => navigation.navigate('CreateYourStore')} />
            </View>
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
                  placeholderTextColor="#9AA4B2"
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
  choice: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: X.border, borderRadius: 12, paddingHorizontal: 12, height: 46, marginBottom: 8 },
  choiceOn: { borderColor: X.orange, backgroundColor: X.orangeBg },
  choiceText: { flex: 1, fontSize: 14, fontWeight: '600', color: '#1A1A1A' },
  info: { backgroundColor: X.orangeBg, borderRadius: 12, padding: 12, marginBottom: 16 },
  infoText: { fontSize: 12.5, color: '#7A4B00', lineHeight: 18 },
  noStore: { alignItems: 'center', paddingTop: 30, gap: 8 },
  noStoreTitle: { fontSize: 16, fontWeight: '800', color: '#1F2937' },
  noStoreSub: { fontSize: 13, color: X.gray, textAlign: 'center', marginBottom: 10 },
  sent: { padding: 24, alignItems: 'center' },
  sentIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#FFF4D6', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  sentTitle: { fontSize: 18, fontWeight: '800', color: '#1A1A1A' },
  sentSub: { fontSize: 13, color: X.gray, textAlign: 'center', lineHeight: 19, marginVertical: 10 },
});
