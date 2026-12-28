import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  StatusBar,
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import Feather from 'react-native-vector-icons/Feather';
import { SkeletonCards } from '../../../../components/ui/Skeleton';
import { showToast } from '../../toast';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import { ECOM } from '../../palette';

const COLORS = {
  background: '#FFFFFF',
  textDark: '#641E32',
  textGray: '#7D6F70',
  border: '#EADFD0',
  primaryGreen: ECOM.primary,
  lightGreenBg: '#EEE4D6',
  greenBorder: '#BD96A1',
  deleteRed: '#B3402F',
  actionCircleBg: '#EAF1EA',
};

// Address book — list / add / edit / delete. Opened from the profile (plain list) or from
// CheckoutScreen's "Change" (route.params.selectMode), where choosing a card returns it to the
// caller instead of opening the edit form.
export default function AddressListScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const selectMode = !!route?.params?.selectMode;
  const [addresses, setAddresses] = useState(null); // null = loading

  const load = useCallback(() => {
    ecommerceApi
      .listAddresses()
      .then((res) => setAddresses(res.data.addresses))
      .catch((e) => {
        showToast(e.message);
        setAddresses((prev) => prev || []);
      });
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const openAddress = (address) => {
    if (!selectMode) return navigation.navigate('EcommerceAddressForm', { address });
    navigation.navigate(
      route.params.targetRoute || 'EcommerceCheckout',
      { selectedAddressId: address.id },
      { merge: true, pop: true },
    );
  };

  const handleDelete = (address) => {
    Alert.alert('Delete address?', `${address.label} - ${address.address_line}`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await ecommerceApi.deleteAddress(address.id);
            setAddresses((prev) => prev.filter((a) => a.id !== address.id));
          } catch (e) {
            showToast(e.message);
          }
        },
      },
    ]);
  };

  const labelIcon = (label) => {
    const l = String(label || '').toLowerCase();
    return l.includes('work') || l.includes('office') ? 'briefcase' : l.includes('home') ? 'home' : 'map-pin';
  };

  const renderAddressCard = ({ item }) => (
    <TouchableOpacity style={styles.card} activeOpacity={0.92} onPress={() => openAddress(item)} testID="address-card">
      <View style={styles.cardHeader}>
        <View style={styles.typeRow}>
          <View style={styles.typeTile}>
            <Feather name={labelIcon(item.label)} size={17} color={ECOM.primary} />
          </View>
          <View style={{ flexShrink: 1 }}>
            <Text style={styles.typeText} numberOfLines={1}>{item.label}</Text>
            {item.is_default ? (
              <View style={styles.defaultBadge}>
                <Text style={styles.defaultBadgeText}>DEFAULT</Text>
              </View>
            ) : null}
          </View>
        </View>
        <View style={styles.headerActions}>
          {!selectMode ? (
            <TouchableOpacity
              style={styles.iconActionBtn}
              onPress={() => handleDelete(item)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Feather name="trash-2" size={16} color={COLORS.deleteRed} />
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={styles.arrowCircleBtn}
            onPress={() => openAddress(item)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Feather name="arrow-right" size={16} color="#F4ECDF" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.divider} />

      <View style={styles.cardBody}>
        <Text style={styles.contactText}>
          {item.contact_name}, +91{item.contact_phone}
        </Text>
        <Text style={styles.addressText}>
          {item.address_line}, {item.city}, {item.state} {item.pincode}
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />

      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation?.goBack()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Icon name="arrow-back" size={22} color="#F4ECDF" />
        </TouchableOpacity>
        <View>
          <Text style={styles.headerTitle}>{selectMode ? 'Select address' : 'My Addresses'}</Text>
          <Text style={styles.headerSub}>{selectMode ? 'Choose where to deliver' : 'Manage your delivery locations'}</Text>
        </View>
      </View>

      <FlatList
        data={addresses}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderAddressCard}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <TouchableOpacity
            style={styles.addButton}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('EcommerceAddressForm')}
          >
            <View style={styles.addTile}><Icon name="add" size={20} color="#F4ECDF" /></View>
            <Text style={styles.addButtonText}>Add New Address</Text>
          </TouchableOpacity>
        }
        ListEmptyComponent={
          addresses === null ? (
            <SkeletonCards rows={3} lines={2} />
          ) : (
            <View style={styles.emptyWrap}>
              <View style={styles.emptyRing}><Feather name="map-pin" size={34} color={ECOM.primary} /></View>
              <Text style={styles.emptyTitle}>No addresses yet</Text>
              <Text style={styles.emptyText}>Add one to check out.</Text>
            </View>
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F4ECDF' },
  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingTop: 14, paddingBottom: 24,
    backgroundColor: ECOM.primary, borderBottomLeftRadius: 28, borderBottomRightRadius: 28,
  },
  backButton: {
    marginRight: 14, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#F4ECDF' },
  headerSub: { fontSize: 12, color: '#E6CFD5', marginTop: 2 },

  listContent: { paddingHorizontal: 16, paddingTop: 18, paddingBottom: 28 },
  emptyWrap: { alignItems: 'center', marginTop: 40 },
  emptyRing: {
    width: 88, height: 88, borderRadius: 44, backgroundColor: '#F1E3E7', alignItems: 'center', justifyContent: 'center',
    borderWidth: 8, borderColor: '#F8ECEF',
  },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: '#2B1A1F', marginTop: 16 },
  emptyText: { textAlign: 'center', color: COLORS.textGray, marginTop: 6, fontSize: 14 },

  addButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF',
    borderWidth: 1.5, borderColor: '#BD96A1', borderStyle: 'dashed', borderRadius: 20, paddingVertical: 14, marginBottom: 16,
  },
  addTile: { width: 28, height: 28, borderRadius: 14, backgroundColor: ECOM.primary, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  addButtonText: { fontSize: 15, fontWeight: '800', color: ECOM.primary },

  card: {
    backgroundColor: '#FFFFFF', borderRadius: 22, marginBottom: 14, overflow: 'hidden',
    shadowColor: '#641E32', shadowOpacity: 0.08, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 3,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 },
  typeTile: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#F1E3E7', alignItems: 'center', justifyContent: 'center' },
  typeText: { fontSize: 16, fontWeight: '800', color: '#2B1A1F' },
  defaultBadge: { alignSelf: 'flex-start', backgroundColor: '#F1E3E7', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginTop: 3 },
  defaultBadgeText: { fontSize: 9, fontWeight: '800', color: '#8C5A69', letterSpacing: 0.8 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconActionBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#F8E9E6', alignItems: 'center', justifyContent: 'center' },
  arrowCircleBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: ECOM.primary, alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1, backgroundColor: '#EFE5D8', marginHorizontal: 16 },

  cardBody: { paddingHorizontal: 16, paddingVertical: 14 },
  contactText: { fontSize: 14, fontWeight: '700', color: '#2B1A1F', marginBottom: 6 },
  addressText: { fontSize: 13, color: COLORS.textGray, lineHeight: 19 },
});
