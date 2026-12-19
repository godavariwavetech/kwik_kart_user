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
import CodeJoinModal from '../CodeJoinModal';

const fmtLong = (v) => { const d = new Date(v); return isNaN(d.getTime()) ? '' : `${fmtDay(d)} ${d.getFullYear()}`; };

// One exhibition: facts, about, organiser and a sticky action that follows its access type and the
// visitor's request state (Join / Request to Join / pending + Cancel / not approved + wait / Enter Code).
export default function DiscoverExhibitionDetailScreen({ navigation, route }) {
  const id = route.params.id;
  const insets = useSafeAreaInsets();
  const [e, setE] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false); // invite-only: the code popup, no other screen

  const load = useCallback(async () => {
    try {
      const res = await discoverApi.exhibition(id);
      setE(res.data.exhibition);
      setError(null);
    } catch (err) {
      setError(err.message || 'Could not load this exhibition');
    }
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const run = async (fn, done) => {
    setBusy(true);
    try {
      await fn();
      await done?.();
    } catch (err) {
      showToast(err.message || 'Something went wrong');
      load();
    } finally {
      setBusy(false);
    }
  };

  const onPrimary = () => {
    if (!e) return;
    if (e.action === 'open') return navigation.navigate('ExhibitionHome', { exhibitionId: e.id });
    if (e.action === 'join') return run(() => discoverApi.joinExhibition(e.id), () => navigation.navigate('ExhibitionHome', { exhibitionId: e.id }));
    if (e.action === 'request') return run(() => discoverApi.requestExhibition(e.id), async () => { showToast('Request sent. We will notify you.'); await load(); });
    if (e.action === 'code') return setCodeOpen(true);
    if (e.action === 'pending') {
      return confirm({ title: 'Cancel request?', message: 'The organiser will no longer see your request. You can send a new one later.', confirmText: 'Cancel request', cancelText: 'Keep it', destructive: true })
        .then((ok) => ok && run(() => discoverApi.cancelExhibitionRequest(e.id), async () => { showToast('Request cancelled'); await load(); }));
    }
    return null;
  };

  if (error && !e) {
    return (
      <SafeAreaView style={styles.bg}><Header navigation={navigation} />
        <EmptyState icon="alert-circle-outline" title="Exhibition not available" text={error} />
      </SafeAreaView>
    );
  }
  if (!e) return <SafeAreaView style={styles.bg}><Header navigation={navigation} /><ActivityIndicator style={{ marginTop: 60 }} color={C.orange} /></SafeAreaView>;

  const m = accessMeta(e.access_type);
  const src = resolveImage(e.banner_image);
  const waitUntil = e.can_request_again_at ? fmtLong(e.can_request_again_at) : null;
  const foot = {
    open: 'You are a member of this exhibition',
    join: 'Free entry · Instant access',
    request: 'Organiser usually replies in 24–48 hours',
    pending: "We'll notify you the moment this changes",
    rejected: waitUntil ? `You can send a new request after ${waitUntil}` : '',
    code: "Ask the organiser if you don't have a code",
  }[e.action];
  const primary = e.action === 'pending' ? { action: 'pending', label: 'Cancel Request' } : null;

  return (
    <SafeAreaView style={styles.bg} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={C.white} />
      <Header navigation={navigation} title="Exhibition" />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={styles.cover}>
          {src ? <Image source={{ uri: src }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: m.bg, alignItems: 'center', justifyContent: 'center' }]}><Icon name={m.icon} size={48} color={m.fg} /></View>
          )}
          <AccessBadge type={e.access_type} style={{ position: 'absolute', left: 14, top: 14 }} />
          {e.members ? <View style={styles.count}><Text style={styles.countText}>{e.members}+ members</Text></View> : null}
        </View>
        <View style={styles.body}>
          <Text style={styles.title}>{e.title}</Text>
          {e.venue_address ? <View style={styles.row}><Icon name="location-outline" size={15} color={C.slate} /><Text style={styles.meta}>{e.venue_address}</Text></View> : null}
          <View style={styles.tiles}>
            <View style={styles.tile}><Text style={styles.tileLabel}>Dates</Text><Text style={styles.tileValue}>{fmtRange(e.start_date, e.end_date)}</Text></View>
            <View style={styles.tile}><Text style={styles.tileLabel}>Stalls</Text><Text style={styles.tileValue}>{e.stalls}</Text></View>
          </View>

          {e.access_type === 'private' && e.action !== 'open' ? (
            <View style={[styles.notice, { backgroundColor: '#F1F5F9' }]}>
              <Icon name="lock-closed-outline" size={16} color={C.ink} />
              <Text style={[styles.noticeText, { color: C.ink }]}>Private exhibition. Access is granted by the organiser after reviewing your request.</Text>
            </View>
          ) : null}
          {e.access_type === 'invite_only' && e.action !== 'open' ? (
            <View style={[styles.notice, { backgroundColor: C.inviteBg }]}>
              <Icon name="key-outline" size={16} color={C.invite} />
              <Text style={[styles.noticeText, { color: C.invite }]}>Invite only. You need the organiser's join code to get in.</Text>
            </View>
          ) : null}
          {e.action === 'pending' ? (
            <View style={[styles.notice, { backgroundColor: '#FFF4D6' }]}>
              <Icon name="time-outline" size={16} color={C.pending} />
              <Text style={[styles.noticeText, { color: C.pending }]}>Request pending. Waiting for the organiser to review it.</Text>
            </View>
          ) : null}
          {e.action === 'rejected' ? (
            <View style={[styles.notice, { backgroundColor: '#FDECEC' }]}>
              <Icon name="close-circle-outline" size={16} color={C.rejected} />
              <Text style={[styles.noticeText, { color: C.rejected }]}>Request not approved.{e.decision_note ? `\n"${e.decision_note}"` : ''}</Text>
            </View>
          ) : null}

          {e.description ? (<><Text style={styles.h}>About this exhibition</Text><Text style={styles.about}>{e.description}</Text></>) : null}
          <Text style={styles.h}>Organiser</Text>
          <View style={styles.org}><View style={styles.orgAv}><Text style={styles.orgAvText}>{(e.organizer_name || '?').slice(0, 2).toUpperCase()}</Text></View><Text style={styles.orgName}>{e.organizer_name}</Text></View>
        </View>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 16) + 4 }]}>
        {e.action === 'rejected' ? (
          <ActionButton action="rejected" noun="exhibition" onPress={() => navigation.navigate('DiscoverExhibitions', { access: 'public' })} busy={false} />
        ) : primary ? (
          <TouchableOpacity style={styles.cancel} onPress={onPrimary} disabled={busy} activeOpacity={0.85}>
            {busy ? <ActivityIndicator color={C.ink} /> : <Text style={styles.cancelText}>{primary.label}</Text>}
          </TouchableOpacity>
        ) : (
          <ActionButton action={e.action} noun="exhibition" onPress={onPrimary} busy={busy} />
        )}
        {foot ? <Text style={styles.foot}>{foot}</Text> : null}
      </View>
      <CodeJoinModal target={codeOpen ? { kind: 'exhibition', item: { id: e.id, title: e.title } } : null} onClose={() => setCodeOpen(false)} onJoined={load} />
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
  back: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '800', color: C.ink },
  cover: { height: 200, backgroundColor: C.mist },
  count: { position: 'absolute', right: 14, bottom: 14, backgroundColor: 'rgba(15,23,42,0.7)', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  countText: { color: C.white, fontSize: 11, fontWeight: '700' },
  body: { padding: 16 },
  title: { fontSize: 24, fontWeight: '800', color: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  meta: { fontSize: 13, color: C.slate, flex: 1 },
  tiles: { flexDirection: 'row', gap: 12, marginTop: 14 },
  tile: { flex: 1, backgroundColor: C.white, borderRadius: 16, borderWidth: 1, borderColor: C.mist, padding: 12 },
  tileLabel: { fontSize: 11, color: C.slate, fontWeight: '700' },
  tileValue: { fontSize: 14, fontWeight: '800', color: C.ink, marginTop: 4 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 14, padding: 12, marginTop: 14 },
  noticeText: { flex: 1, fontSize: 12.5, lineHeight: 18, fontWeight: '600' },
  h: { fontSize: 16, fontWeight: '800', color: C.ink, marginTop: 20 },
  about: { fontSize: 13.5, lineHeight: 20, color: C.slate, marginTop: 6 },
  org: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, backgroundColor: C.white, borderRadius: 16, borderWidth: 1, borderColor: C.mist, padding: 12 },
  orgAv: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.blush, alignItems: 'center', justifyContent: 'center' },
  orgAvText: { color: C.deep, fontWeight: '800', fontSize: 13 },
  orgName: { fontSize: 14, fontWeight: '700', color: C.ink, flex: 1 },
  bar: { backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.mist, padding: 16, paddingBottom: 20 },
  foot: { fontSize: 12, color: C.slate, textAlign: 'center', marginTop: 8 },
  cancel: { borderRadius: 14, paddingVertical: 12, alignItems: 'center', borderWidth: 1.5, borderColor: C.mist, backgroundColor: C.white },
  cancelText: { fontSize: 14, fontWeight: '700', color: C.ink },
});
