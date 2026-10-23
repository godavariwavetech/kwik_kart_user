import React from 'react';
import { View, Text, StyleSheet, StatusBar } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { ECOM } from '../../palette';

// Kwik Kart boot splash. No timer or navigation of its own -- RootNavigator mounts it for the
// boot delay and swaps the tree out when that ends.
export default function KwikKartSplashScreen() {
  return (
    <View style={styles.bg}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <View style={styles.badge}>
        <MaterialCommunityIcons name="cart-outline" size={56} color={ECOM.primary} />
      </View>
      <Text style={styles.title}>Kwik Kart</Text>
      <Text style={styles.tagline}>Everyday shopping, delivered fast</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: ECOM.primary, alignItems: 'center', justifyContent: 'center' },
  badge: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  title: { fontSize: 36, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.5 },
  tagline: { marginTop: 8, fontSize: 14, color: '#EAF7EB' },
});
