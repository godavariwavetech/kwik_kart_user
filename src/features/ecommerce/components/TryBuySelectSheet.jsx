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
import LinearGradient from 'react-native-linear-gradient';
import * as ecommerceApi from '../../../api/endpoints/ecommerce';
import { resolveImage } from '../imageUrl';
import { packOptions } from './VariantPickerSheet';
import { TRY_LABEL, formatCharge } from './TryAtHomeCard';
import { TRY_AT_HOME_MAX_QTY } from '../../../store/slices/tryAtHomeSlice';

// Try & Buy selection sheet (2026-11-13; redesigned 2026-11-17 to the client's mock: product
// header, colour cards, size chips, quantity, Pay now / Pay after trial, gradient CTA).
// Follows the dashboard's clothing product form: every "Colour" card there is its own product
// row (style_group_id siblings, listed by the server as product.colour_options), with its own
// images and its own "Pricing & Quantity Options" -- the first (DEFAULT) row lives on the
// product itself (variant_id null) and the extra rows are its variants. A colour's full data is
// getProduct(colour's product_id), and its Try & Buy sizes are what that response's try_buy
// says, never guessed.

const GREEN = '#4E7D5B';
const PINK = '#641E32';
const LOW_STOCK = 3; // "N left" under a size at or below this

const isNamed = (v) => v != null && String(v).trim() !== '';
const inStock = (stock) => stock === null || stock === undefined || Number(stock) > 0;

function discountPercent(price, mrp) {
  const p = Number(price);
  const m = Number(mrp);
  if (!m || m <= p) return 0;
  return Math.round(((m - p) / m) * 100);
}

const money = (n) => {
  const v = Math.round(Number(n || 0) * 100) / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
};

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
    .map((o) => {
      const stock = o.id === null ? detail.stock_qty : o.stock_qty;
      return {
        id: o.id,
        name: o.id === null ? detail.weight_label || null : o.name,
        price: o.price,
        mrp: o.mrp,
        stock: stock === null || stock === undefined ? null : Number(stock),
        available:
          o.id === null
            ? !!detail.is_available && inStock(detail.stock_qty)
            : o.is_available !== 0 && o.is_available !== false && inStock(o.stock_qty),
      };
    });
}

// The colour name the server validates Try & Buy lines against (its attributes.colors).
const serverColourOf = (detail) => (detail?.try_buy?.colors || [])[0] ?? null;

// `product`: the full getProduct() record on screen. `locParams`: the buyer location the screen
// fetched it with. `otherSeller`: name of the seller already in the Try & Buy list when it isn't
// this product's (adding replaces those items).
// `onConfirm(selections)` gets [{ product, size, colour, colourName, qty }] -- product = that
// colour's own getProduct() record. `onAddToBag({ product, size, qty })`: the regular-purchase link.
// Messages are shown inside the sheet: the app's toast/confirm overlay renders under an RN Modal.
export default function TryBuySelectSheet({ product, locParams, otherSeller, destination, onClose, onConfirm, onAddToBag }) {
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
  const [sizeId, setSizeId] = useState(undefined); // undefined = nothing picked (null is the DEFAULT row)
  // Quantity is kept per colour + size, so raising one size's quantity never shows up on another.
  const [qtyByKey, setQtyByKey] = useState({});
  const [error, setError] = useState(null);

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
  const activeIndex = colours.findIndex((c) => c.productId === activeId);

  const active = details[activeId];
  const activeLoaded = active && active !== 'error';
  const sizes = activeLoaded ? trySizesOf(active) : [];
  const offered = activeLoaded && !!active.try_buy?.available;

  // A colour/product with a single Try & Buy option needs no size pick.
  const autoSize = sizes.length === 1 && sizes[0].available ? sizes[0] : null;
  const size = sizes.find((s) => s.id === sizeId) || autoSize;
  const showSizes = sizes.length > 1 || (sizes.length === 1 && isNamed(sizes[0].name));

  // Keep the pick valid when the colour changes: same size name if this colour has it.
  const switchColour = (id) => {
    if (id === activeId) return;
    const prevName = sizes.find((s) => s.id === sizeId)?.name;
    setActiveId(id);
    setError(null);
    const d = details[id];
    const next = d && d !== 'error' ? trySizesOf(d).find((s) => s.available && prevName && s.name === prevName) : null;
    setSizeId(next ? next.id : undefined);
  };

  const shown = size || sizes.find((s) => s.available) || null;
  const headPrice = shown ? shown.price : activeLoaded ? active.price : product.price;
  const headMrp = shown ? shown.mrp : activeLoaded ? active.mrp : product.mrp;
  const headOff = discountPercent(headPrice, headMrp);
  const headImage = activeLoaded
    ? active.images?.[0]?.image_url || active.image_url
    : colours[activeIndex]?.image || product.image_url;
  const charge = offered ? active.try_buy.delivery_charge : null;
  const maxQty = size?.stock != null ? Math.max(1, Math.min(TRY_AT_HOME_MAX_QTY, size.stock)) : TRY_AT_HOME_MAX_QTY;

  const qtyKey = `${activeId}:${size ? size.id ?? 'default' : 'none'}`;
  const qty = Math.min(qtyByKey[qtyKey] ?? 1, maxQty);
  const setQty = (fn) => setQtyByKey((m) => ({ ...m, [qtyKey]: fn(Math.min(m[qtyKey] ?? 1, maxQty)) }));

  const check = () => {
    if (!activeLoaded) return 'Loading this colour…';
    if (!offered) return `This colour isn't available for ${label}`;
    if (!size) return 'Select a size';
    if (!size.available) return 'This size is out of stock';
    return null;
  };

  const confirm = () => {
    const problem = check();
    if (problem) return setError(problem);
    onConfirm([
      {
        product: active,
        size,
        colour: serverColourOf(active),
        colourName: activeIndex >= 0 ? colourName(colours[activeIndex], activeIndex) : null,
        qty,
      },
    ]);
  };

  const addToBag = () => {
    if (!activeLoaded) return setError('Loading this colour…');
    const pick = size || (sizes.length ? null : { id: null, price: active.price, mrp: active.mrp });
    if (!pick) return setError('Select a size');
    onAddToBag?.({ product: active, size: pick, qty });
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.grabber} />

        {/* Product header */}
        <View style={styles.header}>
          <View style={styles.headImageWrap}>
            {headImage ? (
              <Image source={{ uri: resolveImage(headImage) }} style={styles.headImage} />
            ) : (
              <Icon name="image-outline" size={24} color="#B3A6A1" />
            )}
          </View>
          <View style={styles.headInfo}>
            <View style={styles.trialPill}>
              <Icon name="home" size={11} color={PINK} />
              <Text style={styles.trialPillText}>Home trial</Text>
            </View>
            {product.brand ? (
              <Text style={styles.brand} numberOfLines={1}>
                {String(product.brand).toUpperCase()}
              </Text>
            ) : null}
            <Text style={styles.name} numberOfLines={1}>
              {activeLoaded ? active.name : product.name}
            </Text>
            <View style={styles.priceRow}>
              <Text style={styles.price}>₹{money(headPrice)}</Text>
              {headOff > 0 ? <Text style={styles.mrp}>₹{money(headMrp)}</Text> : null}
              {headOff > 0 ? <Text style={styles.off}>{headOff}% off</Text> : null}
            </View>
          </View>
          <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityLabel="Close" style={styles.close}>
            <Icon name="close" size={24} color="#2B1A1F" />
          </TouchableOpacity>
        </View>
        <View style={styles.divider} />

        {/* Which list this add goes to: the share owner's shared list, or the customer's own. */}
        {destination ? (
          <View style={[styles.destBanner, destination.shared && styles.destBannerShared]}>
            <Icon
              name={destination.shared ? 'people' : 'person'}
              size={14}
              color={destination.shared ? GREEN : PINK}
            />
            <Text style={[styles.destText, { color: destination.shared ? GREEN : PINK }]} numberOfLines={2}>
              {destination.text}
            </Text>
          </View>
        ) : null}

        <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
          {/* Colours */}
          <Text style={styles.sectionLabel}>
            Colour: {activeIndex >= 0 ? colourName(colours[activeIndex], activeIndex) : ''}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.colourRow}>
            {colours.map((c, i) => {
              const d = details[c.productId];
              const selected = c.productId === activeId;
              const notOffered = d && d !== 'error' && !d.try_buy?.available;
              return (
                <TouchableOpacity
                  key={c.productId}
                  style={styles.colourItem}
                  activeOpacity={0.8}
                  onPress={() => switchColour(c.productId)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Colour ${colourName(c, i)}`}
                >
                  <View style={[styles.colourThumb, selected && styles.colourThumbOn, notOffered && styles.dim]}>
                    {c.image ? (
                      <Image source={{ uri: resolveImage(c.image) }} style={styles.colourImage} />
                    ) : (
                      <Icon name="image-outline" size={22} color="#B3A6A1" />
                    )}
                    {!d ? (
                      <View style={styles.colourLoading}>
                        <ActivityIndicator size="small" color={GREEN} />
                      </View>
                    ) : null}
                  </View>
                  <Text style={[styles.colourName, selected && styles.colourNameOn]} numberOfLines={1}>
                    {colourName(c, i)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {!active ? (
            <ActivityIndicator style={styles.loader} color={GREEN} />
          ) : active === 'error' ? (
            <Text style={styles.note}>Couldn't load this colour. Try another or reopen.</Text>
          ) : !offered ? (
            <Text style={styles.note}>This colour isn't available for {label}.</Text>
          ) : (
            <>
              {showSizes ? (
                <>
                  <Text style={[styles.sectionLabel, styles.sizeLabel]}>Select size for trial</Text>
                  <View style={styles.sizeGrid}>
                    {sizes.map((s) => {
                      const on = size?.id === s.id;
                      const low = s.available && s.stock != null && s.stock <= LOW_STOCK;
                      return (
                        <View key={s.id ?? 'default'} style={styles.sizeCell}>
                          <TouchableOpacity
                            style={[styles.sizeChip, on && styles.sizeChipOn, !s.available && styles.sizeChipOff]}
                            activeOpacity={0.8}
                            disabled={!s.available}
                            onPress={() => {
                              setSizeId(s.id);
                              setError(null);
                            }}
                            accessibilityRole="radio"
                            accessibilityState={{ selected: on, disabled: !s.available }}
                          >
                            <Text
                              style={[styles.sizeText, on && styles.sizeTextOn, !s.available && styles.sizeTextOff]}
                              numberOfLines={1}
                            >
                              {s.name || active.name}
                            </Text>
                          </TouchableOpacity>
                          {low ? <Text style={styles.sizeLeft}>{s.stock} left</Text> : null}
                        </View>
                      );
                    })}
                  </View>
                </>
              ) : null}

              {/* Quantity */}
              <View style={styles.qtyRow}>
                <View style={styles.flex1}>
                  <Text style={styles.qtyTitle}>Quantity</Text>
                  <Text style={styles.qtySub}>Up to {maxQty} per item</Text>
                </View>
                <View style={styles.stepper}>
                  <TouchableOpacity
                    style={styles.stepBtn}
                    onPress={() => setQty((q) => Math.max(1, q - 1))}
                    disabled={qty <= 1}
                    hitSlop={6}
                    accessibilityLabel="Decrease quantity"
                  >
                    <Icon name="remove" size={18} color="#FFFFFF" style={qty <= 1 && styles.stepOff} />
                  </TouchableOpacity>
                  <Text style={styles.stepQty}>{qty}</Text>
                  <TouchableOpacity
                    style={styles.stepBtn}
                    onPress={() => setQty((q) => Math.min(maxQty, q + 1))}
                    disabled={qty >= maxQty}
                    hitSlop={6}
                    accessibilityLabel="Increase quantity"
                  >
                    <Icon name="add" size={18} color="#FFFFFF" style={qty >= maxQty && styles.stepOff} />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Payment summary */}
              <View style={styles.payBox}>
                <View style={styles.payRow}>
                  <View style={styles.flex1}>
                    <Text style={styles.payTitle}>Pay now</Text>
                    <Text style={styles.paySub}>{label} delivery fee</Text>
                  </View>
                  <Text style={styles.payNow}>{formatCharge(charge)}</Text>
                </View>
                <View style={[styles.payRow, styles.payRowGap]}>
                  <View style={styles.flex1}>
                    <Text style={styles.payTitle}>Pay after trial</Text>
                    <Text style={styles.paySub}>Only if you keep it</Text>
                  </View>
                  <Text style={styles.payLater}>₹{money(Number(headPrice || 0) * qty)}</Text>
                </View>
              </View>
            </>
          )}
        </ScrollView>

        {otherSeller ? (
          <View style={styles.notice}>
            <Icon name="information-circle-outline" size={16} color="#8A6D3B" />
            <Text style={styles.noticeText}>
              Your {label} list has items from {otherSeller}. Adding this replaces them ({label} takes one seller at a
              time).
            </Text>
          </View>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <TouchableOpacity activeOpacity={0.9} onPress={confirm} style={styles.ctaWrap}>
          <LinearGradient
            colors={['#B3402F', '#C2A266']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={[styles.cta, !offered && styles.ctaOff]}
          >
            <Icon name="home" size={18} color="#FFFFFF" />
            <Text style={styles.ctaText}>
              {otherSeller ? 'Replace & add' : 'Add'} to {destination?.cta || label}
            </Text>
          </LinearGradient>
        </TouchableOpacity>
        {onAddToBag ? (
          <TouchableOpacity onPress={addToBag} hitSlop={8} style={styles.bagLink}>
            <Text style={styles.bagText}>Or add to bag for a regular purchase</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '92%',
    paddingTop: 8,
  },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#EADFD0', marginBottom: 12 },

  header: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 18 },
  headImageWrap: {
    width: 64,
    height: 72,
    borderRadius: 8,
    backgroundColor: '#EADFD0',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  headInfo: { flex: 1, marginLeft: 12 },
  trialPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F6EBD6',
    borderWidth: 1,
    borderColor: '#641E32',
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  trialPillText: { fontSize: 11.5, fontWeight: '700', color: PINK },
  brand: { fontSize: 13.5, fontWeight: '700', color: '#2B1A1F', marginTop: 4, letterSpacing: 0.2 },
  name: { fontSize: 12, color: '#7D6F70', marginTop: 2 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 4 },
  price: { fontSize: 15, fontWeight: '700', color: '#2B1A1F' },
  mrp: { fontSize: 12, color: '#7D6F70', textDecorationLine: 'line-through' },
  off: { fontSize: 12, fontWeight: '700', color: GREEN },
  close: { marginLeft: 8 },
  divider: { height: 1, backgroundColor: '#EADFD0', marginHorizontal: 18, marginTop: 14 },

  destBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: 18,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: '#F6EBD6',
  },
  destBannerShared: { backgroundColor: '#EAF1EA' },
  destText: { flex: 1, fontSize: 12.5, fontWeight: '700' },

  body: { flexGrow: 0 },
  bodyContent: { paddingHorizontal: 18, paddingBottom: 12 },
  sectionLabel: { fontSize: 14, fontWeight: '700', color: '#2B1A1F', marginTop: 16, marginBottom: 10 },
  sizeLabel: { marginTop: 18 },

  colourRow: { gap: 10 },
  colourItem: { width: 70, alignItems: 'center' },
  colourThumb: {
    width: 66,
    height: 76,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#EADFD0',
    backgroundColor: '#F4EDE4',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  colourThumbOn: { borderWidth: 2, borderColor: GREEN },
  dim: { opacity: 0.4 },
  colourImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  colourLoading: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  colourName: { fontSize: 12, color: '#7D6F70', marginTop: 5 },
  colourNameOn: { color: '#2B1A1F', fontWeight: '700' },

  sizeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sizeCell: { alignItems: 'center' },
  sizeChip: {
    minWidth: 52,
    height: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#B3A6A1',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  sizeChipOn: { backgroundColor: GREEN, borderColor: GREEN },
  sizeChipOff: { backgroundColor: '#F4EDE4', borderColor: '#EADFD0' },
  sizeText: { fontSize: 14, fontWeight: '700', color: '#2B1A1F' },
  sizeTextOn: { color: '#FFFFFF' },
  sizeTextOff: { color: '#B3A6A1', textDecorationLine: 'line-through' },
  sizeLeft: { fontSize: 11, fontWeight: '600', color: '#8A6D3B', marginTop: 4 },

  qtyRow: { flexDirection: 'row', alignItems: 'center', marginTop: 20 },
  qtyTitle: { fontSize: 14, fontWeight: '700', color: '#2B1A1F' },
  qtySub: { fontSize: 11.5, color: '#7D6F70', marginTop: 2 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: GREEN,
    borderRadius: 8,
    paddingHorizontal: 6,
    height: 40,
  },
  stepBtn: { paddingHorizontal: 8, height: '100%', justifyContent: 'center' },
  stepOff: { opacity: 0.45 },
  stepQty: { fontSize: 15, fontWeight: '700', color: '#FFFFFF', minWidth: 22, textAlign: 'center' },

  payBox: { backgroundColor: '#F4EDE4', borderRadius: 12, padding: 12, marginTop: 16 },
  payRow: { flexDirection: 'row', alignItems: 'center' },
  payRowGap: { marginTop: 10 },
  payTitle: { fontSize: 14, fontWeight: '700', color: '#2B1A1F' },
  paySub: { fontSize: 11.5, color: '#7D6F70', marginTop: 1 },
  payNow: { fontSize: 15, fontWeight: '700', color: '#2B1A1F' },
  payLater: { fontSize: 15, fontWeight: '700', color: '#7D6F70' },

  note: { fontSize: 13, color: '#7D6F70', marginTop: 14 },
  loader: { marginVertical: 24 },
  notice: {
    flexDirection: 'row',
    gap: 6,
    marginHorizontal: 18,
    marginTop: 4,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#F6EBD6',
  },
  noticeText: { flex: 1, fontSize: 12, color: '#2B1A1F', lineHeight: 17 },
  error: { fontSize: 12.5, fontWeight: '700', color: '#B3402F', marginHorizontal: 18, marginTop: 6 },

  ctaWrap: { marginHorizontal: 18, marginTop: 10 },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
    paddingVertical: 15,
  },
  ctaOff: { opacity: 0.5 },
  ctaText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
  bagLink: { alignSelf: 'center', marginTop: 12 },
  bagText: { fontSize: 12.5, fontWeight: '600', color: GREEN },
});
