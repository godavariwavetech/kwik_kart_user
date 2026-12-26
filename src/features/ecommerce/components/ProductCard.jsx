import React from "react";
import { View, Text, Image, StyleSheet } from "react-native";
import Icon from "react-native-vector-icons/Ionicons";
import Press from "../../../components/ui/Press";
import { colors, spacing, radius, elevation } from "../../../theme";
import { ECOM } from "../palette";
import NotServiceableBadge from "./NotServiceableBadge";

const STAR_SLOTS = [0, 1, 2, 3, 4];

// Same formula as ProductDetailScreen's discountPercent -- computed from price/mrp here rather
// than trusted off any backend-supplied label, so it comes out right regardless of which
// surface (manual add, bulk Excel import, vendor app) the product's price/mrp were set from.
function discountPercent(price, mrp) {
  const p = Number(price);
  const m = Number(mrp);
  if (!m || m <= p) return 0;
  return Math.round(((m - p) / m) * 100);
}

// Grocery-style product tile (Blinkit/Zepto pattern): image with a wishlist toggle and an
// optional ribbon badge, an ADD button that overlaps the image/body seam, then a stock dot
// + weight, name, rating and price. `qty > 0` swaps ADD for a −/qty/+ stepper so the same
// card doubles as the cart control — no separate "added" screen state to keep in sync.
export default function ProductCard({
  image,
  badge,
  tag,
  name,
  weightLabel,
  rating = 0,
  reviewCount,
  price,
  mrp,
  inWishlist = false,
  onToggleWishlist,
  qty = 0,
  onAdd,
  onIncrement,
  onDecrement,
  notServiceable = false, // delivery serviceability (2026-10-05): badge + inert ADD
  outOfStock = false, // no stock (2026-12): "Out of Stock" label + inert ADD, separate from Not Deliverable
  stockLimitReached = false, // in cart already up to the stock: + inert
  onPress,
  style,
}) {
  const Container = onPress ? Press : View;
  const off = discountPercent(price, mrp);
  return (
    <Container style={[styles.card, style]} scale={0.98} onPress={onPress} testID="product-card">
      <View style={styles.imageWrap}>
        <Image source={image} style={styles.image} resizeMode="cover" />

        {badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        ) : null}

        <Press
          style={styles.wishlist}
          borderless
          scale={0.85}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={onToggleWishlist}
        >
          <Icon
            name={inWishlist ? "heart" : "heart-outline"}
            size={14}
            color={inWishlist ? colors.primary : "#7D6F70"}
          />
        </Press>

        <View style={styles.addWrap}>
          {qty > 0 ? (
            <View style={styles.stepper}>
              <Press style={styles.stepperBtn} scale={0.9} onPress={onDecrement}>
                <Text style={styles.stepperBtnText}>−</Text>
              </Press>
              <Text style={styles.stepperQty}>{qty}</Text>
              <Press
                style={[styles.stepperBtn, (notServiceable || outOfStock || stockLimitReached) && styles.stepperBtnDisabled]}
                scale={0.9}
                disabled={notServiceable || outOfStock || stockLimitReached}
                onPress={onIncrement}
              >
                <Text style={styles.stepperBtnText}>+</Text>
              </Press>
            </View>
          ) : (
            <Press
              style={[styles.addBtn, (notServiceable || outOfStock) && styles.addBtnDisabled]}
              scale={0.94}
              disabled={notServiceable || outOfStock}
              onPress={onAdd}
            >
              <Text style={[styles.addBtnText, (notServiceable || outOfStock) && styles.addBtnTextDisabled]}>
                {outOfStock ? "SOLD OUT" : "ADD"}
              </Text>
            </Press>
          )}
        </View>
      </View>

      {weightLabel ? (
        <View style={styles.weightRow}>
          <View style={styles.stockDot} />
          <Text style={styles.weightText}>{weightLabel}</Text>
        </View>
      ) : null}

      {tag ? (
        <View style={styles.tagWrap}>
          <Text style={styles.tagText} numberOfLines={1}>
            {tag}
          </Text>
        </View>
      ) : null}

      <Text style={styles.name} numberOfLines={2}>
        {name}
      </Text>
      {outOfStock ? <Text style={styles.outOfStock}>Out of Stock</Text> : null}
      {notServiceable ? <NotServiceableBadge item={{ is_serviceable: 0 }} style={styles.notServiceable} /> : null}

      {rating > 0 ? (
        <View style={styles.ratingRow}>
          {STAR_SLOTS.map((i) => (
            <Icon
              key={i}
              name={i < Math.round(rating) ? "star" : "star-outline"}
              size={11}
              color={colors.gold}
              style={styles.star}
            />
          ))}
          {reviewCount ? (
            <Text style={styles.reviewCount}>({reviewCount.toLocaleString()})</Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.priceRow}>
        <Text style={styles.price}>₹{price}</Text>
        {mrp && mrp > price ? <Text style={styles.mrp}>₹{mrp}</Text> : null}
        {off > 0 ? <Text style={styles.discount}>{off}% OFF</Text> : null}
      </View>
    </Container>
  );
}

const ADD_W = 60;

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.l,
    padding: 8,
    ...elevation.soft,
  },
  // Not clipped — the ADD button/stepper is anchored to this wrapper's bottom edge and is
  // meant to spill half onto the image, half onto the card body below it.
  imageWrap: { aspectRatio: 1 },
  image: { width: "100%", height: "100%", borderRadius: radius.s, backgroundColor: colors.surface },

  badge: {
    position: "absolute",
    top: 8,
    left: 0,
    backgroundColor: colors.primary,
    borderTopLeftRadius: radius.s,
    borderBottomRightRadius: radius.s,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: { fontSize: 9, fontWeight: "700", color: "#F1E3E7", textTransform: "capitalize" },

  wishlist: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 14,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
    ...elevation.low,
  },

  // Half on the photo, half on the card body — the seam is what makes it read as the
  // primary action instead of just another label floating on the image.
  addWrap: { position: "absolute", right: 8, bottom: -14, width: ADD_W, alignItems: "center" },
  addBtn: {
    width: ADD_W,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.bg,
    borderRadius: radius.s,
    paddingVertical: 6,
    alignItems: "center",
    overflow: "hidden",
    ...elevation.low,
  },
  addBtnText: { fontSize: 12, fontWeight: "700", color: colors.primary, letterSpacing: 0.3 },
  addBtnDisabled: { borderColor: "#B3A6A1", backgroundColor: "#EEE4D6" },
  addBtnTextDisabled: { color: "#B3A6A1" },
  notServiceable: { marginTop: 4, marginBottom: 0 },
  outOfStock: { marginTop: 4, fontSize: 11, fontWeight: "700", color: "#B3402F" },
  stepper: {
    width: ADD_W,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primary,
    borderRadius: radius.s,
    paddingVertical: 4,
    paddingHorizontal: 6,
    overflow: "hidden",
    ...elevation.low,
  },
  stepperBtn: { paddingHorizontal: 2 },
  // Not serviceable (2026-10-05): + is inert -- more of an item that can't be delivered helps nobody; − / Remove still work.
  stepperBtnDisabled: { opacity: 0.35 },
  stepperBtnText: { fontSize: 14, fontWeight: "700", color: "#F4ECDF", lineHeight: 16 },
  stepperQty: { fontSize: 12, fontWeight: "700", color: "#F4ECDF" },

  weightRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: spacing.s + 6,
  },
  stockDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.success,
  },
  weightText: { fontSize: 11, color: colors.textMuted },

  // Brand/source pill (e.g. "Suguna Chicken") — sits between the weight row and the
  // product name on the bulk-order and category-grid cards.
  tagWrap: {
    alignSelf: "flex-start",
    backgroundColor: colors.primary,
    borderRadius: radius.s,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 5,
    maxWidth: "100%",
  },
  tagText: { fontSize: 10, fontWeight: "700", color: "#FFFFFF" },

  name: { fontSize: 13, fontWeight: "600", color: colors.text, marginTop: 4, lineHeight: 17 },

  ratingRow: { flexDirection: "row", alignItems: "center", marginTop: 4 },
  star: { marginRight: 1 },
  reviewCount: { fontSize: 10.5, color: colors.textMuted, marginLeft: 4 },

  priceRow: { flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 5 },
  price: { fontSize: 15, fontWeight: "700", color: colors.text },
  mrp: {
    fontSize: 11,
    color: colors.textMuted,
    textDecorationLine: "line-through",
  },
  discount: { fontSize: 11, fontWeight: "700", color: ECOM.discount },
});
