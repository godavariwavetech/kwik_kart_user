import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  Dimensions,
  Animated,
  Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { selectShopOrgId } from '../../../../store/slices/ecommerceSlice';
import { backToContest } from '../../../dress2impress/contestNav';
import { useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../../toast';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import { WishlistGridSkeleton } from '../../components/StoreSkeletons';
import BurgundyHeader from '../../components/BurgundyHeader';
import { ECOM } from '../../palette';
import { isOutOfStock } from '../../stockStatus';
import { D } from '../../../dress2impress/d2i';

import { resolveImage } from '../../imageUrl';
const { width } = Dimensions.get('window');

const money = (v) => `₹${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

// Same formula as ProductDetailScreen's discountPercent -- computed from price/mrp here rather
// than trusted off any backend-supplied label, so it comes out right regardless of which surface
// (manual add, bulk Excel import, vendor app) the product's price/mrp were set from.
function discountPercent(price, mrp) {
  const p = Number(price);
  const m = Number(mrp);
  if (!m || m <= p) return 0;
  return Math.round(((m - p) / m) * 100);
}

// Empty state: a heart that gently beats inside soft rose rings, a few drifting sparkles, and a way
// into the store (same destination as the cart's "Continue Shopping").
function EmptyWishlist({ onBrowse }) {
  const beat = useRef(new Animated.Value(0)).current;
  const drift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(beat, { toValue: 1, duration: 650, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(beat, { toValue: 0, duration: 650, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.delay(500),
    ]));
    const b = Animated.loop(Animated.sequence([
      Animated.timing(drift, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(drift, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    a.start();
    b.start();
    return () => { a.stop(); b.stop(); };
  }, [beat, drift]);
  const heartScale = beat.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] });
  const ringScale = beat.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });
  const up = drift.interpolate({ inputRange: [0, 1], outputRange: [0, -8] });
  const down = drift.interpolate({ inputRange: [0, 1], outputRange: [0, 8] });
  return (
    <View style={styles.emptyWrap}>
      <View style={styles.emptyArt}>
        <Animated.View style={[styles.ringOuter, { transform: [{ scale: ringScale }] }]} />
        <View style={styles.ringInner} />
        <Animated.View style={[styles.heartCircle, { transform: [{ scale: heartScale }] }]}>
          <Icon name="heart" size={44} color={ECOM.primary} />
        </Animated.View>
        <Animated.View style={[styles.spark, { top: 6, right: 14, transform: [{ translateY: up }] }]}>
          <Icon name="sparkles" size={20} color="#BD96A1" />
        </Animated.View>
        <Animated.View style={[styles.spark, { bottom: 16, left: 6, transform: [{ translateY: down }] }]}>
          <Icon name="heart" size={16} color="#BD96A1" />
        </Animated.View>
        <Animated.View style={[styles.spark, { top: 40, left: 0, transform: [{ translateY: down }] }]}>
          <Icon name="sparkles-outline" size={14} color="#8C5A69" />
        </Animated.View>
      </View>
      <Text style={styles.emptyTitle}>Your Wishlist is Empty</Text>
      <Text style={styles.emptySub}>Tap the heart on any product you love and it will be saved here for later.</Text>
      <TouchableOpacity style={styles.emptyBtn} activeOpacity={0.85} onPress={onBrowse}>
        <Icon name="search" size={17} color="#F4ECDF" />
        <Text style={styles.emptyBtnText}>Start Browsing</Text>
      </TouchableOpacity>
    </View>
  );
}

export default function WishlistScreen({ navigation, route }) {
  const activeOrgId = useSelector(selectShopOrgId); // the contest's store while inside a store contest
  // Opened from an exhibition's profile: only saved products from that exhibition's stalls, opened in the
  // exhibition's own product page (so adding to cart stays inside the exhibition).
  const exhibitionId = route?.params?.exhibitionId || null;
  const [items, setItems] = useState(null); // null = loading
  // Buyer location -> per-item delivery serviceability (2026-10-05).
  const userLocation = useSelector((s) => s.ecommerce.userLocation);
  const locLat = userLocation?.lat ?? null;
  const locLng = userLocation?.lng ?? null;

  // Scoped to the active org (2026-09-30) -- re-runs on focus so switching orgs and coming back
  // here shows that org's saved items, not whichever org was active when this screen mounted.
  useFocusEffect(
    useCallback(() => {
      const loc = locLat != null && locLng != null ? { lat: locLat, lng: locLng } : undefined;
      ecommerceApi
        .listWishlist(activeOrgId, loc, exhibitionId)
        .then((res) => setItems(res.data.products))
        .catch((e) => {
          showToast(e.message);
          setItems((prev) => prev || []);
        });
    }, [activeOrgId, locLat, locLng, exhibitionId]),
  );

  const toggleWishlist = async (id) => {
    const previous = items;
    setItems((prev) => prev.filter((item) => item.id !== id));
    try {
      await ecommerceApi.removeWishlist(id);
    } catch (e) {
      setItems(previous);
      showToast(e.message);
    }
  };

  const renderWishlistItem = ({ item }) => (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.9}
      onPress={() => (exhibitionId && item.exhibition_stall_id
        ? navigation.navigate('ExhibitionProduct', { id: item.id, exhibitionId, stallId: item.exhibition_stall_id })
        : navigation.navigate('EcommerceProductDetail', { id: item.id }))}
    >
      <View>
        <Image source={{ uri: resolveImage(item.image_url) }} style={styles.productImage} resizeMode="cover" />
        {isOutOfStock(item) ? (
          <View style={styles.soldOut}><Text style={styles.soldOutText}>Out of stock</Text></View>
        ) : discountPercent(item.price, item.mrp) > 0 ? (
          <View style={styles.offBadge}><Text style={styles.offText}>{discountPercent(item.price, item.mrp)}% OFF</Text></View>
        ) : null}
        <TouchableOpacity
          style={styles.heartButton}
          activeOpacity={0.7}
          onPress={() => toggleWishlist(item.id)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${item.name} from wishlist`}
        >
          <Icon name="heart" size={18} color={D.burgundy} />
        </TouchableOpacity>
      </View>

      <View style={styles.info}>
        {item.vendor_name ? <Text style={styles.brand} numberOfLines={1}>{item.vendor_name}</Text> : null}
        <Text style={styles.name} numberOfLines={2}>{item.name}</Text>
        {Number(item.rating_count) > 0 ? (
          <View style={styles.rating}>
            <Icon name="star" size={12} color={D.gold} />
            <Text style={styles.ratingText}>{Number(item.rating_avg).toFixed(1)} ({item.rating_count})</Text>
          </View>
        ) : null}
        <View style={styles.priceRow}>
          <Text style={styles.price}>{money(item.price)}</Text>
          {item.mrp && Number(item.mrp) > Number(item.price) ? <Text style={styles.mrp}>{money(item.mrp)}</Text> : null}
          {item.weight_label ? <Text style={styles.size} numberOfLines={1}>{item.weight_label}</Text> : null}
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <BurgundyHeader
        title="Wishlist"
        subtitle={items ? `${items.length} ${items.length === 1 ? 'item' : 'items'}` : null}
        onBack={() => navigation?.goBack()}
      />

      {/* Grid */}
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        numColumns={2}
        renderItem={renderWishlistItem}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={items && items.length === 0 ? styles.listEmpty : styles.listContent}
        columnWrapperStyle={styles.columnWrapper}
        ListEmptyComponent={
          items === null ? (
            <WishlistGridSkeleton />
          ) : (
            <EmptyWishlist
              onBrowse={() => (exhibitionId
                ? navigation.navigate('ExhibitionHome', { exhibitionId })
                : backToContest(navigation) || navigation.navigate(activeOrgId ? 'Ecommerce' : 'VisitorHome'))}
            />
          )
        }
      />
    </SafeAreaView>
  );
}

const CARD_WIDTH = (width - 32 - 12) / 2;

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: D.paper },
  listContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32 },
  listEmpty: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 60 },
  emptyWrap: { alignItems: 'center' },
  emptyArt: { width: 190, height: 190, alignItems: 'center', justifyContent: 'center', marginBottom: 22 },
  ringOuter: { position: 'absolute', width: 190, height: 190, borderRadius: 95, backgroundColor: '#F8ECEF' },
  ringInner: { position: 'absolute', width: 140, height: 140, borderRadius: 70, backgroundColor: '#F1E3E7' },
  heartCircle: {
    width: 92, height: 92, borderRadius: 46, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#641E32', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
  spark: { position: 'absolute' },
  emptyTitle: { fontSize: 22, fontWeight: '700', color: '#2B1A1F', textAlign: 'center' },
  emptySub: { fontSize: 14, color: D.muted, textAlign: 'center', lineHeight: 21, marginTop: 8, maxWidth: 290 },
  emptyBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 26, backgroundColor: ECOM.primary,
    borderRadius: 999, paddingVertical: 14, paddingHorizontal: 34,
  },
  emptyBtnText: { fontSize: 15, fontWeight: '700', color: '#F4ECDF', letterSpacing: 0.3 },
  columnWrapper: {
    justifyContent: 'space-between',
  },

  card: { width: CARD_WIDTH, marginBottom: 14, borderRadius: 16, overflow: 'hidden', backgroundColor: D.white, borderWidth: 1, borderColor: D.border },
  productImage: { width: '100%', aspectRatio: 0.78, backgroundColor: D.tint },
  heartButton: {
    position: 'absolute', top: 8, right: 8, width: 34, height: 34, borderRadius: 17, backgroundColor: D.white,
    alignItems: 'center', justifyContent: 'center', elevation: 2,
    shadowColor: D.ink, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.15, shadowRadius: 2,
  },
  offBadge: { position: 'absolute', left: 8, bottom: 8, borderRadius: 999, backgroundColor: D.burgundy, paddingHorizontal: 9, paddingVertical: 4 },
  offText: { fontSize: 11, fontWeight: '800', color: D.white },
  soldOut: { position: 'absolute', left: 8, bottom: 8, borderRadius: 999, backgroundColor: D.white, paddingHorizontal: 9, paddingVertical: 4 },
  soldOutText: { fontSize: 11, fontWeight: '800', color: D.danger },
  info: { paddingHorizontal: 11, paddingTop: 9, paddingBottom: 11 },
  brand: { fontSize: 11.5, fontWeight: '600', color: D.muted, marginBottom: 2 },
  name: { fontSize: 14, lineHeight: 19, fontWeight: '700', color: D.ink },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  ratingText: { fontSize: 11.5, color: D.muted },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  price: { fontSize: 15, fontWeight: '800', color: D.burgundy },
  mrp: { fontSize: 12, color: D.muted, textDecorationLine: 'line-through' },
  size: { flexShrink: 1, marginLeft: 'auto', fontSize: 11, fontWeight: '700', color: D.burgundy, backgroundColor: D.tint, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, overflow: 'hidden' },
});
