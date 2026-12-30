import React from "react";
import { View, StyleSheet, Dimensions } from "react-native";
import Skeleton from "../../../components/ui/Skeleton";
import { spacing, radius } from "../../../theme";

// Placeholders drawn at the size of the real Orders card and Wishlist card, so nothing shifts
// when the data lands.
const TONE = { backgroundColor: "#EADFD0" };
const CARD_WIDTH = (Dimensions.get("window").width - 44) / 2;

// Mirrors CategoryGrid (wide-tile row, then four across) plus the banner slot after the first
// section, so the home screen doesn't jump when categories land.
const HOME_ROWS = [
  { weights: [1.75, 1, 1.05], height: 122 },
  { weights: [1.1, 1, 1, 1], height: 108 },
];
const HOME_GAP = spacing.s + 2;

export function HomeSkeleton() {
  const bannerHeight = (Dimensions.get("window").width - spacing.m * 2) / 2.2;
  return (
    <View>
      {[0, 1].map((s) => (
        <View key={s}>
          <View style={styles.homeSection}>
            <Skeleton width={150} height={22} style={[TONE, styles.homeTitle]} />
            {HOME_ROWS.map((row, r) => (
              <View key={r} style={styles.homeRow}>
                {row.weights.map((w, i) => (
                  <Skeleton
                    key={i}
                    height={row.height}
                    radius={radius.l}
                    style={[TONE, { flex: w }]}
                  />
                ))}
              </View>
            ))}
          </View>
          {s === 0 ? (
            <Skeleton
              width="100%"
              height={bannerHeight}
              radius={radius.l}
              style={[TONE, styles.homeBanner]}
            />
          ) : null}
        </View>
      ))}
    </View>
  );
}

export function OrderCardsSkeleton({ rows = 3 }) {
  return (
    <View>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.orderCard}>
          <View style={styles.orderTop}>
            <Skeleton width={64} height={64} radius={8} style={TONE} />
            <View style={styles.orderInfo}>
              <Skeleton width={70} height={11} style={TONE} />
              <Skeleton width="80%" height={16} style={TONE} />
              <Skeleton width={96} height={24} radius={999} style={TONE} />
            </View>
          </View>
          <View style={styles.orderMiddle}>
            <View style={styles.gap6}>
              <Skeleton width={80} height={11} style={TONE} />
              <Skeleton width={130} height={14} style={TONE} />
            </View>
            <View style={[styles.gap6, styles.right]}>
              <Skeleton width={84} height={11} style={TONE} />
              <Skeleton width={90} height={14} style={TONE} />
            </View>
          </View>
          <Skeleton width="100%" height={42} radius={8} style={TONE} />
        </View>
      ))}
    </View>
  );
}

// Mirrors SwitchOrganization's orgCard row (logo box + name/location/tags + action pill on the
// right), at the same size, so My Organizations doesn't jump when the list lands.
export function MyOrgsSkeleton({ rows = 3 }) {
  return (
    <View style={styles.orgList}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.orgCard}>
          <Skeleton width={58} height={58} radius={8} style={TONE} />
          <View style={styles.orgInfo}>
            <Skeleton width="70%" height={13} style={TONE} />
            <Skeleton width="45%" height={11} style={TONE} />
            <Skeleton width="55%" height={10} style={TONE} />
          </View>
          <Skeleton width={64} height={26} radius={14} style={TONE} />
        </View>
      ))}
    </View>
  );
}

// Mirrors CheckoutScreen's cart item card, address card and bill details card, at their real
// heights, so checkout doesn't jump once the org's payment settings land.
export function CheckoutSkeleton() {
  return (
    <View style={styles.checkoutWrap}>
      {[0, 1].map((i) => (
        <View key={i} style={styles.checkoutCartCard}>
          <Skeleton width={64} height={64} radius={8} style={TONE} />
          <View style={styles.orderInfo}>
            <Skeleton width="75%" height={13} style={TONE} />
            <Skeleton width="40%" height={11} style={TONE} />
            <Skeleton width={90} height={28} radius={8} style={TONE} />
          </View>
        </View>
      ))}
      <Skeleton width="100%" height={52} radius={12} style={[TONE, styles.checkoutBlock]} />
      <Skeleton width="100%" height={52} radius={12} style={[TONE, styles.checkoutBlock]} />
      <Skeleton width="100%" height={150} radius={12} style={[TONE, styles.checkoutBlock]} />
    </View>
  );
}

// Mirrors ProductDetailScreen: 320px hero image, title / seller, price, size chips, description
// lines and the fixed footer bar, so the page doesn't jump when the product lands.
export function ProductDetailSkeleton({ bottomInset = 0 }) {
  return (
    <View style={styles.pdWrap}>
      <Skeleton width="100%" height={320} radius={0} style={TONE} />
      <View style={styles.pdContent}>
        <Skeleton width="75%" height={20} style={TONE} />
        <Skeleton width="40%" height={12} style={TONE} />
        <Skeleton width={70} height={15} style={[TONE, styles.pdSpaced]} />
        <Skeleton width={140} height={28} style={TONE} />
        <Skeleton width={170} height={14} style={[TONE, styles.pdSpaced]} />
        <View style={styles.pdChips}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} width={92} height={52} radius={10} style={TONE} />
          ))}
        </View>
        <Skeleton width="100%" height={12} style={[TONE, styles.pdSpaced]} />
        <Skeleton width="95%" height={12} style={TONE} />
        <Skeleton width="60%" height={12} style={TONE} />
      </View>
      <View style={[styles.pdFooter, { paddingBottom: Math.max(bottomInset, 16) }]}>
        <View style={styles.pdFooterPrice}>
          <Skeleton width={90} height={20} style={TONE} />
          <Skeleton width={130} height={10} style={TONE} />
        </View>
        <Skeleton width={140} height={48} radius={8} style={TONE} />
      </View>
    </View>
  );
}

export function WishlistGridSkeleton({ rows = 3 }) {
  return (
    <View style={styles.grid}>
      {Array.from({ length: rows * 2 }, (_, i) => (
        <View key={i} style={styles.wishCard}>
          <Skeleton width="100%" height={CARD_WIDTH / 0.78} radius={16} style={TONE} />
          <View style={styles.wishLines}>
            <Skeleton width={56} height={16} radius={4} style={TONE} />
            <Skeleton width="85%" height={12} style={TONE} />
            <Skeleton width="55%" height={10} style={TONE} />
            <Skeleton width="40%" height={14} style={TONE} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  homeSection: { marginBottom: spacing.l },
  homeTitle: { marginBottom: spacing.m },
  homeRow: { flexDirection: "row", gap: HOME_GAP, marginBottom: HOME_GAP },
  homeBanner: { marginBottom: 24 },
  orderCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#EADFD0",
    padding: 16,
    marginBottom: 16,
    backgroundColor: "#FFFFFF",
  },
  orderTop: { flexDirection: "row", marginBottom: 16 },
  orderInfo: { flex: 1, marginLeft: 16, gap: 8 },
  orderMiddle: { flexDirection: "row", justifyContent: "space-between", marginBottom: 16 },
  gap6: { gap: 6 },
  right: { alignItems: "flex-end" },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  wishCard: { width: CARD_WIDTH, marginBottom: 20 },
  wishLines: { paddingTop: 8, gap: 6 },

  orgList: { gap: 10 },
  orgCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: "#EEE4D6",
    gap: 12,
  },
  orgInfo: { flex: 1, gap: 6 },

  checkoutWrap: { gap: 16, paddingTop: spacing.s },
  checkoutCartCard: {
    flexDirection: "row",
    gap: 16,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#EADFD0",
    padding: 16,
  },
  checkoutBlock: { marginTop: 0 },

  pdWrap: { flex: 1 },
  pdContent: { paddingHorizontal: 16, paddingTop: 16, gap: 8 },
  pdSpaced: { marginTop: 10 },
  pdChips: { flexDirection: "row", gap: 10, marginTop: 2 },
  pdFooter: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderColor: "#EADFD0",
  },
  pdFooterPrice: { gap: 6 },
});
