import React from 'react';
import { View, Text, ActivityIndicator, TouchableOpacity, StyleSheet } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import useStoreAccess from '../../../../hooks/useStoreAccess';
import { ECOM } from '../../palette';
import { GreenHeader } from './deliveryBoyUi';

// Route guard for the store-admin screens (2026-11-02 staff roles). Wraps a screen component so
// that opening it -- from a tile, a deep link, a notification tap or a hand-typed navigate --
// without the permission shows "No access" instead of the screen (which would only 403 anyway:
// the backend enforces every permission itself).
//
//   withStoreAccess(ManageProducts, (a) => a.canView('products'))
//   withStoreAccess(StaffAccessScreen, 'admin')
//   withStoreAccess(ProductForm, (a, route) => (route.params?.product ? a.can('products', 'edit') : a.can('products', 'add')))
export function withStoreAccess(Screen, check) {
  function Guarded(props) {
    const route = useRoute();
    const access = useStoreAccess(route.params?.orgId);
    if (!access.loaded) {
      return (
        <View style={styles.center}>
          <ActivityIndicator color={ECOM.primary} />
        </View>
      );
    }
    const allowed = check === 'admin' ? access.isAdmin : check(access, route);
    return allowed ? <Screen {...props} /> : <NoAccess />;
  }
  Guarded.displayName = `withStoreAccess(${Screen.displayName || Screen.name || 'Screen'})`;
  return Guarded;
}

function NoAccess() {
  const navigation = useNavigation();
  return (
    <View style={styles.container}>
      <GreenHeader title="No access" />
      <View style={styles.center}>
        <MaterialCommunityIcons name="shield-lock-outline" size={56} color="#B0B0B0" />
        <Text style={styles.title}>You don't have access to this</Text>
        <Text style={styles.sub}>Ask your store admin to add it to your role.</Text>
        <TouchableOpacity style={styles.button} onPress={() => navigation.goBack()}>
          <Text style={styles.buttonText}>Go back</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#FFFFFF' },
  title: { fontSize: 16, fontWeight: 'bold', color: '#1A1A1A', marginTop: 14 },
  sub: { fontSize: 13, color: '#6B6B6B', marginTop: 6, textAlign: 'center' },
  button: { marginTop: 20, backgroundColor: ECOM.primary, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 28 },
  buttonText: { color: '#FFFFFF', fontWeight: '600' },
});
