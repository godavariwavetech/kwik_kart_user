import React, { useCallback, useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, Image, Modal, Alert, RefreshControl, StyleSheet, ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as contestApi from '../../../../api/endpoints/fashionContest';
import { CONTEST_STATUS, ENTRY_STATUS } from '../../fashionContest';
import { showToast } from '../../toast';
import { ECOM } from '../../palette';
import { OrderCardsSkeleton } from '../../components/StoreSkeletons';
import { GreenHeader } from './deliveryBoyUi';
import {
  StatusPill, ApprovalPill, RejectionNotice, EntryPill, Field, handleContestError, fmtRange, fmtDate, styles as ui,
} from './fashionContestUi';

// Fashion Contest details: overview + status management, prizes (add / edit / delete), per-store
// totals and entry moderation. All of it is the existing /dashboard_api/fashion-contest API.
const ENTRY_FILTERS = [{ key: null, label: 'All' }].concat(
  Object.keys(ENTRY_STATUS).map((k) => ({ key: k, label: ENTRY_STATUS[k].label })),
);
const METHOD_LABEL = { virtual_tryon: 'Virtual Try-On', shop_visit: 'Shop Visit', try_and_buy: 'Try & Buy' };
const emptyPrize = { id: null, rank: '', title: '', description: '', value: '' };

export default function FashionContestDetailScreen() {
  const navigation = useNavigation();
  const { orgId, id } = useRoute().params || {};
  const insets = useSafeAreaInsets();
  const [contest, setContest] = useState(null);
  const [summary, setSummary] = useState([]);
  const [entries, setEntries] = useState([]);
  const [entryFilter, setEntryFilter] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [prize, setPrize] = useState(null); // prize being added/edited
  const [review, setReview] = useState(null); // entry open in the review modal

  const fail = (e) => handleContestError(e);

  const loadEntries = useCallback(
    (filter) =>
      contestApi
        .listEntries(orgId, { contest_id: id })
        .then((r) => setEntries(r.data || []))
        .catch(fail),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, orgId],
  );

  const load = useCallback(() => {
    return Promise.all([
      contestApi.getContest(orgId, id).then((r) => setContest(r.data)),
      contestApi.storeSummary(orgId, id).then((r) => setSummary(r.data || [])),
      loadEntries(entryFilter),
    ]).catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, id, entryFilter, loadEntries]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const run = async (fn, ok) => {
    setBusy(true);
    try {
      await fn();
      if (ok) showToast(ok);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = (status) => {
    if (status === contest.status) return;
    Alert.alert('Change status', `Set this contest to "${CONTEST_STATUS[status].label}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Change',
        onPress: () => run(async () => setContest((await contestApi.updateContestStatus(orgId, id, status)).data), 'Status updated'),
      },
    ]);
  };

  const moderate = (entry, status) =>
    run(async () => {
      await contestApi.moderateEntry(orgId, entry.id, status);
      await Promise.all([loadEntries(entryFilter), contestApi.storeSummary(orgId, id).then((r) => setSummary(r.data || []))]);
    }, status === 'approved' ? 'Entry approved' : 'Entry rejected');

  const savePrize = () => {
    if (!prize.rank || !prize.title.trim()) return showToast('Rank and prize title are required');
    const body = {
      rank: Number(prize.rank),
      title: prize.title.trim(),
      description: prize.description.trim(),
      value: prize.value === '' ? null : Number(prize.value),
    };
    run(async () => {
      if (prize.id) await contestApi.updatePrize(orgId, { ...body, id: prize.id });
      else await contestApi.addPrize(orgId, { ...body, contest_id: id });
      setPrize(null);
      setContest((await contestApi.getContest(orgId, id)).data);
    }, 'Prize saved');
  };

  const removePrize = (p) =>
    Alert.alert('Delete prize', `Remove "${p.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => run(async () => {
          await contestApi.deletePrize(orgId, p.id);
          setContest((await contestApi.getContest(orgId, id)).data);
        }, 'Prize deleted'),
      },
    ]);

  const pickEntryFilter = (key) => setEntryFilter(key);
  const participants = new Set(entries.map((e) => e.user_id)).size;
  const countOf = (st) => entries.filter((e) => e.status === st).length;
  const pendingEntries = entries.filter((e) => e.status === 'pending');
  const reviewing = review ? entries.find((e) => e.id === review.id) || review : null;
  const shownEntries = entries.filter((e) => !entryFilter || e.status === entryFilter);

  const approved = contest?.approval_status === 'approved';

  let body;
  if (!contest) body = <OrderCardsSkeleton />;
  else {
    body = (
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 32 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[ECOM.primary]} />}
      >
        <View style={styles.card}>
          {contest.banner_image ? <Image source={{ uri: contest.banner_image }} style={styles.banner} /> : null}
          <View style={styles.row}>
            <Text style={styles.title}>{contest.title}</Text>
            <ApprovalPill status={contest.approval_status || 'pending'} />
          </View>
          {approved ? <View style={{ flexDirection: 'row', marginTop: 6 }}><StatusPill status={contest.status} /></View> : null}
          {contest.approval_status !== 'rejected' && !approved ? (
            <Text style={styles.disabled}>Waiting for Super Admin approval. Customers can't see this contest yet.</Text>
          ) : null}
          <RejectionNotice contest={contest} />
          <Text style={styles.meta}>{fmtRange(contest)}{contest.hashtag ? ` · ${contest.hashtag}` : ''}</Text>
          {!contest.is_active ? <Text style={styles.disabled}>Contest is switched off</Text> : null}
          {contest.description ? <Text style={styles.text}>{contest.description}</Text> : null}
          {contest.rules ? (<><Text style={styles.sub}>Rules</Text><Text style={styles.text}>{contest.rules}</Text></>) : null}
          <TouchableOpacity style={styles.outlineBtn} activeOpacity={0.8} onPress={() => navigation.navigate('FashionContestForm', { orgId, contest })}>
            <Icon name="create-outline" size={16} color={ECOM.primary} />
            <Text style={styles.outlineText}>{contest.approval_status === 'rejected' ? 'Edit & resubmit' : 'Edit details'}</Text>
          </TouchableOpacity>
        </View>

        {approved ? (
          <TouchableOpacity style={[styles.outlineBtn, { marginTop: 0, marginBottom: 6 }]} activeOpacity={0.8} onPress={() => navigation.navigate('ContestDashboard', { orgId, id })}>
            <Icon name="podium-outline" size={16} color={ECOM.primary} />
            <Text style={styles.outlineText}>Dashboard, leaderboard & winner</Text>
          </TouchableOpacity>
        ) : null}

        <Text style={styles.section}>Status</Text>
        {!approved ? <Text style={styles.muted}>Status can be changed once Super Admin approves the contest.</Text> : null}
        <View style={[styles.card, styles.wrap]}>
          {Object.keys(CONTEST_STATUS).map((s) => (
            <TouchableOpacity
              key={s}
              style={[styles.chip, contest.status === s && styles.chipOn]}
              activeOpacity={0.8}
              disabled={busy || !approved}
              onPress={() => changeStatus(s)}
            >
              <Text style={[styles.chipText, contest.status === s && styles.chipTextOn]}>{CONTEST_STATUS[s].label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={[styles.row, styles.sectionRow]}>
          <Text style={styles.section}>Prizes (per store)</Text>
          <TouchableOpacity onPress={() => setPrize({ ...emptyPrize, rank: String((contest.prizes?.length || 0) + 1) })}>
            <Text style={styles.link}>+ Add prize</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.card}>
          {(contest.prizes || []).length === 0 ? <Text style={styles.muted}>No prizes yet.</Text> : null}
          {(contest.prizes || []).map((p) => (
            <View key={p.id} style={styles.prize}>
              <View style={styles.rank}><Text style={styles.rankText}>{p.rank}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.prizeTitle}>{p.title}</Text>
                {p.description ? <Text style={styles.muted}>{p.description}</Text> : null}
                {p.value ? <Text style={styles.muted}>Worth ₹{Number(p.value).toLocaleString('en-IN')}</Text> : null}
              </View>
              <TouchableOpacity hitSlop={8} onPress={() => setPrize({ id: p.id, rank: String(p.rank), title: p.title, description: p.description || '', value: p.value ? String(p.value) : '' })}>
                <Icon name="create-outline" size={20} color="#4B5563" />
              </TouchableOpacity>
              <TouchableOpacity hitSlop={8} style={{ marginLeft: 12 }} onPress={() => removePrize(p)}>
                <Icon name="trash-outline" size={20} color="#C62828" />
              </TouchableOpacity>
            </View>
          ))}
        </View>

        <Text style={styles.section}>Stores</Text>
        <View style={styles.card}>
          {summary.length === 0 ? <Text style={styles.muted}>No entries from any store yet.</Text> : null}
          {summary.map((s) => (
            <View key={s.vendor_id} style={styles.storeRow}>
              <Text style={styles.prizeTitle}>{s.vendor_name}</Text>
              <Text style={styles.muted}>
                {s.total_entries} entries ({s.pending_entries} pending) · {s.total_votes} votes
              </Text>
              {s.leading_user_name ? (
                <Text style={styles.leading}>Leading: {s.leading_user_name} · {s.leading_votes} votes</Text>
              ) : null}
            </View>
          ))}
        </View>

        <Text style={styles.section}>Participants</Text>
        <View style={[styles.card, styles.statsRow]}>
          <View style={styles.stat}><Text style={styles.statNum}>{participants}</Text><Text style={styles.muted}>Participants</Text></View>
          <View style={styles.stat}><Text style={styles.statNum}>{entries.length}</Text><Text style={styles.muted}>Entries</Text></View>
          <View style={styles.stat}><Text style={[styles.statNum, { color: '#D9730D' }]}>{countOf('pending')}</Text><Text style={styles.muted}>To review</Text></View>
          <View style={styles.stat}><Text style={[styles.statNum, { color: '#2E7D32' }]}>{countOf('approved')}</Text><Text style={styles.muted}>Approved</Text></View>
        </View>
        <Text style={styles.muted}>
          Entry approval: {contest.entry_approval_mode === 'auto' ? 'Automatic -- entries go live as soon as they are submitted.' : 'Manual -- entries are hidden from voting until you approve them.'}
        </Text>
        {contest.entry_approval_mode !== 'auto' ? (
          <>
            <Text style={[styles.section, { marginTop: 12 }]}>Pending Entries ({pendingEntries.length})</Text>
            {pendingEntries.length === 0 ? <View style={styles.card}><Text style={styles.muted}>No entries waiting for approval.</Text></View> : null}
            {pendingEntries.map((e) => (
              <TouchableOpacity key={e.id} activeOpacity={0.85} style={[styles.card, styles.entry]} onPress={() => setReview(e)}>
                {e.photo_url ? <Image source={{ uri: e.photo_url }} style={styles.photo} /> : <View style={[styles.photo, styles.photoEmpty]}><Icon name="image-outline" size={22} color="#B5B5B5" /></View>}
                <View style={{ flex: 1 }}>
                  <View style={styles.row}>
                    <Text style={styles.prizeTitle} numberOfLines={1}>{e.user_name || 'Customer'}</Text>
                    <EntryPill status={e.status} />
                  </View>
                  <Text style={styles.muted} numberOfLines={1}>{METHOD_LABEL[e.source_module] || e.source_module}{e.product_name ? ` · ${e.product_name}` : ''}</Text>
                  <Text style={styles.muted}>{fmtDate(e.submitted_at || e.i_ts)}</Text>
                  <Text style={styles.link}>Review entry ›</Text>
                </View>
              </TouchableOpacity>
            ))}
          </>
        ) : null}
        <Text style={[styles.section, { marginTop: 12 }]}>All entries</Text>
        <View style={styles.wrapRow}>
          {ENTRY_FILTERS.map((f) => (
            <TouchableOpacity key={String(f.key)} style={[styles.chip, entryFilter === f.key && styles.chipOn]} activeOpacity={0.8} onPress={() => pickEntryFilter(f.key)}>
              <Text style={[styles.chipText, entryFilter === f.key && styles.chipTextOn]}>{f.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {shownEntries.length === 0 ? <View style={styles.card}><Text style={styles.muted}>{entries.length ? 'No entries with this status.' : 'Nobody has entered this contest yet.'}</Text></View> : null}
        {shownEntries.map((e) => (
          <TouchableOpacity key={e.id} activeOpacity={0.9} onPress={() => setReview(e)} style={[styles.card, styles.entry]}>
            {e.photo_url ? <Image source={{ uri: e.photo_url }} style={styles.photo} /> : <View style={[styles.photo, styles.photoEmpty]}><Icon name="image-outline" size={22} color="#B5B5B5" /></View>}
            <View style={{ flex: 1 }}>
              <View style={styles.row}>
                <Text style={styles.prizeTitle} numberOfLines={1}>{e.user_name || 'Customer'}</Text>
                <EntryPill status={e.status} />
              </View>
              <Text style={styles.muted} numberOfLines={1}>{e.vendor_name}{e.product_name ? ` · ${e.product_name}` : ''}</Text>
              <Text style={styles.muted}>
                {METHOD_LABEL[e.source_module] || e.source_module}{e.user_mobile ? ` · ${e.user_mobile}` : ''}
              </Text>
              <Text style={styles.muted}>{e.entry_code} · {e.votes_count || 0} votes · {fmtDate(e.submitted_at || e.i_ts)}</Text>
              {e.caption ? <Text style={styles.text} numberOfLines={2}>{e.caption}</Text> : null}
              {e.status === 'awaiting_photo' ? (
                <Text style={styles.muted}>Waiting for the customer to add their photo -- nothing to review yet.</Text>
              ) : (
                <View style={styles.actions}>
                  {e.status !== 'approved' ? (
                    <TouchableOpacity style={[styles.act, styles.ok]} disabled={busy} onPress={() => moderate(e, 'approved')}>
                      <Text style={styles.okText}>Approve</Text>
                    </TouchableOpacity>
                  ) : null}
                  {e.status !== 'rejected' ? (
                    <TouchableOpacity style={[styles.act, styles.no]} disabled={busy} onPress={() => moderate(e, 'rejected')}>
                      <Text style={styles.noText}>Reject</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              )}
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    );
  }

  return (
    <View style={styles.container}>
      <GreenHeader title="Contest details" subtitle="Fashion Contest" />
      {body}
      <Modal visible={!!reviewing} transparent animationType="slide" onRequestClose={() => setReview(null)}>
        <View style={styles.backdrop}>
          <View style={[styles.modal, { maxHeight: '90%' }]}>
            {reviewing ? (
              <ScrollView>
                <View style={styles.row}>
                  <Text style={styles.modalTitle}>Entry {reviewing.entry_code}</Text>
                  <EntryPill status={reviewing.status} />
                </View>
                {reviewing.photo_url ? (
                  <Image source={{ uri: reviewing.photo_url }} style={styles.reviewPhoto} resizeMode="contain" />
                ) : (
                  <View style={[styles.reviewPhoto, styles.photoEmpty]}><Icon name="image-outline" size={32} color="#B5B5B5" /></View>
                )}
                {[
                  ['Customer', reviewing.user_name || 'Customer'],
                  ['Mobile', reviewing.user_mobile],
                  ['Contest', contest?.title],
                  ['Store', reviewing.vendor_name],
                  ['Product', reviewing.product_name],
                  ['Participation method', METHOD_LABEL[reviewing.source_module] || reviewing.source_module],
                  ['Submitted', fmtDate(reviewing.submitted_at || reviewing.i_ts)],
                  ['Votes', String(reviewing.votes_count || 0)],
                  ['Caption', reviewing.caption],
                ].filter(([, v]) => v).map(([k, v]) => (
                  <View key={k} style={styles.detailRow}>
                    <Text style={styles.detailKey}>{k}</Text>
                    <Text style={styles.detailVal}>{v}</Text>
                  </View>
                ))}
                {reviewing.status === 'awaiting_photo' ? (
                  <Text style={styles.muted}>Waiting for the customer to add their photo -- nothing to review yet.</Text>
                ) : (
                  <View style={[styles.actions, { marginTop: 14 }]}>
                    {reviewing.status !== 'approved' ? (
                      <TouchableOpacity style={[styles.act, styles.ok]} disabled={busy} onPress={() => moderate(reviewing, 'approved')}>
                        <Text style={styles.okText}>Approve Entry</Text>
                      </TouchableOpacity>
                    ) : null}
                    {reviewing.status !== 'rejected' ? (
                      <TouchableOpacity style={[styles.act, styles.no]} disabled={busy} onPress={() => moderate(reviewing, 'rejected')}>
                        <Text style={styles.noText}>Reject Entry</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                )}
                <TouchableOpacity style={[styles.outlineBtn, { marginTop: 12 }]} onPress={() => setReview(null)}>
                  <Text style={styles.outlineText}>Close</Text>
                </TouchableOpacity>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
      <Modal visible={!!prize} transparent animationType="fade" onRequestClose={() => setPrize(null)}>
        <View style={styles.backdrop}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>{prize?.id ? 'Edit prize' : 'Add prize'}</Text>
            {prize ? (
              <>
                <Field label="Rank (1st, 2nd…)" required>
                  <TextInput style={ui.input} keyboardType="number-pad" value={prize.rank} onChangeText={(v) => setPrize({ ...prize, rank: v.replace(/\D/g, '') })} />
                </Field>
                <Field label="Prize" required>
                  <TextInput style={ui.input} value={prize.title} maxLength={150} onChangeText={(v) => setPrize({ ...prize, title: v })} placeholder="e.g. ₹2000 shopping voucher" placeholderTextColor="#9AA0A6" />
                </Field>
                <Field label="Description">
                  <TextInput style={ui.input} value={prize.description} maxLength={300} onChangeText={(v) => setPrize({ ...prize, description: v })} />
                </Field>
                <Field label="Value (₹)">
                  <TextInput style={ui.input} keyboardType="decimal-pad" value={prize.value} onChangeText={(v) => setPrize({ ...prize, value: v })} />
                </Field>
                <View style={styles.row}>
                  <TouchableOpacity style={[styles.outlineBtn, { flex: 1, marginTop: 0 }]} onPress={() => setPrize(null)}>
                    <Text style={styles.outlineText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[ui.primaryBtn, { flex: 1, marginLeft: 10, marginTop: 0 }, busy && { opacity: 0.6 }]} disabled={busy} onPress={savePrize}>
                    {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={ui.primaryText}>Save</Text>}
                  </TouchableOpacity>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  reviewPhoto: { width: '100%', height: 280, borderRadius: 10, marginVertical: 12, backgroundColor: '#F1F3F5' },
  detailRow: { flexDirection: 'row', paddingVertical: 5, gap: 10 },
  detailKey: { width: 120, fontSize: 12, color: '#6B7280', fontWeight: '600' },
  detailVal: { flex: 1, fontSize: 13, color: ECOM.ink },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  stat: { alignItems: 'center', flex: 1 },
  statNum: { fontSize: 20, fontWeight: '800', color: ECOM.ink },
  container: { flex: 1, backgroundColor: '#F7F8FA' },
  scroll: { padding: 16 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#EEF0F3', marginBottom: 10 },
  banner: { width: '100%', height: 140, borderRadius: 10, marginBottom: 10, backgroundColor: '#F1F3F5' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontSize: 16, fontWeight: '700', color: ECOM.ink },
  meta: { fontSize: 12, color: '#6B7280', marginTop: 6 },
  disabled: { fontSize: 12, color: '#C62828', fontWeight: '600', marginTop: 6 },
  text: { fontSize: 13, color: '#374151', marginTop: 8, lineHeight: 18 },
  sub: { fontSize: 12, fontWeight: '700', color: '#4B5563', marginTop: 12 },
  section: { fontSize: 13, fontWeight: '700', color: '#4B5563', marginTop: 8, marginBottom: 8 },
  sectionRow: { marginTop: 8 },
  link: { fontSize: 13, fontWeight: '700', color: ECOM.primary },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: '#DADDE2', paddingHorizontal: 12, paddingVertical: 6, backgroundColor: '#FFFFFF' },
  chipOn: { backgroundColor: ECOM.primary, borderColor: ECOM.primary },
  chipText: { fontSize: 12, color: '#4B5563', fontWeight: '600' },
  chipTextOn: { color: '#FFFFFF' },
  outlineBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1.5, borderColor: ECOM.primary, borderRadius: 12, paddingVertical: 10, marginTop: 14 },
  outlineText: { color: ECOM.primary, fontWeight: '700', fontSize: 13.5 },
  muted: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  prize: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 10 },
  rank: { width: 28, height: 28, borderRadius: 14, backgroundColor: ECOM.primarySoft, alignItems: 'center', justifyContent: 'center' },
  rankText: { fontWeight: '700', color: ECOM.accentDark },
  prizeTitle: { flexShrink: 1, fontSize: 13.5, fontWeight: '700', color: ECOM.ink },
  storeRow: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#EEF0F3' },
  leading: { fontSize: 11.5, color: ECOM.accentDark, fontWeight: '600', marginTop: 2 },
  entry: { flexDirection: 'row', gap: 12 },
  photo: { width: 72, height: 96, borderRadius: 8, backgroundColor: '#F1F3F5' },
  photoEmpty: { alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  act: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  ok: { backgroundColor: '#EAF8EE' },
  okText: { color: '#2E7D32', fontWeight: '700', fontSize: 12 },
  no: { backgroundColor: '#FDECEC' },
  noText: { color: '#C62828', fontWeight: '700', fontSize: 12 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 20 },
  modal: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 18 },
  modalTitle: { fontSize: 16, fontWeight: '700', color: ECOM.ink, marginBottom: 14 },
});
