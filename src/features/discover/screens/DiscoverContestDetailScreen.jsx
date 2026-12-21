import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StatusBar, ActivityIndicator, StyleSheet, Image } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as discoverApi from '../../../api/endpoints/discover';
import AccessBadge from '../../ecommerce/components/AccessBadge';
import { accessMeta } from '../../ecommerce/accessTypes';
import { resolveImage } from '../../ecommerce/imageUrl';
import { showToast, confirm } from '../../ecommerce/toast';
import { C, ActionButton, EmptyState, fmtRange, fmtDay } from '../DiscoverUi';

const fmtLong = (v) => { const d = new Date(v); return isNaN(d.getTime()) ? '' : `${fmtDay(d)} ${d.getFullYear()}`; };

// One fashion contest. Public: open it. Private: request, wait, then open. The contest belongs to an
// exhibition; a private / invite-only exhibition has to be joined first.
export default function DiscoverContestDetailScreen({ navigation, route }) {
  const id = route.params.id;
  const insets = useSafeAreaInsets();
  const [c, setC] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await discoverApi.contest(id);
      setC(res.data.contest);
      setError(null);
    } catch (err) {
      setError(err.message || 'Could not load this contest');
    }
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const run = async (fn, done) => {
    setBusy(true);
    try {
      await fn();
      await done?.();
    } catch (err) {
      // Joining the exhibition first is a normal next step, not an error: send them there.
      if (err.payload?.code === 'exhibition_membership_required' && err.payload?.exhibition_id) {
        showToast('Join the exhibition first, then request this contest.');
        navigation.navigate('DiscoverExhibitionDetail', { id: err.payload.exhibition_id });
      } else {
        showToast(err.message || 'Something went wrong');
      }
      load();
    } finally {
      setBusy(false);
    }
  };

  const onPrimary = () => {
    if (!c) return;
    if (c.action === 'open') {
      return run(async () => { if (c.exhibition_id) await discoverApi.joinExhibition(c.exhibition_id).catch(() => {}); },
        () => navigation.navigate('ExhibitionHome', { exhibitionId: c.exhibition_id }));
    }
    if (c.action === 'request') return run(() => discoverApi.requestContest(c.id), async () => { showToast('Request sent. We will notify you.'); await load(); });
    if (c.action === 'pending') {
      return confirm({ title: 'Cancel request?', message: 'The organiser will no longer see your request.', confirmText: 'Cancel request', cancelText: 'Keep it', destructive: true })
        .then((ok) => ok && run(() => discoverApi.cancelContestRequest(c.id), async () => { showToast('Request cancelled'); await load(); }));
    }
    return null;
  };

  if (error && !c) return <SafeAreaView style={styles.bg}><Header navigation={navigation} /><EmptyState icon="alert-circle-outline" title="Contest not available" text={error} /></SafeAreaView>;
  if (!c) return <SafeAreaView style={styles.bg}><Header navigation={navigation} /><ActivityIndicator style={{ marginTop: 60 }} color={C.orange} /></SafeAreaView>;

  const m = accessMeta(c.access_type);
  const src = resolveImage(c.banner_image);
  const waitUntil = c.can_request_again_at ? fmtLong(c.can_request_again_at) : null;
  const foot = {
    open: c.access_type === 'public' ? 'Open to everyone' : 'You are approved for this contest',
    request: 'Organiser usually replies in 24–48 hours',
    pending: "We'll notify you the moment this changes",
    rejected: waitUntil ? `You can send a new request after ${waitUntil}` : '',
  }[c.action];

  return (
    <SafeAreaView style={styles.bg} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={C.white} />
      <Header navigation={navigation} title="Fashion Contest" />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={styles.cover}>
          {src ? <Image source={{ uri: src }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: m.bg, alignItems: 'center', justifyContent: 'center' }]}><Icon name="trophy-outline" size={48} color={m.fg} /></View>
          )}
          <AccessBadge type={c.access_type} style={{ position: 'absolute', left: 14, top: 14 }} />
          {c.entries_count ? <View style={styles.count}><Text style={styles.countText}>{c.entries_count} entries</Text></View> : null}
        </View>
        <View style={styles.body}>
          <Text style={styles.title}>{c.title}</Text>
          {c.exhibition_title ? (
            <TouchableOpacity onPress={() => navigation.navigate('DiscoverExhibitionDetail', { id: c.exhibition_id })} activeOpacity={0.7}>
              <Text style={styles.part}>Part of <Text style={styles.partLink}>{c.exhibition_title}</Text></Text>
            </TouchableOpacity>
          ) : null}
          <View style={styles.tiles}>
            <View style={styles.tile}><Text style={styles.tileLabel}>Contest dates</Text><Text style={styles.tileValue}>{fmtRange(c.start_date, c.end_date)}</Text></View>
            {c.top_prize ? <View style={styles.tile}><Text style={styles.tileLabel}>Top prize</Text><Text style={styles.tileValue}>{c.top_prize}</Text></View> : null}
          </View>

          {c.action === 'request' && c.access_type !== 'public' ? (
            <View style={[styles.notice, { backgroundColor: '#F4ECDD' }]}><Icon name="lock-closed-outline" size={16} color={C.ink} /><Text style={[styles.noticeText, { color: C.ink }]}>Private contest. Send a request and the organiser will review your profile.</Text></View>
          ) : null}
          {c.action === 'pending' ? (
            <View style={[styles.notice, { backgroundColor: '#F4ECDD' }]}><Icon name="time-outline" size={16} color={C.pending} /><Text style={[styles.noticeText, { color: C.pending }]}>Request pending. Waiting for the organiser to review it.</Text></View>
          ) : null}
          {c.action === 'rejected' ? (
            <View style={[styles.notice, { backgroundColor: '#F8E9E6' }]}><Icon name="close-circle-outline" size={16} color={C.rejected} /><Text style={[styles.noticeText, { color: C.rejected }]}>Request not approved.{c.decision_note ? `\n"${c.decision_note}"` : ''}</Text></View>
          ) : null}

          {c.description ? (<><Text style={styles.h}>About the contest</Text><Text style={styles.about}>{c.description}</Text></>) : null}
        </View>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 16) + 4 }]}>
        {c.action === 'pending' ? (
          <TouchableOpacity style={styles.cancel} onPress={onPrimary} disabled={busy} activeOpacity={0.85}>
            {busy ? <ActivityIndicator color={C.ink} /> : <Text style={styles.cancelText}>Cancel Request</Text>}
          </TouchableOpacity>
        ) : c.action === 'rejected' ? (
          <ActionButton action="rejected" noun="contest" onPress={() => navigation.navigate('DiscoverContests', { access: 'public' })} />
        ) : (
          <ActionButton action={c.action} noun="contest" onPress={onPrimary} busy={busy} />
        )}
        {foot ? <Text style={styles.foot}>{foot}</Text> : null}
      </View>
    </SafeAreaView>
  );
}

function Header({ navigation, title }) {
  return (
    <View style={styles.header}>
      <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()} activeOpacity={0.7}><Icon name="chevron-back" size={20} color={C.ink} /></TouchableOpacity>
      <Text style={styles.headerTitle}>{title || ''}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: C.surface },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: C.white },
  back: { width: 36, height: 36, borderRadius: 20, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: C.ink },
  cover: { height: 190, backgroundColor: C.mist },
  count: { position: 'absolute', right: 14, bottom: 14, backgroundColor: 'rgba(15,23,42,0.7)', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  countText: { color: C.white, fontSize: 11, fontWeight: '700' },
  body: { padding: 16 },
  title: { fontSize: 24, fontWeight: '700', color: C.ink },
  part: { fontSize: 13, color: C.slate, marginTop: 6 },
  partLink: { color: C.deep, fontWeight: '700' },
  tiles: { flexDirection: 'row', gap: 12, marginTop: 14 },
  tile: { flex: 1, backgroundColor: C.white, borderRadius: 18, borderWidth: 1, borderColor: C.mist, padding: 12 },
  tileLabel: { fontSize: 11, color: C.slate, fontWeight: '700' },
  tileValue: { fontSize: 14, fontWeight: '700', color: C.ink, marginTop: 4 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 16, padding: 12, marginTop: 14 },
  noticeText: { flex: 1, fontSize: 12.5, lineHeight: 18, fontWeight: '600' },
  h: { fontSize: 16, fontWeight: '700', color: C.ink, marginTop: 20 },
  about: { fontSize: 13.5, lineHeight: 20, color: C.slate, marginTop: 6 },
  bar: { backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.mist, padding: 16, paddingBottom: 20 },
  foot: { fontSize: 12, color: C.slate, textAlign: 'center', marginTop: 8 },
  cancel: { borderRadius: 16, paddingVertical: 12, alignItems: 'center', borderWidth: 1.5, borderColor: C.mist, backgroundColor: C.white },
  cancelText: { fontSize: 14, fontWeight: '700', color: C.ink },
});
