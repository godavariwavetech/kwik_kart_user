import React, { useCallback, useState } from 'react';
import { View, ScrollView } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useDispatch } from 'react-redux';
import * as orgsApi from '../../../api/endpoints/orgs';
import { resolveImage } from '../../ecommerce/imageUrl';
import { showToast, confirm } from '../../ecommerce/toast';
import { openStore } from '../openStore';
import { C, ActionButton, EmptyState } from '../DiscoverUi';
import CodeJoinModal from '../CodeJoinModal';
import { DetailHero, DetailSheet, DetailTitle, MetaRow, InfoTiles, Notice, SectionTitle, AboutText, OrganiserCard, DetailBar, CancelButton, DetailSkeleton, DetailTopBar, detailPage } from '../DetailUi';

// One store, in the Discovery design. Public: join at once. Private: send a request, wait, then open.
// Invite only: enter the store's code. (Org membership status: 1 pending, 2 member, 3 not approved.)
export default function DiscoverStoreDetailScreen({ navigation, route }) {
  const orgId = route.params.orgId;
  const dispatch = useDispatch();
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
    return (
      <View style={detailPage}>
        <DetailTopBar navigation={navigation} />
        <EmptyState icon="alert-circle-outline" title="Store not available" text={error} />
      </View>
    );
  }
  if (!org) return <DetailSkeleton navigation={navigation} />;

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
    <View style={detailPage}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <DetailHero navigation={navigation} src={src} icon="storefront-outline" access={access} countLabel={data.member_count ? `${data.member_count} members` : null} />
        <DetailSheet>
          <DetailTitle kicker="Store" title={org.org_name} />
          <MetaRow icon="location-outline" text={place} />

          {access === 'private' && action !== 'open' ? (
            <Notice icon="lock-closed-outline" color={C.ink} bg="#F1E3E7">Private store. Send a request and the store decides who joins.</Notice>
          ) : null}
          {access === 'invite_only' && action !== 'open' ? (
            <Notice icon="key-outline" color={C.invite} bg={C.inviteBg}>Invite only. You need the store's join code to get in.</Notice>
          ) : null}
          {action === 'pending' ? (
            <Notice icon="time-outline" color={C.pending} bg="#F1E3E7">Request pending. Waiting for the store to review it.</Notice>
          ) : null}
          {action === 'rejected' ? (
            <Notice icon="close-circle-outline" color={C.rejected} bg="#F8E9E6">Request not approved. You can send a new one.</Notice>
          ) : null}

          {org.about ? (<><SectionTitle>About this store</SectionTitle><AboutText>{org.about}</AboutText></>) : null}
        </DetailSheet>
      </ScrollView>

      <DetailBar foot={foot}>
        {action === 'pending' ? (
          <CancelButton label="Cancel Request" onPress={onPrimary} busy={busy} />
        ) : (
          <ActionButton action={action === 'rejected' ? 'request' : action} noun="org" onPress={onPrimary} busy={busy} />
        )}
      </DetailBar>
      <CodeJoinModal target={codeOpen && org ? { kind: 'org', item: { id: org.id, org_name: org.org_name } } : null} onClose={() => setCodeOpen(false)} onJoined={load} />
    </View>
  );
}
