import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  Image,
  StatusBar,
  ActivityIndicator,
  Modal,
  ScrollView,
  Pressable,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useDispatch, useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import PremiumEmpty from '../../../../components/ui/PremiumEmpty';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { isNotServiceable } from '../../components/NotServiceableBadge';
import { isOutOfStock, atStockLimit } from '../../stockStatus';
import { showToast } from '../../toast';
import { resolveImage } from '../../imageUrl';
import { otherPriceLabel } from '../../otherPrice';
import { ECOM } from '../../palette';
import { addToCartWithStoreCheck } from '../../addToCart';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import Skeleton from '../../../../components/ui/Skeleton';
import VariantPickerSheet from '../../components/VariantPickerSheet';
import {
  fetchCart,
  updateCartItemThunk,
} from '../../../../store/slices/ecommerceSlice';

const ALL_TILE = { id: null, name: 'All' };
// Sort + filters (2026-11-12) -- all applied server-side (searchProducts' sort / brand /
// min_price / max_price / min_discount / min_rating), so the whole list is sorted and filtered,
// not just the page on screen.
const SORTS = [
  { key: null, label: 'Relevance' },
  { key: 'price_asc', label: 'Price: Low to High' },
  { key: 'price_desc', label: 'Price: High to Low' },
  { key: 'discount', label: 'Discount: High to Low' },
  { key: 'rating', label: 'Top rated' },
  { key: 'newest', label: 'Newest first' },
];
const DISCOUNTS = [10, 25, 50];
const NO_FILTERS = { brand: null, minPrice: null, maxPrice: null, minDiscount: null, minRating: null };

// What the current listing can be filtered by, from its own (unfiltered) products: distinct
// brands A-Z, and whether any product has a discount / a 4+ rating. Nothing hardcoded.
function facetsOf(list) {
  const seen = new Map();
  let hasDiscount = false;
  let hasRating = false;
  (list || []).forEach((p) => {
    const b = String(p.brand || '').trim();
    if (b && !seen.has(b.toLowerCase())) seen.set(b.toLowerCase(), b);
    if (discountPercent(p.price, p.mrp) >= DISCOUNTS[0]) hasDiscount = true;
    if (Number(p.rating_avg) >= 4) hasRating = true;
  });
  return { brands: [...seen.values()].sort((a, b) => a.localeCompare(b)), hasDiscount, hasRating };
}
const money = (s) => {
  const n = Number(String(s).trim());
  return String(s).trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null;
};
// Same grey as the other store skeletons; the theme default is too faint on this white surface.
const SKEL_TONE = { backgroundColor: "#EADFD0" };

// Same formula as ProductDetailScreen's discountPercent -- computed from price/mrp here rather
// than trusted off any backend-supplied label, so it comes out right regardless of which surface
// (manual add, bulk Excel import, vendor app) the product's price/mrp were set from.
function discountPercent(price, mrp) {
  const p = Number(price);
  const m = Number(mrp);
  if (!m || m <= p) return 0;
  return Math.round(((m - p) / m) * 100);
}

// Delivery ETA line on the card -- commented out for now (2026-11-17); no store/product
// delivery-time data exists yet. Restore with the JSX block in renderProductItem.
// const DELIVERY_ETA_TEXT = 'Delivery in 60 min';

export default function CategoryProductsScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const { cart } = useSelector((s) => s.ecommerce);
  // Buyer location (features/ecommerce/location.js) -> per-product delivery serviceability.
  const userLocation = useSelector((s) => s.ecommerce.userLocation);
  const locLat = userLocation?.lat ?? null;
  const locLng = userLocation?.lng ?? null;
  const cartQtyByProduct = {};
  // Units of a product in the cart across ALL its packs (default + quantity variants).
  const cartTotalByProduct = {};
  cart.items.forEach((it) => {
    if (!it.variant_id) cartQtyByProduct[it.product_id] = { itemId: it.id, qty: it.qty };
    cartTotalByProduct[it.product_id] = (cartTotalByProduct[it.product_id] || 0) + it.qty;
  });
  const categoryId = route?.params?.categoryId;
  const initialSubcategoryId = route?.params?.subcategoryId ?? null;
  const title = route?.params?.label || 'Products';
  const { orgId } = route?.params || {};

  const [subcategories, setSubcategories] = useState([]);
  const [activeSubcategoryId, setActiveSubcategoryId] = useState(initialSubcategoryId);
  const [products, setProducts] = useState(null);
  // Global search: a typed query looks across every category and seller, ignoring the
  // category / sub-category this screen was opened on. Clearing it returns to that view.
  const [query, setQuery] = useState(route?.params?.query || '');
  const [debouncedQuery, setDebouncedQuery] = useState(query.trim());
  const [searchFocused, setSearchFocused] = useState(false);
  const searching = searchFocused || query.length > 0;
  // Sort + filters (2026-11-12). Filter choices come from the products this listing actually
  // returns (captured while no filter is applied), never a fixed list.
  const [sort, setSort] = useState(null);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [facets, setFacets] = useState({ brands: [], hasDiscount: false, hasRating: false });
  const [sheet, setSheet] = useState(null); // 'sort' | 'brand' | 'price' | 'discount' | null
  const [priceDraft, setPriceDraft] = useState({ min: '', max: '' });
  const [refreshing, setRefreshing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const { brand, minPrice, maxPrice, minDiscount, minRating } = filters;
  const anyFilter = Object.values(filters).some((v) => v != null);
  const setFilter = (patch) => setFilters((f) => ({ ...f, ...patch }));

  // A different category / sub-category / search has its own brands and prices.
  useEffect(() => {
    setFilters(NO_FILTERS);
  }, [categoryId, activeSubcategoryId, debouncedQuery]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    // Opened from global search there is no category, so the sidebar lists every sub-category.
    ecommerceApi
      .listSubcategories(categoryId, orgId)
      .then((res) => setSubcategories([ALL_TILE, ...res.data.subcategories]))
      .catch((e) => showToast(e.message));
  }, [categoryId, orgId]);

  // No store is ever chosen: products from every seller in this org's category are listed together.
  const loadProducts = useCallback(() => {
    setProducts(null);
    const params = { limit: 50, org_id: orgId };
    if (locLat != null && locLng != null) {
      params.lat = locLat;
      params.lng = locLng;
    }
    if (debouncedQuery) {
      params.q = debouncedQuery;
    } else {
      if (categoryId) params.category_id = categoryId;
      if (activeSubcategoryId) params.subcategory_id = activeSubcategoryId;
    }
    if (sort) params.sort = sort;
    if (brand) params.brand = brand;
    if (minPrice != null) params.min_price = minPrice;
    if (maxPrice != null) params.max_price = maxPrice;
    if (minDiscount != null) params.min_discount = minDiscount;
    if (minRating != null) params.min_rating = minRating;
    const unfiltered = brand == null && minPrice == null && maxPrice == null && minDiscount == null && minRating == null;
    let stale = false;
    ecommerceApi
      .searchProducts(params)
      .then((res) => {
        if (stale) return;
        const list = res.data.products || [];
        setProducts(list);
        if (unfiltered) setFacets(facetsOf(list));
      })
      .catch((e) => {
        if (stale) return;
        showToast(e.message);
        setProducts([]);
      })
      .finally(() => !stale && setRefreshing(false));
    return () => {
      stale = true;
    };
  }, [categoryId, activeSubcategoryId, debouncedQuery, orgId, locLat, locLng, sort, brand, minPrice, maxPrice, minDiscount, minRating]);

  // reloadKey: pull-to-refresh re-runs the same query.
  useEffect(() => loadProducts(), [loadProducts, reloadKey]);

  useFocusEffect(
    useCallback(() => {
      dispatch(fetchCart(orgId));
    }, [dispatch, orgId]),
  );

  const addToCart = (product) =>
    addToCartWithStoreCheck(dispatch, { product_id: product.id, qty: 1 }, product.vendor_name);

  // Instamart-style pack picker (2026-10-29). List rows carry no variants, so ADD fetches the
  // full product once (cached per id for this screen). One pack -> straight into the cart as
  // before; several -> VariantPickerSheet, where each pack has its own ADD / − qty +.
  const detailCache = useRef({});
  const [pickerProduct, setPickerProduct] = useState(null);
  const [loadingId, setLoadingId] = useState(null);

  const openPacks = async (item, { addIfSingle }) => {
    if (loadingId) return;
    let detail = detailCache.current[item.id];
    if (!detail) {
      setLoadingId(item.id);
      try {
        const loc = locLat != null && locLng != null ? { lat: locLat, lng: locLng } : undefined;
        const res = await ecommerceApi.getProduct(item.id, loc);
        detail = res.data.product;
        detailCache.current[item.id] = detail;
      } catch (e) {
        showToast(e.message);
        return;
      } finally {
        setLoadingId(null);
      }
    }
    if (detail.variants && detail.variants.length) setPickerProduct(detail);
    else if (addIfSingle) addToCart(item);
  };

  // Optimistic toggle (same pattern as ProductDetailScreen's toggleWishlist), reverted on a
  // failed API call. `is_wishlisted` comes off searchProducts now (ecommerceModel.searchProducts),
  // same field the detail screen already reads.
  const toggleWishlist = async (product) => {
    const next = !product.is_wishlisted;
    setProducts((prev) => prev.map((p) => (p.id === product.id ? { ...p, is_wishlisted: next } : p)));
    try {
      if (next) await ecommerceApi.addWishlist(product.id);
      else await ecommerceApi.removeWishlist(product.id);
    } catch (e) {
      setProducts((prev) => prev.map((p) => (p.id === product.id ? { ...p, is_wishlisted: !next } : p)));
      showToast(e.message);
    }
  };

  const cartCount = cart.items.reduce((sum, it) => sum + it.qty, 0);

  const renderSidebarItem = ({ item }) => {
    const isActive = !debouncedQuery && item.id === activeSubcategoryId;
    return (
      <TouchableOpacity
        style={[styles.sidebarItem, isActive && styles.sidebarItemActive]}
        onPress={() => {
          setQuery('');
          setActiveSubcategoryId(item.id);
        }}
        activeOpacity={0.7}
      >
        <View style={styles.sidebarChip}>
          {item.image_url ? (
            <Image
              source={{ uri: resolveImage(item.image_url) }}
              style={styles.sidebarChipImage}
              resizeMode={/\.png(\?|$)/i.test(item.image_url || '') ? 'contain' : 'cover'}
            />
          ) : (
            <Icon name="pricetag-outline" size={22} color="#2B1A1F" />
          )}
        </View>
        <Text style={[styles.sidebarText, isActive && styles.sidebarTextActive]}>
          {item.name}
        </Text>
      </TouchableOpacity>
    );
  };

  // Product card (client mock, 2026-11-17): image with wishlist + "TRY & BUY" ribbon, name,
  // rating, price / MRP / % off pill, delivery line, then the buttons -- "Add to cart" across
  // the card, or for a Try & Buy product a cart icon button + "Try at Home". Once in the cart the
  // cart button becomes − qty +.
  const renderProductItem = ({ item }) => {
    const inCart = cartQtyByProduct[item.id];
    // Some of this product's variant packs are in the cart: the card shows the combined count
    // and its − / + reopen the pack sheet (a bare +1 couldn't know which pack was meant).
    const multiPackQty =
      (cartTotalByProduct[item.id] || 0) > (inCart?.qty || 0) ? cartTotalByProduct[item.id] : 0;
    const tryBuy = !!item.try_buy?.available;
    // Not Deliverable (from the buyer's browsing location) never stops adding to the cart: the final
    // delivery address is checked in the cart / at checkout. Out of Stock does stop it.
    const blocked = isNotServiceable(item);
    const oos = isOutOfStock(item);
    const plusOff = oos || (!multiPackQty && !!inCart && atStockLimit(item, inCart.qty));
    const off = discountPercent(item.price, item.mrp);
    // Rent (2026-12-10): a rentable product (server's list tag item.rent.available) shows
    // "Rent" next to Add to cart; it opens the product page with the rental durations sheet.
    const rentable = !!item.rent?.available;
    const compact = tryBuy || rentable; // the cart control shares the row with "Try at Home" / "Rent"

    const cartControl =
      loadingId === item.id ? (
        <View style={[styles.cartBtn, compact && styles.cartBtnIcon]}>
          <ActivityIndicator size="small" color="#FFFFFF" />
        </View>
      ) : multiPackQty || inCart ? (
        <View style={[styles.cartStepper, compact && styles.cartStepperCompact]}>
          <TouchableOpacity
            style={styles.cartStepBtn}
            hitSlop={6}
            onPress={() =>
              multiPackQty
                ? openPacks(item, { addIfSingle: false })
                : dispatch(updateCartItemThunk({ itemId: inCart.itemId, qty: inCart.qty - 1 }))
            }
          >
            <Icon name="remove" size={16} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.cartStepQty}>{multiPackQty || inCart.qty}</Text>
          <TouchableOpacity
            style={styles.cartStepBtn}
            hitSlop={6}
            disabled={plusOff}
            onPress={() =>
              multiPackQty
                ? openPacks(item, { addIfSingle: false })
                : dispatch(updateCartItemThunk({ itemId: inCart.itemId, qty: inCart.qty + 1 }))
            }
          >
            <Icon name="add" size={16} color="#FFFFFF" style={plusOff && styles.dimmed} />
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity
          style={[styles.cartBtn, compact && styles.cartBtnIcon, oos && styles.btnBlocked]}
          activeOpacity={0.9}
          disabled={oos}
          onPress={() => openPacks(item, { addIfSingle: true })}
          accessibilityLabel="Add to cart"
        >
          <MaterialCommunityIcons name="cart-plus" size={20} color="#FFFFFF" />
          {compact ? null : <Text style={styles.cartBtnText}>{oos ? 'Out of Stock' : 'Add to cart'}</Text>}
        </TouchableOpacity>
      );

    return (
    <TouchableOpacity
      style={styles.productCard}
      activeOpacity={0.9}
      onPress={() => navigation.navigate('EcommerceProductDetail', { id: item.id })}
      testID="product-card"
    >
      <View style={styles.productImageContainer}>
        <Image source={{ uri: resolveImage(item.image_url) }} style={styles.productImage} />

        {tryBuy ? (
          <View style={styles.tryRibbon}>
            <Text style={styles.tryRibbonText}>TRY & BUY</Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={styles.heartButton}
          activeOpacity={0.8}
          onPress={() => toggleWishlist(item)}
        >
          <Icon
            name={item.is_wishlisted ? 'heart' : 'heart-outline'}
            size={18}
            color={item.is_wishlisted ? '#641E32' : '#641E32'}
          />
        </TouchableOpacity>
      </View>

      <View style={styles.detailsContainer}>
        <Text style={styles.productTitle} numberOfLines={2}>
          {item.name}
        </Text>

        {item.rating_avg > 0 ? (
          <View style={styles.ratingRow}>
            <View style={styles.stars}>
              {[1, 2, 3, 4, 5].map((star) => (
                <MaterialIcons
                  key={star}
                  name="star"
                  size={12}
                  color={star <= Math.round(item.rating_avg) ? '#BD96A1' : '#EADFD0'}
                />
              ))}
            </View>
            <Text style={styles.ratingCount}>({Number(item.rating_count || 0).toLocaleString()})</Text>
          </View>
        ) : null}

        <View style={styles.priceRow}>
          <Text style={styles.priceText}>₹{item.price}</Text>
          {off > 0 ? <Text style={styles.mrpText}>₹{item.mrp}</Text> : null}
          {off > 0 ? (
            <View style={styles.offPill}>
              <Text style={styles.offPillText}>{off}% off</Text>
            </View>
          ) : null}
        </View>
        {otherPriceLabel(item) ? (
          <Text style={styles.otherPriceText} numberOfLines={1}>Other apps: {otherPriceLabel(item)}</Text>
        ) : null}

        {oos ? (
          <Text style={styles.notDeliverable} numberOfLines={1}>Out of Stock</Text>
        ) : blocked ? (
          <Text style={styles.notDeliverable} numberOfLines={2}>
            May not deliver to your current location. Confirm your delivery address in the cart.
          </Text>
        ) : null}
        {/* Delivery ETA line -- hidden for now (2026-11-17), to be used later with real data.
        {!blocked ? (
          <View style={styles.deliveryRow}>
            <Icon name="flash" size={15} color="#BD96A1" />
            <Text style={styles.deliveryText} numberOfLines={1}>{DELIVERY_ETA_TEXT}</Text>
          </View>
        ) : null}
        */}

        <View style={styles.btnRow}>
          {cartControl}
          {tryBuy ? (
            <TouchableOpacity
              style={[styles.tryBtn, blocked && styles.btnBlocked]}
              activeOpacity={0.9}
              disabled={blocked}
              onPress={() => navigation.navigate('EcommerceProductDetail', { id: item.id, openTry: true })}
            >
              <Icon name="home" size={14} color="#FFFFFF" />
              <Text style={styles.tryBtnText} numberOfLines={1}>Try at Home</Text>
            </TouchableOpacity>
          ) : null}
          {rentable ? (
            <TouchableOpacity
              style={[styles.rentBtn, oos && styles.btnBlocked]}
              activeOpacity={0.9}
              disabled={oos}
              onPress={() => navigation.navigate('EcommerceProductDetail', { id: item.id, openRent: true })}
              accessibilityLabel={item.rent.label || 'Rent'}
            >
              <MaterialCommunityIcons name="calendar-month-outline" size={16} color={ECOM.accentDark} />
              <Text style={styles.rentBtnText} numberOfLines={1}>{item.rent.label || 'Rent'}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
    );
  };

  return (
    <View style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Icon name="arrow-back" size={24} color="#2B1A1F" />
        </TouchableOpacity>
        {searching ? null : <Text style={styles.headerTitle}>{title}</Text>}

        <View style={[styles.searchContainer, searching && styles.searchContainerOpen]}>
          <Icon name="search-outline" size={18} color="#7D6F70" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search"
            placeholderTextColor="#7D6F70"
            value={query}
            onChangeText={setQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            returnKeyType="search"
          />
          {query ? (
            <TouchableOpacity onPress={() => setQuery('')} hitSlop={8}>
              <Icon name="close-circle" size={16} color="#7D6F70" />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <View style={styles.headerDivider} />

      <View style={styles.mainContainer}>
        <View style={styles.sidebar}>
          <FlatList
            data={subcategories}
            keyExtractor={(item) => String(item.id)}
            renderItem={renderSidebarItem}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sidebarList}
          />
        </View>

        <View style={styles.sidebarDivider} />

        <View style={styles.contentArea}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.filterBar}
            contentContainerStyle={styles.filterBarContent}
          >
            {[
              {
                key: 'sort',
                on: !!sort,
                label: sort ? SORTS.find((s) => s.key === sort)?.label : 'Sort',
                icon: 'swap-vertical',
                show: true,
              },
              { key: 'brand', on: !!brand, label: brand ? `Brand: ${brand}` : 'Brand', show: facets.brands.length > 0 || !!brand },
              {
                key: 'price',
                on: minPrice != null || maxPrice != null,
                label:
                  minPrice != null || maxPrice != null
                    ? `₹${minPrice ?? 0} – ${maxPrice != null ? `₹${maxPrice}` : 'Any'}`
                    : 'Price',
                show: true,
              },
              {
                key: 'discount',
                on: minDiscount != null,
                label: minDiscount != null ? `${minDiscount}% off or more` : 'Discount',
                show: facets.hasDiscount || minDiscount != null,
              },
            ]
              .filter((c) => c.show)
              .map((c) => (
                <TouchableOpacity
                  key={c.key}
                  style={[styles.filterChip, c.on && styles.filterChipOn]}
                  activeOpacity={0.8}
                  onPress={() => {
                    if (c.key === 'price') {
                      setPriceDraft({
                        min: minPrice != null ? String(minPrice) : '',
                        max: maxPrice != null ? String(maxPrice) : '',
                      });
                    }
                    setSheet(c.key);
                  }}
                  accessibilityState={{ selected: c.on }}
                >
                  {c.icon ? <Icon name={c.icon} size={13} color={c.on ? '#FFFFFF' : '#641E32'} /> : null}
                  <Text style={[styles.filterChipText, c.on && styles.filterChipTextOn]} numberOfLines={1}>
                    {c.label}
                  </Text>
                  <Icon name="chevron-down" size={13} color={c.on ? '#FFFFFF' : '#641E32'} />
                </TouchableOpacity>
              ))}
            {facets.hasRating || minRating != null ? (
              <TouchableOpacity
                style={[styles.filterChip, minRating != null && styles.filterChipOn]}
                activeOpacity={0.8}
                onPress={() => setFilter({ minRating: minRating != null ? null : 4 })}
                accessibilityState={{ selected: minRating != null }}
              >
                <Icon name="star" size={12} color={minRating != null ? '#FFFFFF' : '#BD96A1'} />
                <Text style={[styles.filterChipText, minRating != null && styles.filterChipTextOn]}>4 & above</Text>
              </TouchableOpacity>
            ) : null}
            {sort || anyFilter ? (
              <TouchableOpacity
                style={styles.filterClear}
                onPress={() => {
                  setSort(null);
                  setFilters(NO_FILTERS);
                }}
              >
                <Text style={styles.filterClearText}>Clear all</Text>
              </TouchableOpacity>
            ) : null}
          </ScrollView>

          {products === null ? (
            <View style={styles.productGrid}>
              <View style={styles.skeletonWrap}>
                {Array.from({ length: 6 }, (_, i) => (
                  <View key={i} style={styles.skeletonCard}>
                    <Skeleton width="100%" height={130} radius={12} style={SKEL_TONE} />
                    <View style={styles.skeletonLines}>
                      <Skeleton width={56} height={16} radius={4} style={SKEL_TONE} />
                      <Skeleton width="90%" height={12} style={SKEL_TONE} />
                      <Skeleton width="60%" height={12} style={SKEL_TONE} />
                      <Skeleton width={50} height={14} style={SKEL_TONE} />
                    </View>
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <FlatList
              data={products}
              keyExtractor={(item) => String(item.id)}
              numColumns={2}
              renderItem={renderProductItem}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.productGrid}
              columnWrapperStyle={styles.columnWrapper}
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                setReloadKey((k) => k + 1);
              }}
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <PremiumEmpty
                    icon={anyFilter || debouncedQuery ? 'search-outline' : 'bag-handle-outline'}
                    title={anyFilter ? 'No matches' : debouncedQuery ? 'No results' : 'Nothing here yet'}
                    text={anyFilter
                      ? 'No products match these filters.'
                      : debouncedQuery
                        ? `No products found for "${debouncedQuery}".`
                        : 'No products in this category yet.'}
                  />
                  {anyFilter ? (
                    <TouchableOpacity onPress={() => setFilters(NO_FILTERS)} style={styles.filterClear}>
                      <Text style={styles.filterClearText}>Clear filters</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              }
            />
          )}
        </View>
      </View>

      {cartCount > 0 ? (
        <TouchableOpacity
          style={[styles.cartBar, { bottom: insets.bottom + 16 }]}
          activeOpacity={0.9}
          onPress={() => navigation.navigate("EcommerceCheckout")}
        >
          <Icon name="bag-handle" size={16} color="#FFFFFF" />
          <Text style={styles.cartBarText}>
            {cartCount} {cartCount === 1 ? "Item" : "Items"}
          </Text>
          <Text style={styles.cartBarViewCart}>View Cart</Text>
          <Icon name="chevron-forward" size={15} color="#FFFFFF" />
        </TouchableOpacity>
      ) : null}

      <VariantPickerSheet product={pickerProduct} onClose={() => setPickerProduct(null)} />

      {/* Sort / filter sheet -- one bottom sheet, content per chip. */}
      <Modal visible={!!sheet} transparent animationType="slide" onRequestClose={() => setSheet(null)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setSheet(null)} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>
              {{ sort: 'Sort by', brand: 'Filter by brand', price: 'Price range', discount: 'Discount' }[sheet] || ''}
            </Text>
            <TouchableOpacity onPress={() => setSheet(null)} hitSlop={8}>
              <Icon name="close" size={22} color="#2B1A1F" />
            </TouchableOpacity>
          </View>

          {sheet === 'price' ? (
            <View style={styles.sheetList}>
              <View style={styles.priceInputsRow}>
                <View style={styles.priceInputWrap}>
                  <Text style={styles.priceInputLabel}>Min ₹</Text>
                  <TextInput
                    style={styles.priceInput}
                    value={priceDraft.min}
                    onChangeText={(t) => setPriceDraft((d) => ({ ...d, min: t.replace(/[^0-9.]/g, '') }))}
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor="#7D6F70"
                  />
                </View>
                <Text style={styles.priceDash}>–</Text>
                <View style={styles.priceInputWrap}>
                  <Text style={styles.priceInputLabel}>Max ₹</Text>
                  <TextInput
                    style={styles.priceInput}
                    value={priceDraft.max}
                    onChangeText={(t) => setPriceDraft((d) => ({ ...d, max: t.replace(/[^0-9.]/g, '') }))}
                    keyboardType="decimal-pad"
                    placeholder="Any"
                    placeholderTextColor="#7D6F70"
                  />
                </View>
              </View>
              <View style={styles.sheetActions}>
                <TouchableOpacity
                  style={styles.sheetSecondaryBtn}
                  onPress={() => {
                    setFilter({ minPrice: null, maxPrice: null });
                    setSheet(null);
                  }}
                >
                  <Text style={styles.sheetSecondaryText}>Reset</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.sheetPrimaryBtn}
                  onPress={() => {
                    let lo = money(priceDraft.min);
                    let hi = money(priceDraft.max);
                    if (lo != null && hi != null && lo > hi) [lo, hi] = [hi, lo];
                    setFilter({ minPrice: lo, maxPrice: hi });
                    setSheet(null);
                  }}
                >
                  <Text style={styles.sheetPrimaryText}>Apply</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <ScrollView style={styles.sheetList}>
              {(sheet === 'sort'
                ? SORTS.map((s) => ({ key: s.key, label: s.label, on: sort === s.key, pick: () => setSort(s.key) }))
                : sheet === 'brand'
                  ? [null, ...facets.brands].map((b) => ({
                      key: b,
                      label: b ?? 'All brands',
                      on: (brand ?? null) === b,
                      pick: () => setFilter({ brand: b }),
                    }))
                  : sheet === 'discount'
                    ? [null, ...DISCOUNTS].map((d) => ({
                        key: d,
                        label: d == null ? 'Any discount' : `${d}% off or more`,
                        on: (minDiscount ?? null) === d,
                        pick: () => setFilter({ minDiscount: d }),
                      }))
                    : []
              ).map((row) => (
                <TouchableOpacity
                  key={String(row.key)}
                  style={styles.sheetRow}
                  onPress={() => {
                    row.pick();
                    setSheet(null);
                  }}
                >
                  <Text style={[styles.sheetRowText, row.on && styles.sheetRowTextOn]}>{row.label}</Text>
                  <Icon
                    name={row.on ? 'radio-button-on' : 'radio-button-off'}
                    size={20}
                    color={row.on ? ECOM.primary : '#B3A6A1'}
                  />
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F4ECDF',
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#2B1A1F',
    marginLeft: 8,
    flex: 1,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EEE4D6',
    borderRadius: 20,
    paddingHorizontal: 12,
    height: 36,
    width: 110,
    borderWidth: 1,
    borderColor: '#EADFD0',
  },
  searchContainerOpen: { flex: 1, width: undefined, marginLeft: 8 },
  searchInput: {
    flex: 1,
    fontSize: 13,
    marginLeft: 6,
    color: '#2B1A1F',
    padding: 0,
  },
  headerDivider: {
    height: 1,
    backgroundColor: '#EADFD0',
  },

  mainContainer: {
    flex: 1,
    flexDirection: 'row',
  },

  sidebar: {
    width: 85,
    backgroundColor: '#FFFFFF',
  },
  sidebarList: {
    paddingTop: 8,
  },
  sidebarItem: {
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  sidebarItemActive: {
    backgroundColor: '#EAF1EA',
    borderTopRightRadius: 8,
    borderBottomRightRadius: 8,
    marginRight: 4,
  },
  sidebarChip: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginBottom: 6,
    backgroundColor: '#EEE4D6',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sidebarChipImage: {
    width: '100%',
    height: '100%',
  },
  sidebarText: {
    fontSize: 10,
    color: '#2B1A1F',
    textAlign: 'center',
    lineHeight: 12,
  },
  sidebarTextActive: {
    fontWeight: '600',
    color: '#2B1A1F',
  },
  sidebarDivider: {
    width: 1,
    backgroundColor: '#EADFD0',
  },

  contentArea: {
    flex: 1,
    backgroundColor: '#F4ECDF',
  },
  emptyWrap: { padding: 24, alignItems: 'center' },
  emptyText: { fontSize: 13, color: '#7D6F70', textAlign: 'center', marginTop: 24 },

  // Filters (2026-11-12)
  filterBar: { flexGrow: 0 },
  filterBarContent: { paddingHorizontal: 10, paddingVertical: 8, gap: 8, alignItems: 'center' },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#B3A6A1',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#FFFFFF',
    maxWidth: 200,
  },
  filterChipOn: { backgroundColor: ECOM.primary, borderColor: ECOM.primary },
  filterChipText: { fontSize: 12, fontWeight: '600', color: '#2B1A1F' },
  filterChipTextOn: { color: '#FFFFFF' },
  filterClear: { paddingHorizontal: 6, paddingVertical: 6 },
  filterClearText: { fontSize: 12, fontWeight: '700', color: ECOM.primary },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingTop: 14,
    maxHeight: '70%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  sheetTitle: { fontSize: 16, fontWeight: '700', color: '#2B1A1F' },
  sheetList: { paddingHorizontal: 16 },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#EADFD0',
  },
  sheetRowText: { fontSize: 14, color: '#2B1A1F' },
  sheetRowTextOn: { fontWeight: '700', color: '#2B1A1F' },
  priceInputsRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingVertical: 12 },
  priceInputWrap: { flex: 1 },
  priceInputLabel: { fontSize: 12, color: '#7D6F70', marginBottom: 6, fontWeight: '600' },
  priceInput: {
    borderWidth: 1,
    borderColor: '#B3A6A1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: '#2B1A1F',
  },
  priceDash: { fontSize: 18, color: '#7D6F70', paddingBottom: 10 },
  sheetActions: { flexDirection: 'row', gap: 10, paddingTop: 8, paddingBottom: 4 },
  sheetSecondaryBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#B3A6A1',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  sheetSecondaryText: { fontSize: 14, fontWeight: '700', color: '#2B1A1F' },
  sheetPrimaryBtn: {
    flex: 1,
    backgroundColor: ECOM.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  sheetPrimaryText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },

  productGrid: {
    paddingTop: 12,
    paddingHorizontal: 8,
    paddingBottom: 20,
  },
  columnWrapper: {
    justifyContent: 'space-between',
  },
  skeletonWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  skeletonCard: {
    width: '48.5%',
    backgroundColor: '#FFFFFF',
    marginBottom: 20,
  },
  skeletonLines: {
    marginTop: 12,
    gap: 6,
  },
  productCard: {
    flex: 1,
    maxWidth: '48.5%',
    backgroundColor: '#F4ECDF',
    marginBottom: 20,
    marginHorizontal: 4,
  },
  // Product card (client mock, 2026-11-17).
  productImageContainer: {
    width: '100%',
    aspectRatio: 0.92,
    backgroundColor: '#EEE4D6',
    borderRadius: 16,
    marginBottom: 10,
    overflow: 'hidden',
  },
  productImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  tryRibbon: {
    position: 'absolute',
    top: 0,
    left: 0,
    backgroundColor: '#641E32',
    borderBottomRightRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  tryRibbonText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF', letterSpacing: 0.4 },
  heartButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(255,255,255,0.92)',
    width: 32,
    height: 32,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#B3A6A1',
    alignItems: 'center',
    justifyContent: 'center',
  },

  detailsContainer: {
    paddingHorizontal: 2,
  },
  productTitle: {
    fontSize: 14,
    color: '#2B1A1F',
    fontWeight: '500',
    lineHeight: 19,
    marginBottom: 4,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  stars: {
    flexDirection: 'row',
    marginRight: 4,
  },
  ratingCount: {
    fontSize: 12,
    color: '#7D6F70',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  priceText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#2B1A1F',
  },
  mrpText: {
    fontSize: 12,
    color: '#7D6F70',
    textDecorationLine: 'line-through',
  },
  offPill: {
    backgroundColor: '#B3402F',
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  offPillText: { fontSize: 11.5, fontWeight: '700', color: '#FFFFFF' },
  otherPriceText: { fontSize: 11, fontWeight: '700', color: '#2B1A1F', marginTop: 4 },
  deliveryRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 6 },
  deliveryText: { fontSize: 12.5, fontWeight: '700', color: '#4E7D5B', flexShrink: 1 },
  notDeliverable: { fontSize: 12, fontWeight: '700', color: '#B3402F', marginTop: 6 },

  btnRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  cartBtn: {
    flex: 1,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#641E32',
    borderRadius: 8,
  },
  cartBtnIcon: { flex: 0, width: 44, gap: 0 },
  cartBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  cartStepper: {
    flex: 1,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#641E32',
    borderRadius: 8,
    paddingHorizontal: 6,
  },
  cartStepperCompact: { flex: 0, width: 84, paddingHorizontal: 2 },
  cartStepBtn: { paddingHorizontal: 6, height: '100%', justifyContent: 'center' },
  cartStepQty: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  tryBtn: {
    flex: 1,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#641E32',
    borderRadius: 8,
    paddingHorizontal: 6,
  },
  tryBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF', flexShrink: 1 },
  // Rent (2026-12-10): outlined green next to the solid green cart button, like the product page.
  rentBtn: {
    flex: 1,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1.5,
    borderColor: ECOM.primary,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 6,
  },
  rentBtnText: { fontSize: 13, fontWeight: '700', color: ECOM.accentDark, flexShrink: 1 },
  btnBlocked: { backgroundColor: '#B3A6A1' },
  dimmed: { opacity: 0.4 },
  cartBar: {
    position: "absolute",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#641E32",
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 12,
    elevation: 6,
  },
  cartBarText: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" },
  cartBarViewCart: { fontSize: 13, fontWeight: "700", color: "#FFFFFF", marginLeft: 6 },
});
