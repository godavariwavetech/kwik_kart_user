import React from 'react';
import { View, Text, TouchableOpacity, StatusBar, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { ECOM } from '../../palette';

// Shared bits of the Delivery Boys / Staff & Access screens (2026-10-31). Header chrome is the
// green back-arrow bar of EcommerceAdminCustomersScreen, the admin screens' existing look.

export const STATUS = {
  invited: { label: 'Invited', color: '#2F6FDB', bg: '#EAF1FC' },
  pending: { label: 'Pending approval', color: '#D9730D', bg: '#FFF3E0' },
  active: { label: 'Active', color: '#2E7D32', bg: '#EAF8EE' },
  rejected: { label: 'Rejected', color: '#C62828', bg: '#FDECEC' },
  suspended: { label: 'Suspended', color: '#6B6B6B', bg: '#F0F0F0' },
};

export const SOURCE = {
  admin_invite: 'Added by store',
  self: 'Self registration',
  seller: 'Added by a seller',
};

export const VEHICLE_TYPES = ['Bike', 'Scooter', 'Bicycle', 'EV'];

export function StatusBadge({ status }) {
  const s = STATUS[status] || STATUS.invited;
  return (
    <View style={[styles.badge, { backgroundColor: s.bg }]}>
      <Text style={[styles.badgeText, { color: s.color }]}>{s.label}</Text>
    </View>
  );
}

export function GreenHeader({ title, subtitle, right }) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
      <StatusBar barStyle="light-content" backgroundColor={ECOM.primary} />
      <TouchableOpacity style={styles.back} activeOpacity={0.8} onPress={() => navigation.goBack()}>
        <Icon name="arrow-back" size={24} color="#FFFFFF" />
      </TouchableOpacity>
      <View style={styles.titleCol}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {right || null}
    </View>
  );
}

export const initialOf = (name) => (name || '?').trim().charAt(0).toUpperCase() || '?';

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: ECOM.primary,
  },
  back: { marginRight: 16, padding: 4 },
  titleCol: { flex: 1 },
  title: { fontSize: 16, fontWeight: 'bold', color: '#FFFFFF', marginBottom: 2 },
  subtitle: { fontSize: 12, color: '#FFFFFF', opacity: 0.9 },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  badgeText: { fontSize: 11, fontWeight: '600' },
});
