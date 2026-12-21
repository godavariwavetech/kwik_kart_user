import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Image,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import { ECOM } from '../palette';
import { resolveImage } from '../imageUrl';
import { showToast } from '../toast';
import { addToCartWithStoreCheck } from '../addToCart';
import { updateCartItemThunk } from '../../../store/slices/ecommerceSlice';

function discountPercent(price, mrp) {
  const p = Number(price);
  const m = Number(mrp);
  if (!m || m <= p) return 0;
  return Math.round(((m - p) / m) * 100);
}

// Every pack a product can be bought in: its own default pack (price/mrp/weight_label on the
// product row, variant_id null) first, then its quantity variants -- same list as
// ProductDetailScreen's chips.
export function packOptions(product) {
  return [
    {
      id: null,
      name: product.weight_label || 'Default',
      price: product.price,
      mrp: product.mrp,
      is_available: product.is_available,
    },
    ...(product.variants || []),
  ];
}

// Instamart-style "choose a pack" bottom sheet (2026-10-29), opened from a product card's ADD
// when the product has quantity variants. Each pack has its own ADD / − qty + against the cart,
// so a customer can take 2 × 1 kg and 1 × 2 kg of the same product without leaving the grid.
// `product` is the full getProduct() record (list rows carry no variants).
export default function VariantPickerSheet({ product, onClose }) {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const cart = useSelector((s) => s.ecommerce.cart);
  const [busyKey, setBusyKey] = useState(null);

  if (!product) return null;

  const options = packOptions(product);
  // cart line per pack of THIS product, keyed by variant id ('default' for the product's own pack)
  const lineByPack = {};
  cart.items.forEach((it) => {
    if (it.product_id === product.id) lineByPack[it.variant_id ?? 'default'] = it;
  });
  const total = options.reduce((sum, o) => {
    const line = lineByPack[o.id ?? 'default'];
    return sum + (line ? Number(o.price) * line.qty : 0);
  }, 0);
  const totalQty = Object.values(lineByPack).reduce((s, l) => s + l.qty, 0);

  const run = async (key, fn) => {
    if (busyKey) return;
    setBusyKey(key);
    try {
      await fn();
    } catch (e) {
      showToast(typeof e === 'string' ? e : e?.message || 'Could not update cart');
    } finally {
      setBusyKey(null);
    }
  };

  const add = (opt) =>
    run(opt.id ?? 'default', () =>
      addToCartWithStoreCheck(
        dispatch,
        { product_id: product.id, variant_id: opt.id ?? undefined, qty: 1 },
        product.vendor_name,
      ),
    );
  const setQty = (opt, line, qty) =>
    run(opt.id ?? 'default', () => dispatch(updateCartItemThunk({ itemId: line.id, qty })).unwrap());

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity style={styles.closeBtn} onPress={onClose} hitSlop={10}>
          <Icon name="close" size={20} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={styles.header}>
          <Image source={{ uri: resolveImage(product.image_url) }} style={styles.headerImage} />
          <View style={styles.headerText}>
            <Text style={styles.title} numberOfLines={2}>{product.name}</Text>
            {product.vendor_name ? (
              <Text style={styles.seller} numberOfLines={1}>by {product.vendor_name}</Text>
            ) : null}
          </View>
        </View>
        <Text style={styles.subTitle}>Choose a pack size</Text>

        <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
          {options.map((opt) => {
            const key = opt.id ?? 'default';
            const line = lineByPack[key];
            const off = discountPercent(opt.price, opt.mrp);
            const unavailable = !opt.is_available;
            return (
              <View key={key} style={[styles.row, line && styles.rowSelected]}>
                <View style={styles.rowInfo}>
                  {off > 0 ? <Text style={styles.offBadge}>{off}% OFF</Text> : null}
                  <Text style={styles.packName}>{opt.name}</Text>
                  <View style={styles.priceRow}>
                    <Text style={styles.price}>₹{opt.price}</Text>
                    {opt.mrp && Number(opt.mrp) > Number(opt.price) ? (
                      <Text style={styles.mrp}>₹{opt.mrp}</Text>
                    ) : null}
                  </View>
                </View>

                {unavailable ? (
                  <Text style={styles.outOfStock}>Out of stock</Text>
                ) : busyKey === key ? (
                  <View style={[styles.addBtn, styles.stepper]}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  </View>
                ) : line ? (
                  <View style={[styles.addBtn, styles.stepper]}>
                    <TouchableOpacity onPress={() => setQty(opt, line, line.qty - 1)} hitSlop={8}>
                      <Text style={styles.stepperText}>−</Text>
                    </TouchableOpacity>
                    <Text style={styles.stepperText}>{line.qty}</Text>
                    <TouchableOpacity onPress={() => setQty(opt, line, line.qty + 1)} hitSlop={8}>
                      <Text style={styles.stepperText}>+</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity style={styles.addBtn} onPress={() => add(opt)} activeOpacity={0.85}>
                    <Text style={styles.addText}>ADD</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })}
        </ScrollView>

        <View style={styles.footer}>
          <View>
            <Text style={styles.footerLabel}>
              {totalQty} {totalQty === 1 ? 'item' : 'items'} · Item total
            </Text>
            <Text style={styles.footerTotal}>₹{total.toFixed(2).replace(/\.00$/, '')}</Text>
          </View>
          <TouchableOpacity style={styles.doneBtn} onPress={onClose} activeOpacity={0.9}>
            <Text style={styles.doneText}>Confirm</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    backgroundColor: '#EEE4D6',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    maxHeight: '75%',
    paddingTop: 16,
  },
  closeBtn: {
    position: 'absolute',
    top: -52,
    alignSelf: 'center',
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
  headerImage: { width: 52, height: 52, borderRadius: 12, backgroundColor: '#FFFFFF' },
  headerText: { flex: 1, marginLeft: 12 },
  title: { fontSize: 16, fontWeight: '700', color: '#2B1A1F' },
  seller: { fontSize: 12, color: '#7D6F70', marginTop: 2 },
  subTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#7D6F70',
    paddingHorizontal: 16,
    marginTop: 14,
    marginBottom: 8,
  },
  list: { flexGrow: 0 },
  listContent: { paddingHorizontal: 16, gap: 10, paddingBottom: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#EADFD0',
  },
  rowSelected: { borderColor: ECOM.primary, backgroundColor: ECOM.primarySoft },
  rowInfo: { flex: 1 },
  offBadge: {
    alignSelf: 'flex-start',
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
    backgroundColor: '#641E32',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginBottom: 6,
    overflow: 'hidden',
  },
  packName: { fontSize: 15, fontWeight: '600', color: '#2B1A1F' },
  priceRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 6 },
  price: { fontSize: 15, fontWeight: '700', color: '#2B1A1F' },
  mrp: { fontSize: 12, color: '#7D6F70', textDecorationLine: 'line-through' },
  addBtn: {
    width: 84,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: ECOM.primary,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addText: { color: ECOM.primary, fontWeight: '700', fontSize: 13 },
  stepper: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    backgroundColor: ECOM.primary,
  },
  stepperText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  outOfStock: { fontSize: 12, fontWeight: '700', color: '#B3402F' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#EADFD0',
    backgroundColor: '#FFFFFF',
  },
  footerLabel: { fontSize: 12, color: '#7D6F70' },
  footerTotal: { fontSize: 17, fontWeight: '700', color: '#2B1A1F', marginTop: 2 },
  doneBtn: {
    backgroundColor: ECOM.primary,
    paddingHorizontal: 34,
    paddingVertical: 12,
    borderRadius: 12,
  },
  doneText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
