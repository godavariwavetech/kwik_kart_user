import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, ActivityIndicator, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import { resolveImage } from '../../imageUrl';
import { showToast } from '../../toast';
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
      <PurpleHeader title="Vote" subtitle={e?.org_name || 'Fashion Contest'} />
      {error ? (
        <View style={styles.centered}>
          <Text style={styles.muted}>{error}</Text>
          <TouchableOpacity onPress={load}><Text style={styles.link}>Try again</Text></TouchableOpacity>
        </View>
      ) : !e ? (
        <View style={styles.centered}><ActivityIndicator color={PURPLE} /></View>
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
                <Icon name="checkmark-circle" size={18} color="#2E7D32" />
                <Text style={styles.joinedText}>You're now a member of {joinedNow}.</Text>
              </View>
            ) : null}
            <Image source={{ uri: resolveImage(e.photo_url) }} style={styles.photo} resizeMode="cover" />
            <View style={styles.card}>
              <Text style={styles.name}>{e.user_name || 'Customer'}'s look</Text>
              {e.product_name ? <Text style={styles.muted}>{e.product_name}{e.vendor_name ? ` · ${e.vendor_name}` : ''}</Text> : null}
              {e.caption ? <Text style={styles.caption}>{e.caption}</Text> : null}
              <View style={styles.stats}>
                <View style={styles.stat}><Text style={styles.statNum}>{e.votes_count}</Text><Text style={styles.statLabel}>Votes</Text></View>
                <View style={styles.stat}><Text style={styles.statNum}>{e.rank ? `#${e.rank}` : '-'}</Text><Text style={styles.statLabel}>Rank</Text></View>
              </View>
            </View>
            <View style={styles.card}>
              <View style={styles.row}>
                <Text style={styles.title}>{c.title}</Text>
                <StatusChip status={c.status} />
              </View>
              <Text style={styles.muted}>{fmtRange(c)}</Text>
              {c.description ? <Text style={styles.text}>{c.description}</Text> : null}
              {c.rules ? <Text style={[styles.text, { marginTop: 8 }]}>{c.rules}</Text> : null}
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
                  <>
                    <Icon name={e.has_voted ? 'heart' : 'heart-outline'} size={18} color="#FFFFFF" />
                    <Text style={styles.ctaText}>{e.has_voted ? 'Voted' : 'Vote'}</Text>
                  </>
                )}
              </TouchableOpacity>
              <TouchableOpacity style={styles.iconBtn} activeOpacity={0.85} onPress={() => shareEntry(e.entry_code, c.title)}>
                <Icon name="share-social-outline" size={20} color={PURPLE} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.iconBtn}
                activeOpacity={0.85}
                onPress={() => navigation.navigate('UserContestLeaderboard', { orgId: e.org_id, id: c.id, title: c.title })}
              >
                <Icon name="podium-outline" size={20} color={PURPLE} />
              </TouchableOpacity>
            </View>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F5FC' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 28 },
  joined: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#EAF8EE', padding: 10, paddingHorizontal: 16 },
  joinedText: { color: '#2E7D32', fontWeight: '700', fontSize: 13 },
  photo: { width: '100%', aspectRatio: 3 / 4, backgroundColor: PURPLE_SOFT },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, marginHorizontal: 16, marginTop: 12, borderWidth: 1, borderColor: '#ECE6FA' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { fontSize: 17, fontWeight: '800', color: '#1F2937' },
  title: { flex: 1, fontSize: 15.5, fontWeight: '800', color: '#1F2937' },
  caption: { fontSize: 13.5, color: '#374151', marginTop: 8, lineHeight: 19 },
  muted: { fontSize: 12.5, color: '#6B7280', marginTop: 2, textAlign: 'center' },
  text: { fontSize: 13, color: '#374151', lineHeight: 19, marginTop: 8 },
  stats: { flexDirection: 'row', gap: 10, marginTop: 12 },
  stat: { flex: 1, backgroundColor: PURPLE_SOFT, borderRadius: 12, padding: 10, alignItems: 'center' },
  statNum: { fontSize: 20, fontWeight: '800', color: PURPLE },
  statLabel: { fontSize: 11.5, color: '#6B7280' },
  link: { color: PURPLE, fontWeight: '800', fontSize: 13.5 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#ECE6FA' },
  note: { fontSize: 12.5, color: '#6B7280', marginBottom: 8, textAlign: 'center' },
  noteOk: { color: '#2E7D32', fontWeight: '700' },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cta: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: PURPLE, borderRadius: 14, paddingVertical: 14 },
  ctaOff: { opacity: 0.5 },
  ctaText: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '800' },
  iconBtn: { width: 48, height: 48, borderRadius: 14, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
});
