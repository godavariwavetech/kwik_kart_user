import React, { useCallback, useState } from 'react';
import { View, ScrollView } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as discoverApi from '../../../api/endpoints/discover';
import { accessMeta } from '../../ecommerce/accessTypes';
import { resolveImage } from '../../ecommerce/imageUrl';
import { showToast, confirm } from '../../ecommerce/toast';
import { C, ActionButton, EmptyState, fmtRange, fmtDay } from '../DiscoverUi';
import CodeJoinModal from '../CodeJoinModal';
import { DetailHero, DetailSheet, DetailTitle, MetaRow, InfoTiles, Notice, SectionTitle, AboutText, OrganiserCard, DetailBar, CancelButton, DetailSkeleton, DetailTopBar, detailPage } from '../DetailUi';

const fmtLong = (v) => { const d = new Date(v); return isNaN(d.getTime()) ? '' : `${fmtDay(d)} ${d.getFullYear()}`; };

// One exhibition: facts, about, organiser and a sticky action that follows its access type and the
// visitor's request state (Join / Request to Join / pending + Cancel / not approved + wait / Enter Code).
export default function DiscoverExhibitionDetailScreen({ navigation, route }) {
  const id = route.params.id;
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
      <View style={detailPage}>
        <DetailTopBar navigation={navigation} />
        <EmptyState icon="alert-circle-outline" title="Exhibition not available" text={error} />
      </View>
    );
  }
  if (!e) return <DetailSkeleton navigation={navigation} />;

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
    <View style={detailPage}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <DetailHero navigation={navigation} src={src} icon={m.icon} access={e.access_type} countLabel={e.members ? `${e.members}+ members` : null} />
        <DetailSheet>
          <DetailTitle kicker="Exhibition" title={e.title} />
          <MetaRow icon="location-outline" text={e.venue_address} />
          <InfoTiles items={[
            { icon: 'calendar-outline', label: 'Dates', value: fmtRange(e.start_date, e.end_date) },
            { icon: 'storefront-outline', label: 'Stalls', value: e.stalls },
          ]} />

          {e.access_type === 'private' && e.action !== 'open' ? (
            <Notice icon="lock-closed-outline" color={C.ink} bg="#F1E3E7">Private exhibition. Access is granted by the organiser after reviewing your request.</Notice>
          ) : null}
          {e.access_type === 'invite_only' && e.action !== 'open' ? (
            <Notice icon="key-outline" color={C.invite} bg={C.inviteBg}>Invite only. You need the organiser's join code to get in.</Notice>
          ) : null}
          {e.action === 'pending' ? (
            <Notice icon="time-outline" color={C.pending} bg="#F1E3E7">Request pending. Waiting for the organiser to review it.</Notice>
          ) : null}
          {e.action === 'rejected' ? (
            <Notice icon="close-circle-outline" color={C.rejected} bg="#F8E9E6">{`Request not approved.${e.decision_note ? `\n"${e.decision_note}"` : ''}`}</Notice>
          ) : null}

          {e.description ? (<><SectionTitle>About this exhibition</SectionTitle><AboutText>{e.description}</AboutText></>) : null}
          <SectionTitle>Organiser</SectionTitle>
          <OrganiserCard name={e.organizer_name} />
        </DetailSheet>
      </ScrollView>

      <DetailBar foot={foot}>
        {e.action === 'rejected' ? (
          <ActionButton action="rejected" noun="exhibition" onPress={() => navigation.navigate('DiscoverExhibitions', { access: 'public' })} busy={false} />
        ) : primary ? (
          <CancelButton label={primary.label} onPress={onPrimary} busy={busy} />
        ) : (
          <ActionButton action={e.action} noun="exhibition" onPress={onPrimary} busy={busy} />
        )}
      </DetailBar>
      <CodeJoinModal target={codeOpen ? { kind: 'exhibition', item: { id: e.id, title: e.title } } : null} onClose={() => setCodeOpen(false)} onJoined={load} />
    </View>
  );
}
