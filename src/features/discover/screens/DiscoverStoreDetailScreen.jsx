import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StatusBar, ActivityIndicator, StyleSheet, Image } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useDispatch } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import * as orgsApi from '../../../api/endpoints/orgs';
import AccessBadge from '../../ecommerce/components/AccessBadge';
import { accessMeta } from '../../ecommerce/accessTypes';
import { resolveImage } from '../../ecommerce/imageUrl';
import { showToast, confirm } from '../../ecommerce/toast';
import { openStore } from '../openStore';
import { C, ActionButton, EmptyState } from '../DiscoverUi';
import CodeJoinModal from '../CodeJoinModal';

// One store, in the Discovery design. Public: join at once. Private: send a request, wait, then open.
// Invite only: enter the store's code. (Org membership status: 1 pending, 2 member, 3 not approved.)
export default function DiscoverStoreDetailScreen({ navigation, route }) {
  const orgId = route.params.orgId;
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false); // invite-only: the code popup, no other screen

  const load = useCallback(async () => {
    try {
      const res = await orgsApi.getOrg(orgId);
      setData(res.data);
      setError(null);
    } catch (err) {
      setError(err.message || 'Could not load this store');
    }
  }, [orgId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const org = data?.org;
  const status = data?.membership?.status;
  const access = org?.access_type || (org?.join_type === 1 ? 'public' : 'private');
  const action = status === 2 ? 'open' : status === 1 ? 'pending' : status === 3 ? 'rejected'
    : access === 'public' ? 'join' : access === 'invite_only' ? 'code' : 'request';

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      if (err.payload?.code === 'invite_required') setCodeOpen(true); // it turned invite only meanwhile
      else showToast(err.message || 'Something went wrong');
      load();
    } finally {
      setBusy(false);
    }
  };

  const onPrimary = () => {
    if (!org) return null;
    if (action === 'open') return run(() => openStore(org.id, navigation, dispatch));
    if (action === 'code') return setCodeOpen(true);
    if (action === 'join') {
      return run(async () => {
        await orgsApi.joinOrg(org.id);
        navigation.replace('SuccessFullyJoined', { org }); // the store's own "Successfully Joined" screen
      });
    }
    if (action === 'request' || action === 'rejected') {
      return run(async () => { await orgsApi.joinOrg(org.id); showToast('Request sent. The store will review it.'); await load(); });
    }
    if (action === 'pending') {
      return confirm({ title: 'Cancel request?', message: 'The store will no longer see your request. You can send a new one later.', confirmText: 'Cancel request', cancelText: 'Keep it', destructive: true })
        .then((ok) => ok && run(async () => { await orgsApi.leaveOrg(org.id); showToast('Request cancelled'); await load(); }));
    }
    return null;
  };

  if (error && !data) {
    return <SafeAreaView style={styles.bg}><Header navigation={navigation} /><EmptyState icon="alert-circle-outline" title="Store not available" text={error} /></SafeAreaView>;
  }
  if (!org) return <SafeAreaView style={styles.bg}><Header navigation={navigation} /><ActivityIndicator style={{ marginTop: 60 }} color={C.orange} /></SafeAreaView>;

  const m = accessMeta(access);
  const src = resolveImage(org.banner_image || org.logo);
  const place = [org.city, org.state].filter(Boolean).join(', ');
  const foot = {
    open: 'You are a member of this store',
    join: 'Free to join · Instant access',
    request: 'The store usually replies within a day or two',
    pending: "We'll notify you the moment this changes",
    rejected: 'Your last request was not approved',
    code: "Ask the store for its join code",
  }[action];

  return (
    <SafeAreaView style={styles.bg} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={C.white} />
      <Header navigation={navigation} title="Store" />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={styles.cover}>
          {src ? <Image source={{ uri: src }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: m.bg, alignItems: 'center', justifyContent: 'center' }]}><Icon name="storefront-outline" size={48} color={m.fg} /></View>
          )}
          <AccessBadge type={access} style={{ position: 'absolute', left: 14, top: 14 }} />
          {data.member_count ? <View style={styles.count}><Text style={styles.countText}>{data.member_count} members</Text></View> : null}
        </View>
        <View style={styles.body}>
          <Text style={styles.title}>{org.org_name}</Text>
          {place ? <View style={styles.row}><Icon name="location-outline" size={15} color={C.slate} /><Text style={styles.meta}>{place}</Text></View> : null}

          {access === 'private' && action !== 'open' ? (
            <View style={[styles.notice, { backgroundColor: '#F1F5F9' }]}><Icon name="lock-closed-outline" size={16} color={C.ink} /><Text style={[styles.noticeText, { color: C.ink }]}>Private store. Send a request and the store decides who joins.</Text></View>
          ) : null}
          {access === 'invite_only' && action !== 'open' ? (
            <View style={[styles.notice, { backgroundColor: C.inviteBg }]}><Icon name="key-outline" size={16} color={C.invite} /><Text style={[styles.noticeText, { color: C.invite }]}>Invite only. You need the store's join code to get in.</Text></View>
          ) : null}
          {action === 'pending' ? (
            <View style={[styles.notice, { backgroundColor: '#FFF4D6' }]}><Icon name="time-outline" size={16} color={C.pending} /><Text style={[styles.noticeText, { color: C.pending }]}>Request pending. Waiting for the store to review it.</Text></View>
          ) : null}
          {action === 'rejected' ? (
            <View style={[styles.notice, { backgroundColor: '#FDECEC' }]}><Icon name="close-circle-outline" size={16} color={C.rejected} /><Text style={[styles.noticeText, { color: C.rejected }]}>Request not approved. You can send a new one.</Text></View>
          ) : null}

          {org.about ? (<><Text style={styles.h}>About this store</Text><Text style={styles.about}>{org.about}</Text></>) : null}
        </View>
      </ScrollView>

      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 16) + 4 }]}>
        {action === 'pending' ? (
          <TouchableOpacity style={styles.cancel} onPress={onPrimary} disabled={busy} activeOpacity={0.85}>
            {busy ? <ActivityIndicator color={C.ink} /> : <Text style={styles.cancelText}>Cancel Request</Text>}
          </TouchableOpacity>
        ) : (
          <ActionButton action={action === 'rejected' ? 'request' : action} noun="org" onPress={onPrimary} busy={busy} />
        )}
        {foot ? <Text style={styles.foot}>{foot}</Text> : null}
      </View>
      <CodeJoinModal target={codeOpen && org ? { kind: 'org', item: { id: org.id, org_name: org.org_name } } : null} onClose={() => setCodeOpen(false)} onJoined={load} />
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
  cover: { height: 170, backgroundColor: C.mist },
  count: { position: 'absolute', right: 14, bottom: 14, backgroundColor: 'rgba(15,23,42,0.7)', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  countText: { color: C.white, fontSize: 11, fontWeight: '700' },
  body: { padding: 16 },
  title: { fontSize: 24, fontWeight: '800', color: C.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  meta: { fontSize: 13, color: C.slate, flex: 1 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 14, padding: 12, marginTop: 14 },
  noticeText: { flex: 1, fontSize: 12.5, lineHeight: 18, fontWeight: '600' },
  h: { fontSize: 16, fontWeight: '800', color: C.ink, marginTop: 20 },
  about: { fontSize: 13.5, lineHeight: 20, color: C.slate, marginTop: 6 },
  bar: { backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.mist, padding: 16 },
  foot: { fontSize: 12, color: C.slate, textAlign: 'center', marginTop: 8 },
  cancel: { borderRadius: 14, paddingVertical: 12, alignItems: 'center', borderWidth: 1.5, borderColor: C.mist, backgroundColor: C.white },
  cancelText: { fontSize: 14, fontWeight: '700', color: C.ink },
});
