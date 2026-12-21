import React from 'react';
import { View, StyleSheet } from 'react-native';
import Skeleton from '../../components/ui/Skeleton';
import { C, FULL_COVER_H } from './DiscoverUi';

// One rail card, drawn empty at the real card's size (ItemCard: 220 wide, cover, title, two meta
// lines, button) so nothing jumps when the data lands.
export function CardSkeleton({ width = 236, coverHeight = 132 }) {
  return (
    <View style={[styles.card, { width }]}>
      <Skeleton width="100%" height={coverHeight} radius={16} />
      <Skeleton width="75%" height={14} style={{ marginTop: 12 }} />
      <Skeleton width="55%" height={11} style={{ marginTop: 8 }} />
      <Skeleton width="45%" height={11} style={{ marginTop: 6 }} />
      <Skeleton width="100%" height={34} radius={12} style={{ marginTop: 10 }} />
    </View>
  );
}

// Exhibitions / Contests list while it loads: full-width cards at the real card's size.
export function ListSkeleton({ count = 3, coverHeight = FULL_COVER_H }) {
  return (
    <View style={{ flex: 1, padding: 16, gap: 14 }}>
      {Array.from({ length: count }).map((_, i) => <CardSkeleton key={i} width="100%" coverHeight={coverHeight} />)}
    </View>
  );
}

function RailSkeleton() {
  return (
    <View style={{ marginTop: 22 }}>
      <View style={styles.head}>
        <Skeleton width={170} height={18} />
        <Skeleton width={140} height={11} style={{ marginTop: 8 }} />
      </View>
      <View style={styles.rail}>
        <CardSkeleton />
        <CardSkeleton />
      </View>
    </View>
  );
}

// Discovery Home while its first payload is in flight: featured banner + two rails.
export function DiscoverHomeSkeleton() {
  return (
    <View>
      <View style={styles.featured}>
        <Skeleton width={110} height={16} radius={99} />
        <Skeleton width="70%" height={22} style={{ marginTop: 14 }} />
        <Skeleton width="55%" height={12} style={{ marginTop: 10 }} />
        <Skeleton width={120} height={34} radius={12} style={{ marginTop: 14 }} />
      </View>
      <RailSkeleton />
      <RailSkeleton />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.white, borderRadius: 22, padding: 10, borderWidth: 1, borderColor: C.mist },
  head: { paddingHorizontal: 16 },
  rail: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 10 },
  featured: { marginHorizontal: 16, marginTop: 18, borderRadius: 22, padding: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.mist },
});
