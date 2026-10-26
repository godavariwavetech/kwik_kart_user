import React from "react";
import { View, Text, Image, StyleSheet } from "react-native";
import Icon from "react-native-vector-icons/Ionicons";
import Press from "../../../components/ui/Press";
import { colors, spacing, radius, elevation } from "../../../theme";
import { ECOM } from "../palette";

const STAR_SLOTS = [0, 1, 2, 3, 4];
const ADD_W = 46;

// The horizontal "Fast selling Products" strip card — a tighter variant of ProductCard
// (Figma grocery-home reference): "Ad" sponsor tag instead of a ribbon, the weight pill
// lives ON the photo instead of below it, and there's a discount line plus a per-unit
// price under the MRP. Different enough from ProductCard's own overlay positions that
// forcing one component to do both read as more props than card.
export default function MiniProductCard({
  image,
  isAd = false,
  name,
  weightLabel,
  rating = 0,
  reviewCount,
  discountLabel,
  price,
  mrp,
  unitPriceLabel,
  qty = 0,
  onAdd,
  onIncrement,
  onDecrement,
  onPress,
  style,
}) {
  const Container = onPress ? Press : View;
  return (
    <Container style={[styles.card, style]} scale={0.98} onPress={onPress}>
      <View style={styles.imageWrap}>
        <Image source={image} style={styles.image} resizeMode="cover" />

        {isAd ? (
          <View style={styles.adTag}>
            <Text style={styles.adTagText}>Ad</Text>
          </View>
        ) : null}

        {weightLabel ? (
          <View style={styles.weightPill}>
            <View style={styles.stockDot} />
            <Text style={styles.weightText}>{weightLabel}</Text>
          </View>
        ) : null}

        <View style={styles.addWrap}>
          {qty > 0 ? (
            <View style={styles.stepper}>
              <Press style={styles.stepperBtn} scale={0.9} onPress={onDecrement}>
                <Text style={styles.stepperBtnText}>−</Text>
              </Press>
              <Text style={styles.stepperQty}>{qty}</Text>
              <Press style={styles.stepperBtn} scale={0.9} onPress={onIncrement}>
                <Text style={styles.stepperBtnText}>+</Text>
              </Press>
            </View>
          ) : (
            <Press style={styles.addBtn} scale={0.94} onPress={onAdd}>
              <Text style={styles.addBtnText}>ADD</Text>
            </Press>
          )}
        </View>
      </View>

      <Text style={styles.name} numberOfLines={2}>
        {name}
      </Text>

      {rating > 0 ? (
        <View style={styles.ratingRow}>
          {STAR_SLOTS.map((i) => (
            <Icon
              key={i}
              name={i < Math.round(rating) ? "star" : "star-outline"}
              size={10}
              color={colors.gold}
              style={styles.star}
            />
          ))}
          {reviewCount ? (
            <Text style={styles.reviewCount}>({reviewCount.toLocaleString()})</Text>
          ) : null}
        </View>
      ) : null}

      {discountLabel ? <Text style={styles.discount}>{discountLabel}</Text> : null}

      <View style={styles.priceRow}>
        <Text style={styles.price}>₹{price}</Text>
        {mrp && mrp > price ? <Text style={styles.mrp}>MRP ₹{mrp}</Text> : null}
      </View>
      {unitPriceLabel ? <Text style={styles.unitPrice}>{unitPriceLabel}</Text> : null}
    </Container>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 132,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.m,
    padding: 8,
    ...elevation.soft,
  },
  imageWrap: { aspectRatio: 1.15 },
  image: { width: "100%", height: "100%", borderRadius: radius.s, backgroundColor: colors.surface },

  adTag: {
    position: "absolute",
    top: 6,
    left: 6,
    backgroundColor: "rgba(31,41,55,0.72)",
    borderRadius: radius.s,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  adTagText: { fontSize: 9, fontWeight: "600", color: "#FFFFFF" },

  weightPill: {
    position: "absolute",
    left: 6,
    bottom: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: colors.bg,
    borderRadius: radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 2,
    ...elevation.low,
  },
  stockDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success },
  weightText: { fontSize: 9.5, fontWeight: "600", color: colors.text },

  addWrap: { position: "absolute", right: 6, bottom: -13, width: ADD_W, alignItems: "center" },
  addBtn: {
    width: ADD_W,
    borderWidth: 1,
    borderColor: colors.success,
    backgroundColor: colors.bg,
    borderRadius: radius.s,
    paddingVertical: 5,
    alignItems: "center",
    overflow: "hidden",
    ...elevation.low,
  },
  addBtnText: { fontSize: 10.5, fontWeight: "700", color: colors.success, letterSpacing: 0.2 },
  stepper: {
    width: ADD_W,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.success,
    borderRadius: radius.s,
    paddingVertical: 3,
    paddingHorizontal: 5,
    overflow: "hidden",
    ...elevation.low,
  },
  stepperBtn: { paddingHorizontal: 1 },
  stepperBtnText: { fontSize: 12, fontWeight: "700", color: "#FFFFFF", lineHeight: 14 },
  stepperQty: { fontSize: 10.5, fontWeight: "700", color: "#FFFFFF" },

  name: { fontSize: 11.5, fontWeight: "600", color: colors.text, marginTop: spacing.s + 6, lineHeight: 15 },

  ratingRow: { flexDirection: "row", alignItems: "center", marginTop: 3 },
  star: { marginRight: 1 },
  reviewCount: { fontSize: 9.5, color: colors.textMuted, marginLeft: 3 },

  discount: { fontSize: 10.5, fontWeight: "700", color: ECOM.discount, marginTop: 3 },

  priceRow: { flexDirection: "row", alignItems: "baseline", gap: 5, marginTop: 2 },
  price: { fontSize: 13.5, fontWeight: "700", color: colors.text },
  mrp: { fontSize: 10, color: colors.textMuted, textDecorationLine: "line-through" },
  unitPrice: { fontSize: 9, color: colors.textMuted, marginTop: 1 },
});
