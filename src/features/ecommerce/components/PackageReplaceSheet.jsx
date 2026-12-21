import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, FlatList, Image, ActivityIndicator, Pressable } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ECOM } from '../palette';
import { resolveImage } from '../imageUrl';
import { formatRupees, tenureLabel } from './RentSelectSheet';
import * as packagesApi from '../../../api/endpoints/packages';

const diffText = (n) => {
  const v = Number(n) || 0;
  if (v > 0) return `+${formatRupees(v)}/month`;
  if (v < 0) return `−${formatRupees(-v)}/month`;
  return 'Same rent';
};

// Replace one item of a Furniture rental package (2026-12-23). Lists ONLY the existing products
// the server allows for this item and duration (same store, same kind of product, on rent, in
// stock) -- there is no way to enter a product of one's own. Picking one and confirming changes
// only this customer's selection; the package itself is never changed.
//   item: the package item { item_id, product_name, ... }   current: the chosen replacement or null
//   onConfirm(choice | null): null = keep the package's own product
export default function PackageReplaceSheet({ packageId, item, tenureMonths, current, onClose, onConfirm }) {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [picked, setPicked] = useState(current ? `${current.product_id}:${current.variant_id || 0}` : 'original');

  useEffect(() => {
    let live = true;
    packagesApi
      .replacements(packageId, item.item_id, tenureMonths)
      .then((r) => live && setData(r.data))
      .catch((e) => live && setError(e.message || 'Could not load the options'));
    return () => {
      live = false;
    };
  }, [packageId, item.item_id, tenureMonths]);

  const options = data?.options || [];
  const keyOf = (o) => `${o.product_id}:${o.variant_id || 0}`;
  const confirm = () => {
    if (picked === 'original') return onConfirm(null);
    const o = options.find((x) => keyOf(x) === picked);
    if (o) onConfirm(o);
  };

  const rowProps = { picked, onPick: setPicked };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}>
        <View style={styles.handle} />
        <Text style={styles.title}>Replace {item.product_name}</Text>
        <Text style={styles.subtitle}>
          Similar products from this store for {tenureLabel(tenureMonths)}. Only your selection changes.
        </Text>
        {error ? (
          <Text style={styles.error}>{error}</Text>
        ) : !data ? (
          <ActivityIndicator color={ECOM.primary} style={styles.loader} />
        ) : (
          <FlatList
            style={styles.list}
            data={options}
            keyExtractor={keyOf}
            ListHeaderComponent={
              <Row
                {...rowProps}
                k="original"
                image={item.image_url}
                title={`${item.product_name} (in package)`}
                sub={item.variant_name}
                right="Original"
                rightTone={styles.diffSame}
              />
            }
            ListEmptyComponent={<Text style={styles.empty}>No other similar products are available for this duration.</Text>}
            renderItem={({ item: o }) => (
              <Row
                {...rowProps}
                k={keyOf(o)}
                image={o.image_url}
                title={o.name}
                sub={[o.variant_name, `${formatRupees(o.monthly_rent)}/month`].filter(Boolean).join(' • ')}
                right={diffText(o.rent_difference)}
                rightTone={o.rent_difference > 0 ? styles.diffUp : o.rent_difference < 0 ? styles.diffDown : styles.diffSame}
              />
            )}
          />
        )}
        <TouchableOpacity
          style={[styles.confirmBtn, (!data || error) && styles.disabled]}
          disabled={!data || !!error}
          onPress={confirm}
        >
          <Text style={styles.confirmText}>Confirm Replacement</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

function Row({ picked, onPick, k, image, title, sub, right, rightTone }) {
  const on = picked === k;
  return (
    <TouchableOpacity style={[styles.row, on && styles.rowOn]} activeOpacity={0.85} onPress={() => onPick(k)}>
      <Icon name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? ECOM.primary : '#9CA3AF'} />
      {image ? (
        <Image source={{ uri: resolveImage(image) }} style={styles.image} />
      ) : (
        <View style={[styles.image, styles.imageFallback]}>
          <MaterialCommunityIcons name="sofa-outline" size={18} color={ECOM.accent} />
        </View>
      )}
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={2}>{title}</Text>
        {sub ? <Text style={styles.sub} numberOfLines={1}>{sub}</Text> : null}
      </View>
      {right ? <Text style={[styles.diff, rightTone]}>{right}</Text> : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 8,
    maxHeight: '80%',
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#E5E7EB', marginBottom: 10 },
  title: { fontSize: 17, fontWeight: '700', color: ECOM.ink },
  subtitle: { fontSize: 12, color: '#6B7280', marginTop: 4, marginBottom: 10 },
  loader: { marginVertical: 32 },
  error: { color: '#D32F2F', marginVertical: 24, textAlign: 'center' },
  list: { flexGrow: 0 },
  empty: { fontSize: 13, color: '#6B7280', textAlign: 'center', marginVertical: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#ECEEF2',
    marginBottom: 8,
  },
  rowOn: { borderColor: ECOM.primary, backgroundColor: ECOM.primarySoft },
  image: { width: 46, height: 46, borderRadius: 8, marginLeft: 8, backgroundColor: ECOM.primarySoft },
  imageFallback: { alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1, marginLeft: 10 },
  name: { fontSize: 13, fontWeight: '700', color: ECOM.ink },
  sub: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  diff: { fontSize: 12, fontWeight: '700', marginLeft: 6 },
  diffUp: { color: '#D97706' },
  diffDown: { color: ECOM.accentDark },
  diffSame: { color: '#6B7280' },
  confirmBtn: { backgroundColor: ECOM.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 8 },
  disabled: { opacity: 0.5 },
  confirmText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
