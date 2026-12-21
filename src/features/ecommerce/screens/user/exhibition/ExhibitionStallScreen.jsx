import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Image,
  ImageBackground,
  ScrollView,
  Share,
  StatusBar,
  Dimensions,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../../../toast';
import { useDispatch, useSelector } from 'react-redux';
import { useFocusEffect } from '@react-navigation/native';
import * as exhibitionsApi from '../../../../../api/endpoints/exhibitions';
import { fetchCart, updateCartItemThunk } from '../../../../../store/slices/ecommerceSlice';
import { addToCartWithStoreCheck } from '../../../addToCart';
import { resolveImage } from '../../../imageUrl';
import { StallProductGridSkeleton } from './ExhibitionSkeletons';

const { width } = Dimensions.get('window');
const CARD_GAP = 12;
const HORIZONTAL_PADDING = 16;
const CARD_WIDTH = (width - HORIZONTAL_PADDING * 2 - CARD_GAP) / 2;

const FILTER_CHIPS = [
  { id: 'all', label: 'All products', icon: 'apps-outline' },
  { id: 'tryon', label: 'Virtual Try-On', icon: 'camera-outline', isTryOn: true },
];

const PAGE = 20;

const STATUS_META = {
  LIVE: { label: 'LIVE', dotColor: '#6FCF8A', bgColor: 'rgba(43, 26, 31, 0.62)' },
  UPCOMING: { label: 'UPCOMING', dotColor: '#BD96A1', bgColor: 'rgba(43, 26, 31, 0.62)' },
  COMPLETED: { label: 'COMPLETED', dotColor: '#B3A6A1', bgColor: 'rgba(43, 26, 31, 0.62)' },
};

const formatINR = (amount) => `₹${amount.toLocaleString('en-IN')}`;

// One stall of an exhibition: its products, with Virtual Try-On and (when the exhibition is live) add to cart.
// Opened from Exhibition Home's "Enter Stall" with { exhibitionId, exhibitionStatus, stallId, stall }.
const StallDetailsScreen = ({ navigation, route }) => {
  const params = route?.params || {};
  const exhibitionId = params.exhibitionId;
  const stall = params.stall || {};
  const exhibitionStatus = params.exhibitionStatus || 'LIVE';
  const dispatch = useDispatch();
  const cartItems = useSelector((st) => st.ecommerce.cart?.items);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState('all');
  const [rows, setRows] = useState([]);
  const [sellers, setSellers] = useState([]);
  const [vendorId, setVendorId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [done, setDone] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const page = useRef(1);

  const statusInfo = STATUS_META[exhibitionStatus] || STATUS_META.LIVE;
  const isLive = exhibitionStatus === 'LIVE';
  const isCompleted = exhibitionStatus === 'COMPLETED';
  const isUpcoming = exhibitionStatus === 'UPCOMING';

  // Products: the store's own live products for this stall, from the server (search + seller filter + paging).
  const load = useCallback(async (reset, q, vid) => {
    const p = reset ? 1 : page.current + 1;
    try {
      const res = await exhibitionsApi.stallProducts(exhibitionId, stall.id, {
        page: p, limit: PAGE, q: q || undefined, vendor_id: vid || undefined,
      });
      page.current = p;
      setRows((prev) => (reset ? res.data.products : [...prev, ...res.data.products]));
      setDone(res.data.products.length < PAGE);
    } catch (e) {
      showToast(e.message);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [exhibitionId, stall.id]);

  useFocusEffect(useCallback(() => {
    load(true, searchQuery, vendorId);
    dispatch(fetchCart(stall.orgId)); // this stall's store cart (cart is per org)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, dispatch]));

  // Seller-wise filter: only for a store with several sellers (and a stall not pinned to one).
  useFocusEffect(useCallback(() => {
    exhibitionsApi.getStall(exhibitionId, stall.id).then((r) => setSellers(r.data.sellers || [])).catch(() => {});
  }, [exhibitionId, stall.id]));

  const runSearch = () => { setLoading(true); load(true, searchQuery, vendorId); };
  const pickSeller = (v) => { setVendorId(v); setLoading(true); load(true, searchQuery, v); };
  const loadMore = () => { if (!loadingMore && !done && !loading) { setLoadingMore(true); load(false, searchQuery, vendorId); } };

  const products = useMemo(() => rows.map((p) => ({
    id: p.id,
    name: p.name,
    price: Number(p.price) || 0,
    stockCount: p.stock_qty == null ? 99 : Number(p.stock_qty),
    virtualTryOn: !!(stall.virtualTryOnEnabled && p.try_buy && p.try_buy.available),
    image: p.image_url,
    vendorName: p.vendor_name,
  })), [rows, stall.virtualTryOnEnabled]);

  const filteredProducts = useMemo(
    () => (selectedFilter === 'tryon' ? products.filter((p) => p.virtualTryOn) : products),
    [products, selectedFilter],
  );

  // The cart is the app's normal cart (one per store); these are this store's lines.
  const stallLines = useMemo(() => (cartItems || []).filter((it) => it.org_id === stall.orgId), [cartItems, stall.orgId]);
  const cart = useMemo(() => {
    const m = {};
    stallLines.forEach((it) => { if (!it.variant_id) m[it.product_id] = { qty: it.qty, itemId: it.id }; });
    return m;
  }, [stallLines]);
  const cartSummary = useMemo(() => ({
    totalItems: stallLines.reduce((n, it) => n + (Number(it.qty) || 0), 0),
    // Cart rows carry product_price / variant_price (no `price`): same unit rule as the server and Checkout.
    totalPrice: stallLines.reduce((n, it) => n + (Number(it.variant_id ? it.variant_price : it.product_price) || 0) * (Number(it.qty) || 0), 0),
  }), [stallLines]);

  // Add goes through the server with the exhibition + stall, which checks it is live and the product is in this stall.
  const updateCartQty = async (productId, delta, maxStock) => {
    if (!isLive || busyId) return;
    const cur = cart[productId];
    setBusyId(productId);
    try {
      if (delta > 0 && !cur) {
        await addToCartWithStoreCheck(
          dispatch,
          { product_id: productId, qty: 1, exhibition_id: exhibitionId, exhibition_stall_id: stall.id },
          stall.name,
        );
      } else if (cur) {
        const next = Math.min(maxStock, Math.max(0, cur.qty + delta));
        if (next === cur.qty) return;
        await dispatch(updateCartItemThunk({ itemId: cur.itemId, qty: next })).unwrap();
      }
    } catch (e) {
      showToast(typeof e === 'string' ? e : e?.message || 'Could not update the cart');
    } finally {
      setBusyId(null);
    }
  };

  const handleShareStall = async () => {
    try {
      await Share.share({
        message: `Check out ${stall.name} (Stall ${stall.stallNumber}) at ${stall.exhibitionName || 'KwikKart Exhibition'}: ${stall.shareUrl || ''}`,
      });
    } catch (error) {
      console.warn('Share error:', error);
    }
  };

  // Virtual Try-On, product details and the exhibition cart are not built yet.
  // Same product detail page as the store (ExhibitionProductScreen is a copy of ProductDetailScreen); the
  // exhibition + stall travel with it so its add-to-cart is tagged too. Try On opens there as well.
  const handleOpenProductDetails = (product) =>
    navigation?.navigate('ExhibitionProduct', { id: product.id, exhibitionId, stallId: stall.id, exhibitionStatus });
  const handleOpenTryOn = (product) => handleOpenProductDetails(product);
  const handleOpenCart = () => navigation?.navigate('EcommerceCheckout', { exhibitionId });

  const renderHeader = () => (
    <View>
      {/* Stall Hero Cover Card */}
      <ImageBackground
        source={{ uri: resolveImage(stall.bannerImage || stall.image) || undefined }}
        style={styles.bannerCard}
        imageStyle={styles.bannerImageStyle}
      >
        <View style={styles.bannerOverlay}>
          <View style={styles.bannerTopRow}>
            <View style={styles.stallNumberPill}>
              <Text style={styles.stallNumberPillText}>Stall {stall.stallNumber}</Text>
            </View>
            <View style={[styles.livePill, { backgroundColor: statusInfo.bgColor }]}>
              <View style={[styles.liveDot, { backgroundColor: statusInfo.dotColor }]} />
              <Text style={styles.livePillText}>{statusInfo.label}</Text>
            </View>
          </View>

          <View>
            <Text style={styles.bannerExhibitionTitle} numberOfLines={1}>
              {stall.exhibitionName || 'Grand Festive Expo 2026'}
            </Text>
            <View style={styles.bannerBottomRow}>
              <View style={styles.physicalRow}>
                <Icon name="location-outline" size={13} color="#F1E3E7" />
                <Text style={styles.physicalText} numberOfLines={1}>
                  {stall.physicalLocation || `Visit Physical Stall ${stall.stallNumber}`}
                </Text>
              </View>

              {stall.virtualTryOnEnabled && (
                <View style={styles.tryOnHeroBadge}>
                  <Icon name="camera-outline" size={11} color="#2B1A1F" />
                  <Text style={styles.tryOnHeroBadgeText}>Virtual Try-On Available</Text>
                </View>
              )}
            </View>
          </View>
        </View>
      </ImageBackground>

      {/* Lifecycle Banner if Not Live */}
      {(isUpcoming || isCompleted) && (
        <View style={styles.lifecycleNotice}>
          <Icon
            name={isUpcoming ? 'time-outline' : 'archive-outline'}
            size={16}
            color="#8C5A69"
          />
          <Text style={styles.lifecycleNoticeText}>
            {isUpcoming
              ? 'Preview mode: Add to cart unlocks once this exhibition goes live.'
              : 'Exhibition completed: Viewing stall catalogue in read-only history mode.'}
          </Text>
        </View>
      )}

      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <Icon name="search-outline" size={19} color="#BD96A1" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search products in this stall"
          placeholderTextColor="#B3A6A1"
          value={searchQuery}
          onChangeText={setSearchQuery}
          returnKeyType="search"
          onSubmitEditing={runSearch}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Icon name="close-circle" size={18} color="#B3A6A1" />
          </TouchableOpacity>
        )}
      </View>

      {/* Filter Chips */}
      <Text style={styles.filterCaption}>FILTER BY</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsScroll}
      >
        {FILTER_CHIPS.map((chip) => {
          const active = selectedFilter === chip.id;
          return (
            <TouchableOpacity
              key={chip.id}
              activeOpacity={0.8}
              onPress={() => setSelectedFilter(chip.id)}
              style={[
                styles.chip,
                chip.isTryOn && !active && styles.tryOnChip,
                active && styles.chipActive,
              ]}
            >
              {chip.icon && (
                <Icon
                  name={chip.icon}
                  size={13}
                  color={active ? '#F4ECDF' : '#8C5A69'}
                  style={styles.chipIcon}
                />
              )}
              <Text
                style={[
                  styles.chipText,
                  chip.isTryOn && !active && styles.tryOnChipText,
                  active && styles.chipTextActive,
                ]}
              >
                {chip.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Seller-wise filter: only for a store with several sellers. */}
      {sellers.length > 1 ? (
        <Text style={styles.filterCaption}>SELLER</Text>
      ) : null}
      {sellers.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
          {[{ id: null, business_name: 'All sellers' }, ...sellers].map((v) => {
            const active = vendorId === v.id;
            return (
              <TouchableOpacity
                key={String(v.id)}
                activeOpacity={0.8}
                onPress={() => pickSeller(v.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{v.business_name}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );

  const renderProductCard = ({ item }) => {
    const qty = cart[item.id] || 0;
    const outOfStock = item.stockCount <= 0;

    return (
      <TouchableOpacity
        activeOpacity={0.92}
        style={styles.productCard}
        onPress={() => handleOpenProductDetails(item)}
      >
        <View style={styles.imageWrapper}>
          {item.image ? (
            <Image source={{ uri: resolveImage(item.image) }} style={styles.productImage} resizeMode="cover" />
          ) : (
            <View style={[styles.productImage, { alignItems: 'center', justifyContent: 'center' }]}>
              <Icon name="image-outline" size={30} color="#B3A6A1" />
            </View>
          )}

          {/* Out of stock: the photo is veiled and labelled. In-stock products carry no stock label at all. */}
          {outOfStock ? (
            <View style={styles.oosVeil} pointerEvents="none">
              <View style={styles.oosPill}>
                <Text style={styles.oosText}>Out of Stock</Text>
              </View>
            </View>
          ) : null}

          {item.virtualTryOn && (
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.tryOnPill}
              onPress={() => handleOpenTryOn(item)}
            >
              <Icon name="camera-outline" size={12} color="#F4ECDF" />
              <Text style={styles.tryOnPillText}>Virtual Try-On</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.cardBody}>
          <Text style={styles.productName} numberOfLines={2}>
            {item.name}
          </Text>

          <Text style={styles.productPrice}>{formatINR(item.price)}</Text>

          {!isLive ? (
            <View style={styles.disabledActionBtn}>
              <Text style={styles.disabledActionText}>
                {isCompleted ? 'History Only' : 'Opens Soon'}
              </Text>
            </View>
          ) : outOfStock ? (
            <View style={styles.disabledActionBtn}>
              <Text style={styles.disabledActionText}>Unavailable</Text>
            </View>
          ) : qty > 0 ? (
            <View style={styles.stepperContainer}>
              <TouchableOpacity
                style={styles.stepperBtn}
                onPress={() => updateCartQty(item.id, -1, item.stockCount)}
              >
                <Icon name="remove" size={16} color="#FFFFFF" />
              </TouchableOpacity>
              <Text style={styles.stepperQty}>{qty}</Text>
              <TouchableOpacity
                style={styles.stepperBtn}
                onPress={() => updateCartQty(item.id, 1, item.stockCount)}
              >
                <Icon name="add" size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.addToCartBtn}
              onPress={() => updateCartQty(item.id, 1, item.stockCount)}
            >
              <Text style={styles.addToCartText}>Add to Cart</Text>
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F4ECDF" />

      {/* Top Navigation Bar */}
      <View style={styles.topBar}>
        <View style={styles.topLeft}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation?.goBack()}
            accessibilityLabel="Go back"
          >
            <Icon name="chevron-back" size={22} color="#2B1A1F" />
          </TouchableOpacity>
          <View style={styles.titleBlock}>
            <Text style={styles.stallTitle} numberOfLines={1}>
              {stall.name}
            </Text>
            <Text style={styles.stallSubtitle} numberOfLines={1}>
              STALL {stall.stallNumber} • {String(stall.subCategory || '').toUpperCase()}
            </Text>
          </View>
        </View>

        <View style={styles.topActions}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={handleShareStall}
            accessibilityLabel="Share stall"
          >
            <Icon name="share-social-outline" size={20} color="#2B1A1F" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={handleOpenCart}
            accessibilityLabel="Open cart"
          >
            <Icon name="cart-outline" size={22} color="#2B1A1F" />
            {cartSummary.totalItems > 0 && isLive && (
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>{cartSummary.totalItems}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Products Grid */}
      <FlatList
        data={filteredProducts}
        keyExtractor={(item) => String(item.id)}
        numColumns={2}
        ListHeaderComponent={renderHeader}
        renderItem={renderProductCard}
        columnWrapperStyle={styles.columnWrapper}
        contentContainerStyle={[
          styles.listContent,
          cartSummary.totalItems > 0 && isLive && { paddingBottom: 100 },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        ListFooterComponent={loadingMore ? <ActivityIndicator color="#BD96A1" style={{ marginVertical: 14 }} /> : null}
        ListEmptyComponent={loading ? <StallProductGridSkeleton /> : (
          <View style={styles.emptyState}>
            <Icon name="pricetag-outline" size={34} color="#B3A6A1" />
            <Text style={styles.emptyTitle}>No products found</Text>
            <Text style={styles.emptySubtitle}>
              Try clearing your search or switching to All products in this stall.
            </Text>
          </View>
        )}
      />

      {/* Sticky Floating Cart Summary Bar */}
      {isLive && cartSummary.totalItems > 0 && (
        <SafeAreaView edges={['bottom']} style={styles.stickyCartWrapper}>
          <View style={styles.stickyCartBar}>
            <View>
              <Text style={styles.stickyCartSummary}>
                {cartSummary.totalItems} {cartSummary.totalItems === 1 ? 'Item' : 'Items'} •{' '}
                {formatINR(cartSummary.totalPrice)}
              </Text>
              <Text style={styles.stickyCartSub}>From Stall {stall.stallNumber}</Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.9}
              style={styles.viewCartBtn}
              onPress={handleOpenCart}
            >
              <Text style={styles.viewCartBtnText}>View Cart</Text>
              <Icon name="arrow-forward" size={15} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      )}
    </SafeAreaView>
  );
};

export default StallDetailsScreen;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F4ECDF',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: HORIZONTAL_PADDING - 4,
    paddingVertical: 10,
    backgroundColor: '#F4ECDF',
  },
  topLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EADFD0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  titleBlock: {
    flex: 1,
  },
  stallTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: '#2B1A1F',
  },
  stallSubtitle: {
    fontSize: 10,
    fontWeight: '700',
    color: '#8C5A69',
    letterSpacing: 1.2,
    marginTop: 3,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EADFD0',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
    position: 'relative',
  },
  cartBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: '#B3402F',
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  cartBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingTop: 14,
    paddingBottom: 28,
  },
  bannerCard: {
    width: '100%',
    height: 196,
    borderRadius: 28,
    overflow: 'hidden',
    marginBottom: 14,
    backgroundColor: '#641E32',
  },
  bannerImageStyle: {
    borderRadius: 28,
  },
  bannerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(100, 30, 50, 0.52)',
    padding: 18,
    justifyContent: 'space-between',
  },
  bannerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stallNumberPill: {
    backgroundColor: 'rgba(244, 236, 223, 0.96)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    marginRight: 8,
  },
  stallNumberPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#641E32',
    letterSpacing: 0.4,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 5,
  },
  livePillText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  bannerExhibitionTitle: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: 0.2,
    marginBottom: 8,
  },
  bannerBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  physicalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
  },
  physicalText: {
    color: '#F1E3E7',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  tryOnHeroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#BD96A1',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  tryOnHeroBadgeText: {
    color: '#2B1A1F',
    fontSize: 10.5,
    fontWeight: '700',
    marginLeft: 4,
  },
  lifecycleNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1E3E7',
    borderRadius: 14,
    padding: 10,
    marginBottom: 12,
  },
  lifecycleNoticeText: {
    flex: 1,
    marginLeft: 8,
    fontSize: 12,
    color: '#8C5A69',
    fontWeight: '500',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#EADFD0',
    paddingHorizontal: 16,
    height: 50,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 13.5,
    color: '#2B1A1F',
    paddingVertical: 0,
  },
  chipsScroll: {
    paddingBottom: 14,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EADFD0',
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 999,
    marginRight: 8,
  },
  filterCaption: {
    fontSize: 10,
    fontWeight: '700',
    color: '#8C5A69',
    letterSpacing: 1.4,
    marginBottom: 8,
    marginLeft: 2,
  },
  tryOnChip: {
    backgroundColor: '#F1E3E7',
    borderColor: '#BD96A1',
  },
  chipActive: {
    backgroundColor: '#641E32',
    borderColor: '#641E32',
  },
  chipIcon: {
    marginRight: 5,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#2B1A1F',
    letterSpacing: 0.2,
  },
  tryOnChipText: {
    color: '#8C5A69',
  },
  chipTextActive: {
    color: '#F4ECDF',
  },
  columnWrapper: {
    justifyContent: 'space-between',
    marginBottom: CARD_GAP,
  },
  productCard: {
    width: CARD_WIDTH,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#EADFD0',
    elevation: 2,
    shadowColor: '#2B1A1F',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 5,
  },
  imageWrapper: {
    position: 'relative',
    width: '100%',
    height: 176,
    backgroundColor: '#EEE4D6',
  },
  oosVeil: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(244,236,223,0.62)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  oosPill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8C9C3',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  oosText: { fontSize: 11.5, fontWeight: '700', color: '#B3402F', letterSpacing: 0.4 },
  productImage: {
    width: '100%',
    height: '100%',
  },
  tryOnPill: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#641E32',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
  },
  tryOnPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#F4ECDF',
    marginLeft: 4,
  },
  cardBody: {
    padding: 12,
  },
  productName: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#2B1A1F',
    lineHeight: 18,
    minHeight: 36,
  },
  priceStockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  productPrice: {
    fontSize: 16,
    fontWeight: '700',
    color: '#641E32',
    marginTop: 4,
    marginBottom: 10,
  },
  stockBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  stockText: {
    fontSize: 10,
    fontWeight: '700',
  },
  addToCartBtn: {
    height: 36,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#641E32',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addToCartText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#641E32',
  },
  stepperContainer: {
    height: 36,
    borderRadius: 999,
    backgroundColor: '#641E32',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },
  stepperBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperQty: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  disabledActionBtn: {
    height: 36,
    borderRadius: 999,
    backgroundColor: '#F1E3E7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledActionText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#7D6F70',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2B1A1F',
    marginTop: 10,
  },
  emptySubtitle: {
    fontSize: 12.5,
    color: '#7D6F70',
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 24,
  },
  stickyCartWrapper: {
    position: 'absolute',
    left: HORIZONTAL_PADDING,
    right: HORIZONTAL_PADDING,
    bottom: 8,
  },
  stickyCartBar: {
    backgroundColor: '#641E32',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 6,
    shadowColor: '#2B1A1F',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
  },
  stickyCartSummary: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  stickyCartSub: {
    color: '#B3A6A1',
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 1,
  },
  viewCartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#BD96A1',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  viewCartBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    marginRight: 5,
  },
});
