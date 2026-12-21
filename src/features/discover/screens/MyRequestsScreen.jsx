import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StatusBar, RefreshControl, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import * as discoverApi from '../../../api/endpoints/discover';
import * as orgsApi from '../../../api/endpoints/orgs';
import AccessBadge from '../../ecommerce/components/AccessBadge';
import { showToast, confirm } from '../../ecommerce/toast';
import { C, EmptyState, DiscoverNav, fmtDay, screenStyles as S } from '../DiscoverUi';

const TABS = [['', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected']];
const PILL = {
  pending: { fg: C.pending, bg: '#F6EBD6', label: 'Pending' },
  approved: { fg: C.ok, bg: '#EAF1EA', label: 'Approved' },
  rejected: { fg: C.rejected, bg: '#F8E9E6', label: 'Rejected' },
};
const KIND = { exhibition: 'Exhibition', contest: 'Fashion Contest', org: 'Store' };
const fmtLong = (v) => { const d = new Date(v); return isNaN(d.getTime()) ? '' : `${fmtDay(d)} ${d.getFullYear()}`; };

// Every private-access request in one place: exhibitions and contests (access_requests_t) and stores.
export default function MyRequestsScreen({ navigation }) {
  const [tab, setTab] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await discoverApi.myRequests();
      setData(res.data);
      setError(null);
    } catch (e) {
      setError(e.message || 'Could not load');
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openDetail = (r) => {
    if (r.kind === 'exhibition') navigation.navigate('DiscoverExhibitionDetail', { id: r.item_id });
    else if (r.kind === 'contest') navigation.navigate('DiscoverContestDetail', { id: r.item_id });
    else navigation.navigate('DiscoverStoreDetail', { orgId: r.item_id });
  };

  const cancel = async (r) => {
    const ok = await confirm({ title: 'Cancel request?', message: 'The organiser will no longer see it. You can send a new request later.', confirmText: 'Cancel request', cancelText: 'Keep it', destructive: true });
    if (!ok) return;
    setBusyId(`${r.kind}${r.item_id}`);
    try {
      if (r.kind === 'exhibition') await discoverApi.cancelExhibitionRequest(r.item_id);
      else if (r.kind === 'contest') await discoverApi.cancelContestRequest(r.item_id);
      else await orgsApi.leaveOrg(r.item_id);
      showToast('Request cancelled');
      await load();
    } catch (e) {
      showToast(e.message || 'Could not cancel');
    } finally {
      setBusyId(null);
    }
  };

  const rows = (data?.requests || []).filter((r) => !tab || r.status === tab);
  const counts = data?.counts || { pending: 0, approved: 0, rejected: 0 };

  return (
    <SafeAreaView style={S.bg} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={C.white} />
      <View style={S.header}>
        <View style={{ flex: 1 }}>
          <Text style={S.title}>My Requests</Text>
          <Text style={S.sub}>{counts.pending} pending · {counts.approved} approved · {counts.rejected} rejected</Text>
        </View>
      </View>
      <View style={S.chips}>
        {TABS.map(([v, l]) => (
          <TouchableOpacity key={l} style={[S.chip, tab === v && S.chipOn]} activeOpacity={0.8} onPress={() => setTab(v)}>
            <Text style={[S.chipText, tab === v && S.chipTextOn]}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* flex:1 so the bottom bar stays at the bottom while loading / on error, not under the spinner */}
      {!data ? (
        <View style={{ flex: 1 }}>
          {error ? <EmptyState icon="cloud-offline-outline" title="Couldn't load requests" text={error} /> : <ActivityIndicator style={{ marginTop: 40 }} color={C.orange} />}
        </View>
      ) : null}
      {data ? (
        <FlatList
          style={{ flex: 1 }}
          data={rows}
          keyExtractor={(r) => `${r.kind}${r.item_id}`}
          contentContainerStyle={{ padding: 16, gap: 12 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={C.orange} />}
          ListEmptyComponent={
            <View>
              <EmptyState icon="time-outline" title={tab ? `No ${tab} requests` : 'No requests yet'} text="When you ask to join a private exhibition, contest or store, you'll track its approval here." />
              {!tab ? (
                <View style={styles.emptyBtns}>
                  <TouchableOpacity style={styles.emptyBtn} onPress={() => navigation.navigate('DiscoverExhibitions')}><Text style={styles.emptyBtnText}>Explore Exhibitions</Text></TouchableOpacity>
                  <TouchableOpacity style={[styles.emptyBtn, { backgroundColor: C.white, borderWidth: 1, borderColor: C.mist }]} onPress={() => navigation.navigate('DiscoverContests')}><Text style={[styles.emptyBtnText, { color: C.ink }]}>Browse Fashion Contests</Text></TouchableOpacity>
                </View>
              ) : null}
            </View>
          }
          renderItem={({ item: r }) => {
            const p = PILL[r.status] || PILL.pending;
            const busy = busyId === `${r.kind}${r.item_id}`;
            return (
              <View style={styles.card}>
                <View style={styles.top}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name} numberOfLines={2}>{r.title}</Text>
                    <Text style={styles.kind}>{KIND[r.kind]}{r.subtitle ? ` · ${r.subtitle}` : ''}</Text>
                  </View>
                  <View style={[styles.pill, { backgroundColor: p.bg }]}><Text style={[styles.pillText, { color: p.fg }]}>{p.label}</Text></View>
                </View>
                <View style={styles.row}>
                  <AccessBadge type={r.access_type} />
                  <Text style={styles.when}>Requested {fmtLong(r.requested_at)}{r.decided_at && r.status !== 'pending' ? ` • ${p.label} ${fmtDay(new Date(r.decided_at))}` : ''}</Text>
                </View>
                {r.status === 'rejected' && r.decision_note ? <Text style={styles.note}>"{r.decision_note}"</Text> : null}
                {r.status === 'rejected' && r.can_request_again_at ? <Text style={styles.wait}>You can request again after {fmtLong(r.can_request_again_at)}</Text> : null}
                <View style={styles.actions}>
                  {r.status === 'pending' ? (
                    <TouchableOpacity style={[styles.act, styles.actLine]} onPress={() => cancel(r)} disabled={busy} activeOpacity={0.8}>
                      {busy ? <ActivityIndicator size="small" color={C.ink} /> : <Text style={styles.actLineText}>Cancel Request</Text>}
                    </TouchableOpacity>
                  ) : null}
                  {r.status === 'approved' ? (
                    <TouchableOpacity style={[styles.act, { backgroundColor: C.orange }]} onPress={() => openDetail(r)} activeOpacity={0.85}>
                      <Text style={styles.actText}>{r.kind === 'contest' ? 'Join Contest' : 'Open'}</Text>
                    </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity style={[styles.act, styles.actLine]} onPress={() => openDetail(r)} activeOpacity={0.8}>
                    <Text style={styles.actLineText}>View Details</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />
      ) : null}
      <DiscoverNav navigation={navigation} active="MyRequests" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.white, borderRadius: 20, borderWidth: 1, borderColor: C.mist, padding: 14, shadowColor: C.ink, shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  top: { flexDirection: 'row', gap: 10 },
  name: { fontSize: 15, fontWeight: '700', color: C.ink },
  kind: { fontSize: 12, color: C.slate, marginTop: 2 },
  pill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  pillText: { fontSize: 11, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  when: { fontSize: 12, color: C.slate, flexShrink: 1 },
  note: { fontSize: 12.5, color: C.slate, fontStyle: 'italic', marginTop: 8 },
  wait: { fontSize: 12, color: C.rejected, fontWeight: '600', marginTop: 6 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  act: { flex: 1, borderRadius: 14, paddingVertical: 9, alignItems: 'center', justifyContent: 'center' },
  actLine: { borderWidth: 1.5, borderColor: C.mist, backgroundColor: C.white },
  actLineText: { fontSize: 12.5, fontWeight: '700', color: C.ink },
  actText: { fontSize: 12.5, fontWeight: '700', color: C.white },
  emptyBtns: { gap: 10, paddingHorizontal: 24 },
  emptyBtn: { backgroundColor: C.orange, borderRadius: 16, paddingVertical: 12, alignItems: 'center' },
  emptyBtnText: { color: C.white, fontWeight: '700', fontSize: 14 },
});
