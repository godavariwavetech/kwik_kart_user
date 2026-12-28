import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  StatusBar,
  Dimensions,
  Animated,
  Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { selectShopOrgId } from '../../../../store/slices/ecommerceSlice';
import { backToContest } from '../../../dress2impress/contestNav';
import { useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { showToast } from '../../toast';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import { WishlistGridSkeleton } from '../../components/StoreSkeletons';
import { ECOM } from '../../palette';

import { resolveImage } from '../../imageUrl';
const { width } = Dimensions.get('window');

const COLORS = {
  background: '#F4ECDF',
  textDark: '#641E32',
  textLight: '#7D6F70',
  border: '#EADFD0',
  vegGreen: '#BD96A1',
  starYellow: '#BD96A1',
  heartRed: '#B3402F',
};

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
  const isFocused = useIsFocused();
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
      <View style={styles.imageContainer}>
        <Image source={{ uri: resolveImage(item.image_url) }} style={styles.productImage} />
        <TouchableOpacity
          style={styles.heartButton}
          activeOpacity={0.7}
          onPress={() => toggleWishlist(item.id)}
        >
          <Icon name="heart" size={16} color={COLORS.heartRed} />
        </TouchableOpacity>
      </View>

      <View style={styles.detailsContainer}>
        <View style={styles.weightRow}>
          <VegIcon />
          <View style={styles.weightBadge}>
            <Text style={styles.weightText}>{item.weight_label}</Text>
          </View>
        </View>

        <Text style={styles.titleText} numberOfLines={1}>
          {item.name}
        </Text>

        <View style={styles.ratingRow}>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((star) => (
              <MaterialIcons
                key={star}
                name="star"
                size={12}
                color={star <= Math.round(item.rating_avg) ? COLORS.starYellow : '#EADFD0'}
              />
            ))}
          </View>
          <Text style={styles.ratingCount}>({item.rating_count})</Text>
        </View>

        <View style={styles.priceRow}>
          <Text style={styles.priceText}>₹{item.price}</Text>
          {item.mrp && Number(item.mrp) > Number(item.price) ? (
            <Text style={styles.mrpText}>₹{item.mrp}</Text>
          ) : null}
          {discountPercent(item.price, item.mrp) > 0 ? (
            <Text style={styles.discountText}>{discountPercent(item.price, item.mrp)}% OFF</Text>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Only while focused, same as EcommerceScreen: this is a bottom tab, and tabs stay mounted,
          so the Orders/Profile tabs' light-content bars (white icons for their green headers) won
          otherwise -- white icons on this white page, i.e. no visible status bar. */}
      {isFocused ? <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} translucent /> : null}

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation?.goBack()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Icon name="arrow-back" size={24} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Wishlist</Text>
      </View>
      <View style={styles.headerDivider} />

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
                : backToContest(navigation) || navigation.navigate('Ecommerce'))}
            />
          )
        }
      />
    </SafeAreaView>
  );
}

const CARD_WIDTH = (width - 44) / 2;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backButton: {
    marginRight: 16,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textDark,
  },
  headerDivider: {
    height: 1,
    backgroundColor: COLORS.border,
  },

  listContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
  },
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
  emptySub: { fontSize: 14, color: COLORS.textLight, textAlign: 'center', lineHeight: 21, marginTop: 8, maxWidth: 290 },
  emptyBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 26, backgroundColor: ECOM.primary,
    borderRadius: 999, paddingVertical: 14, paddingHorizontal: 34,
  },
  emptyBtnText: { fontSize: 15, fontWeight: '700', color: '#F4ECDF', letterSpacing: 0.3 },
  columnWrapper: {
    justifyContent: 'space-between',
  },

  card: {
    width: CARD_WIDTH,
    marginBottom: 20,
  },
  imageContainer: {
    width: '100%',
    height: CARD_WIDTH * 0.9,
    borderRadius: 14,
    backgroundColor: '#EADFD0',
    position: 'relative',
    overflow: 'hidden',
  },
  productImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  heartButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowColor: '#2B1A1F',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
  },

  detailsContainer: {
    paddingTop: 8,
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
    borderColor: COLORS.vegGreen,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  vegIconInner: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.vegGreen,
  },
  weightBadge: {
    backgroundColor: '#EEE4D6',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  weightText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.textDark,
  },

  titleText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textDark,
    marginBottom: 4,
  },

  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  stars: {
    flexDirection: 'row',
    marginRight: 4,
  },
  ratingCount: {
    fontSize: 10,
    color: COLORS.textLight,
  },

  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  priceText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textDark,
    marginRight: 6,
  },
  mrpText: {
    fontSize: 10,
    color: COLORS.textLight,
    textDecorationLine: 'line-through',
  },
  discountText: {
    fontSize: 10,
    fontWeight: '700',
    color: ECOM.discount,
    marginLeft: 6,
  },
});