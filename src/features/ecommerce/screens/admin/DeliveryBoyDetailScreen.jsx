import React, { useCallback, useState } from 'react';
import { View, Text, Image, ScrollView, TouchableOpacity, ActivityIndicator, Linking, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import useStoreAccess from '../../../../hooks/useStoreAccess';
import { showToast, confirm } from '../../toast';
import * as deliveryBoysApi from '../../../../api/endpoints/deliveryBoys';
import { ECOM } from '../../palette';
import { GreenHeader, StatusBadge, SOURCE, initialOf } from './deliveryBoyUi';

// One of the store's delivery boys: details, and what can be done from where the account is --
// invited -> complete the registration for them; active -> suspend; suspended -> re-activate.
// Approval of self registrations is Kwik Kart's (Super Admin), never the store's.
const DOC_LABEL = { drivingLicence: 'Driving licence', aadhaar: 'Aadhaar', vehicleRc: 'Vehicle RC', pan: 'PAN' };
const fmtDate = (ts) => (ts ? new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

export default function DeliveryBoyDetailScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { orgId, id } = route.params || {};
  // Store staff (2026-11-02): completing a registration is Edit, suspend/re-activate its own action.
  const { can } = useStoreAccess(orgId);
  const insets = useSafeAreaInsets();
  const [boy, setBoy] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    deliveryBoysApi
      .show(orgId, id)
      .then((res) => setBoy(res.data.delivery_boy))
      .catch((e) => showToast(e.message));
  }, [orgId, id]);
  useFocusEffect(load);

  const setSuspended = async (suspended) => {
    if (suspended) {
      const ok = await confirm({
        title: 'Suspend delivery boy?',
        message: `${boy.name} will go offline and can't receive or work on orders until you re-activate them.`,
        confirmText: 'Suspend',
        destructive: true,
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const res = await deliveryBoysApi.update(orgId, boy.id, { suspended });
      setBoy(res.data.delivery_boy);
      showToast(suspended ? 'Suspended' : 'Re-activated');
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(false);
    }
  };

  // Let the delivery boy go from this store (2026-11-06): off every seller's roster here, and
  // another store can then add the number. Orders he hasn't picked up go back to their sellers;
  // the backend refuses while he is carrying one of this store's orders.
  const release = async () => {
    const ok = await confirm({
      title: 'Release from store?',
      message:
        `${boy.name} will be removed from your store's delivery team. Orders they haven't picked up go back to ` +
        "their sellers to assign someone else. Their delivery account stays, so another store can add them.",
      confirmText: 'Release',
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await deliveryBoysApi.release(orgId, boy.id);
      const n = res.data?.released_orders || 0;
      showToast(n ? `Released · ${n} order${n === 1 ? '' : 's'} returned to sellers` : 'Released from your store');
      navigation.goBack();
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!boy) {
    return (
      <View style={styles.container}>
        <GreenHeader title="Delivery boy" />
        <ActivityIndicator style={styles.loading} color={ECOM.primary} />
      </View>
    );
  }

  const rows = [
    ['Mobile', `+91 ${boy.mobile}`, () => Linking.openURL(`tel:${boy.mobile}`)],
    ['Email', boy.email || '—'],
    ['Registration source', SOURCE[boy.source_key] || '—'],
    ['Added on', fmtDate(boy.created_at)],
    ['Registration', boy.registration_complete
      ? `Completed by ${boy.registered_by === 1 ? 'store' : 'delivery boy'} · ${fmtDate(boy.registered_at)}`
      : 'Not completed yet'],
    ['Delivery app', boy.has_app ? 'Signed in' : 'Not signed in yet'],
  ];
  if (boy.city) rows.push(['City', boy.city]);
  if (boy.dob) rows.push(['Date of birth', fmtDate(boy.dob)]);
  if (boy.vehicle_type) rows.push(['Vehicle', [boy.vehicle_type, boy.vehicle_number].filter(Boolean).join(' · ')]);
  if (boy.documents?.length) rows.push(['Documents', boy.documents.map((k) => DOC_LABEL[k] || k).join(', ')]);

  return (
    <View style={styles.container}>
      <GreenHeader title="Delivery boy" subtitle={boy.name} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}>
        <View style={styles.top}>
          <View style={styles.avatar}>
            {boy.photo_url ? (
              <Image source={{ uri: boy.photo_url }} style={styles.avatarImage} />
            ) : (
              <Text style={styles.avatarText}>{initialOf(boy.name)}</Text>
            )}
          </View>
          <Text style={styles.name}>{boy.name}</Text>
          <StatusBadge status={boy.status_key} />
        </View>

        {boy.status_key === 'invited' ? (
          <Text style={styles.note}>
            Waiting for {boy.name} to register in the Kwik Kart Delivery app with +91 {boy.mobile}. Their account
            becomes active as soon as they finish. You can also complete the registration yourself.
          </Text>
        ) : null}

        <View style={styles.card}>
          {rows.map(([label, value, onPress]) => (
            <TouchableOpacity key={label} style={styles.row} disabled={!onPress} onPress={onPress} activeOpacity={0.7}>
              <Text style={styles.rowLabel}>{label}</Text>
              <Text style={[styles.rowValue, onPress && styles.rowLink]}>{value}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {boy.status_key === 'invited' && can('delivery_boys', 'edit') ? (
          <TouchableOpacity
            style={styles.primary}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('DeliveryBoyForm', { orgId, boy })}
          >
            <Text style={styles.primaryText}>Complete registration</Text>
          </TouchableOpacity>
        ) : null}
        {boy.status_key === 'active' && can('delivery_boys', 'update_status') ? (
          <TouchableOpacity style={styles.danger} activeOpacity={0.85} disabled={busy} onPress={() => setSuspended(true)}>
            {busy ? <ActivityIndicator color="#C62828" /> : <Text style={styles.dangerText}>Suspend</Text>}
          </TouchableOpacity>
        ) : null}
        {boy.status_key === 'suspended' && can('delivery_boys', 'update_status') ? (
          <TouchableOpacity style={styles.primary} activeOpacity={0.85} disabled={busy} onPress={() => setSuspended(false)}>
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>Re-activate</Text>}
          </TouchableOpacity>
        ) : null}
        {can('delivery_boys', 'update_status') ? (
          <TouchableOpacity style={styles.releaseBtn} activeOpacity={0.85} disabled={busy} onPress={release}>
            <Text style={styles.releaseText}>Release from store</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  loading: { marginTop: 40 },
  content: { padding: 16 },
  top: { alignItems: 'center', marginBottom: 16 },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: ECOM.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    overflow: 'hidden',
  },
  avatarImage: { width: 64, height: 64 },
  avatarText: { fontSize: 26, fontWeight: 'bold', color: ECOM.primary },
  name: { fontSize: 18, fontWeight: 'bold', color: '#1A1A1A', marginBottom: 8 },
  note: {
    fontSize: 13,
    color: '#1A1A1A',
    lineHeight: 19,
    backgroundColor: '#EAF1FC',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  card: { borderWidth: 1, borderColor: '#EAEAEA', borderRadius: 12, paddingHorizontal: 14 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#EAEAEA',
  },
  rowLabel: { fontSize: 13, color: '#8A8A8A', marginRight: 12 },
  rowValue: { flex: 1, fontSize: 13, color: '#1A1A1A', textAlign: 'right' },
  rowLink: { color: ECOM.primary },
  primary: { backgroundColor: ECOM.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 20 },
  primaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  danger: { borderWidth: 1, borderColor: '#C62828', borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 20 },
  dangerText: { color: '#C62828', fontSize: 15, fontWeight: '600' },
  releaseBtn: { paddingVertical: 14, alignItems: 'center', marginTop: 10 },
  releaseText: { color: '#6B7280', fontSize: 14, fontWeight: '600', textDecorationLine: 'underline' },
});
