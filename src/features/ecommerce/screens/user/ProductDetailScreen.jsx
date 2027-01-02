import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useDispatch, useSelector, useStore } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast, confirm } from '../../toast';
import { shareAddClosed, SHARE_CUTOFF_MESSAGE } from './sharedTryBuyUi';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import * as tryBuyApi from '../../../../api/endpoints/tryBuy';
import * as aiCustomerApi from '../../../../api/endpoints/aiCustomer';
import {
  fetchCart,
  updateCartItemThunk,
} from '../../../../store/slices/ecommerceSlice';
import { addToCartWithStoreCheck } from '../../addToCart';
import { ECOM } from '../../palette';
import { ProductDetailSkeleton } from '../../components/StoreSkeletons';
import { isNotServiceable } from '../../components/NotServiceableBadge';
import StoreClosedNotice from '../../components/StoreClosedNotice';
import { isOutOfStock } from '../../stockStatus';
import { serviceabilityText } from '../../location';

import { resolveImage } from '../../imageUrl';
import { otherPriceLabel } from '../../otherPrice';
import { addTryAtHomeItem, removeTryAtHomeLines, tryLinesOf, TRY_AT_HOME_MAX_QTY } from '../../../../store/slices/tryAtHomeSlice';
import { TRY_COLORS, TRY_LABEL } from '../../components/TryAtHomeCard';
import TryBuySelectSheet, { trySizesOf } from '../../components/TryBuySelectSheet';
import VirtualTryOnPaywallSheet from '../../components/VirtualTryOnPaywallSheet';
import RentSelectSheet, { RENT_LABEL, formatRupees } from '../../components/RentSelectSheet';
import TryBuyVideoConferenceModal from '../../components/TryBuyVideoConferenceModal';
import { vtChipModel, vtUsable } from '../../vtCredits';
const { width } = Dimensions.get('window');

const COLORS = {
  primaryGreen: ECOM.primary,
  textDark: '#641E32',
  textLight: '#7D6F70',
  border: '#EADFD0',
  background: '#FFFFFF',
  imageBg: '#EADFD0',
  offBlue: '#641E32',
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
  // The colour picker swaps which sibling product this screen shows, in place (2026-11-12).
  const [productId, setProductId] = useState(route?.params?.id);
  useEffect(() => setProductId(route?.params?.id), [route?.params?.id]);
  const heroListRef = useRef(null);
  const shownIdRef = useRef(null); // id of the product currently on screen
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
  // Colour being loaded after a swatch tap -- the current product stays on screen until it lands.
  const [switchingTo, setSwitchingTo] = useState(null);

  useEffect(() => {
    if (!productId) return undefined;
    let cancelled = false;
    const locParams = locLat != null && locLng != null ? { lat: locLat, lng: locLng } : undefined;
    ecommerceApi
      .getProduct(productId, locParams)
      .then((res) => {
        if (cancelled) return;
        const p = res.data.product;
        shownIdRef.current = p.id;
        setProduct(p);
        setActiveImage(0);
        heroListRef.current?.scrollToOffset({ offset: 0, animated: false });
        setWishlisted(!!p.is_wishlisted);
        // Starts on the product's own default pack (variant_id null -- same "no variant" the
        // cart/order schema already treats as valid, see cartQtyByProduct above) rather than
        // auto-picking a quantity variant, so the price/MRP shown here on load matches what the
        // product list/grid already showed for this product (product.price/mrp), instead of
        // silently swapping to a different pack's price the customer never selected.
        setSelectedVariant(null);
      })
      .catch((e) => {
        if (cancelled) return;
        showToast(e.message);
        // A colour that failed to load: stay on the one already shown.
        if (shownIdRef.current && shownIdRef.current !== productId) setProductId(shownIdRef.current);
      })
      .finally(() => {
        if (!cancelled) setSwitchingTo(null);
      });
    ecommerceApi
      .listSimilarProducts(productId, locParams)
      .then((res) => !cancelled && setSimilar(res.data.products))
      .catch(() => !cancelled && setSimilar([]));
    return () => {
      cancelled = true;
    };
  }, [productId, locLat, locLng]);

  // Picking an option swaps the hero photos (its own photo, or back to the product's) -- start at the first.
  const selectedVariantId = selectedVariant?.id ?? null;
  useEffect(() => {
    setActiveImage(0);
    heroListRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [selectedVariantId]);

  const selectColour = (opt) => {
    if (!product || opt.product_id === product.id || switchingTo) return;
    setSwitchingTo(opt.product_id);
    setProductId(opt.product_id);
  };

  useFocusEffect(
    useCallback(() => {
      dispatch(fetchCart());
    }, [dispatch]),
  );

  const toggleWishlist = async () => {
    try {
      if (wishlisted) await ecommerceApi.removeWishlist(product.id);
      else await ecommerceApi.addWishlist(product.id);
      setWishlisted(!wishlisted);
    } catch (e) {
      showToast(e.message);
    }
  };

  const addToCart = async () => {
    if (adding) return;
    if (isOutOfStock(product)) return showToast(`${product.name} is out of stock.`);
    setAdding(true);
    try {
      const ok = await addToCartWithStoreCheck(
        dispatch,
        { product_id: product.id, variant_id: selectedVariant?.id, qty: 1, cart_org_id: product.org_id },
        product.vendor_name,
      );
      if (ok) navigation.navigate('EcommerceCheckout');
    } finally {
      setAdding(false);
    }
  };

  // Try & Buy (2026-11-21): shown only when the server says so (product.try_buy.available --
  // product opt-in, the vertical's attribute, this store's own Try & Buy setting and slots).
  const tryBuy = product?.try_buy?.available ? product.try_buy : null;
  const tryLabel = tryBuy?.label || TRY_LABEL;
  const [trySheetOpen, setTrySheetOpen] = useState(false);
  // Rent (2026-12-16, Furniture): shown only when the server says so (product.rent.available --
  // Rent on for the store type in Feature Access, the product's "Available on Rent" tick, and at
  // least one active rental plan). The sheet lists the plans; Rent Now opens the same checkout as
  // Buy (EcommerceCheckout, rent mode). push, not navigate: always a fresh checkout for this item,
  // never an existing cart checkout further down the stack.
  const rent = product?.rent?.available && product.rent.plans?.length ? product.rent : null;
  const rentLabel = rent?.label || RENT_LABEL;
  const [rentSheetOpen, setRentSheetOpen] = useState(false);
  // Furniture rental video call (same modal as Try & Buy's Video Conference, with a date / time picker).
  const [rentCallOpen, setRentCallOpen] = useState(false);
  const me = useSelector((st) => st.auth.user);
  const fromMonthlyRent = rent ? Math.min(...rent.plans.map((p) => Number(p.monthly_rent))) : null;
  const startRent = (plan) => {
    setRentSheetOpen(false);
    navigation.push('EcommerceCheckout', {
      rent: {
        productId: product.id,
        variantId: selectedVariant?.id || null,
        tenureMonths: plan.tenure_months,
      },
    });
  };
  // Virtual Try-On credits for the card (free tries left / total), refreshed whenever this screen
  // regains focus (e.g. back from buying a plan). Silent on failure -- the card just omits the chip.
  const [vtInfo, setVtInfo] = useState(null);
  const [vtPaywall, setVtPaywall] = useState(false); // "you've used your free try-ons" sheet
  const vtProductId = product?.id;
  // Shown purely from the store-type "Virtual Try-On (Customer)" switch (Feature Access ->
  // product.virtual_try_on_available); not tied to Try & Buy or any other feature.
  const vtEnabled = !!product?.virtual_try_on_available && !!product?.images?.length;
  const vtChip = vtChipModel(vtInfo);
  useFocusEffect(
    useCallback(() => {
      if (!vtEnabled || !vtProductId) return undefined;
      let live = true;
      aiCustomerApi
        .getPlans(vtProductId)
        .then((r) => live && setVtInfo(r.data))
        .catch(() => {});
      return () => {
        live = false;
      };
    }, [vtEnabled, vtProductId]),
  );
  const locParams = useMemo(
    () => (locLat != null && locLng != null ? { lat: locLat, lng: locLng } : undefined),
    [locLat, locLng],
  );

  // The Try & Buy button opens the selection sheet (2026-11-13): colours -> their images and
  // Try & Buy sizes, several colour/size combinations at once (TryBuySelectSheet).
  // Share from a placed order (2026-11-18): past its cutoff nothing more can be added to it.
  const tryAtHome = () => (shareAddClosed(tryShare) ? showToast(SHARE_CUTOFF_MESSAGE) : setTrySheetOpen(true));

  // A list card's "Try at Home" (2026-11-17) opens this screen with openTry: the sheet opens
  // once the product has loaded and the server says Try & Buy is available.
  useEffect(() => {
    if (route?.params?.openTry && tryBuy && product?.id === route.params.id) {
      setTrySheetOpen(true);
      navigation.setParams({ openTry: undefined });
    }
  }, [route?.params?.openTry, route?.params?.id, tryBuy, product?.id, navigation]);

  // A list card's "Rent" (2026-12-10) opens this screen with openRent: the rental durations
  // sheet opens once the product has loaded and the server says it can be rented.
  useEffect(() => {
    if (route?.params?.openRent && rent && product?.id === route.params.id) {
      setRentSheetOpen(true);
      navigation.setParams({ openRent: undefined });
    }
  }, [route?.params?.openRent, route?.params?.id, rent, product?.id, navigation]);

  // Adds ONLY to the Try & Buy list (tryAtHomeSlice) -- never to the normal cart. Each selection
  // is one line: that colour's own product id, the size's variant id (null = the colour's
  // DEFAULT row), its colour name, seller and display price.
  // One seller per Try & Buy list (2026-11-22): the sheet tells the customer up front that
  // adding replaces another seller's items, and its button says "Replace & add".
  const tryOtherSeller = useSelector((st) => {
    const other = tryLinesOf(st).find((it) => it.vendorId !== product?.vendor_id);
    return other ? other.vendorName || 'another seller' : null;
  });
  // Shared Try & Buy (2026-11-17): ONLY when this screen was opened from the shared store page
  // (it passes its shareId) does "Add to Try & Buy" add to that shared cart. Opened anywhere
  // else, items go to the customer's own Try & Buy cart (shown beside the normal cart), even
  // if they are in an open share with this seller.
  const [tryShare, setTryShare] = useState(null);
  const paramShareId = route?.params?.shareId;
  useEffect(() => {
    if (!tryBuy || !product?.vendor_id || !paramShareId) {
      setTryShare(null);
      return undefined;
    }
    let cancelled = false;
    tryBuyApi
      .myShares(product.org_id)
      .then((r) => {
        if (cancelled) return;
        const list = r.data.shares || [];
        setTryShare(
          list.find((s) => s.id === paramShareId && s.vendor_id === product.vendor_id) || null,
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [tryBuy, product?.vendor_id, product?.org_id, paramShareId]);

  // Which Try & Buy list an add will go to, shown to the customer (banner on this page + the
  // selection sheet): the share owner's shared list when opened from a share, else their own.
  const tryDest = (() => {
    if (!paramShareId) return { shared: false, text: `Adding to My ${tryLabel}`, cta: `My ${tryLabel}` };
    if (!tryShare) return { shared: true, text: `Loading shared ${tryLabel}…`, cta: `shared ${tryLabel}` };
    const whose = tryShare.is_owner ? 'your' : `${(tryShare.owner_name || 'your friend').split(' ')[0]}'s`;
    return { shared: true, text: `Adding to ${whose} shared ${tryLabel}`, cta: `${whose} shared ${tryLabel}` };
  })();

  const addToShare = async (selections) => {
    setTrySheetOpen(false);
    if (shareAddClosed(tryShare)) return showToast(SHARE_CUTOFF_MESSAGE);
    try {
      for (const { product: p, size, colour, qty } of selections) {
        await tryBuyApi.addShareItem(tryShare.id, {
          product_id: p.id,
          variant_id: size.id ?? null,
          color: colour ?? null,
          qty: qty || 1,
        });
      }
    } catch (e) {
      showToast(e.message);
      return;
    }
    const whose = tryShare.is_owner ? 'your' : `${(tryShare.owner_name || 'your friend').split(' ')[0]}'s`;
    const go = await confirm({
      title: `Added to ${whose} shared ${tryLabel}`,
      message: `It will be delivered with the shared booking from ${tryShare.vendor_name}.`,
      confirmText: 'View shared cart',
      cancelText: 'Keep browsing',
      accentColor: TRY_COLORS.main,
    });
    if (go) navigation.navigate('SharedTryBuyCart', { shareId: tryShare.id });
    else if (paramShareId) navigation.goBack();
  };

  const addTrySelections = async (selections) => {
    if (tryShare) return addToShare(selections);
    // Opened from a share (shareId in the route) but the share isn't resolved yet / couldn't be
    // loaded: never fall through to the personal Try & Buy list -- those items belong to the share.
    if (paramShareId) {
      setTrySheetOpen(false);
      return showToast("Couldn't load the shared Try & Buy. Please go back and try again.");
    }
    const vendorId = selections[0].product.vendor_id;
    const scope = store.getState().ecommerce.activeContest?.id || 0; // inside a store contest: its own list
    const others = tryLinesOf(store.getState()).filter((it) => it.vendorId !== vendorId);
    if (others.length) dispatch(removeTryAtHomeLines(others.map((it) => it.lineId)));
    setTrySheetOpen(false);
    // Same colour + size already in the list -> its quantity goes up (slice, 2026-11-13).
    const counts = { added: 0, increased: 0, max: 0 };
    selections.forEach(({ product: p, size, colour, qty }) => {
      dispatch(
        addTryAtHomeItem({
          qty,
          scope,
          productId: p.id,
          variantId: size.id,
          variantName: size.name || null,
          color: colour,
          vendorId: p.vendor_id,
          vendorName: p.vendor_name,
          orgId: p.org_id,
          name: p.name,
          brand: p.brand,
          image: p.images?.[0]?.image_url || p.image_url || null,
          price: size.price,
          mrp: size.mrp,
          // The cart's "Change size" offers only this colour's Try & Buy sizes.
          sizeOptions: trySizesOf(p).map((s) => ({ id: s.id, name: s.name || p.name })),
          colors: p.try_buy?.colors || [],
        }),
      );
      const r = store.getState().tryAtHome.lastAddResult;
      if (r in counts) counts[r] += 1;
    });
    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    const parts = [
      counts.added ? `${plural(counts.added, 'item', 'items')} added` : null,
      counts.increased ? `quantity increased for ${plural(counts.increased, 'item', 'items')} already in your list` : null,
      counts.max ? `${plural(counts.max, 'item is', 'items are')} already at the maximum of ${TRY_AT_HOME_MAX_QTY}` : null,
    ].filter(Boolean);
    const changed = counts.added + counts.increased > 0;
    const go = await confirm({
      title: changed ? `Added to ${tryLabel}` : `Already in ${tryLabel}`,
      message: `${parts.join('; ').replace(/^./, (c) => c.toUpperCase())}.${
        changed ? ' Your shopping cart is unchanged.' : ''
      }`,
      confirmText: `View ${tryLabel}`,
      cancelText: 'Keep browsing',
      accentColor: TRY_COLORS.main,
    });
    if (go) navigation.navigate('EcommerceTryAtHomeCart');
  };

  // The Try & Buy sheet's "Or add to bag for a regular purchase" (2026-11-17): the picked
  // colour/size/qty goes into the normal cart instead.
  const addTryPickToBag = async ({ product: p, size, qty }) => {
    setTrySheetOpen(false);
    const ok = await addToCartWithStoreCheck(
      dispatch,
      { product_id: p.id, variant_id: size?.id ?? undefined, qty, cart_org_id: p.org_id },
      p.vendor_name,
    );
    if (ok) showToast('Added to bag');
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
            <Icon name="arrow-back" size={24} color="#2B1A1F" />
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
  // A picked option with its own photo (Furniture option rows, 2026-12-19: variants[].image_url)
  // shows that photo; otherwise the product's photos, as before.
  const images = selectedVariant?.image_url
    ? [{ id: `variant-${selectedVariant.id}`, image_url: selectedVariant.image_url }]
    : product.images && product.images.length > 0
      ? product.images
      : [{ id: 'none' }];
  const expiry = formatExpiry(product.expiry_date);
  const notServiceable = isNotServiceable(product);
  // The seller's store is switched Inactive (2026-11-30). Older servers don't send it: open.
  const storeClosed = product.vendor_open === false;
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
  // Free try-ons used up and no credits left -> offer the credit packs before the try-on screen.
  const openVirtualTryOn = () => {
    if (vtInfo?.free?.configured && !(vtUsable(vtInfo) > 0)) return setVtPaywall(true);
    return navigation.navigate('VirtualTryOnPreview', {
      productId: product.id,
      productName: product.name,
      colour: currentColour || null,
      brand: product.brand || null,
      size: selectedVariant?.name || null,
      price: displayPrice,
      images: (product.images || []).map((img) => img.image_url),
    });
  };
  // Other colours of this design (server: product.colour_options from style_group_id). Hidden
  // unless there are 2+; a colour without a name/image still gets a tile.
  const colourOptions = Array.isArray(product.colour_options) ? product.colour_options : [];
  const currentColour = colourOptions.find((o) => o.product_id === product.id)?.colour;
  // Product Details rows. The "Try & Buy: Yes" attribute row is hidden (client, 2026-11-23) -- the
  // Try & Buy button/ribbon already say it. Remove the filter to show it again.
  const detailRows = [
    ...(product.brand ? [{ key: 'brand', label: 'Brand', value: product.brand }] : []),
    ...(product.manufacturer ? [{ key: 'manufacturer', label: 'Manufacturer', value: product.manufacturer }] : []),
    ...(product.attribute_list || []).filter(
      (row) => row.key !== 'try_at_home' && !/try\s*(&|and)?\s*(at\s*home|buy)/i.test(row.label || ''),
    ),
  ];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollArea}>
        <View style={styles.heroContainer}>
          <FlatList
            ref={heroListRef}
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
              <Icon name="arrow-back" size={24} color="#2B1A1F" />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn} onPress={toggleWishlist} testID={wishlisted ? 'product-wishlisted' : 'product-wishlist'}>
              <Icon
                name={wishlisted ? 'heart' : 'heart-outline'}
                size={24}
                color={wishlisted ? '#B3402F' : '#641E32'}
              />
            </TouchableOpacity>
          </SafeAreaView>

          <RatingBadge
            avg={product.rating_avg}
            count={product.rating_count}
            style={[styles.heroRating, tryBuy && styles.heroRatingAboveTry]}
          />
          {expiry ? (
            <View style={styles.expiryBadge}>
              <Text style={styles.expiryText}>Expiry {expiry}</Text>
            </View>
          ) : null}

          {/* Same "TRY & BUY" ribbon as the list card (2026-11-17) */}
          {tryBuy ? (
            <View style={styles.heroTryRibbon}>
              <Text style={styles.heroTryRibbonText}>TRY & BUY</Text>
            </View>
          ) : null}

          {/* Virtual try-on: opens its own screen; gated only by the store type's Virtual Try-On switch. */}
          {vtEnabled ? (
            <TouchableOpacity
              style={styles.heroTryOnBtn}
              activeOpacity={0.85}
              onPress={openVirtualTryOn}
            >
              <Icon name="sparkles" size={14} color="#FFFFFF" />
              <Text style={styles.heroTryOnText}>Try it on you</Text>
            </TouchableOpacity>
          ) : null}

          {images.length > 1 ? (
            <View style={styles.dotsRow}>
              {images.map((img, i) => (
                <View key={img.id} style={[styles.dot, i === activeImage && styles.dotActive]} />
              ))}
            </View>
          ) : null}
        </View>

        {colourOptions.length > 1 ? (
          <View style={styles.colourSection}>
            <Text style={styles.quantityHeading}>
              Colour{currentColour ? ': ' : ''}
              {currentColour ? <Text style={styles.quantityValue}>{currentColour}</Text> : null}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.colourRow}>
              {colourOptions.map((opt, i) => {
                const selected = opt.product_id === product.id;
                const loading = switchingTo === opt.product_id;
                const name = opt.colour || `Option ${i + 1}`;
                return (
                  <TouchableOpacity
                    key={opt.product_id}
                    style={styles.colourItem}
                    activeOpacity={0.8}
                    onPress={() => selectColour(opt)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`Colour ${name}`}
                  >
                    <View style={[styles.colourThumb, selected && styles.colourThumbSelected]}>
                      {opt.image_url ? (
                        <Image source={{ uri: resolveImage(opt.image_url) }} style={styles.colourImage} />
                      ) : (
                        <Icon name="image-outline" size={22} color="#B3A6A1" />
                      )}
                      {loading ? (
                        <View style={styles.colourLoading}>
                          <ActivityIndicator size="small" color={COLORS.primaryGreen} />
                        </View>
                      ) : null}
                    </View>
                    <Text
                      style={[styles.colourName, selected && styles.colourNameSelected]}
                      numberOfLines={1}
                    >
                      {name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        <View style={styles.contentPadding}>
          <Text style={styles.productTitle}>{product.name}</Text>
          {product.brand ? <Text style={styles.soldBy}>Brand: {product.brand}</Text> : null}
          {product.vendor_name ? (
            <Text style={styles.soldBy}>Sold by {product.vendor_name}</Text>
          ) : null}
          {/* The seller switched their store Inactive (2026-11-30). */}
          {storeClosed ? (
            <StoreClosedNotice
              compact
              name={product.vendor_name}
              reopenAt={product.vendor_reopen_at}
              style={styles.storeClosedNotice}
            />
          ) : null}

          <View style={styles.priceRow}>
            <Text style={styles.priceText}>₹{displayPrice}</Text>
            {displayMrp && Number(displayMrp) > Number(displayPrice) ? (
              <Text style={styles.mrpText}>₹{displayMrp}</Text>
            ) : null}
            {off > 0 ? (
              <View style={styles.offPill}>
                <Text style={styles.offPillText}>{off}% off</Text>
              </View>
            ) : null}
          </View>
          {otherPrice ? (
            <View style={styles.otherPriceRow}>
              <Icon name="swap-horizontal" size={14} color={COLORS.textLight} />
              <Text style={styles.otherPriceText}>
                Other apps: <Text style={styles.otherPriceValue}>{otherPrice}</Text>
              </Text>
            </View>
          ) : null}
          {rent ? (
            <View style={styles.rentFromRow}>
              <Icon name="calendar-outline" size={14} color={COLORS.primaryGreen} />
              <Text style={styles.rentFromText}>
                Also on {rentLabel.toLowerCase()} from{' '}
                <Text style={styles.rentFromValue}>{formatRupees(fromMonthlyRent)}/month</Text>
              </Text>
            </View>
          ) : null}

          {isOutOfStock(product) ? (
            <View style={[styles.deliveryRow, { backgroundColor: '#F8E9E6' }]}>
              <Icon name="close-circle" size={16} color="#B3402F" />
              <Text style={[styles.deliveryValue, { color: '#B3402F' }]}>Out of Stock</Text>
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

          {/* "Adding to My Try & Buy" banner hidden (client, 2026-11-25) -- remove the comment to show it again.
          {tryBuy ? (
            <View style={[styles.destBanner, tryDest.shared && styles.destBannerShared]}>
              <Icon
                name={tryDest.shared ? 'people' : 'person'}
                size={14}
                color={TRY_COLORS.main}
              />
              <Text style={[styles.destText, { color: TRY_COLORS.main }]}>
                {tryDest.text}
              </Text>
            </View>
          ) : null} */}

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

          {/* Virtual Try-On card (2026-11-25, design VT01): optional AI preview, gated only by the store type's switch.
              Opens the same VirtualTryOnPreview screen as the hero "Try it on you" button. */}
          {vtEnabled ? (
            <View style={styles.vtCard}>
              <View style={styles.vtTop}>
                <View style={styles.vtIconCircle}>
                  <Icon name="sparkles" size={22} color="#2B1A1F" />
                </View>
                <View style={styles.vtTextCol}>
                  <View style={styles.vtTitleRow}>
                    <Text style={styles.vtTitle}>Virtual Try-On</Text>
                    <View style={styles.vtOptional}>
                      <Text style={styles.vtOptionalText}>Optional</Text>
                    </View>
                  </View>
                  <Text style={styles.vtDesc}>
                    See how this looks on you with AI. Upload a photo and get a preview in seconds.
                  </Text>
                </View>
              </View>
              {vtChip ? (
                <>
                  <View style={[styles.vtChip, vtChip.free ? styles.vtChipFree : styles.vtChipPlain]}>
                    <Icon
                      name={vtChip.free ? 'gift-outline' : 'sparkles-outline'}
                      size={14}
                      color={vtChip.free ? '#4E7D5B' : '#7D6F70'}
                    />
                    <Text style={[styles.vtChipText, { color: vtChip.free ? '#4E7D5B' : '#641E32' }]}>{vtChip.text}</Text>
                  </View>
                  {/* Where grant credits come from (seller / store) and when they end. */}
                  {vtChip.note ? <Text style={styles.vtChipNote}>{vtChip.note}</Text> : null}
                </>
              ) : null}
              <TouchableOpacity style={styles.vtBtn} activeOpacity={0.9} onPress={openVirtualTryOn}>
                <Icon name="sparkles" size={16} color="#FFFFFF" />
                <Text style={styles.vtBtnText}>
                  {vtInfo?.balance.free > 0 ? 'Try it on me · Free' : 'Try it on me'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Try & Buy card hidden (client, 2026-11-23: "no need to show that") -- size and colour
              come from the pickers above; the footer's "Add to Try & Buy" button stays.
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
          ) : null} */}

          {product.description ? (
            <Text style={styles.description}>{product.description}</Text>
          ) : null}

          {/* Category-specific details (product structure by store type, 2026-11-04): composition /
              prescription for medicines, fabric / colours for clothing, voltage for tools, etc.
              Already label/value pairs from the server (attribute_list). */}
          {detailRows.length ? (
            <View style={styles.detailsSection}>
              <Text style={styles.manufacturerTitle}>Product Details</Text>
              {detailRows.map((row) => (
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
        {/* Both choices side by side when Try & Buy is available: purple = Try & Buy list
            (opens the colour/size selection sheet), green = normal cart. */}
        {storeClosed ? (
          // Store Inactive (2026-11-30): no ordering until it reopens -- the server refuses too.
          <View style={[styles.addToCartBtn, styles.addToCartBtnClosed]}>
            <Text style={styles.addToCartText} numberOfLines={1}>Store unavailable</Text>
          </View>
        ) : (
          <>
            {tryBuy ? (
              <TouchableOpacity
                style={styles.tryBtn}
                activeOpacity={0.9}
                onPress={tryAtHome}
                accessibilityRole="button"
                accessibilityLabel={tryLabel}
              >
                <Text style={styles.tryBtnText} numberOfLines={1}>
                  {tryLabel}
                </Text>
              </TouchableOpacity>
            ) : null}
            {/* Rent (2026-12-16): outlined green next to the solid green Buy, rentable items only. */}
            {rent ? (
              <TouchableOpacity
                style={styles.rentBtn}
                activeOpacity={0.9}
                onPress={() => setRentSheetOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={rentLabel}
              >
                <Text style={styles.rentBtnText} numberOfLines={1}>
                  {rentLabel}
                </Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={[
                styles.addToCartBtn,
                (tryBuy || rent) && styles.addToCartBtnCompact,
                isOutOfStock(product) && styles.addToCartBtnOff,
              ]}
              activeOpacity={0.9}
              onPress={addToCart}
              testID="product-add"
              disabled={adding || isOutOfStock(product)}
            >
              <Text style={styles.addToCartText}>
                {isOutOfStock(product) ? 'Out of Stock' : adding ? 'Adding…' : rent ? 'Buy' : 'Add to cart'}
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      <VirtualTryOnPaywallSheet
        visible={vtPaywall}
        info={vtInfo}
        onClose={() => setVtPaywall(false)}
        onSeePacks={(planId) => {
          setVtPaywall(false);
          navigation.navigate('VirtualTryOnPlans', { productId: product.id, productName: product.name, planId });
        }}
      />
      {rentSheetOpen && rent ? (
        <RentSelectSheet
          product={product}
          rent={rent}
          imageUrl={product.images?.[0]?.image_url}
          onClose={() => setRentSheetOpen(false)}
          onContinue={startRent}
          onVideoCall={
            product?.vendor_id
              ? () => {
                  setRentSheetOpen(false);
                  setRentCallOpen(true);
                }
              : undefined
          }
          onMyCalls={() => {
            setRentSheetOpen(false);
            navigation.navigate('EcommerceVideoCalls');
          }}
        />
      ) : null}
      {rent && product?.vendor_id ? (
        <TryBuyVideoConferenceModal
          visible={rentCallOpen}
          onClose={() => setRentCallOpen(false)}
          onViewCalls={() => {
            setRentCallOpen(false);
            navigation.navigate('EcommerceVideoCalls');
          }}
          vendorId={product.vendor_id}
          sellerName={product.vendor_name || product.seller_name || 'the seller'}
          productNames={product.name ? [product.name] : []}
          email={me?.email}
          bottomInset={insets.bottom}
          pickTime
          purpose="rental"
          titlePrefix="Rental video call"
          itemIcon="bed-outline"
          itemsLabel="to see"
        />
      ) : null}
      {trySheetOpen && tryBuy ? (
        <TryBuySelectSheet
          product={product}
          locParams={locParams}
          otherSeller={tryShare ? null : tryOtherSeller}
          destination={tryDest}
          onClose={() => setTrySheetOpen(false)}
          onConfirm={addTrySelections}
          onAddToBag={addTryPickToBag}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scrollArea: { flex: 1 },

  heroContainer: {
    width: '100%',
    height: width, // square, full screen width (2026-12-10, was 320 high: grey bars beside the photo)
    backgroundColor: COLORS.imageBg,
    position: 'relative',
  },
  heroImage: { width, height: width, resizeMode: 'cover' }, // fills the box edge to edge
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
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroRating: { position: 'absolute', left: 12, bottom: 14 },
  heroRatingAboveTry: { bottom: 52 }, // the TRY & BUY ribbon takes the bottom-left corner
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
  // Red "% off" pill, same as the list card (2026-11-17).
  offPill: {
    backgroundColor: '#B3402F',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginLeft: 2,
  },
  offPillText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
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
    backgroundColor: '#EEE4D6',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: -8,
    marginBottom: 18,
  },
  otherPriceText: { fontSize: 13, fontWeight: '700', color: COLORS.textDark },
  otherPriceValue: { fontWeight: '700', color: COLORS.textDark },
  mrpText: {
    fontSize: 14,
    color: COLORS.textLight,
    textDecorationLine: 'line-through',
  },
  priceText: { fontSize: 26, fontWeight: '700', color: COLORS.textDark },

  quantityHeading: { fontSize: 14, color: COLORS.textDark, fontWeight: '600', marginBottom: 10 },
  quantityValue: { fontWeight: '700' },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  chip: {
    minWidth: 92,
    borderWidth: 1,
    borderColor: '#B3A6A1',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  chipSelected: { backgroundColor: '#641E32', borderColor: '#641E32' },
  chipDisabled: { backgroundColor: '#EEE4D6', borderStyle: 'dashed', borderColor: '#B3A6A1' },
  chipName: { fontSize: 15, fontWeight: '700', color: COLORS.textDark },
  chipNameSelected: { color: '#FFFFFF' },
  chipTextDisabled: { color: '#B3A6A1' },

  // Colour picker (2026-11-12) -- same black selected border as the quantity chips.
  colourSection: { paddingHorizontal: 16, paddingTop: 14 },
  colourRow: { gap: 10 },
  colourItem: { width: 64, alignItems: 'center' },
  colourThumb: {
    width: 60,
    height: 60,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#B3A6A1',
    backgroundColor: COLORS.imageBg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  colourThumbSelected: { borderWidth: 2, borderColor: '#641E32' },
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
  colourName: { fontSize: 11, color: COLORS.textLight, marginTop: 4, fontWeight: '600' },
  colourNameSelected: { color: COLORS.textDark, fontWeight: '700' },

  description: { fontSize: 12, color: COLORS.textLight, lineHeight: 18, marginBottom: 24 },
  manufacturerSection: { marginBottom: 24 },
  manufacturerTitle: { fontSize: 13, fontWeight: '700', color: COLORS.textDark, marginBottom: 6 },
  manufacturerText: { fontSize: 12, color: COLORS.textLight, lineHeight: 18 },
  detailsSection: { marginBottom: 24 },
  detailRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#EADFD0',
  },
  detailLabel: { width: '42%', fontSize: 12, color: COLORS.textLight, paddingRight: 8 },
  detailValue: { flex: 1, fontSize: 12, fontWeight: '600', color: COLORS.textDark, lineHeight: 17 },

  similarSection: { marginTop: 4 },
  similarHeading: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textDark,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  similarList: { paddingHorizontal: 12, gap: 12 },
  similarCard: { width: 138 },
  similarImageWrap: {
    width: '100%',
    height: 138,
    borderRadius: 14,
    backgroundColor: COLORS.imageBg,
    marginBottom: 14,
  },
  similarImage: { width: '100%', height: '100%', borderRadius: 14 },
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
    backgroundColor: '#EEE4D6',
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
  similarPrice: { fontSize: 15, fontWeight: '700', color: COLORS.textDark, marginTop: 2 },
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
    shadowColor: '#2B1A1F',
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
  addToCartBtnOff: { backgroundColor: '#B3A6A1' },
  addToCartText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  // Try & Buy next to Add to cart (2026-11-12): outlined purple vs solid green, so which list a
  // tap goes to is clear at a glance.
  addToCartBtnCompact: { paddingHorizontal: 16, marginLeft: 8 },
  addToCartBtnClosed: { backgroundColor: '#B3A6A1' },
  storeClosedNotice: { marginTop: 8 },
  destBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: TRY_COLORS.soft,
  },
  destBannerShared: { backgroundColor: '#F1E3E7' },
  destText: { fontSize: 12, fontWeight: '700' },
  tryBtn: {
    borderWidth: 1.5,
    borderColor: TRY_COLORS.main,
    backgroundColor: TRY_COLORS.soft,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12.5,
    marginLeft: 12,
  },
  tryBtnText: { color: TRY_COLORS.main, fontWeight: '700', fontSize: 14 },
  rentBtn: {
    borderWidth: 1.5,
    borderColor: COLORS.primaryGreen,
    backgroundColor: ECOM.primarySoft,
    borderRadius: 8,
    paddingHorizontal: 20,
    paddingVertical: 12.5,
    marginLeft: 12,
  },
  rentBtnText: { color: ECOM.accentDark, fontWeight: '700', fontSize: 14 },
  // Sits under the price row (its 18px bottom margin) and above the delivery row, whose -6 top
  // margin would otherwise overlap this line.
  rentFromRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -8, marginBottom: 16 },
  rentFromText: { fontSize: 13, color: COLORS.textLight },
  rentFromValue: { fontWeight: '700', color: COLORS.primaryGreen },
  heroTryRibbon: {
    position: 'absolute',
    left: 0,
    bottom: 14,
    backgroundColor: '#641E32',
    borderTopRightRadius: 10,
    borderBottomRightRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  heroTryRibbonText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF', letterSpacing: 0.4 },
  heroTryOnBtn: {
    position: 'absolute',
    right: 12,
    bottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#641E32',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 7,
    elevation: 3,
  },
  heroTryOnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },

  // Virtual Try-On card (design VT01)
  vtCard: {
    marginTop: 16,
    marginBottom: 16,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F1E3E7',
    backgroundColor: '#F1E3E7',
  },
  vtTop: { flexDirection: 'row', gap: 12 },
  vtIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#F1E3E7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vtTextCol: { flex: 1 },
  vtTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  vtTitle: { fontSize: 16, fontWeight: '700', color: '#2B1A1F' },
  vtOptional: { backgroundColor: '#EADFD0', borderRadius: 12, paddingHorizontal: 9, paddingVertical: 3 },
  vtOptionalText: { fontSize: 11, fontWeight: '600', color: '#7D6F70' },
  vtDesc: { fontSize: 13, color: '#7D6F70', marginTop: 4, lineHeight: 18 },
  vtChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  vtChipFree: { backgroundColor: '#EAF1EA' },
  vtChipPlain: { backgroundColor: '#EADFD0' },
  vtChipText: { fontSize: 12.5, fontWeight: '700' },
  vtChipNote: { fontSize: 11.5, color: '#7D6F70', marginTop: 6, marginBottom: 2, lineHeight: 16 },
  vtBtn: {
    marginTop: 14,
    backgroundColor: '#641E32',
    borderRadius: 14,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  vtBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },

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
  deliveryRowOk: { backgroundColor: '#EAF1EA' },
  deliveryLabel: { fontSize: 12.5, fontWeight: '600', color: COLORS.textDark },
  deliveryValue: { fontSize: 12.5, fontWeight: '700', flexShrink: 1 },
});
