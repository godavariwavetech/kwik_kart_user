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
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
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
const SKEL_TONE = { backgroundColor: "#EBEBEB" };

// Same formula as ProductDetailScreen's discountPercent -- computed from price/mrp here rather
// than trusted off any backend-supplied label, so it comes out right regardless of which surface
// (manual add, bulk Excel import, vendor app) the product's price/mrp were set from.
function discountPercent(price, mrp) {
  const p = Number(price);
  const m = Number(mrp);
  if (!m || m <= p) return 0;
  return Math.round(((m - p) / m) * 100);
}

const VegIcon = () => (
  <View style={styles.vegIconOuter}>
    <View style={styles.vegIconInner} />
  </View>
);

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
            <Icon name="pricetag-outline" size={22} color="#333" />
          )}
        </View>
        <Text style={[styles.sidebarText, isActive && styles.sidebarTextActive]}>
          {item.name}
        </Text>
      </TouchableOpacity>
    );
  };

  const renderProductItem = ({ item }) => {
    const inCart = cartQtyByProduct[item.id];
    // Some of this product's variant packs are in the cart: the card shows the combined count
    // and its − / + reopen the pack sheet (a bare +1 couldn't know which pack was meant).
    const multiPackQty =
      (cartTotalByProduct[item.id] || 0) > (inCart?.qty || 0) ? cartTotalByProduct[item.id] : 0;
    return (
    <TouchableOpacity
      style={styles.productCard}
      activeOpacity={0.9}
      onPress={() => navigation.navigate('EcommerceProductDetail', { id: item.id })}
    >
      <View style={styles.productImageContainer}>
        <Image source={{ uri: resolveImage(item.image_url) }} style={styles.productImage} />

        <TouchableOpacity
          style={styles.heartButton}
          activeOpacity={0.8}
          onPress={() => toggleWishlist(item)}
        >
          <Icon
            name={item.is_wishlisted ? 'heart' : 'heart-outline'}
            size={18}
            color={item.is_wishlisted ? ECOM.primary : '#666'}
          />
        </TouchableOpacity>

        {loadingId === item.id ? (
          <View style={[styles.addButton, styles.addButtonLoading]}>
            <ActivityIndicator size="small" color={ECOM.primary} />
          </View>
        ) : multiPackQty ? (
          <View style={styles.stepper}>
            <TouchableOpacity
              style={styles.stepperBtn}
              onPress={() => openPacks(item, { addIfSingle: false })}
            >
              <Text style={styles.stepperBtnText}>−</Text>
            </TouchableOpacity>
            <Text style={styles.stepperQty}>{multiPackQty}</Text>
            <TouchableOpacity
              style={styles.stepperBtn}
              onPress={() => openPacks(item, { addIfSingle: false })}
            >
              <Text style={styles.stepperBtnText}>+</Text>
            </TouchableOpacity>
          </View>
        ) : inCart ? (
          <View style={styles.stepper}>
            <TouchableOpacity
              style={styles.stepperBtn}
              onPress={() => dispatch(updateCartItemThunk({ itemId: inCart.itemId, qty: inCart.qty - 1 }))}
            >
              <Text style={styles.stepperBtnText}>−</Text>
            </TouchableOpacity>
            <Text style={styles.stepperQty}>{inCart.qty}</Text>
            <TouchableOpacity
              style={styles.stepperBtn}
              onPress={() => dispatch(updateCartItemThunk({ itemId: inCart.itemId, qty: inCart.qty + 1 }))}
            >
              <Text style={styles.stepperBtnText}>+</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.addButton}
            activeOpacity={0.9}
            onPress={() => openPacks(item, { addIfSingle: true })}
          >
            <Text style={styles.addButtonText}>ADD</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.detailsContainer}>
        <View style={styles.weightRow}>
          <VegIcon />
          <View style={styles.weightBadge}>
            <Text style={styles.weightText}>{item.weight_label}</Text>
          </View>
        </View>

        <Text style={styles.productTitle} numberOfLines={2}>
          {item.name}
        </Text>
        {item.vendor_name ? (
          <Text style={styles.sellerText} numberOfLines={1}>
            by {item.vendor_name}
          </Text>
        ) : null}

        {item.rating_avg > 0 ? (
          <View style={styles.ratingRow}>
            <View style={styles.stars}>
              {[1, 2, 3, 4, 5].map((star) => (
                <MaterialIcons
                  key={star}
                  name="star"
                  size={12}
                  color={star <= Math.round(item.rating_avg) ? '#F5C518' : '#E0E0E0'}
                />
              ))}
            </View>
            <Text style={styles.ratingCount}>({item.rating_count})</Text>
          </View>
        ) : null}

        <View style={styles.priceRow}>
          <Text style={styles.priceText}>₹{item.price}</Text>
          {item.mrp && Number(item.mrp) > Number(item.price) ? (
            <Text style={styles.mrpText}>₹{item.mrp}</Text>
          ) : null}
          {discountPercent(item.price, item.mrp) > 0 ? (
            <Text style={styles.discountText}>{discountPercent(item.price, item.mrp)}% OFF</Text>
          ) : null}
        </View>
        {otherPriceLabel(item) ? (
          <Text style={styles.otherPriceText} numberOfLines={1}>Other apps: {otherPriceLabel(item)}</Text>
        ) : null}
      </View>
    </TouchableOpacity>
    );
  };

  return (
    <View style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Icon name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        {searching ? null : <Text style={styles.headerTitle}>{title}</Text>}

        <View style={[styles.searchContainer, searching && styles.searchContainerOpen]}>
          <Icon name="search-outline" size={18} color="#666" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search"
            placeholderTextColor="#666"
            value={query}
            onChangeText={setQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            returnKeyType="search"
          />
          {query ? (
            <TouchableOpacity onPress={() => setQuery('')} hitSlop={8}>
              <Icon name="close-circle" size={16} color="#999" />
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
                  {c.icon ? <Icon name={c.icon} size={13} color={c.on ? '#FFFFFF' : '#333'} /> : null}
                  <Text style={[styles.filterChipText, c.on && styles.filterChipTextOn]} numberOfLines={1}>
                    {c.label}
                  </Text>
                  <Icon name="chevron-down" size={13} color={c.on ? '#FFFFFF' : '#333'} />
                </TouchableOpacity>
              ))}
            {facets.hasRating || minRating != null ? (
              <TouchableOpacity
                style={[styles.filterChip, minRating != null && styles.filterChipOn]}
                activeOpacity={0.8}
                onPress={() => setFilter({ minRating: minRating != null ? null : 4 })}
                accessibilityState={{ selected: minRating != null }}
              >
                <Icon name="star" size={12} color={minRating != null ? '#FFFFFF' : '#F5A623'} />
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
                  <Text style={styles.emptyText}>
                    {anyFilter
                      ? 'No products match these filters.'
                      : debouncedQuery
                        ? `No products found for "${debouncedQuery}".`
                        : 'No products in this category yet.'}
                  </Text>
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
              <Icon name="close" size={22} color="#333" />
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
                    placeholderTextColor="#999"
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
                    placeholderTextColor="#999"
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
                    color={row.on ? ECOM.primary : '#B0B0B0'}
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
    backgroundColor: '#FFFFFF',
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
    color: '#1A1A1A',
    marginLeft: 8,
    flex: 1,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F2F2F2',
    borderRadius: 20,
    paddingHorizontal: 12,
    height: 36,
    width: 110,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  searchContainerOpen: { flex: 1, width: undefined, marginLeft: 8 },
  searchInput: {
    flex: 1,
    fontSize: 13,
    marginLeft: 6,
    color: '#333',
    padding: 0,
  },
  headerDivider: {
    height: 1,
    backgroundColor: '#EAEAEA',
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
    backgroundColor: '#E8F8E5',
    borderTopRightRadius: 8,
    borderBottomRightRadius: 8,
    marginRight: 4,
  },
  sidebarChip: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginBottom: 6,
    backgroundColor: '#F5F5F5',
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
    color: '#333',
    textAlign: 'center',
    lineHeight: 12,
  },
  sidebarTextActive: {
    fontWeight: '600',
    color: '#1A1A1A',
  },
  sidebarDivider: {
    width: 1,
    backgroundColor: '#EAEAEA',
  },

  contentArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  emptyWrap: { padding: 24, alignItems: 'center' },
  emptyText: { fontSize: 13, color: '#666', textAlign: 'center', marginTop: 24 },

  // Filters (2026-11-12)
  filterBar: { flexGrow: 0 },
  filterBarContent: { paddingHorizontal: 10, paddingVertical: 8, gap: 8, alignItems: 'center' },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#D5D5D5',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#FFFFFF',
    maxWidth: 200,
  },
  filterChipOn: { backgroundColor: ECOM.primary, borderColor: ECOM.primary },
  filterChipText: { fontSize: 12, fontWeight: '600', color: '#333' },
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
  sheetTitle: { fontSize: 16, fontWeight: '800', color: '#1A1A1A' },
  sheetList: { paddingHorizontal: 16 },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E6E6E6',
  },
  sheetRowText: { fontSize: 14, color: '#333' },
  sheetRowTextOn: { fontWeight: '700', color: '#1A1A1A' },
  priceInputsRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingVertical: 12 },
  priceInputWrap: { flex: 1 },
  priceInputLabel: { fontSize: 12, color: '#666', marginBottom: 6, fontWeight: '600' },
  priceInput: {
    borderWidth: 1,
    borderColor: '#D5D5D5',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: '#1A1A1A',
  },
  priceDash: { fontSize: 18, color: '#999', paddingBottom: 10 },
  sheetActions: { flexDirection: 'row', gap: 10, paddingTop: 8, paddingBottom: 4 },
  sheetSecondaryBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D5D5D5',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  sheetSecondaryText: { fontSize: 14, fontWeight: '700', color: '#333' },
  sheetPrimaryBtn: {
    flex: 1,
    backgroundColor: ECOM.primary,
    borderRadius: 10,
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
    backgroundColor: '#FFFFFF',
    marginBottom: 20,
    marginHorizontal: 4,
  },
  productImageContainer: {
    width: '100%',
    height: 130,
    backgroundColor: '#EEEEEE',
    borderRadius: 12,
    marginBottom: 12,
    position: 'relative',
  },
  productImage: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
  },
  heartButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: '#FFFFFF',
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  addButton: {
    position: 'absolute',
    bottom: -10,
    right: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: ECOM.primary,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  addButtonLoading: { width: 64, alignItems: 'center' },
  addButtonText: {
    color: ECOM.primary,
    fontWeight: '700',
    fontSize: 12,
  },
  stepper: {
    position: 'absolute',
    bottom: -10,
    right: 8,
    width: 70,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: ECOM.primary,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  stepperBtn: { paddingHorizontal: 2 },
  stepperBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF', lineHeight: 16 },
  stepperQty: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },

  detailsContainer: {
    paddingHorizontal: 2,
  },
  weightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  vegIconOuter: {
    width: 12,
    height: 12,
    borderWidth: 1,
    borderColor: '#007817',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
    borderRadius: 2,
  },
  vegIconInner: {
    width: 6,
    height: 6,
    backgroundColor: '#007817',
    borderRadius: 3,
  },
  weightBadge: {
    backgroundColor: '#F5F5F5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  weightText: {
    fontSize: 10,
    color: '#333',
    fontWeight: '600',
  },
  sellerText: { fontSize: 10, color: "#8A8A8A", marginBottom: 4 },
  cartBar: {
    position: "absolute",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#1A1A1A",
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 12,
    elevation: 6,
  },
  cartBarText: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" },
  cartBarViewCart: { fontSize: 13, fontWeight: "700", color: "#FFFFFF", marginLeft: 6 },
  productTitle: {
    fontSize: 11,
    color: '#1A1A1A',
    fontWeight: '500',
    lineHeight: 16,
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
    fontSize: 10,
    color: '#666',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  priceText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1A1A1A',
    marginRight: 6,
  },
  mrpText: {
    fontSize: 10,
    color: '#999',
    textDecorationLine: 'line-through',
  },
  otherPriceText: { fontSize: 11, fontWeight: '700', color: '#333', marginTop: 2 },
  discountText: {
    fontSize: 10,
    fontWeight: '700',
    color: ECOM.discount,
    marginLeft: 6,
  },
});
