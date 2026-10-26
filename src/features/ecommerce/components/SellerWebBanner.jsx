import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Icon from 'react-native-vector-icons/Ionicons';
import { openSellerWeb } from '../sellerWeb';
import { showToast } from '../toast';

// "Prefer a bigger screen?" strip at the top of the Add Product forms (admin + vendor,
// 2026-10-17) -- opens the seller web version already logged in, on `vendorId`'s store
// (sellerWeb.js). Renders nothing until the caller knows a vendor this login owns.
export default function SellerWebBanner({ vendorId, style }) {
  const [opening, setOpening] = useState(false);
  if (!vendorId) return null;

  const open = async () => {
    setOpening(true);
    try {
      await openSellerWeb(vendorId);
    } catch (e) {
      showToast(e.message || 'Could not open the web version');
    } finally {
      setOpening(false);
    }
  };

  return (
    <TouchableOpacity style={[styles.banner, style]} activeOpacity={0.85} onPress={open} disabled={opening}>
      <View style={styles.iconWrap}>
        <MaterialCommunityIcons name="monitor-cellphone" size={22} color="#27AE60" />
      </View>
      <View style={styles.textCol}>
        <Text style={styles.title}>Adding many products?</Text>
        <Text style={styles.body}>Use the web version on your computer - no login needed.</Text>
      </View>
      {opening ? (
        <ActivityIndicator color="#27AE60" />
      ) : (
        <View style={styles.cta}>
          <Text style={styles.ctaText}>Open</Text>
          <Icon name="open-outline" size={14} color="#27AE60" />
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CDEFD8',
    backgroundColor: '#F2FBF5',
    marginBottom: 16,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: { flex: 1 },
  title: { fontSize: 13, fontWeight: '700', color: '#1A1A1A' },
  body: { fontSize: 12, color: '#666666', marginTop: 2 },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ctaText: { fontSize: 13, fontWeight: '700', color: '#27AE60' },
});
