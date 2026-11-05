import React from 'react';
import { View, StyleSheet } from 'react-native';
import Skeleton from '../../../../../components/ui/Skeleton';

// Loading placeholders for the seller module (2026-11-06) -- drawn at the size of the real
// VendorHome / VendorDetails / VendorProducts cards so nothing shifts when the data lands.
// Built on the app's shared shimmer Skeleton (components/ui/Skeleton).
const TONE = { backgroundColor: '#EBEBEB' };
const THUMB = 56; // VendorProductsScreen THUMB_SIZE
const THUMB_GAP = 12;

// VendorHome body: store card, trial card, Today's Overview stats, Quick Actions, Recent Orders.
export function VendorHomeSkeleton() {
  return (
    <View>
      <View style={[styles.storeCard]}>
        <Skeleton width={56} height={56} radius={12} style={[TONE, styles.mr12]} />
        <View style={styles.flex}>
          <Skeleton width="55%" height={16} style={TONE} />
          <Skeleton width="40%" height={11} style={[TONE, styles.mt8]} />
          <Skeleton width="60%" height={11} style={[TONE, styles.mt8]} />
        </View>
        <Skeleton width={40} height={22} radius={11} style={TONE} />
      </View>

      <Skeleton width="100%" height={128} radius={16} style={[TONE, styles.mb24]} />

      <Skeleton width={140} height={16} style={[TONE, styles.mb12]} />
      <View style={styles.statsRow}>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={92} radius={14} style={[TONE, styles.flex]} />
        ))}
      </View>

      <Skeleton width={120} height={16} style={[TONE, styles.mb12]} />
      <View style={styles.statsRow}>
        {[0, 1].map((i) => (
          <Skeleton key={i} height={74} radius={12} style={[TONE, styles.flex]} />
        ))}
      </View>

      <Skeleton width={130} height={16} style={[TONE, styles.mb12]} />
      <VendorOrderRowsSkeleton />
    </View>
  );
}

// Recent Orders cards (also used on Home while just the orders are still loading).
export function VendorOrderRowsSkeleton({ rows = 2 }) {
  return (
    <View>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.orderCard}>
          <Skeleton width={44} height={44} radius={10} style={[TONE, styles.mr12]} />
          <View style={styles.flex}>
            <Skeleton width="45%" height={13} style={TONE} />
            <Skeleton width="30%" height={10} style={[TONE, styles.mt8]} />
          </View>
          <Skeleton width={60} height={20} radius={10} style={TONE} />
        </View>
      ))}
    </View>
  );
}

// VendorDetails body: store card, Registration Details card, PROFILE / PRODUCTS buttons.
export function VendorDetailsSkeleton() {
  return (
    <View style={styles.detailsBody}>
      <View style={styles.card}>
        <View style={styles.row}>
          <Skeleton width={44} height={44} radius={22} style={[TONE, styles.mr12]} />
          <View style={styles.flex}>
            <Skeleton width="50%" height={15} style={TONE} />
            <Skeleton width="35%" height={11} style={[TONE, styles.mt8]} />
          </View>
        </View>
        <Skeleton width="90%" height={11} style={[TONE, styles.mt12]} />
        <Skeleton width="70%" height={11} style={[TONE, styles.mt8]} />
        <View style={[styles.row, styles.between, styles.mt12]}>
          <Skeleton width="40%" height={11} style={TONE} />
          <Skeleton width={64} height={26} radius={13} style={TONE} />
        </View>
      </View>

      <View style={styles.card}>
        <View style={[styles.row, styles.between, styles.mb12]}>
          <Skeleton width={150} height={14} style={TONE} />
          <Skeleton width={80} height={24} radius={12} style={TONE} />
        </View>
        {['55%', '45%', '50%', '40%'].map((w, i) => (
          <Skeleton key={i} width={w} height={11} style={[TONE, styles.mt8]} />
        ))}
      </View>

      <View style={styles.statsRow}>
        <Skeleton height={42} radius={8} style={[TONE, styles.flex]} />
        <Skeleton height={42} radius={8} style={[TONE, styles.flex]} />
      </View>
    </View>
  );
}

// VendorProducts list rows: thumb + name/rating + switch, then price row + edit badge.
export function VendorProductRowsSkeleton({ rows = 6 }) {
  return (
    <View style={styles.listPad}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i}>
          {i > 0 ? <View style={styles.divider} /> : null}
          <View style={styles.row}>
            <Skeleton width={THUMB} height={THUMB} radius={12} style={[TONE, { marginRight: THUMB_GAP }]} />
            <View style={styles.flex}>
              <Skeleton width="65%" height={14} style={TONE} />
              <Skeleton width="25%" height={11} style={[TONE, styles.mt8]} />
            </View>
            <Skeleton width={44} height={24} radius={12} style={TONE} />
          </View>
          <View style={[styles.row, styles.between, { marginTop: 10, paddingLeft: THUMB + THUMB_GAP }]}>
            <Skeleton width={90} height={14} style={TONE} />
            <Skeleton width={80} height={22} radius={6} style={TONE} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  between: { justifyContent: 'space-between' },
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },
  mb12: { marginBottom: 12 },
  mb24: { marginBottom: 24 },
  mr12: { marginRight: 12 },
  // VendorHome storeCard
  storeCard: {
    flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#EFEFEF',
    borderRadius: 16, padding: 12, marginBottom: 20,
  },
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 24 },
  orderCard: {
    flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#EAEAEA',
    borderRadius: 12, padding: 12, marginBottom: 10,
  },
  // VendorDetails
  detailsBody: { flex: 1, padding: 16 },
  card: { borderRadius: 12, borderWidth: 1, borderColor: '#EAEAEA', padding: 14, marginBottom: 16 },
  // VendorProducts
  listPad: { padding: 16 },
  divider: { height: 1, backgroundColor: '#EAEAEA', marginVertical: 14 },
});
