import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Image, RefreshControl, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { backToContest } from './contestNav';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import LinearGradient from 'react-native-linear-gradient';
import * as contestApi from '../../api/endpoints/fashionContestCustomer';
import { resolveImage } from '../ecommerce/imageUrl';
import { showToast } from '../ecommerce/toast';
import Skeleton from '../../components/ui/Skeleton';
import PremiumEmpty from '../../components/ui/PremiumEmpty';
import { shareEntry } from '../ecommerce/screens/user/fashionContestUserUi';
import { D, SERIF, ctxOf } from './d2i';
import { PrimaryButton } from './D2IUi';

const nf = (n) => Number(n || 0).toLocaleString('en-IN');
const CROWN = ['#E0A62B', '#9BA3AD', '#C27A3B'];

// "Your Performance": the entry just made -- its votes, how many people took part, the live ranking -- and
// Invite to Vote (the existing share link). All from GET /my/fashion-contests/:id/leaderboard.
export function PerformanceBody({ contest, entry, reloadKey = 0, onCode }) {
  const { id, orgId } = useMemo(() => ctxOf(contest || {}), [contest]);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const r = await contestApi.getLeaderboard(id, orgId);
      setData(r.data);
      setError(null);
    } catch (e) {
      setError(e.message || 'Could not load your performance');
    }
  }, [id, orgId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { if (reloadKey) load(); }, [reloadKey, load]);

  const mine = data?.mine?.find((m) => m.entry_code === entry?.entry_code) || data?.mine?.[0] || null;
  const code = mine?.entry_code || entry?.entry_code || null;
  // Tells the screen's header which entry to share (opened from the contest page, no entry is passed in).
  useEffect(() => { onCode?.(code); }, [code, onCode]);
  const board = data?.leaderboard || [];
  const status = data?.contest?.status || contest?.status;
  const live = status === 'active';
  const approved = mine?.status === 'approved';
  const updates = status === 'completed' || contest?.winner_declared ? ['Contest completed', 'Winners have been announced.']
    : !mine && !entry ? ['No entry yet', 'Submit a look to this contest to see your votes and rank here.']
    : !mine || !approved ? ['Entry under review', 'Your look will join the leaderboard once it is approved.']
      : live ? ['Voting is Live Now!', 'Vote for your favourite looks and support participants.']
        : status === 'upcoming' ? ['Voting starts soon', 'Voting opens when the contest starts.'] : ['Voting has closed', 'Results will be announced soon.'];

  const invite = () => {
    if (!code) return showToast(entry ? 'Your entry link is not ready yet' : 'Submit a look to this contest first');
    shareEntry(code, contest?.title);
  };

  return (
    <>
        {error && !data ? (
          <PremiumEmpty icon="cloud-offline-outline" title="Couldn't load" text={error} cta="Try again" onPress={load} />
        ) : (
          <>
            <LinearGradient colors={['#F7DCE0', '#FBEFF1']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.top}>
              {(mine?.photo_url || entry?.photo_url) ? <Image source={{ uri: resolveImage(mine?.photo_url || entry?.photo_url) }} style={styles.topImg} resizeMode="cover" /> : <View style={[styles.topImg, { backgroundColor: D.tint }]} />}
              <View style={{ flex: 1, paddingLeft: 14 }}>
                <View style={styles.tag}><MaterialCommunityIcons name="crown" size={13} color={D.gold} /><Text style={styles.tagText}>Contest</Text></View>
                <Text style={styles.topTitle} numberOfLines={2}>{contest?.title}</Text>
                <View style={styles.chipRow}>
                  {(mine?.entry_code || entry?.entry_code) ? <View style={styles.chip}><Text style={styles.chipText}>ID {mine?.entry_code || entry?.entry_code}</Text></View> : null}
                  {mine?.rank ? <View style={styles.chip}><Text style={styles.chipText}>Rank #{mine.rank}</Text></View> : null}
                </View>
                <Text style={styles.part}>{mine ? (approved ? 'Your Participation' : 'Pending review') : 'Your Participation'}</Text>
              </View>
            </LinearGradient>

            {!data ? (
              <View style={styles.stats}>{[0, 1, 2].map((i) => <Skeleton key={i} width="31%" height={110} radius={16} />)}</View>
            ) : (
              <View style={styles.stats}>
                {[['people-outline', mine?.votes_count ?? 0, 'Total Votes', '#FBE3EA', D.crimson], ['people-circle-outline', data.entries_count, 'Total Participants', '#EEE9F7', D.lavInk], ['stats-chart-outline', data.votes_total, 'Votes Polled', '#E4F1DF', D.ok]].map(([ic, v, l, bg, fg]) => (
                  <View key={l} style={[styles.stat, { backgroundColor: bg }]}>
                    <Icon name={ic} size={26} color={fg} />
                    <Text style={styles.statNum}>{nf(v)}</Text>
                    <Text style={styles.statLabel}>{l}</Text>
                  </View>
                ))}
              </View>
            )}

            <View style={{ paddingHorizontal: 16 }}>
              <PrimaryButton label="Invite to Vote" icon="bullhorn-outline" onPress={invite} />
            </View>

            <View style={styles.secRow}><Text style={styles.secTitle}>Contest Updates</Text></View>
            {!data ? <View style={{ marginHorizontal: 16 }}><Skeleton width="100%" height={76} radius={16} /></View> : (
            <View style={styles.update}>
              <View style={styles.updateIcon}><Icon name="calendar-outline" size={22} color={D.crimson} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.updateTitle}>{updates[0]}</Text>
                <Text style={styles.updateSub}>{updates[1]}</Text>
              </View>
            </View>
            )}

            <View style={styles.secRow}>
              <Text style={styles.secTitle}>Leaderboard</Text>
              <View style={styles.where}><Icon name="location" size={15} color={D.crimson} /><Text style={styles.whereText} numberOfLines={1}>{contest?.exhibition_title || contest?.org_name || 'This contest'}</Text></View>
            </View>
            {!data ? (
              <View style={{ paddingHorizontal: 16, gap: 8 }}>{[0, 1, 2].map((i) => <Skeleton key={i} width="100%" height={58} radius={14} />)}</View>
            ) : board.length === 0 ? (
              <PremiumEmpty icon="trophy-outline" title="No ranked entries yet" text="Entries appear here once they are approved." />
            ) : (
              <View style={{ paddingHorizontal: 16, gap: 8 }}>
                {board.slice(0, 10).map((b, i) => (
                  <View key={b.entry_id} style={[styles.lb, i === 0 && { backgroundColor: '#FBEFC8' }, b.is_mine && styles.lbMine]}>
                    {i < 3 ? <MaterialCommunityIcons name="crown" size={26} color={CROWN[i]} style={{ width: 30 }} /> : <View style={styles.rankNo}><Text style={styles.rankNoText}>{b.rank}</Text></View>}
                    {b.photo_url ? <Image source={{ uri: resolveImage(b.photo_url) }} style={styles.lbImg} /> : <View style={[styles.lbImg, { backgroundColor: D.tint }]} />}
                    <Text style={styles.lbName} numberOfLines={1}>{b.is_mine ? 'You' : b.user_name}</Text>
                    <Text style={styles.lbVotes}>{nf(b.votes_count)} <Text style={{ fontWeight: '500' }}>Votes</Text></Text>
                  </View>
                ))}
              </View>
            )}
          </>
        )}
    </>
  );
}

// "Your Performance" screen: the entry just made. The content is PerformanceBody (kept apart from the header).
export default function D2IPerformanceScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { contest, entry, fromList } = route.params || {}; // fromList: opened from My Score Board
  const [refreshing, setRefreshing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [code, setCode] = useState(entry?.entry_code || null);
  const share = () => (code ? shareEntry(code, contest?.title) : showToast(entry ? 'Your entry link is not ready yet' : 'Submit a look to this contest first'));
  // Just submitted: back to Visitor Home (not the finished form). Opened from the contest page or My Score Board: back to it.
  // Inside a store contest, after entering: back to that contest, not out to the Visitor Home.
  const back = () => (entry && !fromList && backToContest(navigation) ? null : (entry && !fromList) || !navigation.canGoBack() ? navigation.popTo('VisitorHome') : navigation.goBack());
  return (
    <View style={styles.page}>
      <StatusBar barStyle="dark-content" backgroundColor={D.paper} />
      <View style={[styles.head, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={back} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Back">
          <Icon name="chevron-back" size={26} color={D.ink} />
        </TouchableOpacity>
        <Text style={styles.headTitle}>Your Performance</Text>
        <TouchableOpacity onPress={share} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Share"><Icon name="share-social-outline" size={23} color={D.ink} /></TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }} showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); setReloadKey((k) => k + 1); setTimeout(() => setRefreshing(false), 700); }} tintColor={D.burgundy} />}>
        <PerformanceBody contest={contest} entry={entry} reloadKey={reloadKey} onCode={setCode} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: D.paper },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 10 },
  headTitle: { fontSize: 19, fontWeight: '800', color: D.ink },
  top: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, borderRadius: 20, padding: 10, marginTop: 4 },
  topImg: { width: 96, height: 112, borderRadius: 14 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' },
  tagText: { color: D.ink, fontSize: 12.5, fontWeight: '700' },
  topTitle: { ...SERIF, fontSize: 21, fontWeight: '700', color: D.deep, marginTop: 3 },
  chipRow: { flexDirection: 'row', gap: 6, marginTop: 7, flexWrap: 'wrap' },
  chip: { backgroundColor: 'rgba(255,255,255,0.85)', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontSize: 12, fontWeight: '700', color: D.ink },
  part: { fontSize: 13, color: D.ink, marginTop: 8 },
  stats: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, marginVertical: 14 },
  stat: { width: '31.5%', borderRadius: 16, alignItems: 'center', paddingVertical: 16, paddingHorizontal: 4, gap: 4 },
  statNum: { fontSize: 22, fontWeight: '800', color: D.ink },
  statLabel: { fontSize: 12, color: D.ink, textAlign: 'center' },
  secRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginTop: 20, marginBottom: 10 },
  secTitle: { fontSize: 19, fontWeight: '800', color: D.ink },
  update: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, backgroundColor: D.tint2, borderRadius: 14, padding: 13 },
  updateIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: D.white, alignItems: 'center', justifyContent: 'center' },
  updateTitle: { fontSize: 15.5, fontWeight: '800', color: D.ink },
  updateSub: { fontSize: 12.5, color: D.ink, marginTop: 2 },
  where: { flexShrink: 1, marginLeft: 12, flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '55%' },
  whereText: { flexShrink: 1, color: D.crimson, fontWeight: '700', fontSize: 14 },
  lb: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: D.tint2, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 },
  lbMine: { borderWidth: 1.5, borderColor: D.burgundy },
  rankNo: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#EFE7E9', alignItems: 'center', justifyContent: 'center', marginRight: 2 },
  rankNoText: { fontWeight: '800', color: D.ink, fontSize: 13 },
  lbImg: { width: 42, height: 42, borderRadius: 21 },
  lbName: { flex: 1, fontSize: 16, fontWeight: '800', color: D.ink },
  lbVotes: { fontSize: 14.5, fontWeight: '800', color: D.ink },
});
