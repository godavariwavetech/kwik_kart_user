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
import { SafeAreaView } from 'react-native-safe-area-context';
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

  const renderAddressCard = ({ item }) => (
    <TouchableOpacity style={styles.card} activeOpacity={0.9} onPress={() => openAddress(item)}>
      <View style={styles.cardHeader}>
        <View style={styles.typeRow}>
          <Text style={styles.typeText}>{item.label}</Text>
          {item.is_default ? (
            <View style={styles.defaultBadge}>
              <Text style={styles.defaultBadgeText}>Default</Text>
            </View>
          ) : null}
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
            <Feather name="arrow-right" size={14} color={COLORS.primaryGreen} />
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
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation?.goBack()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Icon name="arrow-back" size={24} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{selectMode ? 'Select address' : 'Address'}</Text>
      </View>
      <View style={styles.headerDivider} />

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
            <Icon name="add" size={18} color={COLORS.primaryGreen} style={styles.addIcon} />
            <Text style={styles.addButtonText}>Add New Address</Text>
          </TouchableOpacity>
        }
        ListEmptyComponent={
          addresses === null ? (
            <SkeletonCards rows={3} lines={2} />
          ) : (
            <Text style={styles.emptyText}>No addresses yet. Add one to check out.</Text>
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  backButton: { marginRight: 16 },
  headerTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textDark },
  headerDivider: { height: 1, backgroundColor: COLORS.border },

  listContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 },
  emptyText: { textAlign: 'center', color: COLORS.textGray, marginTop: 32, fontSize: 13 },

  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.lightGreenBg,
    borderWidth: 1,
    borderColor: COLORS.greenBorder,
    borderStyle: 'dashed',
    borderRadius: 8,
    paddingVertical: 12,
    marginBottom: 16,
  },
  addIcon: { marginRight: 6 },
  addButtonText: { fontSize: 14, fontWeight: '700', color: COLORS.primaryGreen },

  card: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    marginBottom: 14,
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  typeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  typeText: { fontSize: 13, fontWeight: '700', color: COLORS.textDark },
  defaultBadge: {
    backgroundColor: COLORS.lightGreenBg,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  defaultBadgeText: { fontSize: 10, fontWeight: '700', color: COLORS.primaryGreen },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconActionBtn: { padding: 2 },
  arrowCircleBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.actionCircleBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: { height: 1, backgroundColor: COLORS.border },

  cardBody: { paddingHorizontal: 14, paddingVertical: 12 },
  contactText: { fontSize: 12, fontWeight: '600', color: COLORS.textDark, marginBottom: 6 },
  addressText: { fontSize: 11, color: COLORS.textGray, lineHeight: 16 },
});
