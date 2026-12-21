import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, StatusBar, RefreshControl, StyleSheet, Image, Dimensions, Keyboard } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useSelector, useDispatch } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import * as discoverApi from '../../../api/endpoints/discover';
import { showToast } from '../../ecommerce/toast';
import { C, Section, Rail, ItemCard, EmptyState, DiscoverNav, runItemAction, ActionButton, fmtRange } from '../DiscoverUi';
import { DiscoverHomeSkeleton } from '../DiscoverSkeleton';
import { resolveImage } from '../../ecommerce/imageUrl';
import CodeJoinModal from '../CodeJoinModal';

const BANNER_W = Dimensions.get('window').width - 32;

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

// Discovery Home (2026-12-29): the visitor home. Everything comes from GET /discover/home -- public,
// private and invite-only stores / exhibitions / fashion contests, each with the right join action.
export default function DiscoveryHomeScreen({ navigation }) {
  const user = useSelector((s) => s.auth.user);
  const dispatch = useDispatch();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState('');
  const [busyKey, setBusyKey] = useState(null);

  // Keyboard: the whole screen must stay scrollable while it is open. If the window already resized
  // (adjustResize) no extra space is needed; if not, pad the content by the part still covered.
  const [kb, setKb] = useState(0);
  const [kbExtra, setKbExtra] = useState(0);
  const maxH = useRef(0);
  const curH = useRef(0);
  const kbRef = useRef(0);
  const recalc = () => setKbExtra(kbRef.current ? Math.max(0, kbRef.current - (maxH.current - curH.current)) : 0);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => { kbRef.current = e.endCoordinates.height; setKb(kbRef.current); setTimeout(recalc, 50); });
    const hide = Keyboard.addListener('keyboardDidHide', () => { kbRef.current = 0; setKb(0); setKbExtra(0); });
    return () => { show.remove(); hide.remove(); };
  }, []);
  const onRootLayout = (e) => {
    curH.current = e.nativeEvent.layout.height;
    if (!kbRef.current) maxH.current = Math.max(maxH.current, curH.current);
    recalc();
  };

  // No dependency on `data`: this feeds useFocusEffect, which would otherwise re-run on every load.
  // An error only shows while there is nothing to draw yet (see `error && !d` below).
  const load = useCallback(async () => {
    try {
      const res = await discoverApi.home();
      const next = res.data;
      // /discover/home sends stores with only `membership_status` (1 pending, 2 member, 3 rejected) and no
      // `action`, so work it out here: a member reads "Joined" instead of "Join Store".
      if (next?.orgs) {
        ['public', 'private', 'invite_only'].forEach((k) => {
          next.orgs[k] = (next.orgs[k] || []).map((o) => {
            if (o.action) return o;
            const m = o.membership_status;
            const action = m === 2 ? 'open' : m === 1 ? 'pending' : o.access_type === 'public' ? 'join'
              : o.access_type === 'invite_only' ? 'code' : m === 3 ? 'rejected' : 'request';
            return { ...o, action };
          });
        });
      }
      setData(next);
      setError(null);
    } catch (e) {
      setError(e.message || 'Could not load');
    }
  }, []);

  useFocusEffect(useCallback(() => { load(true); }, [load]));

  const refresh = async () => {
    setRefreshing(true);
    await load(false);
    setRefreshing(false);
  };

  const [codeTarget, setCodeTarget] = useState(null); // invite-only item awaiting its code (modal, no navigation)

  const act = async (kind, item) => {
    if (item.action === 'code' && kind !== 'contest') { setCodeTarget({ kind, item }); return; }
    const key = `${kind}${item.id}`;
    setBusyKey(key);
    const changed = await runItemAction({ kind, item, navigation, dispatch });
    setBusyKey(null);
    if (changed) load(true);
  };

  const rail = (kind, rows) => (
    <Rail
      data={rows}
      renderItem={({ item }) => (
        <ItemCard
          kind={kind}
          item={item}
          busy={busyKey === `${kind}${item.id}`}
          onPress={() => (kind === 'org' && item.action === 'code' ? navigation.navigate('DiscoverStoreDetail', { orgId: item.id }) : kind === 'exhibition' ? navigation.navigate('DiscoverExhibitionDetail', { id: item.id })
            : kind === 'contest' ? navigation.navigate('DiscoverContestDetail', { id: item.id }) : act(kind, item))}
          onAction={() => act(kind, item)}
        />
      )}
    />
  );

  const needle = q.trim().toLowerCase();
  const searching = needle.length > 0;
  const hit = (v) => String(v || '').toLowerCase().includes(needle);
  const dedupe = (rows) => { const m = {}; return rows.filter((r) => (m[r.id] ? false : (m[r.id] = 1))); };
  // Global search: store name (org_name) + exhibition name (title), across every access type.
  const exMatches = searching && data
    ? dedupe([...['public', 'private', 'invite_only'].flatMap((k) => data.exhibitions?.[k] || []), ...(data.recommended || []), ...(data.featured ? [data.featured] : [])]).filter((x) => hit(x.title))
    : [];
  const orgMatches = searching && data
    ? dedupe(['public', 'private', 'invite_only'].flatMap((k) => data.orgs?.[k] || [])).filter((o) => hit(o.org_name))
    : [];
  const d = data;
  const banners = [];
  const seenEx = {};
  if (d?.featured) { seenEx[d.featured.id] = 1; banners.push({ kind: 'exhibition', item: d.featured }); }
  // Every other exhibition that has an image shows up in the same scrolling strip, not just the featured one.
  ['public', 'private', 'invite_only'].forEach((k) => (d?.exhibitions?.[k] || []).forEach((x) => {
    if (x.banner_image && !seenEx[x.id]) { seenEx[x.id] = 1; banners.push({ kind: 'exhibition', item: x }); }
  }));
  const seen = {};
  [...(d?.contests?.public || []), ...(d?.contests?.private || []), ...(d?.trending_contests || [])].forEach((c) => {
    if (c.banner_image && !seen[c.id]) { seen[c.id] = 1; banners.push({ kind: 'contest', item: c }); }
  });
  const nothing = d && !d.featured && !['public', 'private', 'invite_only'].some((k) => d.exhibitions[k].length || d.orgs[k].length)
    && !d.contests.public.length && !d.contests.private.length;
  const name = (user?.name || user?.first_name || '').split(' ')[0];

  return (
    <SafeAreaView style={styles.bg} edges={['top']} onLayout={onRootLayout}>
      <StatusBar barStyle="dark-content" backgroundColor={C.surface} />
      <View style={styles.top}>
        <TouchableOpacity style={styles.avatar} onPress={() => navigation.navigate('MartProfile')}>
          <Text style={styles.avatarText}>{(name || 'U').slice(0, 1).toUpperCase()}</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.hello}>{greeting()}{name ? `, ${name}` : ''}</Text>
          <Text style={styles.tag}>Discover fashion & events</Text>
        </View>
        <TouchableOpacity style={styles.switchBtn} onPress={() => navigation.navigate('MyMarts')} activeOpacity={0.8}>
          <Icon name="swap-horizontal" size={16} color={C.deep} />
          <Text style={styles.switchText}>Switch</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 24 + kbExtra }}
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.deep} />}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.search}>
          <Icon name="search-outline" size={18} color={C.slate} />
          <TextInput
            style={styles.searchInput}
            value={q}
            onChangeText={setQ}
            placeholder="Search store or exhibition name"
            placeholderTextColor={C.slate}
            returnKeyType="search"
          />
          {searching ? (
            <TouchableOpacity onPress={() => setQ('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Icon name="close-circle" size={18} color={C.slate} />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Quick tiles under the search bar (Exhibitions / Contests / My Stores / Requests) -- commented out
            for now; the bottom bar and Switch button reach the same places. Uncomment to restore.
        <View style={styles.tiles}>
          {[
            ['Exhibitions', 'business-outline', C.deep, C.blush, () => navigation.navigate('DiscoverExhibitions')],
            ['Contests', 'trophy-outline', C.teal, '#EAF1EA', () => navigation.navigate('DiscoverContests')],
            ['My Stores', 'storefront-outline', C.ink, C.mist, () => navigation.navigate('MyMarts')],
            ['Requests', 'time-outline', C.pending, '#F1E3E7', () => navigation.navigate('MyRequests'), d?.requests?.pending],
          ].map(([label, icon, fg, bg, onPress, badge]) => (
            <TouchableOpacity key={label} style={styles.tile} activeOpacity={0.85} onPress={onPress}>
              <View style={[styles.tileIcon, { backgroundColor: bg }]}>
                <Icon name={icon} size={20} color={fg} />
                {badge ? <View style={styles.badge}><Text style={styles.badgeText}>{badge}</Text></View> : null}
              </View>
              <Text style={styles.tileText}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        */}

        {!d && !error ? <DiscoverHomeSkeleton /> : null}
        {error && !d ? (
          <View>
            <EmptyState icon="cloud-offline-outline" title="Couldn't load Discovery" text={error} />
            <TouchableOpacity style={styles.retry} onPress={() => load(false)}><Text style={styles.retryText}>Try again</Text></TouchableOpacity>
          </View>
        ) : null}

        {searching && d ? (
          <>
            {exMatches.length ? <Section title="Exhibitions" subtitle={`${exMatches.length} found`}>{rail('exhibition', exMatches)}</Section> : null}
            {orgMatches.length ? <Section title="Stores" subtitle={`${orgMatches.length} found`}>{rail('org', orgMatches)}</Section> : null}
            {!exMatches.length && !orgMatches.length ? <EmptyState icon="search-outline" title="No results" text={`No store or exhibition matches "${q.trim()}".`} /> : null}
          </>
        ) : null}

        {!searching && banners.length ? (
          <ScrollView horizontal pagingEnabled={false} snapToInterval={BANNER_W + 12} decelerationRate="fast"
            showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12, marginTop: 18 }}>
            {banners.map((b) => {
              const src = resolveImage(b.item.banner_image);
              const isContest = b.kind === 'contest';
              return (
                <TouchableOpacity key={b.kind + b.item.id} activeOpacity={0.9} style={[styles.featured, { width: BANNER_W }]}
                  onPress={() => navigation.navigate(isContest ? 'DiscoverContestDetail' : 'DiscoverExhibitionDetail', { id: b.item.id })}>
                  {src ? <Image source={{ uri: src }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
                  {src ? <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(43,26,31,0.5)' }]} /> : null}
                  <Text style={styles.featChip}>
                    {isContest ? 'FASHION CONTEST' : `FEATURED · ${b.item.phase === 'LIVE' ? 'Live now' : 'Upcoming'}`}
                  </Text>
                  <Text style={styles.featTitle} numberOfLines={2}>{b.item.title}</Text>
                  <Text style={styles.featMeta} numberOfLines={1}>
                    {(isContest ? [b.item.exhibition_title && `Part of ${b.item.exhibition_title}`, fmtRange(b.item.start_date, b.item.end_date)]
                      : [b.item.venue_address, fmtRange(b.item.start_date, b.item.end_date)]).filter(Boolean).join('  ·  ')}
                  </Text>
                  <ActionButton action={b.item.action} noun={b.kind} small onPress={() => act(b.kind, b.item)}
                    style={{ alignSelf: 'flex-start', paddingHorizontal: 18, marginTop: 10 }} />
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}

        {!searching ? (
          <>
        {nothing ? <EmptyState title="Nothing to discover yet" text="New exhibitions, contests and stores will appear here as soon as they are available." /> : null}

        {d?.exhibitions.public.length ? (
          <Section title="Public Exhibitions" subtitle="Open for everyone to join" onViewAll={() => navigation.navigate('DiscoverExhibitions', { access: 'public' })}>
            {rail('exhibition', d.exhibitions.public)}
          </Section>
        ) : null}
        {d?.contests.public.length ? (
          <Section title="Public Fashion Contests" subtitle="Enter now and get discovered" onViewAll={() => navigation.navigate('DiscoverContests', { access: 'public' })}>
            {rail('contest', d.contests.public)}
          </Section>
        ) : null}
        {d?.exhibitions.private.length ? (
          <Section title="Private Exhibitions" subtitle="Entry on organiser approval" onViewAll={() => navigation.navigate('DiscoverExhibitions', { access: 'private' })}>
            {rail('exhibition', d.exhibitions.private)}
          </Section>
        ) : null}
        {d?.contests.private.length ? (
          <Section title="Private Fashion Contests" subtitle="Entry on organiser approval" onViewAll={() => navigation.navigate('DiscoverContests', { access: 'private' })}>
            {rail('contest', d.contests.private)}
          </Section>
        ) : null}
        {d?.exhibitions.invite_only.length ? (
          <Section title="Invite-only Exhibitions" subtitle="You need the organiser's code" onViewAll={() => navigation.navigate('DiscoverExhibitions', { access: 'invite_only' })}>
            {rail('exhibition', d.exhibitions.invite_only)}
          </Section>
        ) : null}

        {d && (d.orgs.public.length || d.orgs.private.length || d.orgs.invite_only.length) ? (
          <>
            {d.orgs.public.length ? <Section title="Public Stores" subtitle="Join instantly">{rail('org', d.orgs.public)}</Section> : null}
            {d.orgs.private.length ? <Section title="Private Stores" subtitle="Send a request, the store approves it">{rail('org', d.orgs.private)}</Section> : null}
            {d.orgs.invite_only.length ? <Section title="Invite-only Stores" subtitle="Join with the store's code">{rail('org', d.orgs.invite_only)}</Section> : null}
          </>
        ) : null}

        {d && (d.requests.pending || d.requests.approved || d.requests.rejected) ? (
          <TouchableOpacity activeOpacity={0.9} style={styles.reqCard} onPress={() => navigation.navigate('MyRequests')}>
            <View style={{ flex: 1 }}>
              <Text style={styles.secTitle}>Your requests</Text>
              <Text style={styles.reqSub}>Track every private-access request</Text>
              <Text style={styles.reqCounts}>{d.requests.pending} pending · {d.requests.approved} approved · {d.requests.rejected} rejected</Text>
            </View>
            <Text style={styles.viewAll}>Track</Text>
          </TouchableOpacity>
        ) : null}

        {d?.recommended.length ? (
          <Section title="Recommended for you" subtitle="Exhibitions you haven't joined" onViewAll={() => navigation.navigate('DiscoverExhibitions')}>
            {rail('exhibition', d.recommended)}
          </Section>
        ) : null}
        {d?.trending_contests.length ? (
          <Section title="Trending contests" subtitle="Most entries" onViewAll={() => navigation.navigate('DiscoverContests')}>
            {rail('contest', d.trending_contests)}
          </Section>
        ) : null}
          </>
        ) : null}
      </ScrollView>
      <CodeJoinModal target={codeTarget} onClose={() => setCodeTarget(null)} onJoined={() => load(true)} />
      {kb ? null : <DiscoverNav navigation={navigation} active="DiscoveryHome" />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: C.surface },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, backgroundColor: C.surface },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.orange, borderWidth: 2, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: C.gold, fontWeight: '700', fontSize: 18 },
  hello: { fontSize: 19, fontWeight: '700', color: C.ink, letterSpacing: 0.1 },
  tag: { fontSize: 11, color: '#8C5A69', marginTop: 2, letterSpacing: 1, textTransform: 'uppercase', fontWeight: '600' },
  switchBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.white, borderWidth: 1, borderColor: C.mist, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 99 },
  switchText: { fontSize: 12, fontWeight: '600', color: C.deep, letterSpacing: 0.3 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.white, borderRadius: 99, borderWidth: 1, borderColor: C.mist, paddingHorizontal: 16, marginHorizontal: 16, marginTop: 10 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 14, color: C.ink },
  tiles: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, marginTop: 16 },
  tile: { alignItems: 'center', width: '23%' },
  tileIcon: { width: 52, height: 52, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  tileText: { fontSize: 12, fontWeight: '600', color: C.ink, marginTop: 6 },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.rejected, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeText: { color: C.white, fontSize: 10, fontWeight: '700' },
  featured: { borderRadius: 26, padding: 22, backgroundColor: C.orange, overflow: 'hidden', minHeight: 220, justifyContent: 'flex-end' },
  featChip: { alignSelf: 'flex-start', backgroundColor: C.gold, color: '#2B1A1F', fontSize: 10, fontWeight: '700', letterSpacing: 1, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99, overflow: 'hidden' },
  featTitle: { color: '#FFFFFF', fontSize: 26, fontWeight: '700', marginTop: 12, letterSpacing: 0.2, lineHeight: 32 },
  featMeta: { color: '#EADFD0', fontSize: 12.5, marginTop: 6 },
  secTitle: { fontSize: 20, fontWeight: '700', color: C.ink, letterSpacing: 0.1 },
  viewAll: { fontSize: 13, fontWeight: '600', color: C.deep, letterSpacing: 0.3 },
  reqCard: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginTop: 26, padding: 18, borderRadius: 22, backgroundColor: C.white, borderWidth: 1, borderColor: C.mist },
  reqSub: { fontSize: 12, color: C.slate, marginTop: 2 },
  reqCounts: { fontSize: 12, fontWeight: '600', color: C.pending, marginTop: 6 },
  retry: { alignSelf: 'center', backgroundColor: C.orange, paddingHorizontal: 24, paddingVertical: 11, borderRadius: 99 },
  retryText: { color: C.white, fontWeight: '700' },
});
