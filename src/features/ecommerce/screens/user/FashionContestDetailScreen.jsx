import React, { useCallback, useRef, useState } from 'react';
import { Alert, View, Text, StyleSheet, ScrollView, Image, RefreshControl, ActivityIndicator, TouchableOpacity, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import { resolveImage } from '../../imageUrl';
import { showToast } from '../../toast';
import { useTryBuyBookings, isDelivered } from './useTryBuyBookings';
import { ContestPageSkeleton } from '../../components/ContestSkeletons';
import { PurpleHeader, StatusChip, PURPLE, PURPLE_SOFT, fmtDate, timeLine, EntryProgress, entryHint } from './fashionContestUserUi';

// One Fashion Contest: banner, status, dates, prizes, rules, and (once entries are approved) the
// top looks at this store and its winners. Everything comes from GET /my/fashion-contests/:id.
const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

const Thumb = ({ uri }) =>
  uri ? (
    <Image source={{ uri: resolveImage(uri) }} style={styles.thumb} />
  ) : (
    <View style={[styles.thumb, styles.centered]}><Icon name="person" size={18} color={PURPLE} /></View>
  );

export default function FashionContestDetailScreen() {
  const navigation = useNavigation();
  const { orgId, id, joinFirst } = useRoute().params || {};
  const joinTried = useRef(false);
  const insets = useSafeAreaInsets();
  const [c, setC] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [mine, setMine] = useState([]); // the customer's own entries in this contest
  const [mineLoaded, setMineLoaded] = useState(false);
  const [noProducts, setNoProducts] = useState(false);
  const [total, setTotal] = useState(null); // entries in this contest at the store
  const { pending, requests } = useTryBuyBookings(id, mine, orgId, c?.title);

  const load = useCallback(async () => {
    // Opened from a shared contest link: first become a regular member of the store running it
    // (once), then load the contest as usual so the person can participate.
    if (joinFirst && !joinTried.current) {
      joinTried.current = true;
      try {
        const j = (await contestApi.joinContest(id, orgId)).data;
        if (j.joined) showToast(`You joined ${j.org_name || 'the store'}`);
      } catch (e) {
        showToast(e.message || 'Could not join this store');
      }
    }
    // A store with no products can only run Virtual Try-On entries (outfit photo), so the types shown follow that.
    contestApi.listProducts(id, orgId).then((r) => { const l = r.data?.products || r.data?.items || r.data; setNoProducts(Array.isArray(l) && l.length === 0); }).catch(() => {});
    contestApi.getLeaderboard(id, orgId).then((r) => { setMine(r.data.mine || []); setTotal(r.data.entries_count ?? null); setMineLoaded(true); }).catch(() => { setMineLoaded(true); });
    return contestApi.getContest(id, orgId).then((res) => setC(res.data)).catch((e) => showToast(e.message));
  }, [id, orgId, joinFirst]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // Participate: a Try & Buy booking that has been delivered goes straight to the details + photo
  // page (the choice of method was already made); one still on its way is explained; otherwise the
  // usual method choice.
  const participate = () => {
    if (mine.some((m) => m.status !== 'awaiting_photo')) { // never a second entry from here
      navigation.navigate('UserContestLeaderboard', { orgId, id, title: c.title });
      return;
    }
    const toOptions = () => navigation.navigate('UserContestParticipate', { orgId, id, title: c.title, prize: topPrize, when, entries: total, virtualTryOn: !!c.virtual_try_on_enabled });
    // Already booked Try & Buy for this contest: never show the method choice again, go straight
    // to the details + photo page (a delivered booking first).
    // An entry already submitted for this contest (here or on another phone): show it, never ask
    // for the photo again.
    const submitted = mine.find((m) => m.source_module === 'try_and_buy' && m.status !== 'awaiting_photo');
    if (submitted) { // (a booking still awaiting its photo is listed, with its upload button, there)
      navigation.navigate('UserContestLeaderboard', { orgId, id, title: c.title });
      return;
    }
    const ready = pending.find((b) => isDelivered(requests[b.source_ref_id])) || pending[0];
    if (ready) {
      navigation.navigate('UserContestSubmit', {
        orgId, id, title: c.title, method: 'try_and_buy', requestId: ready.source_ref_id,
        productId: ready.product_id, productName: ready.product_name, vendorId: ready.vendorId,
      });
      return;
    }
    // Try & Buy entry already submitted: show its confirmation (awaiting store approval / live)
    // instead of the method choice again.
    const awaiting = mine.find((m) => m.source_module === 'try_and_buy');
    if (awaiting) {
      navigation.navigate('UserContestLeaderboard', { orgId, id, title: c.title });
      return;
    }
    toOptions();
  };

  // Backend truth: `mine` is the caller's own entries for this contest from the leaderboard API
  // (per contest, survives reinstall/login). A started Try & Buy draft still needing its photo
  // does not count as an entry yet, so Participate stays to finish it.
  const alreadyEntered = mine.some((m) => m.status !== 'awaiting_photo');
  const showParticipate = c?.status === 'active' && mineLoaded && !alreadyEntered; // wait for the backend answer: no flash of Participate

  const banner = c?.banner_image ? resolveImage(c.banner_image) : null;
  const when = c ? timeLine(c) : null;
  const first = c?.prizes?.[0];
  const topPrize = first?.value ? `₹${Number(first.value).toLocaleString('en-IN')}` : first?.title || null;
  const rules = c?.rules ? String(c.rules).split(/\r?\n|•/).map((r) => r.replace(/^[\s\-*\d.)]+/, '').trim()).filter(Boolean) : [];

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <TouchableOpacity style={styles.back} activeOpacity={0.8} onPress={() => navigation.goBack()}>
          <Icon name="chevron-back" size={22} color="#1F2937" />
        </TouchableOpacity>
        <View style={styles.flex}>
          <Text style={styles.headerTitle}>Contest Summary</Text>
          <Text style={styles.headerSub} numberOfLines={1}>{c?.title || 'Fashion Contest'}</Text>
        </View>
      </View>
      {!c ? (
        <ContestPageSkeleton />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + (showParticipate ? 160 : 90) }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[PURPLE]} />}
        >
          {banner ? (
            <Image source={{ uri: banner }} style={styles.hero} />
          ) : (
            <View style={[styles.hero, styles.centered]}><Icon name="trophy" size={48} color={PURPLE} /></View>
          )}

          {mine.length ? (
            <TouchableOpacity
              style={styles.joinedBar}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('UserContestLeaderboard', { orgId, id, title: c.title })}
            >
              <Icon name="checkmark-circle" size={20} color="#2E7D32" />
              <View style={styles.flex}>
                <Text style={styles.joinedTitle}>You're participating in this contest</Text>
                <Text style={styles.joinedSub}>
                  {mine.length} {mine.length === 1 ? 'entry' : 'entries'} · {mine.filter((m) => m.status === 'approved').length} approved,{' '}
                  {mine.filter((m) => m.status === 'pending').length} awaiting store approval
                  {mine.some((m) => m.status === 'awaiting_photo') ? `, ${mine.filter((m) => m.status === 'awaiting_photo').length} need your photo` : ''}
                </Text>
              </View>
              <Icon name="chevron-forward" size={18} color="#2E7D32" />
            </TouchableOpacity>
          ) : null}
          {mine.length || pending.length ? (
            <View style={styles.progressCard}>
              <Text style={styles.progressHead}>My entry progress</Text>
              {[...mine, ...pending].map((m) => (
                <View key={m.entry_id} style={styles.progressItem}>
                  <Text style={styles.progressTitle} numberOfLines={1}>{m.product_name || 'Your entry'}</Text>
                  <EntryProgress entry={m} request={requests[m.source_ref_id]} />
                  {entryHint(m, requests[m.source_ref_id]) ? <Text style={styles.progressHint}>{entryHint(m, requests[m.source_ref_id])}</Text> : null}
                  {m.booking && isDelivered(requests[m.source_ref_id]) ? (
                    <TouchableOpacity
                      style={styles.uploadBtn}
                      activeOpacity={0.85}
                      onPress={() =>
                        navigation.navigate('UserContestSubmit', {
                          orgId, id, title: c.title, method: 'try_and_buy', requestId: m.source_ref_id,
                          productId: m.product_id, productName: m.product_name, vendorId: m.vendorId,
                        })
                      }
                    >
                      <Icon name="camera-outline" size={16} color="#FFFFFF" />
                      <Text style={styles.uploadText}>Upload photo & join contest</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.titleBlock}>
            <View style={styles.row}>
              <Text style={styles.title}>{c.title}</Text>
              <StatusChip status={c.status} />
            </View>
            <Text style={styles.tag}>Contest ID FC-{c.id}{c.hashtag ? ` · ${c.hashtag}` : ''}</Text>
          </View>

          <View style={styles.summary}>
            <View style={styles.sumRow}>
              <View style={styles.flex}>
                <Text style={styles.dateLabel}>Start date</Text>
                <Text style={styles.sumVal}>{fmtDate(c.start_date)}</Text>
              </View>
              <View style={styles.flex}>
                <Text style={styles.dateLabel}>End date</Text>
                <Text style={styles.sumVal}>{fmtDate(c.end_date)}</Text>
              </View>
            </View>
            <View style={styles.sumRow}>
              <View style={styles.flex}>
                <Text style={styles.dateLabel}>Prize amount</Text>
                <Text style={styles.sumVal}>{topPrize ? topPrize : '-'}</Text>
              </View>
              <View style={styles.flex}>
                <Text style={styles.dateLabel}>Total entries</Text>
                <Text style={styles.sumVal}>{total ?? '-'}</Text>
              </View>
            </View>
            <View style={styles.typeBox}>
              <View style={styles.typeIcon}><Icon name="sparkles-outline" size={16} color={PURPLE} /></View>
              <View style={styles.flex}>
                <Text style={styles.dateLabel}>Participation type</Text>
                <Text style={styles.typeVal}>{noProducts ? 'Virtual Try-On' : 'Virtual Try-On · Shop Visit · Try & Buy'}</Text>
              </View>
            </View>
            {when ? <Text style={styles.when}>{when}</Text> : null}
          </View>

          {c.description ? (
            <>
              <Text style={styles.h2}>About the Contest</Text>
              <Text style={styles.about}>{c.description}</Text>
            </>
          ) : null}

          {rules.length ? (
            <>
              <Text style={styles.h2}>Contest Rules</Text>
              <View style={styles.rules}>
                {rules.map((r, i) => (
                  <View key={i} style={styles.ruleRow}>
                    <Icon name="checkmark" size={16} color="#2E7D32" />
                    <Text style={styles.ruleText}>{r}</Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}

          {c.prizes?.length ? (
            <>
              <Text style={styles.section}>Prizes</Text>
              <View style={styles.card}>
                {c.prizes.map((p) => (
                  <View key={p.id} style={styles.item}>
                    <View style={styles.rank}><Text style={styles.rankText}>{p.rank}</Text></View>
                    <View style={styles.flex}>
                      <Text style={styles.itemTitle}>{p.title}</Text>
                      <Text style={styles.muted}>{ordinal(Number(p.rank))} place{p.description ? ` · ${p.description}` : ''}</Text>
                    </View>
                    {p.value ? <Text style={styles.value}>₹{Number(p.value).toLocaleString('en-IN')}</Text> : null}
                  </View>
                ))}
              </View>
            </>
          ) : null}

          {c.winners?.length ? (
            <>
              <Text style={styles.section}>Winners at your store</Text>
              <View style={styles.card}>
                {c.winners.map((w) => (
                  <View key={`${w.rank}-${w.entry_code}`} style={styles.item}>
                    <Thumb uri={w.photo_url} />
                    <View style={styles.flex}>
                      <Text style={styles.itemTitle}>{ordinal(Number(w.rank))} · {w.user_name || 'Customer'}</Text>
                      <Text style={styles.muted}>{w.vendor_name}{w.prize_title ? ` · ${w.prize_title}` : ''}</Text>
                    </View>
                    <Text style={styles.value}>{w.votes_count} votes</Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}

          {c.leaderboard?.length ? (
            <>
              <TouchableOpacity activeOpacity={0.8} onPress={() => navigation.navigate('UserContestScoreboard', { orgId, id, title: c.title })}>
                <Text style={styles.section}>Top looks at your store · View scoreboard ›</Text>
              </TouchableOpacity>
              <View style={styles.card}>
                {c.leaderboard.map((e, i) => (
                  <View key={e.entry_id} style={styles.item}>
                    <Text style={styles.pos}>{i + 1}</Text>
                    <Thumb uri={e.photo_url} />
                    <View style={styles.flex}>
                      <Text style={styles.itemTitle}>{e.user_name || 'Customer'}</Text>
                      {e.caption ? <Text style={styles.muted} numberOfLines={1}>{e.caption}</Text> : null}
                    </View>
                    <Text style={styles.value}>{e.votes_count} votes</Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}

        </ScrollView>
      )}
      {c ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          {showParticipate ? (
            <TouchableOpacity
              style={styles.cta}
              activeOpacity={0.9}
              onPress={participate}
            >
              <Icon name="sparkles" size={18} color="#FFFFFF" />
              <Text style={styles.ctaText}>Continue to Participate</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            style={[styles.outline, showParticipate && styles.outlineGap]}
            activeOpacity={0.9}
            onPress={() => navigation.navigate('UserContestScoreboard', { orgId, id, title: c.title })}
          >
            <Icon name="podium-outline" size={18} color={PURPLE} />
            <Text style={styles.outlineText}>View Score Board</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F5FC' },
  flex: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12, backgroundColor: '#FFFFFF' },
  back: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: '#E5E7EB', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#1F2937' },
  headerSub: { fontSize: 12, color: '#6B7280', marginTop: 1 },
  titleBlock: { paddingHorizontal: 16, marginTop: 16 },
  summary: { backgroundColor: '#F1EBFF', borderRadius: 18, padding: 16, marginHorizontal: 16, marginTop: 14, borderWidth: 1, borderColor: '#E2D8FA' },
  sumRow: { flexDirection: 'row', gap: 12, marginBottom: 14 },
  sumVal: { fontSize: 16, fontWeight: '800', color: '#111827', marginTop: 3 },
  typeBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#E2D8FA' },
  typeIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  typeVal: { fontSize: 14, fontWeight: '800', color: '#111827', marginTop: 2 },
  h2: { fontSize: 18, fontWeight: '800', color: '#111827', marginTop: 22, marginHorizontal: 16 },
  about: { fontSize: 14, color: '#4B5563', lineHeight: 21, marginTop: 8, marginHorizontal: 16 },
  rules: { marginTop: 10, marginHorizontal: 16, gap: 10 },
  ruleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  ruleText: { flex: 1, fontSize: 14, color: '#374151', lineHeight: 20 },
  hero: { width: '100%', height: 190, backgroundColor: PURPLE_SOFT },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, marginHorizontal: 16, marginTop: 12, borderWidth: 1, borderColor: '#ECE6FA' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontSize: 18, fontWeight: '800', color: '#1F2937' },
  tag: { fontSize: 13, fontWeight: '700', color: PURPLE, marginTop: 6 },
  dates: { flexDirection: 'row', gap: 10, marginTop: 12 },
  dateBox: { flex: 1, backgroundColor: PURPLE_SOFT, borderRadius: 12, padding: 10 },
  dateLabel: { fontSize: 11, color: '#6B7280', fontWeight: '600' },
  dateVal: { fontSize: 14, fontWeight: '800', color: PURPLE, marginTop: 2 },
  when: { fontSize: 13, fontWeight: '700', color: '#2E7D32', marginTop: 10 },
  text: { fontSize: 13.5, color: '#374151', lineHeight: 20, marginTop: 10 },
  section: { fontSize: 14, fontWeight: '800', color: '#1F2937', marginTop: 18, marginHorizontal: 16 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  rank: { width: 30, height: 30, borderRadius: 15, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  rankText: { fontWeight: '800', color: PURPLE },
  pos: { width: 18, fontWeight: '800', color: '#6B7280', textAlign: 'center' },
  itemTitle: { fontSize: 14, fontWeight: '700', color: '#1F2937' },
  muted: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  value: { fontSize: 12.5, fontWeight: '800', color: PURPLE },
  thumb: { width: 44, height: 44, borderRadius: 10, backgroundColor: PURPLE_SOFT },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#ECE6FA' },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: PURPLE, borderRadius: 14, paddingVertical: 15 },
  progressCard: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 14, marginHorizontal: 16, marginTop: 10, borderWidth: 1, borderColor: '#ECE6FA' },
  progressHead: { fontSize: 13.5, fontWeight: '800', color: '#1F2937' },
  uploadBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: PURPLE, borderRadius: 12, paddingVertical: 10, marginTop: 10 },
  uploadText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
  progressItem: { marginTop: 10 },
  progressTitle: { fontSize: 12.5, fontWeight: '700', color: '#4B5563' },
  progressHint: { fontSize: 12, color: '#6B7280', marginTop: 8, textAlign: 'center', lineHeight: 17 },
  joinedBar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#EAF8EE', borderRadius: 12, padding: 12, marginHorizontal: 16, marginTop: 12 },
  joinedTitle: { fontSize: 13.5, fontWeight: '800', color: '#1B5E20' },
  joinedSub: { fontSize: 12, color: '#2E7D32', marginTop: 2 },
  outline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1.5, borderColor: PURPLE, borderRadius: 14, paddingVertical: 13 },
  outlineGap: { marginTop: 10 },
  outlineText: { color: PURPLE, fontSize: 14.5, fontWeight: '800' },
  ctaText: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '800' },
});
