import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import { LightHeader } from '../user/fashionContestUserUi';
import { StatusBadge, PURPLE, boardStyles as b } from '../../components/ContestBoard';
import { ContestPageSkeleton } from '../../components/ContestSkeletons';
import { fmtRange } from '../user/fashionContestUserUi';

// Seller Mode: the Fashion Contests running at this seller's store, each opening that seller's own dashboard.
export default function VendorContestsScreen() {
  const navigation = useNavigation();
  const { orgId } = useRoute().params || {};
  const insets = useSafeAreaInsets();
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);
  const load = useCallback(
    () => contestApi.listSellerContests(orgId).then((r) => { setList(r.data.contests || []); setError(null); }).catch((e) => setError(e.message)),
    [orgId],
  );
  useFocusEffect(useCallback(() => { load(); }, [load]));
  return (
    <View style={styles.container}>
      <LightHeader title="Fashion Contest" subtitle="Seller dashboard" />
      {!list && !error ? <ContestPageSkeleton /> : (
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24 }}>
          {error ? <Text style={b.empty}>{error}</Text> : null}
          {list && !list.length ? <Text style={b.empty}>No Fashion Contest is running at your store right now.</Text> : null}
          {(list || []).map((c) => (
            <TouchableOpacity key={c.id} activeOpacity={0.85} style={[b.card, styles.item]} onPress={() => navigation.navigate('VendorContestDashboard', { orgId, id: c.id, title: c.title })}>
              <Text style={styles.title}>{c.title}</Text>
              <Text style={styles.muted}>{fmtRange(c)}</Text>
              <View style={{ marginTop: 8 }}><StatusBadge status={c.status} /></View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FA' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  item: { padding: 14, marginBottom: 10 },
  title: { fontSize: 15, fontWeight: '800', color: '#111827' },
  muted: { fontSize: 12, color: '#6B7280', marginTop: 3 },
});
