import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import Skeleton from '../../../../../components/ui/Skeleton';

const TONE = { backgroundColor: '#EADFD0' };
const { width } = Dimensions.get('window');
const PAD = 16;
const GAP = 12;
const CARD_W = (width - PAD * 2 - GAP) / 2;

// A two-column grid of stall / product cards, drawn at the real card's size (image, name, meta, button).
export function StallGridSkeleton({ count = 4, imageHeight = 128 }) {
  return (
    <View style={styles.grid}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={styles.card}>
          <Skeleton width="100%" height={imageHeight} radius={0} style={TONE} />
          <View style={styles.cardBody}>
            <Skeleton width="70%" height={14} radius={5} style={TONE} />
            <Skeleton width="50%" height={11} radius={5} style={[TONE, styles.gapSm]} />
            <Skeleton width="100%" height={32} radius={16} style={[TONE, styles.gapMd]} />
          </View>
        </View>
      ))}
    </View>
  );
}

// A stall's product grid, at the real product card's size (photo, two name lines, price, button).
export function StallProductGridSkeleton({ count = 4 }) {
  return (
    <View style={styles.grid}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={styles.card}>
          <Skeleton width="100%" height={176} radius={0} style={TONE} />
          <View style={styles.cardBody}>
            <Skeleton width="85%" height={13} radius={5} style={TONE} />
            <Skeleton width="55%" height={13} radius={5} style={[TONE, styles.gapSm]} />
            <Skeleton width="40%" height={17} radius={5} style={[TONE, styles.gapMd]} />
            <Skeleton width="100%" height={36} radius={18} style={[TONE, styles.gapMd]} />
          </View>
        </View>
      ))}
    </View>
  );
}

// Placeholder for Exhibition Home, drawn at the size of the real screen (top bar, hero card, request
// block, filter chips, section header, two-column stall grid) so nothing jumps when the data lands.
export default function ExhibitionHomeSkeleton() {
  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <View style={styles.row}>
          <Skeleton width={40} height={40} radius={20} style={TONE} />
          <View style={{ marginLeft: 12 }}>
            <Skeleton width={130} height={18} radius={6} style={TONE} />
            <Skeleton width={90} height={9} radius={4} style={[TONE, { marginTop: 7 }]} />
          </View>
        </View>
        <Skeleton width={40} height={40} radius={20} style={TONE} />
      </View>

      <View style={styles.body}>
        <Skeleton width="100%" height={210} radius={28} style={TONE} />
        <Skeleton width={150} height={19} radius={6} style={[TONE, { marginTop: 22 }]} />
        <Skeleton width="100%" height={64} radius={20} style={[TONE, { marginTop: 14 }]} />
        <View style={styles.chips}>
          <Skeleton width={88} height={34} radius={17} style={TONE} />
          <Skeleton width={110} height={34} radius={17} style={TONE} />
          <Skeleton width={96} height={34} radius={17} style={TONE} />
        </View>
        <View style={styles.sectionRow}>
          <Skeleton width={160} height={19} radius={6} style={TONE} />
          <Skeleton width={120} height={30} radius={15} style={TONE} />
        </View>
        <StallGridSkeleton />
      </View>
    </View>
  );
}

// Stall page: stall banner, chips and the product grid.
export function StallPageSkeleton() {
  return (
    <View>
      <Skeleton width="100%" height={196} radius={28} style={[TONE, { marginBottom: 14 }]} />
      <View style={styles.chips}>
        <Skeleton width={80} height={34} radius={17} style={TONE} />
        <Skeleton width={104} height={34} radius={17} style={TONE} />
      </View>
      <StallProductGridSkeleton />
    </View>
  );
}

// Product detail inside a stall: hero photo, title, price, size chips, text lines and the footer bar.
export function ExhibitionProductSkeleton({ bottomInset = 0 }) {
  return (
    <View style={{ flex: 1, backgroundColor: '#F4ECDF' }}>
      <Skeleton width="100%" height={400} radius={0} style={[TONE, { borderBottomLeftRadius: 32, borderBottomRightRadius: 32 }]} />
      <View style={{ paddingHorizontal: 20, paddingTop: 24 }}>
        <Skeleton width="80%" height={24} radius={6} style={TONE} />
        <Skeleton width="45%" height={13} radius={5} style={[TONE, { marginTop: 12 }]} />
        <Skeleton width={150} height={30} radius={6} style={[TONE, { marginTop: 18 }]} />
        <View style={[styles.chips, { marginTop: 22 }]}>
          <Skeleton width={84} height={40} radius={20} style={TONE} />
          <Skeleton width={84} height={40} radius={20} style={TONE} />
          <Skeleton width={84} height={40} radius={20} style={TONE} />
        </View>
        <Skeleton width="100%" height={13} radius={5} style={[TONE, { marginTop: 24 }]} />
        <Skeleton width="94%" height={13} radius={5} style={[TONE, { marginTop: 10 }]} />
        <Skeleton width="68%" height={13} radius={5} style={[TONE, { marginTop: 10 }]} />
      </View>
      <View style={[styles.productFooter, { paddingBottom: Math.max(bottomInset, 16) }]}>
        <View style={{ flex: 1 }}>
          <Skeleton width={90} height={20} radius={6} style={TONE} />
          <Skeleton width={120} height={10} radius={4} style={[TONE, { marginTop: 8 }]} />
        </View>
        <Skeleton width={150} height={48} radius={24} style={TONE} />
      </View>
    </View>
  );
}

// My exhibitions: stacked exhibition cards (title + status pill, dates, role chips).
export function ExhibitionCardsSkeleton({ count = 3 }) {
  return (
    <View style={{ padding: PAD, gap: 12 }}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={[styles.card, { width: '100%', padding: 16, borderRadius: 22 }]}>
          <View style={styles.row}>
            <Skeleton width="62%" height={17} radius={6} style={TONE} />
            <View style={{ flex: 1 }} />
            <Skeleton width={70} height={22} radius={11} style={TONE} />
          </View>
          <Skeleton width="48%" height={12} radius={5} style={[TONE, { marginTop: 12 }]} />
          <View style={[styles.row, { marginTop: 14, gap: 8 }]}>
            <Skeleton width={64} height={22} radius={11} style={TONE} />
            <Skeleton width={72} height={22} radius={11} style={TONE} />
          </View>
        </View>
      ))}
    </View>
  );
}

// Add my stall: the "choose a store" list while the user's stores load.
export function StoreChoicesSkeleton({ count = 3 }) {
  return (
    <View style={{ gap: 10, marginTop: 8 }}>
      <Skeleton width={150} height={14} radius={5} style={TONE} />
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={[styles.card, { width: '100%', flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 18, gap: 12 }]}>
          <Skeleton width={22} height={22} radius={11} style={TONE} />
          <Skeleton width="60%" height={14} radius={5} style={TONE} />
        </View>
      ))}
      <Skeleton width="100%" height={48} radius={24} style={[TONE, { marginTop: 10 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F4ECDF' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: PAD, paddingTop: 8, paddingBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center' },
  body: { paddingHorizontal: PAD, paddingTop: 4 },
  chips: { flexDirection: 'row', gap: 8, marginTop: 16, marginBottom: 4 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: GAP },
  card: { width: CARD_W, backgroundColor: '#FFFFFF', borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: '#EADFD0' },
  cardBody: { padding: 12 },
  productFooter: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: '#FFFFFF', paddingHorizontal: 20, paddingTop: 14, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  gapSm: { marginTop: 8 },
  gapMd: { marginTop: 12 },
});
