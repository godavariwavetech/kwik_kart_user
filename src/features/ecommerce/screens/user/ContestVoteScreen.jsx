import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, ActivityIndicator, TouchableOpacity, StatusBar } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import { resolveImage } from '../../imageUrl';
import { showToast } from '../../toast';
import { ContestPageSkeleton } from '../../components/ContestSkeletons';
import { PurpleHeader, StatusChip, PURPLE, PURPLE_SOFT, fmtRange, shareEntry } from './fashionContestUserUi';

// Voting screen for one shared entry (route.params.code -- the Fashion Contest link, or a row on the
// scoreboard). Opening it as someone who isn't in the entry's store yet joins them to that store as
// a regular member first (POST .../join -- the membership the link is meant to give), then they can
// vote. The server enforces every voting rule; this screen just shows its answer.
export default function ContestVoteScreen() {
  const navigation = useNavigation();
  const { code } = useRoute().params || {};
  const insets = useSafeAreaInsets();
  const [e, setE] = useState(null);
  const [error, setError] = useState(null);
  const [joinedNow, setJoinedNow] = useState(null); // store name, when this visit just made them a member
  const [voting, setVoting] = useState(false);
  const joinTried = useRef(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      let d = (await contestApi.getEntry(code)).data;
      if (!d.is_member && !joinTried.current) {
        joinTried.current = true;
        try {
          const j = (await contestApi.joinEntryStore(code)).data;
          if (j.joined) setJoinedNow(j.org_name);
          d = (await contestApi.getEntry(code)).data;
        } catch (err) {
          // Not fatal: the entry still shows; voting explains why it is blocked.
          showToast(err.message || 'Could not join this store');
        }
      }
      setE(d);
    } catch (err) {
      setError(err.message || 'Could not load this entry');
    }
  }, [code]);
  useEffect(() => { load(); }, [load]);

  const vote = async () => {
    setVoting(true);
    try {
      const r = (await contestApi.voteEntry(code)).data;
      setE((cur) => ({ ...cur, votes_count: r.votes_count, has_voted: true, can_vote: false, vote_message: 'Thanks! Your vote is counted.' }));
      showToast('Vote counted');
    } catch (err) {
      showToast(err.message || 'Could not vote');
      load();
    }
    setVoting(false);
  };

  const c = e?.contest;
  return (
    <View style={styles.container}>
      <View style={[styles.vHead, { paddingTop: insets.top + 12 }]}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <TouchableOpacity style={styles.vTrophy} activeOpacity={0.8} onPress={() => navigation.goBack()}>
          <Icon name="trophy" size={20} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.vHeadText}>
          <Text style={styles.vHeadTitle}>Fashion Contest</Text>
          <Text style={styles.vHeadSub} numberOfLines={1}>{e?.org_name || ' '}</Text>
        </View>
        {c?.title ? <View style={styles.vContestPill}><Text style={styles.vContestText} numberOfLines={1}>{c.title}</Text></View> : null}
      </View>
      {error ? (
        <View style={styles.centered}>
          <Text style={styles.muted}>{error}</Text>
          <TouchableOpacity onPress={load}><Text style={styles.link}>Try again</Text></TouchableOpacity>
        </View>
      ) : !e ? (
        <ContestPageSkeleton />
      ) : e.unavailable ? (
        <View style={styles.centered}>
          <Icon name="time-outline" size={44} color={PURPLE} />
          <Text style={styles.title}>{e.contest_title}</Text>
          <Text style={styles.muted}>{e.vote_message}</Text>
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}>
            {joinedNow ? (
              <View style={styles.joined}>
                <Icon name="checkmark-circle" size={18} color="#4E7D5B" />
                <Text style={styles.joinedText}>You're now a member of {joinedNow}.</Text>
              </View>
            ) : null}
            <View style={styles.vPhotoWrap}>
              <Image source={{ uri: resolveImage(e.photo_url) }} style={styles.vPhoto} resizeMode="cover" />
              <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.7)']} style={styles.vShade} />
              <View style={styles.vOverlay}>
                <Text style={styles.vName} numberOfLines={1}>{e.user_name || 'Customer'}</Text>
                <Text style={styles.vOverMeta} numberOfLines={1}>
                  Entry ID {e.entry_code}{e.product_name ? ` · ${e.product_name}` : ''}
                </Text>
              </View>
            </View>

            <View style={styles.vVotes}>
              <View style={styles.vHeart}><Icon name={e.has_voted ? 'heart' : 'heart-outline'} size={24} color="#B3402F" /></View>
              <View style={styles.flexOne}>
                <Text style={styles.vCount}>{e.votes_count}</Text>
                <Text style={styles.vCountLabel}>votes so far</Text>
              </View>
              <View style={[styles.vLive, c.status !== 'active' && styles.vLiveOff]}>
                <Text style={[styles.vLiveText, c.status !== 'active' && styles.vLiveTextOff]}>{c.status === 'active' ? 'Voting Live' : 'Voting Closed'}</Text>
              </View>
            </View>

            {e.caption ? <Text style={styles.vQuote}>“{e.caption}”</Text> : null}
            <View style={styles.vShield}>
              <Icon name="shield-checkmark-outline" size={16} color={PURPLE} />
              <Text style={styles.vShieldText}>Verified login required to vote. One vote per contest.</Text>
            </View>
          </ScrollView>

          <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
            {e.vote_message ? <Text style={[styles.note, e.has_voted && styles.noteOk]}>{e.vote_message}</Text> : null}
            <View style={styles.footerRow}>
              <TouchableOpacity
                style={[styles.cta, !e.can_vote && styles.ctaOff]}
                activeOpacity={0.9}
                disabled={!e.can_vote || voting}
                onPress={vote}
              >
                {voting ? <ActivityIndicator color="#FFFFFF" /> : (
                  <Text style={styles.ctaText}>{e.has_voted ? 'Voted' : 'Vote for This Look'}</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity style={styles.shareBox} activeOpacity={0.85} onPress={() => shareEntry(e.entry_code, c.title)}>
                <Icon name="share-social-outline" size={22} color={PURPLE} />
              </TouchableOpacity>
            </View>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F4EF' },
  flexOne: { flex: 1 },
  vHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: '#FFFFFF' },
  vTrophy: { width: 40, height: 40, borderRadius: 14, backgroundColor: PURPLE, alignItems: 'center', justifyContent: 'center' },
  vHeadText: { flex: 1 },
  vHeadTitle: { fontSize: 17, fontWeight: '700', color: '#262522' },
  vHeadSub: { fontSize: 12, color: '#77736D', marginTop: 1 },
  vContestPill: { maxWidth: 140, backgroundColor: '#F3E6EA', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  vContestText: { fontSize: 11.5, fontWeight: '700', color: PURPLE },
  vPhotoWrap: { marginHorizontal: 16, marginTop: 4, borderRadius: 22, overflow: 'hidden', backgroundColor: PURPLE_SOFT },
  vPhoto: { width: '100%', aspectRatio: 0.9 },
  vShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 130 },
  vOverlay: { position: 'absolute', left: 16, right: 16, bottom: 14 },
  vName: { fontSize: 22, fontWeight: '700', color: '#FFFFFF' },
  vOverMeta: { fontSize: 12.5, color: '#EAE3D8', marginTop: 3 },
  vVotes: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginTop: 14, backgroundColor: '#F3E6EA', borderRadius: 18, borderWidth: 1, borderColor: '#F3E6EA', padding: 12 },
  vHeart: { width: 46, height: 46, borderRadius: 16, backgroundColor: '#F8E9E6', alignItems: 'center', justifyContent: 'center' },
  vCount: { fontSize: 24, fontWeight: '700', color: '#262522' },
  vCountLabel: { fontSize: 12, color: '#77736D' },
  vLive: { backgroundColor: '#EAF1EA', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  vLiveOff: { backgroundColor: '#F3F3F1' },
  vLiveText: { fontSize: 12, fontWeight: '700', color: '#4E7D5B' },
  vLiveTextOff: { color: '#77736D' },
  vQuote: { fontSize: 16, fontStyle: 'italic', color: '#262522', marginHorizontal: 16, marginTop: 16, lineHeight: 23 },
  vShield: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 14 },
  vShieldText: { flex: 1, fontSize: 12.5, color: '#77736D' },
  shareBox: { width: 52, height: 52, borderRadius: 16, borderWidth: 1.5, borderColor: PURPLE, alignItems: 'center', justifyContent: 'center' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 28 },
  joined: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#EAF1EA', padding: 10, paddingHorizontal: 16 },
  joinedText: { color: '#4E7D5B', fontWeight: '700', fontSize: 13 },
  photo: { width: '100%', aspectRatio: 3 / 4, backgroundColor: PURPLE_SOFT },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 14, marginHorizontal: 16, marginTop: 12, borderWidth: 1, borderColor: '#F3E6EA' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { fontSize: 17, fontWeight: '700', color: '#262522' },
  title: { flex: 1, fontSize: 15.5, fontWeight: '700', color: '#262522' },
  caption: { fontSize: 13.5, color: '#262522', marginTop: 8, lineHeight: 19 },
  muted: { fontSize: 12.5, color: '#77736D', marginTop: 2, textAlign: 'center' },
  text: { fontSize: 13, color: '#262522', lineHeight: 19, marginTop: 8 },
  stats: { flexDirection: 'row', gap: 10, marginTop: 12 },
  stat: { flex: 1, backgroundColor: PURPLE_SOFT, borderRadius: 14, padding: 10, alignItems: 'center' },
  statNum: { fontSize: 20, fontWeight: '700', color: PURPLE },
  statLabel: { fontSize: 11.5, color: '#77736D' },
  link: { color: PURPLE, fontWeight: '700', fontSize: 13.5 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#F3E6EA' },
  note: { fontSize: 12.5, color: '#77736D', marginBottom: 8, textAlign: 'center' },
  noteOk: { color: '#4E7D5B', fontWeight: '700' },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cta: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: PURPLE, borderRadius: 16, paddingVertical: 14 },
  ctaOff: { opacity: 0.5 },
  ctaText: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '700' },
  iconBtn: { width: 48, height: 48, borderRadius: 16, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
});
