import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, StatusBar } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../../toast';
import * as vendorsApi from '../../../../api/endpoints/vendors';

const COLORS = {
  green: '#44A114',
  greenSoft: '#F0F9EC',
  amber: '#E08A00',
  amberSoft: '#FFF4E0',
  red: '#D32F2F',
  redSoft: '#FDECEA',
  dark: '#1A1A1A',
  light: '#666666',
};

// vendors_t.approval_status: 1 pending, 2 approved, 3 rejected (Super Admin decides).
const STATES = {
  1: {
    icon: 'time-outline',
    tone: COLORS.amber,
    soft: COLORS.amberSoft,
    title: "🎉 You're almost there!",
    body: 'Our team will verify your details and activate your Kwik Kart store.',
    pill: 'Waiting for approval',
  },
  2: {
    icon: 'checkmark-circle',
    tone: COLORS.green,
    soft: COLORS.greenSoft,
    title: 'Your store is approved!',
    body: 'Your Kwik Kart store is now active. You can start adding your products.',
    pill: 'Approved',
  },
  3: {
    icon: 'close-circle',
    tone: COLORS.red,
    soft: COLORS.redSoft,
    title: 'Registration not approved',
    body: 'Our team could not approve your registration.',
    pill: 'Rejected',
  },
};

export default function VendorApprovalStatus({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { vendorId } = route.params || {};
  const [vendor, setVendor] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    if (!vendorId) return undefined;
    setLoading(true);
    vendorsApi
      .get(vendorId)
      .then((res) => setVendor(res.data.vendor))
      .catch((e) => showToast(e.message))
      .finally(() => setLoading(false));
    return undefined;
  }, [vendorId]);

  // Re-checks each time the screen is shown, so an approval made meanwhile is picked up.
  useFocusEffect(load);

  const state = STATES[vendor?.approval_status] || STATES[1];
  const goHome = () => navigation.navigate('Ecommerce');

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.body}>
        <View style={[styles.circle, { backgroundColor: state.soft }]}>
          <Icon name={state.icon} size={64} color={state.tone} />
        </View>

        <View style={[styles.pill, { backgroundColor: state.soft }]}>
          <Text style={[styles.pillText, { color: state.tone }]}>{state.pill}</Text>
        </View>

        <Text style={styles.title}>{state.title}</Text>
        <Text style={styles.text}>{state.body}</Text>
        {vendor?.approval_status === 3 && vendor.rejection_reason ? (
          <Text style={styles.reason}>Reason: {vendor.rejection_reason}</Text>
        ) : null}

        {vendor ? (
          <View style={styles.card}>
            <Text style={styles.cardName} numberOfLines={1}>
              {vendor.business_name}
            </Text>
            {vendor.store_type_name || vendor.category ? <Text style={styles.cardMeta}>{vendor.store_type_name || vendor.category}</Text> : null}
          </View>
        ) : null}
      </View>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        {vendor?.approval_status === 3 ? (
          <TouchableOpacity
            style={[styles.cta, styles.ctaSpaced]}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('VendorRegistrationForm')}
          >
            <Text style={styles.ctaText}>Register again</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={styles.cta} activeOpacity={0.85} onPress={goHome}>
          <Text style={styles.ctaText}>Back to Home</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.refresh} onPress={load} disabled={loading} hitSlop={8}>
          {loading ? (
            <ActivityIndicator size="small" color={COLORS.green} />
          ) : (
            <Text style={styles.refreshText}>Check status</Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  circle: {
    width: 128,
    height: 128,
    borderRadius: 64,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  pill: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 5, marginBottom: 16 },
  pillText: { fontSize: 12, fontWeight: '700' },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.dark, textAlign: 'center' },
  text: { fontSize: 14, color: COLORS.light, textAlign: 'center', lineHeight: 21, marginTop: 10 },
  reason: { fontSize: 13, color: COLORS.red, textAlign: 'center', marginTop: 10 },
  card: {
    marginTop: 28,
    borderWidth: 1,
    borderColor: '#E6E6E6',
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: 'center',
    maxWidth: '100%',
  },
  cardName: { fontSize: 15, fontWeight: '700', color: COLORS.dark },
  cardMeta: { fontSize: 12, color: COLORS.light, marginTop: 3 },
  footer: { paddingHorizontal: 16, paddingTop: 8, alignItems: 'center' },
  cta: {
    alignSelf: 'stretch',
    backgroundColor: COLORS.green,
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: 'center',
    elevation: 3,
  },
  ctaSpaced: { marginBottom: 10 },
  ctaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  refresh: { marginTop: 14, minHeight: 20 },
  refreshText: { color: COLORS.green, fontSize: 13, fontWeight: '700' },
});
