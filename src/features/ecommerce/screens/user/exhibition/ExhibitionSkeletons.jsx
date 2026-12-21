import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import Skeleton from '../../../../../components/ui/Skeleton';

const TONE = { backgroundColor: '#EADFD0' };
const { width } = Dimensions.get('window');
const PAD = 16;
const GAP = 12;
const CARD_W = (width - PAD * 2 - GAP) / 2;

// Placeholder for Exhibition Home, drawn at the size of the real screen (top bar, hero card, search,
// filter chips, two-column stall grid) so nothing jumps when the data lands.
export default function ExhibitionHomeSkeleton() {
  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <Skeleton width={150} height={22} radius={6} style={TONE} />
        <View style={styles.topIcons}>
          <Skeleton width={28} height={28} radius={14} style={TONE} />
          <Skeleton width={28} height={28} radius={14} style={TONE} />
          <Skeleton width={28} height={28} radius={14} style={TONE} />
        </View>
      </View>

      <View style={styles.body}>
        <Skeleton width="100%" height={132} radius={18} style={TONE} />
        <Skeleton width="100%" height={44} radius={12} style={[TONE, styles.search]} />
        <View style={styles.chips}>
          <Skeleton width={96} height={32} radius={16} style={TONE} />
          <Skeleton width={120} height={32} radius={16} style={TONE} />
        </View>
        <Skeleton width={150} height={20} radius={6} style={[TONE, styles.title]} />
        <View style={styles.grid}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={styles.card}>
              <Skeleton width="100%" height={112} radius={0} style={TONE} />
              <View style={styles.cardBody}>
                <Skeleton width="70%" height={14} radius={5} style={TONE} />
                <Skeleton width="50%" height={11} radius={5} style={[TONE, styles.gapSm]} />
                <Skeleton width="100%" height={30} radius={9} style={[TONE, styles.gapMd]} />
              </View>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F6EBD6' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: PAD, paddingVertical: 14, backgroundColor: '#FFFFFF' },
  topIcons: { flexDirection: 'row', gap: 12 },
  body: { padding: PAD },
  search: { marginTop: 14 },
  chips: { flexDirection: 'row', gap: 8, marginTop: 12 },
  title: { marginTop: 18, marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: GAP },
  card: { width: CARD_W, backgroundColor: '#FFFFFF', borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: '#EADFD0' },
  cardBody: { padding: 10 },
  gapSm: { marginTop: 8 },
  gapMd: { marginTop: 12 },
});
