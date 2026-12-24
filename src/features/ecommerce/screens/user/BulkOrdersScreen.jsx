import React, { useCallback, useEffect, useState } from "react";
import { View, Text, FlatList, StyleSheet, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { useDispatch, useSelector } from "react-redux";
import Icon from "react-native-vector-icons/Ionicons";
import Press from "../../../../components/ui/Press";
import ProductCard from "../../components/ProductCard";
import Skeleton from "../../../../components/ui/Skeleton";
import PremiumEmpty from "../../../../components/ui/PremiumEmpty";
import { colors, spacing, radius } from "../../../../theme";
import { ECOM } from "../../palette";
import { showToast } from "../../toast";
import * as ecommerceApi from "../../../../api/endpoints/ecommerce";
import { resolveImage } from "../../imageUrl";
import { addToCartWithStoreCheck } from "../../addToCart";
import { isNotServiceable } from "../../components/NotServiceableBadge";
import { isOutOfStock, atStockLimit } from "../../stockStatus";
import {
  fetchCart,
  updateCartItemThunk,
  removeCartItemThunk,
} from "../../../../store/slices/ecommerceSlice";

// Figma reference (2026-09-16): bulk-booking catalog — a "pre booking" ribbon replaces
// the usual discount badge since these are pre-order-only quantities. Category filter
// chips are the real catalogue's categories (client, 2026-09-18) rather than a fixed
// local list, so "All" plus whatever listCategories() returns.
const ALL_FILTER = { key: "all", label: "All", icon: "apps" };

const GUTTER = spacing.m;
const GAP = spacing.s + 4;

// Real data (2026-10-05): the store's bulk-only products (bulk_only=1), the shared per-org cart
// (Redux, same as the category screen) and the server wishlist -- previously the cart and
// wishlist here were local placeholders that went nowhere, and with no org_id the product list
// always came back empty.
export default function BulkOrdersScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const dispatch = useDispatch();
  const activeOrgId = useSelector((s) => s.auth.activeOrgId);
  const orgId = route?.params?.orgId ?? activeOrgId;
  const cart = useSelector((s) => s.ecommerce.cart);
  // Buyer location -> per-product delivery serviceability.
  const userLocation = useSelector((s) => s.ecommerce.userLocation);
  const locLat = userLocation?.lat ?? null;
  const locLng = userLocation?.lng ?? null;
  const [categories, setCategories] = useState([]);
  const [activeFilter, setActiveFilter] = useState("all");
  const [products, setProducts] = useState(null); // null = loading

  const cartQtyByProduct = {};
  cart.items.forEach((it) => {
    if (!it.variant_id) cartQtyByProduct[it.product_id] = { itemId: it.id, qty: it.qty, item: it };
  });
  const cartAddressId = useSelector((s) => s.ecommerce.cartAddressId);

  // Two columns at every phone width: card width follows the live screen width instead
  // of a fixed px, so this doesn't overflow/starve on a small phone or waste space on a
  // large one (`useWindowDimensions` re-renders on rotation too, unlike `Dimensions.get`).
  const cardWidth = (width - GUTTER * 2 - GAP) / 2;

  useEffect(() => {
    ecommerceApi
      .listCategories(orgId)
      .then((res) => setCategories(res.data.categories))
      .catch((e) => showToast(e.message));
  }, [orgId]);

  useEffect(() => {
    let stale = false;
    setProducts(null);
    const params = { limit: 40, org_id: orgId, bulk_only: 1 };
    if (activeFilter !== "all") params.category_id = activeFilter;
    if (locLat != null && locLng != null) {
      params.lat = locLat;
      params.lng = locLng;
    }
    ecommerceApi
      .searchProducts(params)
      .then((res) => !stale && setProducts(res.data.products))
      .catch((e) => {
        if (stale) return;
        showToast(e.message);
        setProducts([]);
      });
    return () => {
      stale = true;
    };
  }, [activeFilter, orgId, locLat, locLng]);

  useFocusEffect(
    useCallback(() => {
      dispatch(fetchCart(orgId));
    }, [dispatch, orgId]),
  );

  const filters = [
    ALL_FILTER,
    ...categories.map((c) => ({ key: c.id, label: c.name, icon: "pricetag-outline" })),
  ];

  // Not Deliverable: once the buyer has picked a final delivery address in the cart, that address's
  // verdict (carried by the product's cart row) wins; otherwise the listing's own verdict for the
  // buyer's location. Out of Stock is a separate condition.
  const isBlockedProduct = (product, inCart) =>
    cartAddressId && inCart?.item && inCart.item.is_serviceable != null
      ? isNotServiceable(inCart.item)
      : isNotServiceable(product);

  const add = (product) =>
    isOutOfStock(product)
      ? showToast(`${product.name} is out of stock.`)
      : isBlockedProduct(product, cartQtyByProduct[product.id])
        ? showToast("This store can't deliver to your delivery location.")
        : addToCartWithStoreCheck(dispatch, { product_id: product.id, qty: 1 }, product.vendor_name);
  const changeQty = (inCart, qty) =>
    dispatch(
      qty > 0
        ? updateCartItemThunk({ itemId: inCart.itemId, qty })
        : removeCartItemThunk(inCart.itemId),
    )
      .unwrap()
      .catch((e) => showToast(typeof e === "string" ? e : e?.message || "Could not update cart"));

  // Optimistic, reverted on failure -- same as CategoryProductsScreen.toggleWishlist.
  const toggleWishlist = async (product) => {
    const next = !product.is_wishlisted;
    const set = (v) =>
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, is_wishlisted: v } : p)),
      );
    set(next);
    try {
      if (next) await ecommerceApi.addWishlist(product.id);
      else await ecommerceApi.removeWishlist(product.id);
    } catch (e) {
      set(!next);
      showToast(e.message);
    }
  };

  const skeletonCards = Array.from({ length: 6 }, (_, i) => (
    <View key={i} style={[styles.skeletonCard, { width: cardWidth }]}>
      <Skeleton width="100%" height={cardWidth} radius={radius.m} />
      <View style={styles.skeletonLines}>
        <Skeleton width={50} height={12} />
        <Skeleton width="90%" height={12} />
        <Skeleton width="60%" height={12} />
        <Skeleton width={60} height={14} />
      </View>
    </View>
  ));

  return (
    <View style={styles.root}>
      <FlatList
        data={products || []}
        keyExtractor={(p) => String(p.id)}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <>
            <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
              <Press
                style={styles.backBtn}
                borderless
                scale={0.9}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                onPress={() => navigation.goBack()}
              >
                <Icon name="chevron-back" size={22} color={colors.text} />
              </Press>
              <Text style={styles.title}>Bulk Orders</Text>
              <Press style={styles.searchPill} scale={0.96}>
                <Icon name="search" size={15} color={colors.textMuted} />
                <Text style={styles.searchPillText}>Search</Text>
              </Press>
            </View>

            <FlatList
              horizontal
              data={filters}
              keyExtractor={(c) => String(c.key)}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}
              renderItem={({ item }) => {
                const isActive = item.key === activeFilter;
                return (
                  <Press
                    style={[styles.filterChip, isActive && styles.filterChipActive]}
                    scale={0.95}
                    onPress={() => setActiveFilter(item.key)}
                  >
                    <Icon name={item.icon} size={14} color={isActive ? "#FFFFFF" : ECOM.ink} />
                    <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>
                      {item.label}
                    </Text>
                  </Press>
                );
              }}
            />
          </>
        }
        renderItem={({ item }) => {
          const inCart = cartQtyByProduct[item.id];
          return (
            <ProductCard
              style={{ width: cardWidth }}
              onPress={() => navigation.navigate("EcommerceProductDetail", { id: item.id })}
              image={{ uri: resolveImage(item.image_url) }}
              badge="pre booking"
              tag={item.try_buy?.available ? "Home Trial" : undefined}
              name={item.name}
              weightLabel={item.weight_label}
              rating={item.rating_avg}
              reviewCount={item.rating_count}
              price={item.price}
              mrp={item.mrp}
              inWishlist={!!item.is_wishlisted}
              onToggleWishlist={() => toggleWishlist(item)}
              qty={inCart?.qty || 0}
              notServiceable={isBlockedProduct(item, inCart)}
              outOfStock={isOutOfStock(item)}
              stockLimitReached={!!inCart && atStockLimit(item, inCart.qty)}
              onAdd={() => add(item)}
              onIncrement={() => changeQty(inCart, inCart.qty + 1)}
              onDecrement={() => changeQty(inCart, inCart.qty - 1)}
            />
          );
        }}
        ListEmptyComponent={
          products === null ? (
            <View style={styles.skeletonGrid}>{skeletonCards}</View>
          ) : (
            <PremiumEmpty text="No bulk-order products available right now." />
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },

  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.l,
    paddingBottom: spacing.s,
    gap: spacing.s,
  },
  backBtn: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, fontSize: 20, fontWeight: "700", color: colors.text },
  searchPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchPillText: { fontSize: 12.5, color: colors.textMuted, fontWeight: "600" },

  filterRow: { paddingHorizontal: spacing.m, paddingBottom: spacing.m, gap: spacing.s },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  filterChipActive: { backgroundColor: colors.success },
  filterChipText: { fontSize: 12, fontWeight: "600", color: ECOM.ink },
  filterChipTextActive: { color: "#FFFFFF" },

  list: { paddingHorizontal: GUTTER },
  row: { gap: GAP, marginBottom: GAP + 10 },

  skeletonGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: GAP,
  },
  skeletonCard: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.m,
    padding: 8,
    marginBottom: GAP + 10,
  },
  skeletonLines: { marginTop: 12, gap: 6 },
});
