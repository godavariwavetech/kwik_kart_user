import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { VENDOR_GREEN } from '../vendorMock';

// White header shared by every vendor screen except VendorOrdersScreen (which keeps its
// own green header — different chrome in the same references). Back always pops: every
// vendor screen is reached by a push, even the tab-bar destinations (see VendorTabBar).
// The profile badge opens VendorProfileScreen — same destination as Vendor Details'
// PROFILE button, just reachable from anywhere in the module (2026-09-19). `right`
// overrides the badge for the one screen that doesn't show it (Products' "Add", ref 29).
export default function VendorHeader({ navigation, title, right }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
      <TouchableOpacity style={styles.backButton} activeOpacity={0.8} onPress={() => navigation?.goBack()}>
        <Icon name="arrow-back" size={22} color="#1A1A1A" />
      </TouchableOpacity>
      <Text style={styles.title} numberOfLines={1}>{title}</Text>
      {right !== undefined ? (
        right
      ) : (
        <TouchableOpacity
          style={styles.profileBadge}
          activeOpacity={0.8}
          onPress={() => navigation?.navigate('VendorProfile')}
        >
          <Icon name="person" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#EAEAEA',
    backgroundColor: '#FFFFFF',
  },
  backButton: { padding: 4, marginRight: 8 },
  title: { flex: 1, fontSize: 17, fontWeight: '700', color: '#1A1A1A' },
  profileBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: VENDOR_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
