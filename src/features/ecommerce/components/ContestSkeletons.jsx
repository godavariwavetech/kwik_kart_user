import React from 'react';
import { View, StyleSheet } from 'react-native';
import Skeleton from '../../../components/ui/Skeleton';

// Placeholders for the Fashion Contest screens, drawn at the size of the real cards so nothing
// shifts when the data lands.

// A contest card from the user's contest list (banner, title, lines, button).
export function ContestCardsSkeleton({ rows = 3, style }) {
  return (
    <View style={[styles.list, style]}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.card}>
          <Skeleton width="100%" height={150} radius={14} />
          <View style={styles.body}>
            <Skeleton width="60%" height={18} />
            <Skeleton width="90%" height={11} />
            <Skeleton width="40%" height={12} />
            <Skeleton width="70%" height={12} />
            <Skeleton width="100%" height={46} radius={12} style={{ marginTop: 6 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

// A contest page (hero, stat row, leaderboard-style rows) for detail / dashboard / scoreboard screens.
export function ContestPageSkeleton({ rows = 4 }) {
  return (
    <View style={styles.page}>
      <Skeleton width="100%" height={130} radius={16} />
      <Skeleton width={140} height={16} style={{ marginTop: 6 }} />
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.row}>
          <Skeleton width={44} height={44} radius={22} />
          <View style={{ flex: 1, gap: 8 }}>
            <Skeleton width="55%" height={13} />
            <Skeleton width="35%" height={10} />
          </View>
          <Skeleton width={40} height={14} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 16 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: '#F3E6EA', padding: 10 },
  body: { paddingHorizontal: 6, paddingTop: 14, paddingBottom: 6, gap: 10 },
  page: { padding: 16, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12 },
});
