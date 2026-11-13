import React, { useEffect, useMemo, useState } from 'react';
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
import Icon from 'react-native-vector-icons/Ionicons';
import * as ecommerceApi from '../../../api/endpoints/ecommerce';
import { resolveImage } from '../imageUrl';
import { packOptions } from './VariantPickerSheet';
import { TRY_COLORS, TRY_LABEL } from './TryAtHomeCard';

// Try & Buy selection sheet (2026-11-13). Follows the dashboard's clothing product form exactly:
// every "Colour" card there is its own product row (style_group_id siblings, listed by the
// server as product.colour_options), named by its own attributes.colors, with its own images and
// its own "Pricing & Quantity Options" -- the first (DEFAULT) row lives on the product itself
// (weight_label / price / mrp / stock_qty, variant_id null) and the extra rows are its variants.
// So a colour's full data is simply getProduct(colour's product_id) -- the same API this screen
// already uses -- and its Try & Buy sizes are what that response's try_buy says, never guessed.

const isNamed = (v) => v != null && String(v).trim() !== '';
const inStock = (stock) => stock === null || stock === undefined || Number(stock) > 0;
const keyOf = (productId, variantId) => `${productId}|${variantId ?? ''}`;

function discountPercent(price, mrp) {
  const p = Number(price);
  const m = Number(mrp);
  if (!m || m <= p) return 0;
  return Math.round(((m - p) / m) * 100);
}

// The sizes of one colour that the server offers for Try & Buy, in the dashboard's row order.
// The DEFAULT row (id null) qualifies when the product itself is opted in -- it has no
// variant flag of its own -- and, if the colour also has extra sizes, only when it is named
// (an unnamed default is just the product's base price, not a size; same rule as the server's
// utils/tryBuy.checkItem).
export function trySizesOf(detail) {
  const tb = detail?.try_buy;
  if (!tb?.available) return [];
  const variants = detail.variants || [];
  const allowed = new Set(tb.variant_ids || []);
  return packOptions(detail)
    .filter((o) => (o.id === null ? !variants.length || isNamed(detail.weight_label) : allowed.has(o.id)))
    .map((o) => ({
      id: o.id,
      name: o.id === null ? detail.weight_label || null : o.name,
      price: o.price,
      mrp: o.mrp,
      available:
        o.id === null
          ? !!detail.is_available && inStock(detail.stock_qty)
          : o.is_available !== 0 && o.is_available !== false && inStock(o.stock_qty),
    }));
}

// The colour name the server validates Try & Buy lines against (its attributes.colors).
const serverColourOf = (detail) => (detail?.try_buy?.colors || [])[0] ?? null;

// `product`: the full getProduct() record on screen. `locParams`: the buyer location the screen
// fetched it with (prices/serviceability stay consistent). `otherSeller`: name of the seller
// already in the Try & Buy list when it isn't this product's (adding replaces those items).
// `onConfirm(selections)` gets [{ product, size, colour, colourName }] -- product = that
// colour's own getProduct() record.
// Messages are shown inside the sheet: the app's toast/confirm overlay renders under an RN Modal.
export default function TryBuySelectSheet({ product, locParams, otherSeller, onClose, onConfirm }) {
  const insets = useSafeAreaInsets();
  const label = product?.try_buy?.label || TRY_LABEL;

  // The colours to show: every sibling the server lists, else just this product.
  const colours = useMemo(() => {
    const opts = Array.isArray(product?.colour_options) ? product.colour_options : [];
    if (opts.length > 1) return opts.map((o) => ({ productId: o.product_id, name: o.colour, image: o.image_url }));
    return [{ productId: product.id, name: serverColourOf(product), image: product.image_url }];
  }, [product]);

  // product_id -> getProduct() record | 'error'. The product on screen is already loaded.
  const [details, setDetails] = useState(() => ({ [product.id]: product }));
  const [activeId, setActiveId] = useState(product.id);
  // key -> { productId, variantId }, in the order the customer picked them.
  const [picked, setPicked] = useState([]);
  const [error, setError] = useState(null);
  useEffect(() => setError(null), [picked]);

  useEffect(() => {
    let cancelled = false;
    colours
      .filter((c) => c.productId !== product.id)
      .forEach((c) => {
        ecommerceApi
          .getProduct(c.productId, locParams)
          .then((res) => !cancelled && setDetails((d) => ({ ...d, [c.productId]: res.data.product })))
          .catch(() => !cancelled && setDetails((d) => ({ ...d, [c.productId]: 'error' })));
      });
    return () => {
      cancelled = true;
    };
  }, [colours, product.id, locParams]);

  const colourName = (c, i) => c.name || serverColourOf(details[c.productId]) || `Colour ${i + 1}`;
  const colourIndex = (productId) => colours.findIndex((c) => c.productId === productId);

  const active = details[activeId];
  const activeLoaded = active && active !== 'error';
  const activeSizes = activeLoaded ? trySizesOf(active) : [];
  const activeImages = activeLoaded
    ? (active.images || []).length
      ? active.images
      : active.image_url
      ? [{ id: 'main', image_url: active.image_url }]
      : []
    : [];
  const pickedKeys = new Set(picked.map((p) => keyOf(p.productId, p.variantId)));

  const toggle = (size) => {
    if (!size.available) return;
    const k = keyOf(activeId, size.id);
    setPicked((list) =>
      pickedKeys.has(k)
        ? list.filter((p) => keyOf(p.productId, p.variantId) !== k)
        : [...list, { productId: activeId, variantId: size.id }],
    );
  };
  const remove = (k) => setPicked((list) => list.filter((p) => keyOf(p.productId, p.variantId) !== k));

  // Each pick resolved against the colour's current data -- a size that has since gone
  // unavailable shows as such and blocks Add until removed.
  const resolved = picked.map((p) => {
    const detail = details[p.productId];
    const size = detail && detail !== 'error' ? trySizesOf(detail).find((s) => s.id === p.variantId) : null;
    const i = colourIndex(p.productId);
    return {
      key: keyOf(p.productId, p.variantId),
      detail,
      size,
      ok: !!size?.available,
      colourName: i >= 0 ? colourName(colours[i], i) : null,
    };
  });

  const confirm = () => {
    if (!resolved.length) {
      setError('Select at least one colour and size');
      return;
    }
    if (resolved.some((r) => !r.ok)) {
      setError('Remove the selections that are no longer available');
      return;
    }
    // One seller per Try & Buy list -- colours of one design are normally one seller's, but
    // the server lists them by design, so it's checked rather than assumed.
    if (new Set(resolved.map((r) => r.detail.vendor_id)).size > 1) {
      setError(`These colours are sold by different sellers. ${label} takes one seller at a time.`);
      return;
    }
    onConfirm(
      resolved.map((r) => ({
        product: r.detail,
        size: r.size,
        colour: serverColourOf(r.detail),
        colourName: r.colourName,
      })),
    );
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>{label}</Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {product.name}
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityLabel="Close">
            <Icon name="close" size={22} color="#1A1A1A" />
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
          {/* Colours */}
          <Text style={styles.sectionLabel}>
            Colour: <Text style={styles.sectionValue}>{colourName(colours[colourIndex(activeId)] || {}, colourIndex(activeId))}</Text>
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.colourRow}>
            {colours.map((c, i) => {
              const d = details[c.productId];
              const selected = c.productId === activeId;
              const count = picked.filter((p) => p.productId === c.productId).length;
              const notOffered = d && d !== 'error' && !d.try_buy?.available;
              return (
                <TouchableOpacity
                  key={c.productId}
                  style={styles.colourItem}
                  activeOpacity={0.8}
                  onPress={() => setActiveId(c.productId)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Colour ${colourName(c, i)}`}
                >
                  <View style={[styles.colourThumb, selected && styles.colourThumbSelected, notOffered && styles.dim]}>
                    {c.image ? (
                      <Image source={{ uri: resolveImage(c.image) }} style={styles.colourImage} />
                    ) : (
                      <Icon name="image-outline" size={22} color="#B0B0B0" />
                    )}
                    {!d ? (
                      <View style={styles.colourLoading}>
                        <ActivityIndicator size="small" color={TRY_COLORS.main} />
                      </View>
                    ) : null}
                    {count ? (
                      <View style={styles.countBadge}>
                        <Text style={styles.countText}>{count}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={[styles.colourName, selected && styles.colourNameSelected]} numberOfLines={1}>
                    {colourName(c, i)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* The selected colour: all its images, then its Try & Buy sizes */}
          {!active ? (
            <ActivityIndicator style={styles.loader} color={TRY_COLORS.main} />
          ) : active === 'error' ? (
            <Text style={styles.note}>Couldn't load this colour. Try another or reopen.</Text>
          ) : (
            <>
              {activeImages.length ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.galleryRow}>
                  {activeImages.map((img) => (
                    <Image key={String(img.id)} source={{ uri: resolveImage(img.image_url) }} style={styles.galleryImage} />
                  ))}
                </ScrollView>
              ) : null}

              {!active.try_buy?.available ? (
                <Text style={styles.note}>This colour isn't available for {label}.</Text>
              ) : (
                <>
                  <Text style={styles.sectionLabel}>{activeSizes.some((s) => s.name) ? 'Select sizes' : 'Select'}</Text>
                  <View style={styles.sizeGrid}>
                    {activeSizes.map((s) => {
                      const on = pickedKeys.has(keyOf(activeId, s.id));
                      const off = discountPercent(s.price, s.mrp);
                      return (
                        <TouchableOpacity
                          key={s.id ?? 'default'}
                          style={[styles.sizeChip, on && styles.sizeChipOn, !s.available && styles.sizeChipOff]}
                          activeOpacity={0.8}
                          disabled={!s.available}
                          onPress={() => toggle(s)}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked: on, disabled: !s.available }}
                        >
                          <Text style={[styles.sizeName, on && styles.sizeTextOn, !s.available && styles.sizeTextOff]}>
                            {s.name || active.name}
                          </Text>
                          <Text style={[styles.sizePrice, on && styles.sizeTextOn, !s.available && styles.sizeTextOff]}>
                            ₹{s.price}
                            {off > 0 ? <Text style={styles.sizeOff}>  {off}% off</Text> : null}
                          </Text>
                          {!s.available ? <Text style={styles.sizeStock}>Out of stock</Text> : null}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}
            </>
          )}

          {/* Everything picked so far, across colours */}
          {resolved.length ? (
            <>
              <Text style={[styles.sectionLabel, styles.selectedLabel]}>Your selections ({resolved.length})</Text>
              {resolved.map((r) => (
                <View key={r.key} style={[styles.selRow, !r.ok && styles.selRowBad]}>
                  <View style={styles.selInfo}>
                    <Text style={styles.selTitle} numberOfLines={1}>
                      {[r.colourName, r.size?.name].filter(Boolean).join(' · ') || r.detail?.name}
                    </Text>
                    <Text style={styles.selSub}>{r.ok ? `₹${r.size.price}` : 'No longer available'}</Text>
                  </View>
                  <TouchableOpacity onPress={() => remove(r.key)} hitSlop={10} accessibilityLabel="Remove selection">
                    <Icon name="close-circle" size={22} color="#9A9A9A" />
                  </TouchableOpacity>
                </View>
              ))}
            </>
          ) : null}
        </ScrollView>

        {otherSeller ? (
          <View style={styles.notice}>
            <Icon name="information-circle-outline" size={16} color={TRY_COLORS.main} />
            <Text style={styles.noticeText}>
              Your {label} list has items from {otherSeller}. {label} takes one seller at a time, so adding these
              replaces them.
            </Text>
          </View>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <TouchableOpacity
          style={[styles.addBtn, !resolved.length && styles.addBtnOff]}
          activeOpacity={0.9}
          onPress={confirm}
        >
          <Text style={styles.addText}>
            {!resolved.length
              ? `Select items for ${label}`
              : `${otherSeller ? 'Replace & add' : 'Add'} ${resolved.length} to ${label}`}
          </Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    maxHeight: '88%',
    paddingTop: 16,
  },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, marginBottom: 8 },
  headerText: { flex: 1 },
  title: { fontSize: 17, fontWeight: '800', color: TRY_COLORS.main },
  subtitle: { fontSize: 12, color: '#777', marginTop: 2 },
  body: { flexGrow: 0 },
  bodyContent: { paddingHorizontal: 16, paddingBottom: 12 },
  sectionLabel: { fontSize: 13, fontWeight: '700', color: '#1A1A1A', marginTop: 12, marginBottom: 8 },
  sectionValue: { fontWeight: '800' },
  selectedLabel: { marginTop: 18 },

  colourRow: { gap: 10 },
  colourItem: { width: 64, alignItems: 'center' },
  colourThumb: {
    width: 60,
    height: 60,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D5D5D5',
    backgroundColor: '#EEEEEE',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  colourThumbSelected: { borderWidth: 2, borderColor: TRY_COLORS.main },
  dim: { opacity: 0.4 },
  colourImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  colourLoading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadge: {
    position: 'absolute',
    top: 3,
    right: 3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: TRY_COLORS.main,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  colourName: { fontSize: 11, color: '#666', marginTop: 4, fontWeight: '600' },
  colourNameSelected: { color: '#1A1A1A', fontWeight: '800' },

  galleryRow: { gap: 8, marginTop: 14 },
  galleryImage: { width: 110, height: 140, borderRadius: 10, backgroundColor: '#EEEEEE', resizeMode: 'cover' },

  sizeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sizeChip: {
    minWidth: 92,
    borderWidth: 1,
    borderColor: '#D5D5D5',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  sizeChipOn: { backgroundColor: TRY_COLORS.main, borderColor: TRY_COLORS.main },
  sizeChipOff: { backgroundColor: '#F3F3F3', borderStyle: 'dashed', borderColor: '#C8C8C8' },
  sizeName: { fontSize: 15, fontWeight: '800', color: '#1A1A1A' },
  sizePrice: { fontSize: 12, fontWeight: '600', color: '#444', marginTop: 2 },
  sizeOff: { fontSize: 11, fontWeight: '700', color: '#1E63D6' },
  sizeTextOn: { color: '#FFFFFF' },
  sizeTextOff: { color: '#B0B0B0' },
  sizeStock: { fontSize: 10, fontWeight: '700', color: '#C62828', marginTop: 2 },

  selRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: TRY_COLORS.border,
    backgroundColor: TRY_COLORS.soft,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  selRowBad: { borderColor: '#F0B4B4', backgroundColor: '#FDECEC' },
  selInfo: { flex: 1, marginRight: 8 },
  selTitle: { fontSize: 14, fontWeight: '700', color: '#1A1A1A' },
  selSub: { fontSize: 12, color: '#555', marginTop: 2 },

  note: { fontSize: 13, color: '#777', marginTop: 14 },
  notice: {
    flexDirection: 'row',
    gap: 6,
    marginHorizontal: 16,
    marginTop: 4,
    padding: 10,
    borderRadius: 8,
    backgroundColor: TRY_COLORS.soft,
  },
  noticeText: { flex: 1, fontSize: 12, color: '#333', lineHeight: 17 },
  error: { fontSize: 12.5, fontWeight: '700', color: '#C62828', marginHorizontal: 16, marginTop: 6 },
  loader: { marginVertical: 24 },

  addBtn: {
    marginHorizontal: 16,
    marginTop: 8,
    backgroundColor: TRY_COLORS.main,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  addBtnOff: { opacity: 0.5 },
  addText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
});
