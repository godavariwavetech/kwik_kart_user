import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  Image,
  TouchableOpacity,
  StatusBar,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import useStoreAccess from '../../../../hooks/useStoreAccess';
import { showToast } from '../../toast';
import * as productsApi from '../../../../api/endpoints/products';
import { resolveImage } from '../../imageUrl';
import { ECOM } from '../../palette';
import { reviewBadge } from '../../productReview';

const { width } = Dimensions.get('window');

const COLORS = {
  primaryGreen: ECOM.primary,
  textDark: '#1A1A1A',
  textLight: '#666666',
  border: '#E0E0E0',
  background: '#FFFFFF',
  imageBg: '#EEEEEE',
  offBlue: ECOM.discount,
  activeBg: '#E6F4EA',
  activeText: '#1E7B34',
  inactiveBg: '#FBE7E7',
  inactiveText: '#C23B3B',
};

function discountPercent(price, mrp) {
  const p = Number(price);
  const m = Number(mrp);
  if (!m || m <= p) return 0;
  return Math.round(((m - p) / m) * 100);
}

function StatusBadge({ active, style }) {
  return (
    <View style={[styles.statusBadge, { backgroundColor: active ? COLORS.activeBg : COLORS.inactiveBg }, style]}>
      <Text style={[styles.statusBadgeText, { color: active ? COLORS.activeText : COLORS.inactiveText }]}>
        {active ? 'Active' : 'Inactive'}
      </Text>
    </View>
  );
}

// Same visual language as the customer-facing ProductDetailScreen.jsx (screens/user) — full-bleed
// image carousel, big price block, variant chips — with the purchase footer swapped for an
// admin Active/Inactive action and an Edit icon in place of the wishlist heart. Reached from
// ManageProducts.jsx with `{ product, orgId }`; `product` is a list-row snapshot for the first
// paint, refetched (full detail + images + variants) on every focus so an edit made from
// ProductFormAdmin, or the status toggle below, shows up immediately.
export default function ProductDetailsAdminScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const orgId = route.params?.orgId;
  // Store staff (2026-11-02): Edit and Make Active/Inactive follow the role's Products actions.
  const { can } = useStoreAccess(orgId);
  const productId = route.params?.product?.id;
  const [product, setProduct] = useState(route.params?.product || null);
  const [toggling, setToggling] = useState(false);
  const [activeImage, setActiveImage] = useState(0);

  const reload = useCallback(() => {
    if (!productId) return;
    productsApi.get(productId).then((r) => setProduct(r.data.product)).catch((e) => showToast(e.message));
  }, [productId]);
  useFocusEffect(reload);

  const toggleStatus = async () => {
    setToggling(true);
    const next = product.is_available ? 0 : 1;
    try {
      await productsApi.updateStatus(product.id, next);
      setProduct((cur) => ({ ...cur, is_available: next }));
      showToast(next ? 'Product marked Active' : 'Product marked Inactive');
    } catch (e) {
      showToast(e.message);
    } finally {
      setToggling(false);
    }
  };

  if (!product) return <View style={styles.container} />;

  const off = discountPercent(product.price, product.mrp);
  const review = reviewBadge(product.master_review_status);
  const images = product.images && product.images.length > 0 ? product.images : [{ id: 'none' }];
  // Variants are read-only here — shown as plain info chips. As on the customer screen, the
  // product's own default pack (price/weight_label on the product row, never in
  // ecommerce_product_variants_t) is always the first chip, alongside any quantity variants;
  // it used to be dropped as soon as one variant existed (2 kg default + 1 kg variant showed 1 kg only).
  const chips = [
    { id: 'pack', name: product.weight_label || 'Default', price: product.price },
    ...(product.variants || []),
  ];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />

      <ScrollView showsVerticalScrollIndicator={false} style={styles.scrollArea}>
        <View style={styles.heroContainer}>
          {images[0].id !== 'none' ? (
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
          ) : (
            <View style={[styles.heroImage, styles.heroFallback]}>
              <Icon name="image-outline" size={40} color="#B0B0B0" />
            </View>
          )}

          <SafeAreaView edges={['top']} style={styles.headerOverlay}>
            <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.goBack()}>
              <Icon name="arrow-back" size={24} color="#1A1A1A" />
            </TouchableOpacity>
            {can('products', 'edit') ? (
              <TouchableOpacity
                style={styles.iconBtn}
                onPress={() => navigation.navigate('ProductFormAdmin', { product, orgId })}
              >
                <Icon name="create-outline" size={22} color="#1A1A1A" />
              </TouchableOpacity>
            ) : null}
          </SafeAreaView>

          <StatusBadge active={!!product.is_available} style={styles.heroStatus} />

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
          {review ? (
            <View style={[styles.reviewBadge, { backgroundColor: review.bg }]}>
              <Text style={[styles.reviewBadgeText, { color: review.color }]}>{review.text}</Text>
            </View>
          ) : null}
          {product.brand ? <Text style={styles.soldBy}>Brand: {product.brand}</Text> : null}
          {product.vendor_name ? <Text style={styles.soldBy}>Sold by {product.vendor_name}</Text> : null}

          {off > 0 ? <Text style={styles.offText}>{off}% OFF</Text> : null}
          <View style={styles.priceRow}>
            {product.mrp && Number(product.mrp) > Number(product.price) ? (
              <Text style={styles.mrpText}>₹{product.mrp}</Text>
            ) : null}
            <Text style={styles.priceText}>₹{product.price}</Text>
          </View>

          <Text style={styles.quantityHeading}>
            Category: <Text style={styles.quantityValue}>{product.category_name}</Text>
            {product.subcategory_name ? <Text style={styles.quantityValue}> • {product.subcategory_name}</Text> : null}
          </Text>
          {product.weight_label || chips.length > 1 ? (
            <View style={styles.chipsRow}>
              {chips.map((chip) => (
                <View key={chip.id} style={styles.chip}>
                  <Text style={styles.chipName}>{chip.name}</Text>
                  {chip.price ? <Text style={styles.chipUnit}>₹{chip.price}</Text> : null}
                </View>
              ))}
            </View>
          ) : null}

          {product.description ? <Text style={styles.description}>{product.description}</Text> : null}

          <View style={styles.infoSection}>
            <Text style={styles.infoTitle}>Seller & Stock</Text>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Seller</Text>
              <Text style={styles.infoValue}>{product.vendor_name}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Stock</Text>
              <Text style={styles.infoValue}>{product.stock_qty}</Text>
            </View>
          </View>
        </View>

        <View style={styles.bottomSpacer} />
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.footerPriceCol}>
          <View style={styles.footerPriceRow}>
            <Text style={styles.footerPrice}>₹{product.price}</Text>
            {product.mrp && Number(product.mrp) > Number(product.price) ? (
              <Text style={styles.footerMrp}>₹{product.mrp}</Text>
            ) : null}
          </View>
          <StatusBadge active={!!product.is_available} />
        </View>
        {can('products', 'update_status') ? (
          <TouchableOpacity
            style={[styles.statusBtn, { backgroundColor: product.is_available ? COLORS.inactiveText : COLORS.activeText }]}
            activeOpacity={0.9}
            onPress={toggleStatus}
            disabled={toggling}
          >
            {toggling ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.statusBtnText}>{product.is_available ? 'Make Inactive' : 'Make Active'}</Text>
            )}
          </TouchableOpacity>
        ) : null}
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
  heroFallback: { alignItems: 'center', justifyContent: 'center' },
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
  heroStatus: { position: 'absolute', left: 12, bottom: 14 },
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

  statusBadge: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5, elevation: 2 },
  statusBadgeText: { fontSize: 11, fontWeight: '700' },
  reviewBadge: { alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  reviewBadgeText: { fontSize: 11, fontWeight: '700' },

  contentPadding: { paddingHorizontal: 16, paddingTop: 16 },
  productTitle: { fontSize: 18, fontWeight: '700', color: COLORS.textDark },
  soldBy: { fontSize: 12, color: COLORS.textLight, marginTop: 4 },
  offText: { fontSize: 15, fontWeight: '700', color: COLORS.offBlue, marginTop: 12 },
  priceRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 18 },
  mrpText: {
    fontSize: 20,
    color: COLORS.textLight,
    textDecorationLine: 'line-through',
    marginRight: 10,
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
  chipName: { fontSize: 15, fontWeight: '700', color: COLORS.textDark },
  chipUnit: { fontSize: 10, color: COLORS.textLight, marginTop: 3 },

  description: { fontSize: 12, color: COLORS.textLight, lineHeight: 18, marginBottom: 24 },

  infoSection: { marginBottom: 24 },
  infoTitle: { fontSize: 13, fontWeight: '700', color: COLORS.textDark, marginBottom: 10 },
  infoRow: { flexDirection: 'row', marginBottom: 8 },
  infoLabel: { width: 90, fontSize: 12, color: COLORS.textLight },
  infoValue: { flex: 1, fontSize: 12, fontWeight: '600', color: COLORS.textDark },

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
  footerPriceRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  footerPrice: { fontSize: 18, fontWeight: 'bold', color: COLORS.textDark, marginRight: 8 },
  footerMrp: { fontSize: 12, color: COLORS.textLight, textDecorationLine: 'line-through' },
  statusBtn: {
    borderRadius: 8,
    paddingHorizontal: 24,
    paddingVertical: 14,
    marginLeft: 16,
  },
  statusBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
