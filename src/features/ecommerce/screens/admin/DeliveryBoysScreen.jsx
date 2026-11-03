import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import useStoreAccess from '../../../../hooks/useStoreAccess';
import { showToast } from '../../toast';
import * as deliveryBoysApi from '../../../../api/endpoints/deliveryBoys';
import { ECOM } from '../../palette';
import { OrderCardsSkeleton } from '../../components/StoreSkeletons';
import { GreenHeader, StatusBadge, SOURCE, initialOf } from './deliveryBoyUi';

// Store admin "Delivery Boys" (2026-10-31): the Super Mart's own delivery boys -- added here by
// name / mobile / email, either with the registration completed on the spot (active at once) or
// as an invitation the boy finishes in the Delivery app (active then, no approval). Active ones
// appear on every seller's assign list in this store. Staff reach it too when the admin allowed
// their role (Staff & Access); the backend enforces that, this screen just shows what it gets.
const FILTERS = [
  { key: null, label: 'All' },
  { key: 3, label: 'Active' },
  { key: 1, label: 'Invited' },
  { key: 5, label: 'Suspended' },
];

export default function DeliveryBoysScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const orgId = route.params?.orgId;
  const { can } = useStoreAccess(orgId);
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState(null);
  const [boys, setBoys] = useState(null);

  const load = useCallback(() => {
    if (!orgId) return;
    deliveryBoysApi
      .list(orgId, filter)
      .then((res) => setBoys(res.data.delivery_boys || []))
      .catch((e) => {
        showToast(e.message);
        setBoys((prev) => prev || []);
      });
  }, [orgId, filter]);
  useFocusEffect(load);

  const renderBoy = ({ item }) => (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.8}
      onPress={() => navigation.navigate('DeliveryBoyDetail', { orgId, id: item.id })}
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initialOf(item.name)}</Text>
      </View>
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.mobile}>+91 {item.mobile}</Text>
        <Text style={styles.meta} numberOfLines={1}>
          {SOURCE[item.source_key] || ''}
          {item.status_key === 'invited' ? ' · waiting for the boy to register' : ''}
          {item.status_key === 'active' && !item.has_app ? ' · not signed in yet' : ''}
        </Text>
      </View>
      <StatusBadge status={item.status_key} />
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <GreenHeader title="Delivery Boys" subtitle={`${boys ? boys.length : 0} delivery boys`} />

      <View style={styles.filters}>
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={String(f.key)}
            style={[styles.chip, filter === f.key && styles.chipOn]}
            activeOpacity={0.8}
            onPress={() => {
              setBoys(null);
              setFilter(f.key);
            }}
          >
            <Text style={[styles.chipText, filter === f.key && styles.chipTextOn]}>{f.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={boys}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderBoy}
        contentContainerStyle={[styles.list, { paddingBottom: Math.max(insets.bottom, 16) + 88 }]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          boys === null ? (
            <OrderCardsSkeleton />
          ) : (
            <Text style={styles.emptyText}>No delivery boys yet. Tap + to add one.</Text>
          )
        }
      />

      {can('delivery_boys', 'add') ? (
        <TouchableOpacity
          style={[styles.fab, { bottom: Math.max(insets.bottom, 16) + 8 }]}
          activeOpacity={0.85}
          onPress={() => navigation.navigate('DeliveryBoyForm', { orgId })}
        >
          <Icon name="add" size={22} color="#FFFFFF" />
          <Text style={styles.fabText}>Add delivery boy</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  filters: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 14, flexWrap: 'wrap' },
  chip: {
    borderWidth: 1,
    borderColor: '#EAEAEA',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginRight: 8,
    marginBottom: 8,
  },
  chipOn: { backgroundColor: ECOM.primary, borderColor: ECOM.primary },
  chipText: { fontSize: 13, color: '#1A1A1A' },
  chipTextOn: { color: '#FFFFFF', fontWeight: '600' },
  list: { padding: 16, paddingTop: 8 },
  emptyText: { textAlign: 'center', color: '#8A8A8A', marginTop: 40, fontSize: 13 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EAEAEA',
    padding: 14,
    marginBottom: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: ECOM.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: { fontSize: 18, fontWeight: 'bold', color: ECOM.primary },
  info: { flex: 1, marginRight: 8 },
  name: { fontSize: 14, fontWeight: 'bold', color: '#1A1A1A', marginBottom: 2 },
  mobile: { fontSize: 12, color: ECOM.primary, marginBottom: 2 },
  meta: { fontSize: 11, color: '#8A8A8A' },
  fab: {
    position: 'absolute',
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ECOM.primary,
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 12,
    elevation: 4,
  },
  fabText: { color: '#FFFFFF', fontWeight: '600', marginLeft: 6, fontSize: 14 },
});
