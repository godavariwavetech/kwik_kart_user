import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StatusBar, RefreshControl, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import * as discoverApi from '../../../api/endpoints/discover';
import * as orgsApi from '../../../api/endpoints/orgs';
import AccessBadge from '../../ecommerce/components/AccessBadge';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast, confirm } from '../../ecommerce/toast';
import { C, EmptyState, DiscoverNav, fmtDay, screenStyles as S } from '../DiscoverUi';
import { RequestsSkeleton, StatsSkeleton } from '../DiscoverSkeleton';

const TABS = [['', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected']];
const PILL = {
  pending: { fg: C.pending, bg: '#F6EBD6', label: 'Pending' },
  approved: { fg: C.ok, bg: '#EAF1EA', label: 'Approved' },
  rejected: { fg: C.rejected, bg: '#F8E9E6', label: 'Rejected' },
};
const KIND_ICON = { exhibition: 'business-outline', contest: 'trophy-outline', org: 'storefront-outline' };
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
      <StatusBar barStyle="dark-content" backgroundColor={C.surface} />
      <View style={S.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>YOUR ACCESS</Text>
          <Text style={S.title}>My Requests</Text>
        </View>
      </View>

      {data ? (
        <View style={styles.stats}>
          {[['Pending', counts.pending, C.pending, '#F6EBD6'], ['Approved', counts.approved, C.ok, '#EAF1EA'], ['Rejected', counts.rejected, C.rejected, '#F8E9E6']].map(([l, n, fg, bg]) => (
            <View key={l} style={styles.stat}>
              <View style={[styles.statDot, { backgroundColor: bg }]}><View style={[styles.statDotIn, { backgroundColor: fg }]} /></View>
              <Text style={styles.statNum}>{n}</Text>
              <Text style={styles.statLabel}>{l}</Text>
            </View>
          ))}
        </View>
      ) : !error ? <StatsSkeleton /> : null}

      <View style={[S.chips, { paddingTop: 4 }]}>
        {TABS.map(([v, l]) => (
          <TouchableOpacity key={l} style={[S.chip, tab === v && S.chipOn]} activeOpacity={0.8} onPress={() => setTab(v)}>
            <Text style={[S.chipText, tab === v && S.chipTextOn]}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* flex:1 so the bottom bar stays at the bottom while loading / on error */}
      {!data ? (
        <View style={{ flex: 1 }}>
          {error ? <EmptyState icon="cloud-offline-outline" title="Couldn't load requests" text={error} /> : <RequestsSkeleton />}
        </View>
      ) : null}
      {data ? (
        <FlatList
          style={{ flex: 1 }}
          data={rows}
          keyExtractor={(r) => `${r.kind}${r.item_id}`}
          contentContainerStyle={{ padding: 16, paddingTop: 12, gap: 14 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={C.deep} />}
          ListEmptyComponent={
            <View>
              <EmptyState icon="time-outline" title={tab ? `No ${tab} requests` : 'No requests yet'} text="When you ask to join a private exhibition, contest or store, you'll track its approval here." />
              {!tab ? (
                <View style={styles.emptyBtns}>
                  <TouchableOpacity style={styles.emptyBtn} onPress={() => navigation.navigate('DiscoverExhibitions')}><Text style={styles.emptyBtnText}>Explore Exhibitions</Text></TouchableOpacity>
                  <TouchableOpacity style={[styles.emptyBtn, { backgroundColor: C.white, borderWidth: 1, borderColor: C.mist }]} onPress={() => navigation.navigate('DiscoverContests')}><Text style={[styles.emptyBtnText, { color: C.deep }]}>Browse Fashion Contests</Text></TouchableOpacity>
                </View>
              ) : null}
            </View>
          }
          renderItem={({ item: r }) => {
            const p = PILL[r.status] || PILL.pending;
            const busy = busyId === `${r.kind}${r.item_id}`;
            return (
              <View style={styles.card}>
                <View style={[styles.accent, { backgroundColor: p.fg }]} />
                <View style={styles.top}>
                  <View style={styles.kindIcon}><Icon name={KIND_ICON[r.kind] || 'document-outline'} size={20} color={C.deep} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name} numberOfLines={2}>{r.title}</Text>
                    <Text style={styles.kind} numberOfLines={1}>{KIND[r.kind]}{r.subtitle ? ` · ${r.subtitle}` : ''}</Text>
                  </View>
                  <View style={[styles.pill, { backgroundColor: p.bg }]}>
                    <View style={[styles.pillDot, { backgroundColor: p.fg }]} />
                    <Text style={[styles.pillText, { color: p.fg }]}>{p.label}</Text>
                  </View>
                </View>
                <View style={styles.divider} />
                <View style={styles.row}>
                  <AccessBadge type={r.access_type} />
                  <Text style={styles.when}>Requested {fmtLong(r.requested_at)}{r.decided_at && r.status !== 'pending' ? ` • ${p.label} ${fmtDay(new Date(r.decided_at))}` : ''}</Text>
                </View>
                {r.status === 'rejected' && r.decision_note ? <View style={styles.noteBox}><Text style={styles.note}>"{r.decision_note}"</Text></View> : null}
                {r.status === 'rejected' && r.can_request_again_at ? <Text style={styles.wait}>You can request again after {fmtLong(r.can_request_again_at)}</Text> : null}
                <View style={styles.actions}>
                  {r.status === 'pending' ? (
                    <TouchableOpacity style={[styles.act, styles.actLine]} onPress={() => cancel(r)} disabled={busy} activeOpacity={0.8}>
                      {busy ? <ActivityIndicator size="small" color={C.deep} /> : <Text style={styles.actLineText}>Cancel Request</Text>}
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
  kicker: { fontSize: 11, fontWeight: '700', color: C.pending, letterSpacing: 1.4, marginBottom: 2 },
  stats: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8 },
  stat: { flex: 1, backgroundColor: C.white, borderRadius: 20, borderWidth: 1, borderColor: C.mist, paddingVertical: 12, paddingHorizontal: 12 },
  statDot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  statDotIn: { width: 8, height: 8, borderRadius: 4 },
  statNum: { fontSize: 24, fontWeight: '700', color: C.ink, marginTop: 8 },
  statLabel: { fontSize: 11, fontWeight: '600', color: C.slate, letterSpacing: 0.4, marginTop: 1 },
  card: { backgroundColor: C.white, borderRadius: 22, borderWidth: 1, borderColor: C.mist, padding: 16, paddingLeft: 20, overflow: 'hidden', shadowColor: C.ink, shadowOpacity: 0.06, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  accent: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  kindIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: C.blush, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15.5, fontWeight: '700', color: C.ink, lineHeight: 21 },
  kind: { fontSize: 12, color: C.slate, marginTop: 2, letterSpacing: 0.2 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 99 },
  pillDot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.3 },
  divider: { height: 1, backgroundColor: C.mist, marginTop: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  when: { fontSize: 12, color: C.slate, flexShrink: 1 },
  noteBox: { backgroundColor: '#F8E9E6', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9, marginTop: 12 },
  note: { fontSize: 12.5, color: C.rejected, fontStyle: 'italic', lineHeight: 18 },
  wait: { fontSize: 12, color: C.rejected, fontWeight: '600', marginTop: 8 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  act: { flex: 1, borderRadius: 99, paddingVertical: 11, alignItems: 'center', justifyContent: 'center' },
  actLine: { borderWidth: 1.5, borderColor: C.mist, backgroundColor: C.white },
  actLineText: { fontSize: 12.5, fontWeight: '600', color: C.deep, letterSpacing: 0.3 },
  actText: { fontSize: 12.5, fontWeight: '600', color: C.white, letterSpacing: 0.3 },
  emptyBtns: { gap: 10, paddingHorizontal: 24 },
  emptyBtn: { backgroundColor: C.orange, borderRadius: 99, paddingVertical: 14, alignItems: 'center' },
  emptyBtnText: { color: C.white, fontWeight: '600', fontSize: 14, letterSpacing: 0.3 },
});
