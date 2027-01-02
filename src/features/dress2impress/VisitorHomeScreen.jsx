import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Image, FlatList, Dimensions, RefreshControl, StatusBar, ActivityIndicator, BackHandler } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useDispatch, useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import LinearGradient from 'react-native-linear-gradient';
import * as visitorApi from '../../api/endpoints/visitor';
import * as orgsApi from '../../api/endpoints/orgs';
import * as discoverApi from '../../api/endpoints/discover';
import { resolveImage } from '../ecommerce/imageUrl';
import { confirm, showToast } from '../ecommerce/toast';
import { ACCESS_INVITE, ACCESS_PRIVATE, normalizeAccess } from '../ecommerce/accessTypes';
import CodeJoinModal from '../discover/CodeJoinModal';
import Skeleton from '../../components/ui/Skeleton';
import PremiumEmpty from '../../components/ui/PremiumEmpty';
import { openStore } from '../discover/openStore';
import { D } from './d2i';
import { D2ILogo } from './D2IUi';
import StoreTypeIcon, { StoreTypeTile, TYPE_TILE } from './StoreTypeIcon';
import EntryTile from './EntryTile';
import { prizeLabel, timeLabel } from './D2IInfo';

const W = Dimensions.get('window').width;
// Store types: one sliding row; "See all" opens them as a grid, four in a row.
const TYPE_GAP = 12;
const TYPE_W = Math.floor((W - 32 - TYPE_GAP * 3) / 4);
const BANNER_W = W - 32;
const BANNER_H = Math.round(BANNER_W * 0.5);

// Contest rows cycle through these, as in the design: light pink / peach / mint cards; `accent` colours the icons and the
// calendar page, `text` the time left and the prize.
const ROW = [
  { bg: ['#FCE4E7', '#F6CFD6'], accent: '#9D122F', text: '#7A1430' },
  { bg: ['#FEF2E6', '#F8DFC4'], accent: '#CE7D26', text: '#7A3E12' },
  { bg: ['#F0F6F1', '#D3E6D9'], accent: '#156631', text: '#1C5231' },
];

// Label on every contest card. Joined (the visitor has an entry) beats the access type.
const ACCESS_LABEL = { public: 'Public', private: 'Private', invite_only: 'Invite Only' };
// Filter tabs above the list: All and Joined always, then one for each other label some contest has right now.
const CONTEST_TABS = ['All', 'Joined', 'Public', 'Private', 'Invite Only'];
const accessLabel = (c) => (c.joined ? 'Joined' : (ACCESS_LABEL[c.access_type || 'public'] || 'Public'));

// The calendar page on a contest card: from and to dates ("DEC-JAN" over "29-02"; one day only -> just that day), its
// top in the card's own colour.
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const dayDate = (v) => { const d = v ? new Date(v) : null; return d && !Number.isNaN(d.getTime()) ? d : null; };
const dd = (d) => String(d.getDate()).padStart(2, '0');
function ContestDate({ contest, accent }) {
  const start = dayDate(contest.start_date);
  const end = dayDate(contest.end_date) || start;
  const month = !start ? '' : start.getMonth() === end.getMonth() ? MONTHS[start.getMonth()] : `${MONTHS[start.getMonth()]}-${MONTHS[end.getMonth()]}`;
  const oneDay = !!start && start.toDateString() === end.toDateString();
  return (
    <View style={styles.cal} accessible accessibilityLabel={start ? `${start.getDate()} ${MONTHS[start.getMonth()]} to ${end.getDate()} ${MONTHS[end.getMonth()]}` : 'Dates not set'}>
      <View style={[styles.calHead, { backgroundColor: accent }]}><Text style={styles.calMonth} allowFontScaling={false} numberOfLines={1}>{month}</Text></View>
      {start ? <Text style={styles.calDay} allowFontScaling={false} numberOfLines={1}>{oneDay ? dd(start) : `${dd(start)}-${dd(end)}`}</Text>
        : <MaterialCommunityIcons name="calendar-blank-outline" size={24} color={accent} style={{ marginTop: 6 }} />}
    </View>
  );
}

export default function VisitorHomeScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const user = useSelector((s) => s.auth.user);
  const [tab, setTab] = useState(route?.params?.tab === 'stores' ? 'stores' : 'dress'); // 'dress' | 'stores'
  useEffect(() => { if (route?.params?.tab) setTab(route.params.tab === 'stores' ? 'stores' : 'dress'); }, [route?.params?.tab]);
  const [banners, setBanners] = useState(null);
  const [contests, setContests] = useState(null);
  const [listOnly, setListOnly] = useState(false); // "View All": just the contest list, in place
  useEffect(() => {
    if (!listOnly) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setListOnly(false); return true; });
    return () => sub.remove();
  }, [listOnly]);
  const [contestTab, setContestTab] = useState('All');
  const contestTabs = useMemo(() => CONTEST_TABS
    .map((k) => ({ key: k, count: (contests || []).filter((c) => k === 'All' || accessLabel(c) === k).length }))
    .filter((t) => t.count > 0 || t.key === 'All' || t.key === 'Joined'), [contests]);
  // A tab that is gone (its last contest was joined or ended) falls back to All.
  const onTab = contestTabs.some((t) => t.key === contestTab) ? contestTab : 'All';
  const shownContests = (contests || []).filter((c) => onTab === 'All' || accessLabel(c) === onTab);
  const [stores, setStores] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [typeId, setTypeId] = useState(null);
  const [allTypes, setAllTypes] = useState(false);
  const [busy, setBusy] = useState(null);
  const [slide, setSlide] = useState(0);
  const listRef = useRef(null);
  const scrollRef = useRef(null);
  const storesTitleRef = useRef(null);
  // With the types opened as a grid, picking one jumps down to the filtered list, so the result is in view.
  const pickType = (id) => {
    setTypeId(id);
    if (allTypes) setTimeout(() => {
      const node = storesTitleRef.current;
      if (!node || !scrollRef.current) return;
      node.measureLayout(scrollRef.current, (_x, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }), () => {});
    }, 60);
  };

  const load = useCallback(async () => {
    // Three independent calls: one failing must not blank the others.
    const [b, c, s] = await Promise.allSettled([visitorApi.banners(), visitorApi.contests(), visitorApi.myStores()]);
    if (b.status === 'fulfilled') setBanners(b.value.data?.banners || []); else setBanners((x) => x || []);
    if (c.status === 'fulfilled') setContests(c.value.data?.contests || []); else setContests((x) => x);
    if (s.status === 'fulfilled') setStores(s.value.data); else setStores((x) => x);
    const failed = c.status === 'rejected' && s.status === 'rejected';
    setError(failed ? (c.reason?.message || 'Could not load') : null);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const refresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  // Banner strip advances by itself.
  useEffect(() => {
    if (!banners || banners.length < 2) return undefined;
    const t = setInterval(() => {
      setSlide((i) => {
        const n = (i + 1) % banners.length;
        try { listRef.current?.scrollToIndex({ index: n, animated: true }); } catch { /* list not ready */ }
        return n;
      });
    }, 4500);
    return () => clearInterval(t);
  }, [banners]);

  const openContest = async (c) => {
    // Every contest opens Contest Details; that screen asks to join / request / enter the code when needed.
    navigation.navigate('D2IContest', { contest: c });
  };

  const allContests = async () => contests || (await visitorApi.contests()).data?.contests || [];
  const openBanner = async (b) => {
    const l = b.link;
    if (!l) return;
    try {
      if (l.type === 'contest') {
        const hit = (await allContests()).find((x) => x.id === l.id);
        return hit ? openContest(hit) : showToast('This contest is not available right now.');
      }
      // An exhibition's banner opens its contest (a running one first), not the old exhibition page.
      if (l.type === 'exhibition') {
        const its = (await allContests()).filter((x) => x.exhibition_id === l.id);
        const hit = its.find((x) => x.status === 'active') || its[0];
        return hit ? openContest(hit) : showToast('No contest in this exhibition right now.');
      }
      if (l.type === 'store') return openStore(l.id, navigation, dispatch);
    } catch (e) { showToast(e.message || 'Could not open this'); }
  };

  const types = stores?.store_types || [];
  const mine = useMemo(() => {
    if (!stores) return [];
    const j = (stores.joined || []).map((o) => ({ key: `o${o.id}`, kind: 'joined', id: o.id, name: o.name, sub: o.city, logo: o.logo, typeId: o.store_type_id, canExit: o.role_key === 'member' || o.role_key === 'try_buy_guest' }));
    const r = (stores.recommended || []).map((o) => ({ key: `r${o.id}`, kind: 'recommended', id: o.id, name: o.name, sub: o.formatted_address || o.business_name, status: o.status, typeId: o.store_type_id }));
    return [...j, ...r];
  }, [stores]);
  const counts = useMemo(() => { const m = {}; mine.forEach((s) => { if (s.typeId) m[s.typeId] = (m[s.typeId] || 0) + 1; }); return m; }, [mine]);
  // Stores the user has not joined yet (the second half of the My Stores toggle).
  const available = useMemo(() => (stores?.available || []).map((o) => ({ key: `a${o.id}`, kind: 'available', id: o.id, name: o.name, sub: o.city, logo: o.logo, typeId: o.store_type_id, access: normalizeAccess(o.access_type), requested: o.membership_status === 1 })), [stores]);
  // Filter pills above the stores, as for the contests. The counts follow the chosen store type; an access type shows only
  // when some store the user can join has it.
  const [storeTab, setStoreTab] = useState('All');
  const storeLists = useMemo(() => {
    const ofType = (l) => (typeId ? l.filter((s) => s.typeId === typeId) : l);
    const mineHere = ofType(mine);
    const toJoin = ofType(available);
    return {
      All: [...mineHere, ...toJoin],
      Joined: mineHere,
      'Explore New': toJoin,
      Public: toJoin.filter((s) => s.access !== ACCESS_PRIVATE && s.access !== ACCESS_INVITE),
      Private: toJoin.filter((s) => s.access === ACCESS_PRIVATE),
      'Invite Only': toJoin.filter((s) => s.access === ACCESS_INVITE),
    };
  }, [mine, available, typeId]);
  const storeTabs = Object.keys(storeLists).filter((k, i) => i < 3 || storeLists[k].length > 0);
  const onStoreTab = storeTabs.includes(storeTab) ? storeTab : 'All';
  const shown = storeLists[onStoreTab];
  const typeName = (id) => (types.find((t) => t.id === id) || {}).name;
  const storesTitle = typeId ? typeName(typeId) : onStoreTab === 'All' ? 'All stores' : onStoreTab === 'Joined' ? 'Joined stores' : 'Stores you can join';
  // Nothing joined of this type, but there are some to join: say so instead of "no stores".
  const onlyToJoin = !!typeId && onStoreTab === 'Joined' && storeLists['Explore New'].length > 0;
  const [codeStore, setCodeStore] = useState(null); // the invite-only store whose code is being entered
  const reloadStores = async () => { try { setStores((await visitorApi.myStores()).data); } catch { /* keep the list */ } };
  // Exit a joined store. The membership is only switched off: joining again brings everything back. Members only -- a
  // store's own admin, seller or staff can't leave it from here.
  const exitStore = async (s) => {
    const ok = await confirm({
      title: 'Exit store?', message: `You will no longer see ${s.name} or its contests in your list. Your data is kept, and it will all be back if you join again.`,
      confirmText: 'Yes, Exit', cancelText: 'Cancel', destructive: true,
    });
    if (!ok) return;
    setBusy(s.key);
    try {
      await orgsApi.leaveOrg(s.id);
      showToast(`You exited ${s.name}`);
      await load(); // its contests and banners leave the lists too
    } catch (e) {
      showToast(e.message || 'Could not exit this store');
    }
    setBusy(null);
  };
  // Not joined list. Public: joins now. Private: asks, then sends a request. Invite only: asks for the store's code.
  const joinStore = async (s) => {
    if (s.requested) return showToast(`Your request is waiting for ${s.name} to approve it.`);
    if (s.access === ACCESS_INVITE) return setCodeStore({ kind: 'org', item: { id: s.id, org_name: s.name }, onlyThis: true });
    if (s.access === ACCESS_PRIVATE) {
      const ok = await confirm({
        title: 'Send join request?', message: `${s.name} is a private store. You can shop there once the store approves your request.`,
        confirmText: 'Send request', cancelText: 'Cancel',
      });
      if (!ok) return;
    }
    setBusy(s.key);
    try {
      const r = await orgsApi.joinOrg(s.id);
      showToast(r.data?.membership_status === 2 ? `You joined ${s.name}` : 'Join request sent');
      await reloadStores();
      setBusy(null);
      return r.data?.membership_status === 2; // true only when the person is now a member
    } catch (e) {
      showToast(e.message || 'Could not join this store');
    }
    setBusy(null);
  };
  // Store link (2027-01): the store the link was for is highlighted, and its membership flow runs once
  // per visit. Not joined: invite-only asks for the code, private sends a request, public joins and then
  // opens that store's Store Home. Already a member: it is only highlighted.
  const highlightOrgId = route?.params?.highlightOrgId != null ? Number(route.params.highlightOrgId) : null;
  const highlightRan = useRef(false);
  useEffect(() => {
    if (!highlightOrgId || highlightRan.current || !stores) return;
    highlightRan.current = true;
    const a = available.find((o) => o.id === highlightOrgId);
    if (!a) return;
    if (a.access === ACCESS_INVITE || a.access === ACCESS_PRIVATE) { joinStore(a); return; }
    joinStore(a)
      .then((ok) => { if (ok) return openStore(a.id, navigation, dispatch); })
      .catch((e) => showToast(e?.message || 'Could not open the store'));
    // joinStore and available are rebuilt each render; the ref keeps this to one run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stores, highlightOrgId]);
  /* User Home button hidden (2026-12-28), see the header below.
  // "User Home": back into the store they were last in (else their first one). With no store yet, show the ones to join.
  const lastStoreId = useSelector((s) => s.auth.lastStoreId);
  const openUserHome = async () => {
    setBusy('userHome');
    try {
      const joined = (stores || (await visitorApi.myStores()).data)?.joined || [];
      const store = joined.find((o) => o.id === lastStoreId) || joined[0];
      if (store) {
        await openStore(store.id, navigation, dispatch);
      } else {
        setTab('stores');
        setStoreTab('Explore New');
        showToast('Join a store first to open your User Home');
      }
    } catch (e) {
      showToast(e.message || 'Could not open your store');
    }
    setBusy(null);
  };
  */

  const loadFailed = !!error && !contests && !stores;
  const onStores = tab === 'stores' && !listOnly && !loadFailed; // its white panel runs to the bottom of the screen
  const initial = (user?.name || 'U').trim().slice(0, 1).toUpperCase();

  const typeTiles = (width) => [
    <StoreTypeTile key="all" all width={width} selected={!typeId} onPress={() => pickType(null)} />,
    ...types.map((t) => <StoreTypeTile key={t.id} name={t.name} width={width} count={counts[t.id]} selected={typeId === t.id} onPress={() => pickType(typeId === t.id ? null : t.id)} />),
  ];

  const renderBanner = ({ item }) => (
    <TouchableOpacity activeOpacity={item.link ? 0.9 : 1} onPress={() => openBanner(item)} style={styles.banner}>
      <Image source={{ uri: resolveImage(item.image) }} style={styles.bannerImg} resizeMode="cover" />
      {item.title ? (
        <LinearGradient colors={['rgba(43,26,31,0)', 'rgba(43,26,31,0.72)']} style={styles.bannerShade}>
          <Text style={styles.bannerTitle} numberOfLines={1}>{item.title}</Text>
        </LinearGradient>
      ) : null}
    </TouchableOpacity>
  );

  return (
    <View style={styles.page}>
      <StatusBar barStyle="dark-content" backgroundColor={D.paper} />
      {listOnly ? (
        <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
          <TouchableOpacity onPress={() => setListOnly(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Back">
            <Icon name="chevron-back" size={28} color={D.ink} />
          </TouchableOpacity>
          <Text style={[styles.secTitle, { flex: 1, textAlign: 'center' }]}>All Contests</Text>
          <View style={{ width: 28 }} />
        </View>
      ) : (
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        {/* My Organizations (the menu icon) hidden (2026-12-28): Uncomment to restore.
        <TouchableOpacity onPress={() => navigation.navigate('MyMarts')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Menu">
          <Icon name="menu" size={30} color={D.ink} />
        </TouchableOpacity>
        */}
        {/* User Home button hidden (2026-12-28); stores open from My Stores. To restore, uncomment this and openUserHome above.
        <TouchableOpacity style={styles.userHome} activeOpacity={0.85} onPress={openUserHome} disabled={busy === 'userHome'} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel="Go to User Home">
          {busy === 'userHome' ? <ActivityIndicator size={16} color="#FFFFFF" /> : <Icon name="person" size={15} color="#FFFFFF" />}
          <Text style={styles.userHomeText}>User Home</Text>
        </TouchableOpacity>
        */}
        <TouchableOpacity style={styles.avatar} onPress={() => navigation.navigate('MartProfile', { showBack: true, hideTabs: true })} accessibilityLabel="Profile" testID="visitor-profile">
          <Text style={styles.avatarText}>{initial}</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }} />
        <TouchableOpacity onPress={() => navigation.navigate('MyNotifications')} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Notifications">
          <Icon name="notifications-outline" size={26} color={D.ink} />
        </TouchableOpacity>
      </View>
      )}

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={onStores ? styles.fill : { paddingBottom: insets.bottom + 30 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={D.burgundy} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Banners */}
        {listOnly ? null : banners === null ? (
          <Skeleton width={BANNER_W} height={BANNER_H} radius={22} style={{ marginHorizontal: 16 }} />
        ) : banners.length ? (
          <View>
            <FlatList
              ref={listRef}
              data={banners}
              keyExtractor={(b) => b.key}
              horizontal
              pagingEnabled
              snapToInterval={W}
              decelerationRate="fast"
              showsHorizontalScrollIndicator={false}
              renderItem={renderBanner}
              getItemLayout={(_, i) => ({ length: W, offset: W * i, index: i })}
              onMomentumScrollEnd={(e) => setSlide(Math.round(e.nativeEvent.contentOffset.x / W))}
              onScrollToIndexFailed={() => {}}
            />
            {banners.length > 1 ? (
              <View style={styles.dots}>
                {banners.map((b, i) => <View key={b.key} style={[styles.dot, i === slide && styles.dotOn]} />)}
              </View>
            ) : null}
          </View>
        ) : (
          <LinearGradient colors={['#FBF1E4', '#F6E2D8']} style={[styles.banner, styles.brandBanner, { marginHorizontal: 16, width: BANNER_W, height: BANNER_H }]}>
            <D2ILogo size={30} sub="Fashion Contest" />
          </LinearGradient>
        )}

        {/* The two entry tiles act as the tabs */}
        {listOnly ? null : <View style={styles.tiles}>
          <EntryTile kind="dress" label={'Dress 2\nImpress'} selected={tab === 'dress'} onPress={() => setTab('dress')} />
          <EntryTile kind="stores" label={'My\nStores'} selected={tab === 'stores'} onPress={() => setTab('stores')} />
        </View>}

        {loadFailed ? (
          <View>
            <PremiumEmpty icon="cloud-offline-outline" title="Couldn't load" text={error} cta="Try again" onPress={load} />
          </View>
        ) : (tab === 'dress' || listOnly) ? (
          <View>
            {listOnly ? null : <View style={styles.secRow}>
              <Text style={styles.secTitle}>Contests List</Text>
              <TouchableOpacity onPress={() => { setContestTab('All'); setListOnly(true); }} style={styles.viewAll}>
                <Text style={styles.viewAllText}>View All</Text>
                <Icon name="chevron-forward" size={16} color={D.burgundy} />
              </TouchableOpacity>
            </View>}
            {contests?.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.cTabs} contentContainerStyle={styles.cTabsIn}>
                {contestTabs.map((t) => (
                  <TouchableOpacity key={t.key} style={[styles.cTab, onTab === t.key && styles.cTabOn]} activeOpacity={0.85} onPress={() => setContestTab(t.key)} accessibilityRole="tab" accessibilityState={{ selected: onTab === t.key }}>
                    <Text style={[styles.cTabText, onTab === t.key && styles.cTabTextOn]}>{t.key} ({t.count})</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            ) : null}
            {contests === null ? (
              <View style={{ paddingHorizontal: 16, gap: 10 }}>{[0, 1, 2].map((i) => <Skeleton key={i} width="100%" height={92} radius={16} />)}</View>
            ) : contests.length === 0 ? (
              <PremiumEmpty icon="trophy-outline" title="No contests right now" text="Fashion contests from exhibitions and your stores will show up here." />
            ) : shownContests.length === 0 ? (
              <Text style={styles.cNone}>You have not joined a contest yet. Open one from All to take part.</Text>
            ) : (
              <View style={{ paddingHorizontal: 16, gap: 10 }}>
                {shownContests.map((c) => { const t = ROW[contests.indexOf(c) % ROW.length]; return (
                  <TouchableOpacity key={`${c.exhibition_id ? 'e' : `s${c.org_id}-`}${c.id}`} activeOpacity={0.9} onPress={() => openContest(c)} testID="d2i-contest-card">
                    <LinearGradient colors={t.bg} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.row}>
                      <ContestDate contest={c} accent={t.accent} />
                      <View style={[styles.rowRule, { backgroundColor: t.accent }]} />
                      <View style={{ flex: 1 }}>
                        <View style={styles.rowTag}>
                          <Icon name="time-outline" size={14} color={t.accent} />
                          <Text style={[styles.rowTagText, { color: t.text }]}>{timeLabel(c)}</Text>
                          <View style={[styles.rowBadge, c.joined && styles.rowBadgeJoined]}>
                            {c.joined ? <Icon name="checkmark-circle" size={11} color="#FFFFFF" /> : null}
                            <Text style={styles.rowBadgeText}>{accessLabel(c)}</Text>
                          </View>
                        </View>
                        <Text style={styles.rowTitle} numberOfLines={2}>{c.title}</Text>
                        {prizeLabel(c) ? (
                          <View style={styles.rowDate}>
                            <MaterialCommunityIcons name="trophy" size={13} color={t.accent} />
                            <Text style={[styles.rowPrize, { color: t.text }]} numberOfLines={1}>{prizeLabel(c)}</Text>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.rowGo}><Icon name="chevron-forward" size={18} color={D.burgundy} /></View>
                    </LinearGradient>
                  </TouchableOpacity>
                ); })}
              </View>
            )}
            {listOnly ? null : <LinearGradient colors={['#FDEDEF', '#F8DCE0']} style={styles.promo}>
              <MaterialCommunityIcons name="gift-outline" size={46} color={D.gold} />
              <View style={styles.promoRule} />
              <View style={{ flex: 1 }}>
                <MaterialCommunityIcons name="crown" size={16} color={D.gold} />
                <Text style={styles.promoText}>Participate, Get Noticed{'\n'}& Win Exciting Rewards!</Text>
              </View>
            </LinearGradient>}
          </View>
        ) : (
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 30 }]}>
            <View style={styles.secRow}>
              <Text style={styles.secTitle}>Stores</Text>
              <TouchableOpacity style={styles.addFav} activeOpacity={0.85} onPress={() => navigation.navigate('D2IRecommend', { typeId })} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel="Add your favorite store">
                <Icon name="add" size={18} color="#FFFFFF" />
                <Text style={styles.addFavText}>Add favorite</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.sTabsWrap}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sTabsIn}>
                {storeTabs.map((k) => (
                  <TouchableOpacity key={k} style={[styles.sTab, onStoreTab === k && styles.sTabOn]} activeOpacity={0.7} onPress={() => setStoreTab(k)} accessibilityRole="tab" accessibilityState={{ selected: onStoreTab === k }}>
                    <Text style={[styles.sTabText, onStoreTab === k && styles.sTabTextOn]}>{k}{stores ? ` (${storeLists[k].length})` : ''}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            <View style={styles.typeHead}>
              <Text style={styles.typeTitle}>Store type</Text>
              {types.length > 4 ? (
                <TouchableOpacity onPress={() => setAllTypes((v) => !v)} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button">
                  <Text style={styles.seeAll}>{allTypes ? 'Show less' : 'See all'}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            {stores === null ? (
              <View style={styles.typeRow}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} width={TYPE_TILE} height={TYPE_TILE} radius={16} />)}</View>
            ) : allTypes ? (
              <View style={styles.grid}>{typeTiles(TYPE_W)}</View>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.typeScroll} contentContainerStyle={styles.typeRow}>{typeTiles(TYPE_TILE + 8)}</ScrollView>
            )}

            <View ref={storesTitleRef} collapsable={false}>
              <Text style={styles.listTitle} numberOfLines={1}>{storesTitle}</Text>
            </View>
            {stores === null ? (
              <View style={{ paddingHorizontal: 16, gap: 14 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} width="100%" height={46} radius={12} />)}</View>
            ) : shown.length === 0 ? (
              <PremiumEmpty
                icon="storefront-outline"
                title={onlyToJoin ? 'None joined of this type yet' : typeId ? 'No stores of this type yet' : (onStoreTab === 'Joined' ? 'No favorite stores yet' : 'No stores to join right now')}
                text={onlyToJoin ? 'Open Explore New to see the stores you can join.' : 'Recommend a store near you and we will notify you once it is live.'}
                cta="Add Your Favorite Store"
                onPress={() => navigation.navigate('D2IRecommend', { typeId })}
              />
            ) : (
              <View style={{ paddingHorizontal: 16 }}>
                {highlightOrgId && shown.some((s) => s.id === highlightOrgId) ? (
                  <Text style={styles.highlightNote}>This is the store you came from</Text>
                ) : null}
                {shown.map((s, i) => (
                  <TouchableOpacity
                    key={s.key}
                    style={[styles.store, i > 0 && styles.storeRule, s.id === highlightOrgId && styles.storeHighlight]}
                    activeOpacity={s.kind === 'recommended' ? 1 : 0.88}
                    disabled={busy === s.key}
                    testID={`store-row-${s.kind}`}
                    onPress={async () => {
                      if (s.kind === 'available') return joinStore(s);
                      if (s.kind !== 'joined') return showToast('We will notify you once this store is live.');
                      setBusy(s.key);
                      try { await openStore(s.id, navigation, dispatch); } catch (e) { showToast(e.message || 'Could not open the store'); }
                      setBusy(null);
                    }}
                  >
                    {s.logo ? <Image source={{ uri: resolveImage(s.logo) }} style={styles.storeLogo} /> : <StoreTypeIcon name={typeName(s.typeId)} />}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.storeName} numberOfLines={1}>{s.name}</Text>
                      <Text style={styles.storeSub} numberOfLines={1}>{[typeName(s.typeId), s.sub].filter(Boolean).join(' · ')}</Text>
                    </View>
                    {s.kind === 'available' ? (
                      busy === s.key ? <ActivityIndicator color={D.burgundy} />
                        : s.requested ? <View style={styles.pill}><Text style={styles.pillText}>Requested</Text></View>
                          : <View style={styles.joinPill}><Text style={styles.joinPillText}>{s.access === ACCESS_INVITE ? 'Enter Code' : s.access === ACCESS_PRIVATE ? 'Request' : 'Join'}</Text></View>
                    ) : s.kind === 'recommended' ? (
                      <View style={[styles.pill, s.status === 'live' && { backgroundColor: '#E4F1DF' }]}>
                        <Text style={[styles.pillText, s.status === 'live' && { color: D.ok }]}>{s.status === 'live' ? 'Live' : s.status === 'rejected' ? 'Not added' : 'Pending'}</Text>
                      </View>
                    ) : busy === s.key ? <ActivityIndicator color={D.burgundy} /> : s.canExit ? (
                      <TouchableOpacity style={styles.exitPill} onPress={() => exitStore(s)} activeOpacity={0.8} hitSlop={{ top: 12, bottom: 12, left: 8, right: 12 }} accessibilityRole="button" accessibilityLabel={`Exit ${s.name}`}>
                        <Text style={styles.exitPillText}>Exit</Text>
                      </TouchableOpacity>
                    ) : <Icon name="chevron-forward" size={18} color={D.muted} />}
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollView>
      <CodeJoinModal target={codeStore} onClose={() => setCodeStore(null)} onJoined={reloadStores} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flexGrow: 1 },
  // My Stores: a white panel with underlined tabs, a row of store types and plain rows.
  sheet: { flexGrow: 1, backgroundColor: D.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 20 },
  addFav: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: D.burgundy, borderRadius: 99, paddingLeft: 13, paddingRight: 17, paddingVertical: 10, marginLeft: 10 },
  addFavText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13.5 },
  sTabsWrap: { borderBottomWidth: 1, borderBottomColor: D.border },
  sTabsIn: { paddingHorizontal: 16, gap: 22 },
  sTab: { paddingHorizontal: 4, paddingTop: 6, paddingBottom: 11, borderBottomWidth: 2.5, borderBottomColor: 'transparent' },
  sTabOn: { borderBottomColor: D.burgundy },
  sTabText: { color: D.muted, fontSize: 13.5, fontWeight: '600' },
  sTabTextOn: { color: D.burgundy, fontWeight: '800' },
  typeHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginTop: 16, marginBottom: 6 },
  typeTitle: { color: D.muted, fontSize: 13.5, fontWeight: '600' },
  seeAll: { color: D.burgundy, fontSize: 13.5, fontWeight: '700' },
  typeScroll: { flexGrow: 0 }, // a short list must not stretch it
  typeRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 6 },
  listTitle: { color: D.ink, fontSize: 14, fontWeight: '800', paddingHorizontal: 16, marginTop: 20, marginBottom: 4 },
  exitPill: { minWidth: 72, alignItems: 'center', borderWidth: 1, borderColor: D.rose, borderRadius: 99, paddingHorizontal: 16, paddingVertical: 8 },
  exitPillText: { color: D.burgundy, fontWeight: '700', fontSize: 13 },
  joinPill: { minWidth: 72, alignItems: 'center', backgroundColor: D.burgundy, borderRadius: 99, paddingHorizontal: 16, paddingVertical: 9 },
  joinPillText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  page: { flex: 1, backgroundColor: D.paper },
  top: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 18, paddingBottom: 10 },
  userHome: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: D.burgundy, borderRadius: 99, paddingHorizontal: 13, paddingVertical: 9 },
  userHomeText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: D.burgundy, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: D.rose },
  avatarText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
  banner: { width: W, paddingHorizontal: 16 },
  bannerImg: { width: BANNER_W, height: BANNER_H, borderRadius: 22, backgroundColor: D.tint },
  bannerShade: { position: 'absolute', left: 16, right: 16, bottom: 0, height: 64, borderBottomLeftRadius: 22, borderBottomRightRadius: 22, justifyContent: 'flex-end', padding: 14 },
  bannerTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  brandBanner: { borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 10 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#EBC9D1' },
  dotOn: { backgroundColor: D.burgundy, width: 18 },
  tiles: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, marginTop: 16, marginBottom: 22 },
  secRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginBottom: 12 },
  secTitle: { fontSize: 21, fontWeight: '800', color: D.ink },
  viewAll: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  viewAllText: { color: D.burgundy, fontWeight: '700', fontSize: 14.5 },
  cTabs: { flexGrow: 0, marginBottom: 12 },
  cTabsIn: { paddingHorizontal: 16, gap: 8 },
  cTab: { borderRadius: 99, borderWidth: 1, borderColor: D.border, backgroundColor: D.white, paddingHorizontal: 15, paddingVertical: 8 },
  cTabOn: { backgroundColor: D.burgundy, borderColor: D.burgundy },
  cTabText: { color: D.ink, fontSize: 13, fontWeight: '700' },
  cTabTextOn: { color: '#FFFFFF' },
  cNone: { color: D.muted, fontSize: 13.5, textAlign: 'center', paddingHorizontal: 32, paddingVertical: 20 },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, paddingVertical: 9, paddingLeft: 11, paddingRight: 8, minHeight: 66 },
  cal: { width: 68, height: 56, borderRadius: 11, backgroundColor: '#FFFFFF', alignItems: 'center', elevation: 2, shadowColor: D.deep, shadowOpacity: 0.12, shadowRadius: 4, shadowOffset: { width: 0, height: 2 } },
  calHead: { alignSelf: 'stretch', height: 21, borderTopLeftRadius: 11, borderTopRightRadius: 11, alignItems: 'center', justifyContent: 'center' },
  calMonth: { color: '#FFFFFF', fontSize: 11, lineHeight: 15, fontWeight: '800', letterSpacing: 0.5 },
  calDay: { color: D.burgundy, fontSize: 20, lineHeight: 34, fontWeight: '800' },
  rowRule: { width: 1, alignSelf: 'stretch', opacity: 0.35, marginHorizontal: 11, marginVertical: 4 },
  rowPrize: { flex: 1, fontSize: 12, fontWeight: '800' },
  rowTag: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rowTagText: { fontSize: 12.5, fontWeight: '700' },
  rowTitle: { color: D.ink, fontSize: 15.5, fontWeight: '800', marginTop: 1 },
  rowDate: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  rowBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, marginLeft: 8, backgroundColor: '#6F7977', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  rowBadgeJoined: { backgroundColor: '#0E7E29' },
  rowBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  rowFrom: { color: 'rgba(255,255,255,0.7)', fontSize: 11, marginTop: 2 },
  rowGo: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginLeft: 6 },
  promo: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginTop: 18, borderRadius: 16, padding: 14 },
  promoRule: { width: 1, alignSelf: 'stretch', backgroundColor: '#E6B9C2' },
  promoText: { color: D.burgundy, fontSize: 15, fontWeight: '800', lineHeight: 21, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: TYPE_GAP, rowGap: 14, paddingHorizontal: 16, paddingTop: 6 },
  store: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  storeRule: { borderTopWidth: 1, borderTopColor: '#F3ECE2' },
  storeHighlight: { backgroundColor: '#FBF3F5', borderRadius: 12, borderWidth: 1.5, borderColor: D.burgundy, paddingHorizontal: 10, marginVertical: 4 },
  highlightNote: { fontSize: 12.5, fontWeight: '700', color: D.burgundy, marginTop: 4, marginBottom: 2 },
  storeLogo: { width: 46, height: 46, borderRadius: 13, backgroundColor: D.tint },
  storeName: { fontSize: 14.5, fontWeight: '700', color: D.ink },
  storeSub: { fontSize: 12.5, color: D.muted, marginTop: 2 },
  pill: { backgroundColor: D.tint, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 11.5, fontWeight: '700', color: D.crimson },
});
