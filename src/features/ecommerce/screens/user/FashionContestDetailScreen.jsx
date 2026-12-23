import React, { useCallback, useRef, useState } from 'react';
import { Platform, Alert, View, Text as RNText, StyleSheet, ScrollView, Image, RefreshControl, ActivityIndicator, TouchableOpacity, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import { resolveImage } from '../../imageUrl';
import { showToast } from '../../toast';
import { useTryBuyBookings, isDelivered } from './useTryBuyBookings';
import { ContestPageSkeleton } from '../../components/ContestSkeletons';
import { PurpleHeader, StatusChip, PURPLE, PURPLE_SOFT, fmtDate, timeLine, EntryProgress, entryHint } from './fashionContestUserUi';

// One Fashion Contest: banner, status, dates, prizes, rules, and (once entries are approved) the
// top looks at this store and its winners. Everything comes from GET /my/fashion-contests/:id.
const Text = (p) => <RNText allowFontScaling={false} {...p} />; // fixed size: same look on every phone, whatever its font setting
const BURG = '#641E32';
const BG = '#FDF4F5';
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
  // Dark status-bar icons (time, battery) on this pale page. Set when the screen gains focus, so they
  // are not left white by the previous screen's burgundy header.
  useFocusEffect(useCallback(() => {
    StatusBar.setBarStyle('dark-content');
    if (Platform.OS === 'android') { StatusBar.setTranslucent(true); StatusBar.setBackgroundColor('transparent'); }
  }, []));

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

  // View Score Board only once somebody is taking part (an entry at the store, or one of mine).
  const hasParticipants = (total ?? 0) > 0 || mine.length > 0;
  const banner = c?.banner_image ? resolveImage(c.banner_image) : null;
  const when = c ? timeLine(c) : null;
  const first = c?.prizes?.[0];
  const topPrize = first?.value ? `₹${Number(first.value).toLocaleString('en-IN')}` : first?.title || null;
  const rules = c?.rules ? String(c.rules).split(/\r?\n|•/).map((r) => r.replace(/^[\s\-*\d.)]+/, '').trim()).filter(Boolean) : [];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity style={styles.back} activeOpacity={0.8} onPress={() => navigation.goBack()}>
          <Icon name="arrow-back" size={20} color={BURG} />
        </TouchableOpacity>
        <View style={styles.flex}>
          <Text style={styles.headerTitle}>Contest Overview</Text>
        </View>
      </View>
      {!c ? (
        <ContestPageSkeleton />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + (showParticipate && hasParticipants ? 170 : showParticipate || hasParticipants ? 100 : 30) }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[BURG]} />}
        >
          {banner ? (
            <Image source={{ uri: banner }} style={styles.hero} />
          ) : (
            <View style={[styles.hero, styles.centered]}><Icon name="trophy" size={48} color={BURG} /></View>
          )}

          <View style={styles.mainCard}>
            <View style={styles.titleRow}>
              <View style={styles.trophyCircle}><Icon name="trophy" size={22} color="#C9873B" /></View>
              <View style={styles.flex}>
                <Text style={styles.title} numberOfLines={2}>{c.title}</Text>
                <View style={styles.idPill}>
                  <Text style={styles.idText}>Contest ID  FC-{c.id}{c.hashtag ? ` · ${c.hashtag}` : ''}</Text>
                </View>
              </View>
              <StatusChip status={c.status} dot large />
            </View>

            <View style={styles.statRow}>
              <View style={styles.stat}>
                <View style={styles.statHead}><Icon name="calendar-outline" size={14} color={BURG} /><Text style={styles.statLabel}>Start date</Text></View>
                <Text style={styles.statVal} numberOfLines={1} adjustsFontSizeToFit>{fmtDate(c.start_date)}</Text>
              </View>
              <View style={styles.vDivider} />
              <View style={styles.stat}>
                <View style={styles.statHead}><Icon name="calendar-outline" size={17} color={BURG} /><Text style={styles.statLabel}>End date</Text></View>
                <Text style={styles.statVal} numberOfLines={1} adjustsFontSizeToFit>{fmtDate(c.end_date)}</Text>
              </View>
              <View style={styles.vDivider} />
              <View style={styles.stat}>
                <View style={styles.statHead}><Icon name="ticket-outline" size={14} color={BURG} /><Text style={styles.statLabel}>Prize amount</Text></View>
                <Text style={styles.statVal} numberOfLines={1} adjustsFontSizeToFit>{topPrize ? topPrize : '-'}</Text>
              </View>
            </View>
            <View style={styles.hDivider} />
            <View style={styles.statRow2}>
              <View style={[styles.stat2, styles.flex]}>
                <View style={styles.circleIcon}><Icon name="people" size={18} color={BURG} /></View>
                <View style={styles.flex}>
                  <Text style={styles.statLabel2}>Participation type</Text>
                  <Text style={styles.statVal2}>{noProducts ? 'Virtual Try-On' : 'Virtual Try-On · Shop Visit · Try & Buy'}</Text>
                </View>
              </View>
              <View style={styles.vDivider2} />
              <View style={[styles.stat2, styles.entriesCol]}>
                <View style={styles.circleIcon}><Icon name="reader-outline" size={18} color={BURG} /></View>
                <View>
                  <Text style={styles.statLabel2}>Total entries</Text>
                  <Text style={styles.statVal2}>{total ?? '-'}</Text>
                </View>
              </View>
            </View>
            {when ? (
              <View style={styles.whenPill}>
                <Icon name="time-outline" size={17} color={BURG} />
                <Text style={styles.whenText}>{when}</Text>
              </View>
            ) : null}
          </View>

          {mine.length ? (
            <TouchableOpacity
              style={styles.joinedBar}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('UserContestLeaderboard', { orgId, id, title: c.title })}
            >
              <Icon name="checkmark-circle" size={20} color="#4E7D5B" />
              <View style={styles.flex}>
                <Text style={styles.joinedTitle}>You're participating in this contest</Text>
                <Text style={styles.joinedSub}>
                  {mine.length} {mine.length === 1 ? 'entry' : 'entries'} · {mine.filter((m) => m.status === 'approved').length} approved,{' '}
                  {mine.filter((m) => m.status === 'pending').length} awaiting store approval
                  {mine.some((m) => m.status === 'awaiting_photo') ? `, ${mine.filter((m) => m.status === 'awaiting_photo').length} need your photo` : ''}
                </Text>
              </View>
              <Icon name="chevron-forward" size={18} color="#4E7D5B" />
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

          {c.prizes?.length ? (
            <>
              <View style={styles.prizeHead}>
                <View style={styles.prizeLine} />
                <Icon name="trophy" size={17} color={BURG} />
                <Text style={styles.prizeHeadText}>Prizes</Text>
                <View style={styles.prizeLine} />
              </View>
              <View style={styles.prizeGrid}>
                {c.prizes.map((p) => (
                  <View key={p.id} style={styles.prizeCard}>
                    <View style={styles.rank}><Text style={styles.rankText}>{p.rank}</Text></View>
                    <View style={styles.flex}>
                      <Text style={styles.itemTitle} numberOfLines={2}>{p.title}</Text>
                      <Text style={styles.muted} numberOfLines={1}>{ordinal(Number(p.rank))} place{p.description ? ` · ${p.description}` : ''}</Text>
                    </View>
                    <Icon name="gift" size={28} color="#C9873B" />
                  </View>
                ))}
              </View>
            </>
          ) : null}

          {c.description ? (
            <View style={styles.plainBlock}>
              <View style={styles.cardHead}>
                <Icon name="information-circle-outline" size={18} color={BURG} style={styles.miniIcon} />
                <View style={styles.flex}>
                  <Text style={styles.h3}>About the Contest</Text>
                  <Text style={styles.about}>{c.description}</Text>
                </View>
              </View>
            </View>
          ) : null}

          {rules.length ? (
            <View style={styles.plainBlock}>
              <View style={styles.cardHead}>
                <Icon name="list-outline" size={18} color={BURG} style={styles.miniIcon} />
                <View style={styles.flex}>
                  <Text style={styles.h3}>Contest Rules</Text>
                  <View style={styles.rules}>
                    {rules.map((r, i) => (
                      <View key={i} style={styles.ruleRow}>
                        <Icon name="checkmark" size={14} color={BURG} />
                        <Text style={styles.ruleText}>{r}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              </View>
            </View>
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
      {c && (showParticipate || hasParticipants) ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          {showParticipate ? (
            <TouchableOpacity activeOpacity={0.9} onPress={participate}>
              <LinearGradient colors={['#641E32', '#7E2A40']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cta}>
                <Icon name="sparkles" size={17} color="#FFFFFF" />
                <Text style={styles.ctaText}>Continue to Participate</Text>
                <Icon name="arrow-forward" size={17} color="#FFFFFF" />
              </LinearGradient>
            </TouchableOpacity>
          ) : null}
          {hasParticipants ? (
            <TouchableOpacity
              style={[styles.outline, showParticipate && styles.outlineGap]}
              activeOpacity={0.9}
              onPress={() => navigation.navigate('UserContestScoreboard', { orgId, id, title: c.title })}
            >
              <Icon name="stats-chart" size={16} color={BURG} />
              <Text style={styles.outlineText}>View Score Board</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  flex: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12, backgroundColor: BG },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginRight: 14, shadowColor: '#641E32', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: BURG },
  headerSub: { fontSize: 12.5, color: '#7D6F70', marginTop: 1 },
  titleBlock: { paddingHorizontal: 16, marginTop: 16 },
  summary: { backgroundColor: '#F3E6EA', borderRadius: 20, padding: 16, marginHorizontal: 16, marginTop: 14, borderWidth: 1, borderColor: '#F3E6EA' },
  sumRow: { flexDirection: 'row', gap: 12, marginBottom: 14 },
  sumVal: { fontSize: 16, fontWeight: '700', color: '#2B1A1F', marginTop: 3 },
  typeBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#F3E6EA' },
  typeIcon: { width: 32, height: 32, borderRadius: 18, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  typeVal: { fontSize: 14, fontWeight: '700', color: '#2B1A1F', marginTop: 2 },
  h2: { fontSize: 17, fontWeight: '700', color: BURG },
  about: { fontSize: 12.5, color: '#7D6F70', lineHeight: 18, marginTop: 3 },
  rules: { marginTop: 6, gap: 4 },
  ruleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ruleText: { flex: 1, fontSize: 12.5, color: '#7D6F70', lineHeight: 17 },
  hero: { width: '100%', height: 160, backgroundColor: '#F6D6DC' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 14, marginHorizontal: 16, marginTop: 12, borderWidth: 1, borderColor: '#F3E6EA' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 17, fontWeight: '700', color: BURG },
  tag: { fontSize: 13, fontWeight: '700', color: PURPLE, marginTop: 6 },
  dates: { flexDirection: 'row', gap: 10, marginTop: 12 },
  dateBox: { flex: 1, backgroundColor: PURPLE_SOFT, borderRadius: 14, padding: 10 },
  dateLabel: { fontSize: 11, color: '#7D6F70', fontWeight: '600' },
  dateVal: { fontSize: 14, fontWeight: '700', color: PURPLE, marginTop: 2 },
  when: { fontSize: 13, fontWeight: '700', color: '#4E7D5B', marginTop: 10 },
  text: { fontSize: 13.5, color: '#2B1A1F', lineHeight: 20, marginTop: 10 },
  section: { fontSize: 14, fontWeight: '700', color: '#2B1A1F', marginTop: 18, marginHorizontal: 16 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  rank: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F8DDE3', alignItems: 'center', justifyContent: 'center' },
  rankText: { fontSize: 14, fontWeight: '700', color: BURG },
  pos: { width: 18, fontWeight: '700', color: '#7D6F70', textAlign: 'center' },
  itemTitle: { fontSize: 12.5, fontWeight: '700', color: '#2B1A1F' },
  muted: { fontSize: 11, color: '#7D6F70', marginTop: 2 },
  value: { fontSize: 12.5, fontWeight: '700', color: PURPLE },
  thumb: { width: 44, height: 44, borderRadius: 12, backgroundColor: PURPLE_SOFT },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12, paddingTop: 8, backgroundColor: BG },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: 999, paddingVertical: 13 },
  progressCard: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, marginHorizontal: 16, marginTop: 10, borderWidth: 1, borderColor: '#F3E6EA' },
  progressHead: { fontSize: 13.5, fontWeight: '700', color: '#2B1A1F' },
  uploadBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: PURPLE, borderRadius: 14, paddingVertical: 10, marginTop: 10 },
  uploadText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  progressItem: { marginTop: 10 },
  progressTitle: { fontSize: 12.5, fontWeight: '700', color: '#7D6F70' },
  progressHint: { fontSize: 12, color: '#7D6F70', marginTop: 8, textAlign: 'center', lineHeight: 17 },
  joinedBar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#EAF1EA', borderRadius: 14, padding: 12, marginHorizontal: 16, marginTop: 12 },
  joinedTitle: { fontSize: 13.5, fontWeight: '700', color: '#4E7D5B' },
  joinedSub: { fontSize: 12, color: '#4E7D5B', marginTop: 2 },
  outline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1.5, borderColor: BURG, borderRadius: 999, paddingVertical: 11, backgroundColor: '#FFFFFF' },
  outlineGap: { marginTop: 10 },
  outlineText: { color: BURG, fontSize: 15, fontWeight: '700' },
  ctaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  mainCard: { backgroundColor: '#FFFFFF', borderRadius: 22, padding: 14, marginHorizontal: 12, marginTop: -22, shadowColor: '#641E32', shadowOpacity: 0.1, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  trophyCircle: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#FBE5D5', alignItems: 'center', justifyContent: 'center' },
  idPill: { alignSelf: 'flex-start', backgroundColor: '#F8DDE3', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, marginTop: 4 },
  idText: { fontSize: 11.5, fontWeight: '700', color: BURG },
  statRow: { flexDirection: 'row', alignItems: 'center', marginTop: 14 },
  stat: { flex: 1, paddingHorizontal: 4 },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statLabel: { fontSize: 11, color: '#7D6F70' },
  statVal: { fontSize: 14.5, fontWeight: '700', color: '#2B1A1F', marginTop: 4 },
  vDivider: { width: 1, alignSelf: 'stretch', backgroundColor: '#EADFD0', marginHorizontal: 6 },
  hDivider: { height: 1, backgroundColor: '#EADFD0', marginVertical: 12 },
  statRow2: { flexDirection: 'row', alignItems: 'center' },
  stat2: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  entriesCol: { paddingLeft: 12 },
  vDivider2: { width: 1, height: 40, backgroundColor: '#EADFD0', marginHorizontal: 6 },
  circleIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#F8DDE3', alignItems: 'center', justifyContent: 'center' },
  statLabel2: { fontSize: 11.5, color: '#7D6F70' },
  statVal2: { fontSize: 14, fontWeight: '700', color: '#2B1A1F', marginTop: 2 },
  whenPill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#F8DDE3', borderRadius: 12, paddingVertical: 10, marginTop: 12 },
  whenText: { fontSize: 14, fontWeight: '700', color: BURG },
  infoCard: { backgroundColor: '#FBE7EB', borderRadius: 18, borderWidth: 1, borderColor: '#F3D3DA', padding: 13, marginHorizontal: 12, marginTop: 12, overflow: 'hidden' },
  infoArt: { position: 'absolute', right: 12, bottom: -6 },
  rulesCard: { backgroundColor: '#FDF0F2', borderRadius: 18, borderWidth: 1, borderColor: '#F3D3DA', padding: 13, marginHorizontal: 12, marginTop: 12 },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  headIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: BURG, alignItems: 'center', justifyContent: 'center' },
  prizeHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 20, marginHorizontal: 12 },
  prizeLine: { flex: 1, height: 1, backgroundColor: '#EBCFD6' },
  prizeHeadText: { fontSize: 17, fontWeight: '700', color: BURG },
  prizeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginHorizontal: 12, marginTop: 10 },
  prizeCard: { flexGrow: 1, flexBasis: '47%', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 10, shadowColor: '#641E32', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  plainBlock: { marginHorizontal: 16, marginTop: 18, paddingTop: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E5CBD2' },
  miniIcon: { marginTop: 1 },
  h3: { fontSize: 14.5, fontWeight: '700', color: BURG },
});
