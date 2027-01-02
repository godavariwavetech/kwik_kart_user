import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as discoverApi from '../../../api/endpoints/discover';
import * as exhibitionsApi from '../../../api/endpoints/exhibitions';
import CodeJoinModal from '../CodeJoinModal';
import { resolveImage } from '../../ecommerce/imageUrl';
import { showToast, confirm } from '../../ecommerce/toast';
import { C, ActionButton, EmptyState, fmtRange, fmtDay } from '../DiscoverUi';
import { DetailHero, DetailSheet, DetailTitle, MetaRow, InfoTiles, Notice, SectionTitle, AboutText, OrganiserCard, DetailBar, CancelButton, DetailSkeleton, DetailTopBar, detailPage } from '../DetailUi';

const fmtLong = (v) => { const d = new Date(v); return isNaN(d.getTime()) ? '' : `${fmtDay(d)} ${d.getFullYear()}`; };

// One fashion contest. Public: open it. Private: request, wait, then open. The contest belongs to an
// exhibition; a private / invite-only exhibition has to be joined first.
export default function DiscoverContestDetailScreen({ navigation, route }) {
  const id = route.params.id;
  const [c, setC] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false); // invite-only exhibition: ask for its code
  const autoRan = useRef(false);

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
    // Public: join the exhibition this contest belongs to (membership, not a store join).
    if (c.action === 'join') {
      return run(() => discoverApi.joinExhibition(c.exhibition_id), async () => { showToast('You are now a member of this contest.'); await load(); });
    }
    // Invite-only: the exhibition's code, entered in place.
    if (c.action === 'code') return setCodeOpen(true);
    if (c.action === 'request') return run(() => discoverApi.requestContest(c.id), async () => { showToast('Request sent. We will notify you.'); await load(); });
    if (c.action === 'pending') {
      return confirm({ title: 'Cancel request?', message: 'The organiser will no longer see your request.', confirmText: 'Cancel request', cancelText: 'Keep it', destructive: true })
        .then((ok) => ok && run(() => discoverApi.cancelContestRequest(c.id), async () => { showToast('Request cancelled'); await load(); }));
    }
    return null;
  };

  // Opened from a shared exhibition link or the scanner (2027-01): run the membership step once.
  // Public -> join the exhibition. Invite-only -> use the code from the link, else ask for it.
  // Private -> nothing automatic: the person taps Request to Join, as before.
  useEffect(() => {
    if (!c || !route.params?.autoJoin || autoRan.current) return;
    autoRan.current = true;
    if (c.action === 'join') return onPrimary();
    if (c.action === 'code') {
      const linkCode = route.params?.code;
      if (!linkCode) return setCodeOpen(true);
      exhibitionsApi.joinExhibition(linkCode)
        .then(async () => { showToast('You are now a member of this contest.'); await load(); })
        .catch(() => setCodeOpen(true));
    }
    // onPrimary and load are rebuilt each render; the ref keeps this to one run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c]);

  if (error && !c) {
    return (
      <View style={detailPage}>
        <DetailTopBar navigation={navigation} />
        <EmptyState icon="alert-circle-outline" title="Contest not available" text={error} />
      </View>
    );
  }
  if (!c) return <DetailSkeleton navigation={navigation} />;

  const src = resolveImage(c.banner_image);
  const waitUntil = c.can_request_again_at ? fmtLong(c.can_request_again_at) : null;
  const foot = {
    open: c.access_type === 'public' ? 'Open to everyone' : 'You are approved for this contest',
    request: 'Organiser usually replies in 24–48 hours',
    pending: "We'll notify you the moment this changes",
    rejected: waitUntil ? `You can send a new request after ${waitUntil}` : '',
  }[c.action];

  return (
    <View style={detailPage}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <DetailHero navigation={navigation} src={src} icon="trophy-outline" tint="trophy-outline" access={c.access_type} countLabel={c.entries_count ? `${c.entries_count} entries` : null} />
        <DetailSheet>
          <DetailTitle kicker="Fashion Contest" title={c.title} />
          {c.exhibition_title ? (
            <TouchableOpacity onPress={() => navigation.navigate('DiscoverExhibitionDetail', { id: c.exhibition_id })} activeOpacity={0.7}>
              <Text style={styles.part}>Part of <Text style={styles.partLink}>{c.exhibition_title}</Text></Text>
            </TouchableOpacity>
          ) : null}
          <InfoTiles items={[
            { icon: 'calendar-outline', label: 'Contest dates', value: fmtRange(c.start_date, c.end_date) },
            c.top_prize ? { icon: 'ribbon-outline', label: 'Top prize', value: c.top_prize } : null,
          ]} />

          {c.action === 'request' && c.access_type !== 'public' ? (
            <Notice icon="lock-closed-outline" color={C.ink} bg="#F1E3E7">Private contest. Send a request and the organiser will review your profile.</Notice>
          ) : null}
          {c.action === 'pending' ? (
            <Notice icon="time-outline" color={C.pending} bg="#F1E3E7">Request pending. Waiting for the organiser to review it.</Notice>
          ) : null}
          {c.action === 'rejected' ? (
            <Notice icon="close-circle-outline" color={C.rejected} bg="#F8E9E6">{`Request not approved.${c.decision_note ? `\n"${c.decision_note}"` : ''}`}</Notice>
          ) : null}

          {c.description ? (<><SectionTitle>About the contest</SectionTitle><AboutText>{c.description}</AboutText></>) : null}
        </DetailSheet>
      </ScrollView>

      <DetailBar foot={foot}>
        {c.action === 'pending' ? (
          <CancelButton label="Cancel Request" onPress={onPrimary} busy={busy} />
        ) : c.action === 'rejected' ? (
          <ActionButton action="rejected" noun="contest" onPress={() => navigation.navigate('DiscoverContests', { access: 'public' })} />
        ) : (
          <ActionButton action={c.action} noun="contest" onPress={onPrimary} busy={busy} />
        )}
      </DetailBar>
      <CodeJoinModal
        target={codeOpen ? { kind: 'exhibition', item: { id: c.exhibition_id, title: c.exhibition_title || c.title } } : null}
        onClose={() => setCodeOpen(false)}
        onJoined={() => { setCodeOpen(false); load(); }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  part: { fontSize: 14, color: C.slate, marginTop: 8 },
  partLink: { color: C.deep, fontWeight: '700' },
});
