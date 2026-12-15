import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, TextInput, FlatList, Image, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { PKG_COLORS as COLORS, fmtMoney } from './packageUi';

// "Add Products" on Create / Edit Package (2026-12-23): the seller's EXISTING products as a
// searchable checklist. Ticked ones are added to the package by id -- nothing is created or
// copied, and there is no way to type in a product of one's own. Switched-off products can't be
// ticked. products: from packagesApi.manageProducts (null = loading).
// "+ New Product" (2026-12-11, onNewProduct): opens the EXISTING Add Product screen; the package
// screen reopens this list afterwards with the product just created already ticked
// (initialPicked). The product is a normal store product, created by that screen's own flow.
export default function ProductPickerModal({ products, alreadyIn = [], initialPicked = [], onClose, onDone, onNewProduct }) {
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState(initialPicked);
  const inPackage = useMemo(() => new Set(alreadyIn), [alreadyIn]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (products || []).filter(
      (p) => !s || p.name?.toLowerCase().includes(s) || p.subcategory_name?.toLowerCase().includes(s),
    );
  }, [products, q]);

  const toggle = (id) => setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const renderRow = ({ item }) => {
    const added = inPackage.has(item.id);
    const unapproved = item.approved === false;
    const disabled = added || !item.is_available || unapproved;
    const on = (picked.includes(item.id) && !unapproved) || added;
    return (
      <TouchableOpacity
        style={[styles.row, disabled && styles.rowDisabled]}
        activeOpacity={0.8}
        disabled={disabled}
        onPress={() => toggle(item.id)}
      >
        <Icon
          name={on ? 'checkbox' : 'square-outline'}
          size={22}
          color={on ? COLORS.primaryGreen : '#B0B0B0'}
        />
        {item.image_url ? (
          <Image source={{ uri: item.image_url }} style={styles.image} />
        ) : (
          <View style={[styles.image, styles.imageFallback]}>
            <MaterialCommunityIcons name="image-off-outline" size={16} color="#B0B0B0" />
          </View>
        )}
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
          <Text style={styles.meta} numberOfLines={1}>
            {item.subcategory_name ? `${item.subcategory_name} • ` : ''}
            {fmtMoney(item.options?.[0]?.price)}
          </Text>
          <View style={styles.tags}>
            {item.rentable ? <Text style={[styles.tag, styles.tagRent]}>On rent</Text> : null}
            {added ? <Text style={styles.tag}>In package</Text> : null}
            {!item.is_available ? <Text style={[styles.tag, styles.tagOff]}>Inactive</Text> : null}
            {unapproved && !added ? (
              <Text style={[styles.tag, styles.tagOff]}>
                {item.approval_status === 'rejected' ? 'Not approved' : 'Pending Super Admin Approval'}
              </Text>
            ) : null}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} hitSlop={8} style={styles.closeBtn}>
            <Icon name="close" size={22} color={COLORS.textDark} />
          </TouchableOpacity>
          <Text style={styles.title}>Add Products</Text>
        </View>
        <View style={styles.searchBox}>
          <Icon name="search-outline" size={18} color="#999999" />
          <TextInput
            style={styles.searchInput}
            value={q}
            onChangeText={setQ}
            placeholder="Search existing products"
            placeholderTextColor="#999999"
          />
        </View>
        {onNewProduct ? (
          <TouchableOpacity style={styles.newBtn} activeOpacity={0.8} onPress={onNewProduct}>
            <Icon name="add-circle-outline" size={18} color={COLORS.primaryGreen} />
            <Text style={styles.newText}>New Product</Text>
          </TouchableOpacity>
        ) : null}
        {products === null ? (
          <ActivityIndicator color={COLORS.primaryGreen} style={styles.loader} />
        ) : (
          <FlatList
            data={list}
            keyExtractor={(p) => String(p.id)}
            renderItem={renderRow}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <Text style={styles.empty}>
                {products.length
                  ? 'No products match your search'
                  : onNewProduct
                    ? 'No products yet. Tap New Product to add one.'
                    : 'This store has no products yet. Add products first.'}
              </Text>
            }
          />
        )}
        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.doneBtn, !picked.length && styles.doneDisabled]}
            disabled={!picked.length}
            onPress={() => onDone(picked)}
          >
            <Text style={styles.doneText}>
              {picked.length ? `Add ${picked.length} ${picked.length === 1 ? 'Product' : 'Products'}` : 'Select products'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  closeBtn: { marginRight: 12 },
  title: { fontSize: 16, fontWeight: '700', color: COLORS.textDark },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingHorizontal: 12,
    height: 42,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  searchInput: { flex: 1, fontSize: 13, color: COLORS.textDark, padding: 0, marginLeft: 6 },
  loader: { marginTop: 40 },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginHorizontal: 16,
    marginTop: 10,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.primaryGreen,
    backgroundColor: '#FFFFFF',
  },
  newText: { color: COLORS.primaryGreen, fontSize: 14, fontWeight: '700' },
  list: { padding: 16 },
  empty: { textAlign: 'center', color: COLORS.textLight, marginTop: 40, fontSize: 13 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cardBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
    marginBottom: 8,
  },
  rowDisabled: { opacity: 0.55 },
  image: { width: 44, height: 44, borderRadius: 8, marginLeft: 10, backgroundColor: COLORS.chipBg },
  imageFallback: { alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, marginLeft: 10 },
  name: { fontSize: 13, fontWeight: '700', color: COLORS.textDark },
  meta: { fontSize: 11, color: COLORS.textLight, marginTop: 2 },
  tags: { flexDirection: 'row', gap: 6, marginTop: 4 },
  tag: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textLight,
    backgroundColor: COLORS.chipBg,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 8,
    overflow: 'hidden',
  },
  tagRent: { color: COLORS.badgeGreenText, backgroundColor: COLORS.badgeGreenBg },
  tagOff: { color: COLORS.badgeRedText, backgroundColor: COLORS.badgeRedBg },
  footer: { padding: 16, borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: '#FFFFFF' },
  doneBtn: { backgroundColor: COLORS.primaryGreen, borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  doneDisabled: { opacity: 0.5 },
  doneText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
