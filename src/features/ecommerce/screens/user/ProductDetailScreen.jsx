import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  Image,
  TouchableOpacity,
  StatusBar,
  Dimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useDispatch, useSelector, useStore } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast, confirm } from '../../toast';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import {
  fetchCart,
  updateCartItemThunk,
} from '../../../../store/slices/ecommerceSlice';
import { addToCartWithStoreCheck } from '../../addToCart';
import { ECOM } from '../../palette';
import { ProductDetailSkeleton } from '../../components/StoreSkeletons';
import { isNotServiceable } from '../../components/NotServiceableBadge';
import { serviceabilityText } from '../../location';

import { resolveImage } from '../../imageUrl';
import { otherPriceLabel } from '../../otherPrice';
import { addTryAtHomeItem } from '../../../../store/slices/tryAtHomeSlice';
import TryAtHomeCard, { TryAtHomeBadge, TRY_COLORS, TRY_LABEL } from '../../components/TryAtHomeCard';
const { width } = Dimensions.get('window');

const COLORS = {
  primaryGreen: ECOM.primary,
  textDark: '#1A1A1A',
  textLight: '#666666',
  border: '#E0E0E0',
  background: '#FFFFFF',
  imageBg: '#EEEEEE',
  offBlue: '#1E63D6',
  addPink: ECOM.primary,
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "2026-11-26" -> "26 Nov 2026"
function formatExpiry(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  if (!m) return null;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

// 5357 -> "5.4k", 16000 -> "16k"
function formatCount(n) {
  const v = Number(n) || 0;
  if (v < 1000) return String(v);
  const k = v / 1000;
  return `${k >= 10 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, '')}k`;
}

function discountPercent(price, mrp) {
  const p = Number(price);
  const m = Number(mrp);
  if (!m || m <= p) return 0;
  return Math.round(((m - p) / m) * 100);
}

function RatingBadge({ avg, count, style }) {
  if (!(Number(avg) > 0)) return null;
  return (
    <View style={[styles.ratingBadge, style]}>
      <Text style={styles.ratingBadgeText}>{Number(avg).toFixed(1)}</Text>
      <Icon name="star" size={11} color={COLORS.primaryGreen} />
      {count ? <Text style={styles.ratingBadgeCount}>{formatCount(count)}</Text> : null}
    </View>
  );
}

// Trimmed to what the client asked for (2026-09-18): images, name, variants, description,
// manufacturing details. 2026-09-19: rating/expiry badges, size chips and the same product
// (same pack size) from other sellers, cheapest first; hidden when there are none.
export default function ProductDetailScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const store = useStore();
  const productId = route?.params?.id;
  const cart = useSelector((st) => st.ecommerce.cart);
  // Buyer location -> this product's (and other sellers') delivery serviceability, 2026-10-03.
  const userLocation = useSelector((st) => st.ecommerce.userLocation);
  const locLat = userLocation?.lat ?? null;
  const locLng = userLocation?.lng ?? null;
  const cartQtyByProduct = {};
  cart.items.forEach((it) => {
    if (!it.variant_id) cartQtyByProduct[it.product_id] = { itemId: it.id, qty: it.qty };
  });

  const [product, setProduct] = useState(null);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [wishlisted, setWishlisted] = useState(false);
  const [adding, setAdding] = useState(false);
  const [activeImage, setActiveImage] = useState(0);
  const [similar, setSimilar] = useState([]);
  // Try & Buy selection (2026-11-21) -- separate from selectedVariant (the normal cart's pack).
  const [trySize, setTrySize] = useState(null); // variant id
  const [tryColor, setTryColor] = useState(null);
  const [tryMissing, setTryMissing] = useState(false);

  useEffect(() => {
    if (!productId) return;
    const locParams = locLat != null && locLng != null ? { lat: locLat, lng: locLng } : undefined;
    ecommerceApi
      .getProduct(productId, locParams)
      .then((res) => {
        const p = res.data.product;
        setProduct(p);
        setWishlisted(!!p.is_wishlisted);
        // Starts on the product's own default pack (variant_id null -- same "no variant" the
        // cart/order schema already treats as valid, see cartQtyByProduct above) rather than
        // auto-picking a quantity variant, so the price/MRP shown here on load matches what the
        // product list/grid already showed for this product (product.price/mrp), instead of
        // silently swapping to a different pack's price the customer never selected.
        setSelectedVariant(null);
        // Try & Buy: a single option needs no choice.
        const tb = p.try_buy || {};
        const tbSizes = (p.variants || []).filter((v) => (tb.variant_ids || []).includes(v.id));
        setTrySize(tbSizes.length === 1 ? tbSizes[0].id : null);
        setTryColor(tb.colors?.length === 1 ? tb.colors[0] : null);
        setTryMissing(false);
      })
      .catch((e) => showToast(e.message));
    ecommerceApi
      .listSimilarProducts(productId, locParams)
      .then((res) => setSimilar(res.data.products))
      .catch(() => setSimilar([]));
  }, [productId, locLat, locLng]);

  useFocusEffect(
    useCallback(() => {
      dispatch(fetchCart());
    }, [dispatch]),
  );

  const toggleWishlist = async () => {
    try {
      if (wishlisted) await ecommerceApi.removeWishlist(productId);
      else await ecommerceApi.addWishlist(productId);
      setWishlisted(!wishlisted);
    } catch (e) {
      showToast(e.message);
    }
  };

  const addToCart = async () => {
    if (adding) return;
    setAdding(true);
    try {
      const ok = await addToCartWithStoreCheck(
        dispatch,
        { product_id: product.id, variant_id: selectedVariant?.id, qty: 1 },
        product.vendor_name,
      );
      if (ok) navigation.navigate('EcommerceCheckout');
    } finally {
      setAdding(false);
    }
  };

  // Try & Buy (2026-11-21): shown only when the server says so (product.try_buy.available --
  // product + size opt-in, the vertical's attribute, and this store's own Try & Buy setting).
  const tryBuy = product?.try_buy?.available ? product.try_buy : null;
  const tryLabel = tryBuy?.label || TRY_LABEL;
  const trySizes = tryBuy
    ? (product.variants || [])
        .filter((v) => (tryBuy.variant_ids || []).includes(v.id))
        .map((v) => ({ key: v.id, label: v.name, price: v.price, mrp: v.mrp }))
    : [];
  const tryColors = tryBuy ? (tryBuy.colors || []).map((c) => ({ key: c, label: c })) : [];

  // Adds ONLY to the Try & Buy list (tryAtHomeSlice) -- never to the normal cart.
  const tryAtHome = async () => {
    const needsSize = (product.variants || []).length > 0;
    if ((needsSize && trySize == null) || (tryColors.length && !tryColor)) {
      setTryMissing(true);
      showToast(`Select a ${needsSize && trySize == null ? 'size' : 'colour'} for ${tryLabel}`);
      return;
    }
    setTryMissing(false);
    const size = trySizes.find((s) => s.key === trySize);
    dispatch(
      addTryAtHomeItem({
        productId: product.id,
        variantId: size ? size.key : null,
        variantName: size ? size.label : product.weight_label || null,
        color: tryColor,
        vendorId: product.vendor_id,
        vendorName: product.vendor_name,
        orgId: product.org_id,
        name: product.name,
        brand: product.brand,
        image: product.image_url || product.images?.[0]?.image_url || null,
        price: size ? size.price : product.price,
        mrp: size ? size.mrp : product.mrp,
        sizeOptions: trySizes.map((s) => ({ id: s.key, name: s.label })),
        colors: tryBuy.colors || [],
      }),
    );
    const duplicate = store.getState().tryAtHome.lastAddResult === 'duplicate';
    const what = [size?.label, tryColor].filter(Boolean).join(', ');
    const go = await confirm({
      title: duplicate ? `Already in ${tryLabel}` : `Added to ${tryLabel}`,
      message: duplicate
        ? `${product.name}${what ? ` (${what})` : ''} is already in your ${tryLabel} list.`
        : `${product.name}${what ? ` (${what})` : ''} was added to your ${tryLabel} list. Your shopping cart is unchanged.`,
      confirmText: `View ${tryLabel}`,
      cancelText: 'Keep browsing',
      accentColor: TRY_COLORS.main,
    });
    if (go) navigation.navigate('EcommerceTryAtHomeCart');
  };

  const addSimilar = (item) =>
    addToCartWithStoreCheck(dispatch, { product_id: item.id, qty: 1 }, item.vendor_name);

  if (!product) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
        <ProductDetailSkeleton bottomInset={insets.bottom} />
        {/* Back stays usable while loading (or if the fetch fails). */}
        <SafeAreaView edges={['top']} style={styles.headerOverlay}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.goBack()}>
            <Icon name="arrow-back" size={24} color="#1A1A1A" />
          </TouchableOpacity>
        </SafeAreaView>
      </View>
    );
  }

  const displayPrice = selectedVariant ? selectedVariant.price : product.price;
  const displayMrp = selectedVariant?.mrp !== null && selectedVariant?.mrp !== undefined && selectedVariant?.mrp !== ''
    ? selectedVariant.mrp
    : product.mrp;
  const off = discountPercent(displayPrice, displayMrp);
  const quantityLabel = selectedVariant ? selectedVariant.name : product.weight_label;
  const images = product.images && product.images.length > 0 ? product.images : [{ id: 'none' }];
  const expiry = formatExpiry(product.expiry_date);
  const notServiceable = isNotServiceable(product);
  // Other apps' price (2026-10-15) is for the product's own default pack, so it's hidden while a
  // different quantity option is selected.
  const otherPrice = selectedVariant?.id ? null : otherPriceLabel(product);

  // The product's own default pack (its price/mrp/weight_label live on the product row itself,
  // never in ecommerce_product_variants_t) is always its own selectable chip, first, alongside
  // any quantity variants -- it used to only appear when there were NO quantity variants at
  // all, so a product with quantity variants had no way to show or select its default pack's
  // own price/MRP (and a seller who'd set the discount on the default pack instead of on a
  // variant would see no strikethrough once ANY quantity variant existed).
  const defaultChip = {
    id: null,
    name: product.weight_label || 'Default',
    price: product.price,
    mrp: product.mrp,
    unit_price_label: product.unit_price_label,
    is_available: product.is_available,
  };
  const chips = [defaultChip, ...product.variants];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollArea}>
        <View style={styles.heroContainer}>
          <FlatList
            data={images}
            keyExtractor={(img) => String(img.id)}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) =>
              setActiveImage(Math.round(e.nativeEvent.contentOffset.x / width))
            }
            renderItem={({ item }) => (
              <Image source={{ uri: resolveImage(item.image_url) }} style={styles.heroImage} />
            )}
          />
          <SafeAreaView edges={['top']} style={styles.headerOverlay}>
            <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.goBack()}>
              <Icon name="arrow-back" size={24} color="#1A1A1A" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn} onPress={toggleWishlist}>
              <Icon
                name={wishlisted ? 'heart' : 'heart-outline'}
                size={24}
                color={wishlisted ? '#D32F2F' : '#1A1A1A'}
              />
            </TouchableOpacity>
          </SafeAreaView>

          <RatingBadge
            avg={product.rating_avg}
            count={product.rating_count}
            style={styles.heroRating}
          />
          {expiry ? (
            <View style={styles.expiryBadge}>
              <Text style={styles.expiryText}>Expiry {expiry}</Text>
            </View>
          ) : null}

          {tryBuy ? <TryAtHomeBadge label={tryLabel} style={styles.heroTryBadge} /> : null}

          {images.length > 1 ? (
            <View style={styles.dotsRow}>
              {images.map((img, i) => (
                <View key={img.id} style={[styles.dot, i === activeImage && styles.dotActive]} />
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.contentPadding}>
          <Text style={styles.productTitle}>{product.name}</Text>
          {product.brand ? <Text style={styles.soldBy}>Brand: {product.brand}</Text> : null}
          {product.vendor_name ? (
            <Text style={styles.soldBy}>Sold by {product.vendor_name}</Text>
          ) : null}

          <View style={styles.priceRow}>
            <Text style={styles.priceText}>₹{displayPrice}</Text>
            {displayMrp && Number(displayMrp) > Number(displayPrice) ? (
              <Text style={styles.mrpText}>₹{displayMrp}</Text>
            ) : null}
            {off > 0 ? <Text style={styles.offText}>{off}% OFF</Text> : null}
          </View>
          {otherPrice ? (
            <View style={styles.otherPriceRow}>
              <Icon name="swap-horizontal" size={14} color={COLORS.textLight} />
              <Text style={styles.otherPriceText}>
                Other apps: <Text style={styles.otherPriceValue}>{otherPrice}</Text>
              </Text>
            </View>
          ) : null}

          {/* Delivery status (2026-10-03) -- only the good news while browsing (2026-10-24):
              whether it can be delivered is decided by the delivery address at checkout. */}
          {!notServiceable && serviceabilityText(product.serviceability) ? (
            <View style={[styles.deliveryRow, styles.deliveryRowOk]}>
              <Icon name="checkmark-circle" size={16} color={COLORS.primaryGreen} />
              <Text style={styles.deliveryLabel}>Delivery Status: </Text>
              <Text style={[styles.deliveryValue, { color: COLORS.primaryGreen }]}>
                {serviceabilityText(product.serviceability)}
              </Text>
            </View>
          ) : null}

          <Text style={styles.quantityHeading}>
            Selected Quantity: <Text style={styles.quantityValue}>{quantityLabel}</Text>
          </Text>
          <View style={styles.chipsRow}>
            {chips.map((chip) => {
              const selected = (selectedVariant?.id ?? null) === (chip.id ?? null);
              const disabled = !chip.is_available;
              return (
                <TouchableOpacity
                  key={chip.id ?? 'default'}
                  style={[
                    styles.chip,
                    selected && styles.chipSelected,
                    disabled && styles.chipDisabled,
                  ]}
                  activeOpacity={0.8}
                  disabled={disabled}
                  onPress={() => setSelectedVariant(chip.id === null ? null : chip)}
                >
                  <Text
                    style={[
                      styles.chipName,
                      selected && styles.chipNameSelected,
                      disabled && styles.chipTextDisabled,
                    ]}
                  >
                    {chip.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {tryBuy ? (
            <TryAtHomeCard
              label={tryLabel}
              deliveryCharge={tryBuy.delivery_charge}
              sizes={trySizes}
              colors={tryColors}
              size={trySize}
              color={tryColor}
              onSize={setTrySize}
              onColor={setTryColor}
              missing={tryMissing}
            />
          ) : null}

          {product.description ? (
            <Text style={styles.description}>{product.description}</Text>
          ) : null}

          {/* Category-specific details (product structure by store type, 2026-11-04): composition /
              prescription for medicines, fabric / colours for clothing, voltage for tools, etc.
              Already label/value pairs from the server (attribute_list). */}
          {product.brand || product.manufacturer || product.attribute_list?.length ? (
            <View style={styles.detailsSection}>
              <Text style={styles.manufacturerTitle}>Product Details</Text>
              {[
                ...(product.brand ? [{ key: 'brand', label: 'Brand', value: product.brand }] : []),
                ...(product.manufacturer ? [{ key: 'manufacturer', label: 'Manufacturer', value: product.manufacturer }] : []),
                ...(product.attribute_list || []),
              ].map((row) => (
                <View key={row.key} style={styles.detailRow}>
                  <Text style={styles.detailLabel}>{row.label}</Text>
                  <Text style={styles.detailValue}>{row.value}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {product.manufacturer_details ? (
            <View style={styles.manufacturerSection}>
              <Text style={styles.manufacturerTitle}>Manufacturing Details</Text>
              <Text style={styles.manufacturerText}>{product.manufacturer_details}</Text>
            </View>
          ) : null}
        </View>

        {similar.length > 0 ? (
          <View style={styles.similarSection}>
            <Text style={styles.similarHeading}>Other sellers</Text>
            <FlatList
              data={similar}
              horizontal
              showsHorizontalScrollIndicator={false}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={styles.similarList}
              renderItem={({ item }) => {
                const pct = discountPercent(item.price, item.mrp);
                return (
                  <TouchableOpacity
                    style={styles.similarCard}
                    activeOpacity={0.9}
                    onPress={() => navigation.push('EcommerceProductDetail', { id: item.id })}
                  >
                    <View style={styles.similarImageWrap}>
                      <Image source={{ uri: resolveImage(item.image_url) }} style={styles.similarImage} />
                      <RatingBadge
                        avg={item.rating_avg}
                        style={styles.similarRating}
                      />
                      {cartQtyByProduct[item.id] ? (
                        <View style={styles.similarStepper}>
                          <TouchableOpacity
                            style={styles.stepperBtn}
                            onPress={() =>
                              dispatch(
                                updateCartItemThunk({
                                  itemId: cartQtyByProduct[item.id].itemId,
                                  qty: cartQtyByProduct[item.id].qty - 1,
                                }),
                              )
                            }
                          >
                            <Text style={styles.stepperBtnText}>−</Text>
                          </TouchableOpacity>
                          <Text style={styles.stepperQty}>{cartQtyByProduct[item.id].qty}</Text>
                          <TouchableOpacity
                            style={styles.stepperBtn}
                            onPress={() =>
                              dispatch(
                                updateCartItemThunk({
                                  itemId: cartQtyByProduct[item.id].itemId,
                                  qty: cartQtyByProduct[item.id].qty + 1,
                                }),
                              )
                            }
                          >
                            <Text style={styles.stepperBtnText}>+</Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <TouchableOpacity style={styles.similarAdd} activeOpacity={0.9} onPress={() => addSimilar(item)}>
                          <Text style={styles.similarAddText}>Add</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                    {item.weight_label ? (
                      <View style={styles.weightPill}>
                        <Text style={styles.weightPillText}>{item.weight_label}</Text>
                      </View>
                    ) : null}
                    <Text style={styles.similarName} numberOfLines={2}>
                      {item.name}
                    </Text>
                    {item.vendor_name ? (
                      <Text style={styles.similarSeller} numberOfLines={1}>
                        by {item.vendor_name}
                      </Text>
                    ) : null}
                    <View style={styles.similarOffRow}>
                      {pct > 0 ? <Text style={styles.similarOff}>{pct}% OFF</Text> : null}
                      {pct > 0 ? <Text style={styles.similarMrp}>₹{item.mrp}</Text> : null}
                    </View>
                    <Text style={styles.similarPrice}>₹{item.price}</Text>
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        ) : null}

        <View style={styles.bottomSpacer} />
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.footerPriceCol}>
          <View style={styles.footerPriceRow}>
            <Text style={styles.footerPrice}>₹{displayPrice}</Text>
            {displayMrp && Number(displayMrp) > Number(displayPrice) ? (
              <Text style={styles.footerMrp}>₹{displayMrp}</Text>
            ) : null}
          </View>
          <Text style={styles.footerTaxes}>MRP ₹{displayMrp || displayPrice} (Incl. of taxes)</Text>
        </View>
        {tryBuy ? (
          <TouchableOpacity style={styles.tryBtn} activeOpacity={0.9} onPress={tryAtHome}>
            <Icon name="home-outline" size={15} color={TRY_COLORS.main} />
            <Text style={styles.tryBtnText}>{tryLabel}</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          style={[styles.addToCartBtn, tryBuy && styles.addToCartBtnCompact]}
          activeOpacity={0.9}
          onPress={addToCart}
          disabled={adding}
        >
          <Text style={styles.addToCartText}>{adding ? 'Adding…' : 'Add to cart'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scrollArea: { flex: 1 },

  heroContainer: {
    width: '100%',
    height: 320,
    backgroundColor: COLORS.imageBg,
    position: 'relative',
  },
  heroImage: { width, height: 320, resizeMode: 'contain' },
  headerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroRating: { position: 'absolute', left: 12, bottom: 14 },
  expiryBadge: {
    position: 'absolute',
    right: 12,
    bottom: 14,
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  expiryText: { color: '#FFFFFF', fontSize: 11, fontWeight: '600' },
  dotsRow: {
    position: 'absolute',
    bottom: 44,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(0,0,0,0.2)' },
  dotActive: { backgroundColor: COLORS.primaryGreen, width: 16 },

  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    elevation: 2,
  },
  ratingBadgeText: { fontSize: 11, fontWeight: '700', color: COLORS.textDark },
  ratingBadgeCount: { fontSize: 11, color: COLORS.textLight, marginLeft: 2 },

  contentPadding: { paddingHorizontal: 16, paddingTop: 16 },
  productTitle: { fontSize: 18, fontWeight: '700', color: COLORS.textDark },
  soldBy: { fontSize: 12, color: COLORS.textLight, marginTop: 4 },
  offText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.offBlue,
    backgroundColor: '#EAF2FF',
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 3,
    marginLeft: 2,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
    marginBottom: 18,
  },
  otherPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: '#F4F4F4',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: -8,
    marginBottom: 18,
  },
  otherPriceText: { fontSize: 13, fontWeight: '700', color: COLORS.textDark },
  otherPriceValue: { fontWeight: '800', color: COLORS.textDark },
  mrpText: {
    fontSize: 14,
    color: COLORS.textLight,
    textDecorationLine: 'line-through',
  },
  priceText: { fontSize: 26, fontWeight: '800', color: COLORS.textDark },

  quantityHeading: { fontSize: 14, color: COLORS.textDark, fontWeight: '600', marginBottom: 10 },
  quantityValue: { fontWeight: '700' },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  chip: {
    minWidth: 92,
    borderWidth: 1,
    borderColor: '#D5D5D5',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  chipSelected: { backgroundColor: '#111111', borderColor: '#111111' },
  chipDisabled: { backgroundColor: '#F3F3F3', borderStyle: 'dashed', borderColor: '#C8C8C8' },
  chipName: { fontSize: 15, fontWeight: '700', color: COLORS.textDark },
  chipNameSelected: { color: '#FFFFFF' },
  chipTextDisabled: { color: '#B0B0B0' },

  description: { fontSize: 12, color: COLORS.textLight, lineHeight: 18, marginBottom: 24 },
  manufacturerSection: { marginBottom: 24 },
  manufacturerTitle: { fontSize: 13, fontWeight: '700', color: COLORS.textDark, marginBottom: 6 },
  manufacturerText: { fontSize: 12, color: COLORS.textLight, lineHeight: 18 },
  detailsSection: { marginBottom: 24 },
  detailRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E6E6E6',
  },
  detailLabel: { width: '42%', fontSize: 12, color: COLORS.textLight, paddingRight: 8 },
  detailValue: { flex: 1, fontSize: 12, fontWeight: '600', color: COLORS.textDark, lineHeight: 17 },

  similarSection: { marginTop: 4 },
  similarHeading: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textDark,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  similarList: { paddingHorizontal: 12, gap: 12 },
  similarCard: { width: 138 },
  similarImageWrap: {
    width: '100%',
    height: 138,
    borderRadius: 12,
    backgroundColor: COLORS.imageBg,
    marginBottom: 14,
  },
  similarImage: { width: '100%', height: '100%', borderRadius: 12 },
  similarRating: { position: 'absolute', left: 6, bottom: 6 },
  similarAdd: {
    position: 'absolute',
    right: 6,
    bottom: -12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.addPink,
    borderRadius: 8,
    paddingHorizontal: 18,
    paddingVertical: 5,
    elevation: 2,
  },
  similarStepper: {
    position: 'absolute',
    right: 6,
    bottom: -12,
    width: 92,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.addPink,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    elevation: 2,
  },
  stepperBtn: { paddingHorizontal: 4 },
  stepperBtnText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF', lineHeight: 18 },
  stepperQty: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  similarAddText: { color: COLORS.addPink, fontWeight: '700', fontSize: 13 },
  weightPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#F1F1F1',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 6,
  },
  weightPillText: { fontSize: 11, color: COLORS.textDark, fontWeight: '600' },
  similarName: { fontSize: 13, fontWeight: '600', color: COLORS.textDark, lineHeight: 17 },
  similarSeller: { fontSize: 11, fontWeight: '600', color: COLORS.textLight, marginTop: 2 },
  similarOffRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  similarOff: { fontSize: 11, fontWeight: '700', color: COLORS.offBlue },
  similarMrp: { fontSize: 11, color: COLORS.textLight, textDecorationLine: 'line-through' },
  similarPrice: { fontSize: 15, fontWeight: '800', color: COLORS.textDark, marginTop: 2 },
  bottomSpacer: { height: 110 },

  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.background,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 5,
  },
  footerPriceCol: { flex: 1 },
  footerPriceRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 2 },
  footerPrice: { fontSize: 18, fontWeight: 'bold', color: COLORS.textDark, marginRight: 8 },
  footerMrp: { fontSize: 12, color: COLORS.textLight, textDecorationLine: 'line-through' },
  footerTaxes: { fontSize: 10, color: COLORS.textLight },
  addToCartBtn: {
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 8,
    paddingHorizontal: 32,
    paddingVertical: 14,
    marginLeft: 16,
  },
  addToCartText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  // Try & Buy (2026-11-21): outlined purple next to the solid green Add to cart, so which list a
  // tap goes to is never ambiguous.
  addToCartBtnCompact: { paddingHorizontal: 16, marginLeft: 8 },
  tryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1.5,
    borderColor: TRY_COLORS.main,
    backgroundColor: TRY_COLORS.soft,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12.5,
    marginLeft: 8,
  },
  tryBtnText: { color: TRY_COLORS.main, fontWeight: '700', fontSize: 14 },
  heroTryBadge: { position: 'absolute', left: 12, top: 108 },

  // Delivery serviceability (2026-10-03)
  deliveryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: -6,
    marginBottom: 16,
    gap: 4,
  },
  deliveryRowOk: { backgroundColor: '#EEF8E8' },
  deliveryLabel: { fontSize: 12.5, fontWeight: '600', color: COLORS.textDark },
  deliveryValue: { fontSize: 12.5, fontWeight: '700', flexShrink: 1 },
});
