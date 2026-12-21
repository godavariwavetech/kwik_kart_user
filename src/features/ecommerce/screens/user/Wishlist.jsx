import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  StatusBar,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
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
  background: '#FFFFFF',
  textDark: '#262522',
  textLight: '#77736D',
  border: '#EAE3D8',
  vegGreen: '#B69562',
  starYellow: '#B69562',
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

export default function WishlistScreen({ navigation, route }) {
  const activeOrgId = useSelector((s) => s.auth.activeOrgId);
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
                color={star <= Math.round(item.rating_avg) ? COLORS.starYellow : '#EAE3D8'}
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
        contentContainerStyle={styles.listContent}
        columnWrapperStyle={styles.columnWrapper}
        ListEmptyComponent={
          items === null ? (
            <WishlistGridSkeleton />
          ) : (
            <Text style={styles.emptyText}>Your wishlist is empty.</Text>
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
  emptyText: { textAlign: 'center', color: COLORS.textLight, marginTop: 48, fontSize: 13 },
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
    backgroundColor: '#EAE3D8',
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
    shadowColor: '#262522',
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
    backgroundColor: '#F3F3F1',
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