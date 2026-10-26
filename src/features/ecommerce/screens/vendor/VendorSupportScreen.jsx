import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, StatusBar, Linking, ActivityIndicator } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import VendorHeader from './components/VendorHeader';
import VendorTabBar from './components/VendorTabBar';
import { VENDOR_GREEN } from './vendorMock';
import * as orgsApi from '../../../../api/endpoints/orgs';
import { showToast } from '../../toast';

// Replaces the VendorComingSoonScreen stub (2026-09-21) — the vendor's one support action for
// now is calling the org admin who runs their marketplace. This module has no vendor-specific
// session yet (see vendorMock.js), so the org is resolved the same way the module's entry point
// does: the current logged-in user's own org (they reach this via CreateNewSheet's "Vendor
// Dashboard" row, i.e. the org admin previewing the vendor side). GET /orgs/:id/admin-contact
// returns that org's admin's registered mobile (users_t.mobile).
export default function VendorSupportScreen({ navigation }) {
  const [contact, setContact] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    orgsApi
      .myOrgs()
      .then((res) => {
        const orgs = res.data.orgs || [];
        const org = orgs.find((o) => o.role_key === 'org_admin') || orgs[0];
        if (!org) return null;
        return orgsApi.adminContact(org.id).then((r) => r.data);
      })
      .then((data) => {
        if (!cancelled) setContact(data || null);
      })
      .catch((e) => {
        if (!cancelled) showToast(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const call = () => contact?.mobile && Linking.openURL(`tel:${contact.mobile}`);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <VendorHeader navigation={navigation} title="Support" />

      <View style={styles.body}>
        {loading ? (
          <ActivityIndicator color={VENDOR_GREEN} />
        ) : contact ? (
          <View style={styles.card}>
            <View style={styles.badge}>
              <Icon name="headset-outline" size={28} color={VENDOR_GREEN} />
            </View>
            <Text style={styles.title}>Need help?</Text>
            <Text style={styles.sub}>Call your Utsav admin for support</Text>
            <Text style={styles.name}>{contact.name}</Text>
            <Text style={styles.number}>{contact.mobile}</Text>
            <TouchableOpacity style={styles.callBtn} activeOpacity={0.85} onPress={call}>
              <Icon name="call" size={18} color="#FFFFFF" />
              <Text style={styles.callText}>Call Admin</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.card}>
            <Icon name="alert-circle-outline" size={40} color="#C9C9C9" />
            <Text style={styles.sub}>Admin contact isn't available right now.</Text>
          </View>
        )}
      </View>

      <VendorTabBar navigation={navigation} active="support" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: {
    width: '100%',
    alignItems: 'center',
    gap: 6,
    padding: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EAEAEA',
  },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(68, 161, 20, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: { fontSize: 16, fontWeight: '700', color: '#1A1A1A' },
  sub: { fontSize: 12, color: '#8A8A8A', textAlign: 'center' },
  name: { fontSize: 14, fontWeight: '600', color: '#1A1A1A', marginTop: 10 },
  number: { fontSize: 15, fontWeight: '700', color: '#1A1A1A' },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: VENDOR_GREEN,
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 10,
    marginTop: 16,
  },
  callText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
