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
import { ACCESS_INVITE, ACCESS_PRIVATE, accessMeta, normalizeAccess } from '../ecommerce/accessTypes';
import CodeJoinModal from '../discover/CodeJoinModal';
import Skeleton from '../../components/ui/Skeleton';
import PremiumEmpty from '../../components/ui/PremiumEmpty';
import { openStore } from '../discover/openStore';
import { D, dateRange } from './d2i';
import { D2ILogo } from './D2IUi';
import StoreTypeIcon, { StoreFrontIcon } from './StoreTypeIcon';
import { prizeLabel, timeLabel } from './D2IInfo';

const W = Dimensions.get('window').width;
const BANNER_W = W - 32;
const BANNER_H = Math.round(BANNER_W * 0.5);

// Contest rows cycle through these gradients, as in the design (wine / bronze / forest / plum).
const ROW = [['#7C2A42', '#4A1424'], ['#9A6B43', '#5E3B22'], ['#3F6B4F', '#25402F'], ['#8C5A69', '#4A2A3A']];

// Label on every contest card. Joined (the visitor has an entry) beats the access type.
const ACCESS_LABEL = { public: 'Public', private: 'Private', invite_only: 'Invite Only' };
const accessLabel = (c) => (c.joined ? 'Joined' : (ACCESS_LABEL[c.access_type || 'public'] || 'Public'));

// A contest card's picture: its banner, or a calendar page with the start date when it has none (or it can't be loaded).
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
function ContestThumb({ contest }) {
  const [failed, setFailed] = useState(false);
  const uri = contest.banner_image ? resolveImage(contest.banner_image) : null;
  useEffect(() => { setFailed(false); }, [uri]);
  if (uri && !failed) return <Image source={{ uri }} style={styles.rowImg} resizeMode="cover" onError={() => setFailed(true)} />;
  const start = contest.start_date ? new Date(contest.start_date) : null;
  const ok = start && !Number.isNaN(start.getTime());
  return (
    <View style={[styles.rowImg, styles.rowNoImg]}>
      {ok ? (
        <View style={styles.cal} accessible accessibilityLabel={`Starts ${start.getDate()} ${MONTHS[start.getMonth()]}`}>
          <View style={styles.calHead}><Text style={styles.calMonth} allowFontScaling={false}>{MONTHS[start.getMonth()]}</Text></View>
          <Text style={styles.calDay} allowFontScaling={false}>{start.getDate()}</Text>
        </View>
      ) : <MaterialCommunityIcons name="calendar-blank-outline" size={28} color="#F2D38A" />}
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
  const [stores, setStores] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [typeId, setTypeId] = useState(null);
  const [busy, setBusy] = useState(null);
  const [slide, setSlide] = useState(0);
  const listRef = useRef(null);
  const scrollRef = useRef(null);
  const storesTitleRef = useRef(null);
  // Tapping a store type jumps down to the filtered list, so the result is in view.
  const pickType = (id) => {
    setTypeId(id);
    setTimeout(() => {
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
  const [storesView, setStoresView] = useState('joined'); // 'joined' | 'available'
  const listed = storesView === 'available' ? available : mine;
  const shown = typeId ? listed.filter((s) => s.typeId === typeId) : listed;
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
    } catch (e) {
      showToast(e.message || 'Could not join this store');
    }
    setBusy(null);
  };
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
        setStoresView('available');
        showToast('Join a store first to open your User Home');
      }
    } catch (e) {
      showToast(e.message || 'Could not open your store');
    }
    setBusy(null);
  };
  */
  const typeName = (id) => (types.find((t) => t.id === id) || {}).name;

  const initial = (user?.name || 'U').trim().slice(0, 1).toUpperCase();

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
        <TouchableOpacity style={styles.avatar} onPress={() => navigation.navigate('MartProfile', { showBack: true, hideTabs: true })} accessibilityLabel="Profile">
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
        contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}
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
          <TouchableOpacity style={[styles.tile, { backgroundColor: D.tint }, tab === 'dress' && styles.tileOn]} activeOpacity={0.88} onPress={() => setTab('dress')}>
            <MaterialCommunityIcons name="hanger" size={34} color={D.crimson} />
            <Text style={styles.tileText}>Dress 2{'\n'}Impress</Text>
            <Icon name="chevron-forward" size={20} color={D.ink} />
          </TouchableOpacity>
          <TouchableOpacity style={[styles.tile, { backgroundColor: D.lav }, tab === 'stores' && styles.tileOn]} activeOpacity={0.88} onPress={() => setTab('stores')}>
            <StoreFrontIcon size={34} color={D.lavInk} fill="#FFFFFF" />
            <Text style={styles.tileText}>My Stores</Text>
            <Icon name="chevron-forward" size={20} color={D.ink} />
          </TouchableOpacity>
        </View>}

        {error && !contests && !stores ? (
          <View>
            <PremiumEmpty icon="cloud-offline-outline" title="Couldn't load" text={error} cta="Try again" onPress={load} />
          </View>
        ) : (tab === 'dress' || listOnly) ? (
          <View>
            {listOnly ? null : <View style={styles.secRow}>
              <Text style={styles.secTitle}>Contests List</Text>
              <TouchableOpacity onPress={() => setListOnly(true)} style={styles.viewAll}>
                <Text style={styles.viewAllText}>View All</Text>
                <Icon name="chevron-forward" size={16} color={D.burgundy} />
              </TouchableOpacity>
            </View>}
            {contests === null ? (
              <View style={{ paddingHorizontal: 16, gap: 10 }}>{[0, 1, 2].map((i) => <Skeleton key={i} width="100%" height={92} radius={16} />)}</View>
            ) : contests.length === 0 ? (
              <PremiumEmpty icon="trophy-outline" title="No contests right now" text="Fashion contests from exhibitions and your stores will show up here." />
            ) : (
              <View style={{ paddingHorizontal: 16, gap: 10 }}>
                {contests.map((c, i) => (
                  <TouchableOpacity key={`${c.exhibition_id ? 'e' : `s${c.org_id}-`}${c.id}`} activeOpacity={0.9} onPress={() => openContest(c)}>
                    <LinearGradient colors={ROW[i % ROW.length]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.row}>
                      <ContestThumb contest={c} />
                      <View style={{ flex: 1, paddingLeft: 12 }}>
                        <View style={styles.rowTag}>
                          <Icon name="time-outline" size={14} color="#F2D38A" />
                          <Text style={styles.rowTagText}>{timeLabel(c)}</Text>
                          <View style={[styles.rowBadge, c.joined && styles.rowBadgeJoined]}>
                            {c.joined ? <Icon name="checkmark-circle" size={11} color="#FFFFFF" /> : null}
                            <Text style={styles.rowBadgeText}>{accessLabel(c)}</Text>
                          </View>
                        </View>
                        <Text style={styles.rowTitle} numberOfLines={2}>{c.title}</Text>
                        {prizeLabel(c) ? (
                          <View style={styles.rowDate}>
                            <MaterialCommunityIcons name="trophy" size={13} color="#F2D38A" />
                            <Text style={styles.rowPrize} numberOfLines={1}>{prizeLabel(c)}</Text>
                          </View>
                        ) : null}
                        <View style={styles.rowDate}>
                          <Icon name="calendar-outline" size={13} color="rgba(255,255,255,0.85)" />
                          <Text style={styles.rowDateText} numberOfLines={1}>{dateRange(c.start_date, c.end_date)}{Number(c.entries_count) > 0 ? ` · ${c.entries_count} entered` : ''}</Text>
                        </View>
                      </View>
                      <View style={styles.rowGo}><Icon name="chevron-forward" size={18} color={D.burgundy} /></View>
                    </LinearGradient>
                  </TouchableOpacity>
                ))}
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
          <View>
            <Text style={[styles.secTitle, { paddingHorizontal: 16, marginBottom: 12 }]}>Store Types</Text>
            {stores === null ? (
              <View style={styles.grid}>{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} width={86} height={86} radius={43} style={{ margin: 12 }} />)}</View>
            ) : (
              <View style={styles.grid}>
                {types.map((t) => {
                  const on = typeId === t.id;
                  return (
                    <TouchableOpacity key={t.id} style={styles.type} activeOpacity={0.85} onPress={() => pickType(on ? null : t.id)}>
                      <View>
                        <StoreTypeIcon name={t.name} selected={on} />
                        {counts[t.id] ? <View style={styles.typeCount}><Text style={styles.typeCountText}>{counts[t.id]}</Text></View> : null}
                      </View>
                      <Text style={[styles.typeName, on && { color: D.burgundy }]} numberOfLines={2}>{t.name.replace(/ Store$/i, '')}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <View ref={storesTitleRef} collapsable={false} style={styles.secRow}>
              <Text style={styles.secTitle}>{typeId ? typeName(typeId) : (storesView === 'available' ? 'Stores You Can Join' : 'Your Favorite Stores')}</Text>
            </View>
            <View style={styles.toggle}>
              {[['joined', 'Joined', (stores?.joined || []).length + (stores?.recommended || []).length], ['available', 'Explore New', available.length]].map(([k, l, n]) => (
                <TouchableOpacity key={k} style={[styles.toggleBtn, storesView === k && styles.toggleOn]} onPress={() => setStoresView(k)} activeOpacity={0.85}>
                  <Text style={[styles.toggleText, storesView === k && styles.toggleTextOn]}>{l} ({n})</Text>
                </TouchableOpacity>
              ))}
            </View>
            {stores === null ? null : shown.length === 0 ? (
              <PremiumEmpty
                icon="storefront-outline"
                title={typeId ? 'No stores of this type yet' : (storesView === 'available' ? 'No stores to join right now' : 'No favorite stores yet')}
                text="Recommend a store near you and we will notify you once it is live."
                cta="Add Your Favorite Store"
                onPress={() => navigation.navigate('D2IRecommend', { typeId })}
              />
            ) : (
              <View style={{ paddingHorizontal: 16, gap: 10 }}>
                {shown.map((s) => (
                  <TouchableOpacity
                    key={s.key}
                    style={styles.store}
                    activeOpacity={s.kind === 'recommended' ? 1 : 0.88}
                    disabled={busy === s.key}
                    onPress={async () => {
                      if (s.kind === 'available') return joinStore(s);
                      if (s.kind !== 'joined') return showToast('We will notify you once this store is live.');
                      setBusy(s.key);
                      try { await openStore(s.id, navigation, dispatch); } catch (e) { showToast(e.message || 'Could not open the store'); }
                      setBusy(null);
                    }}
                  >
                    {s.logo ? <Image source={{ uri: resolveImage(s.logo) }} style={styles.storeLogo} /> : <StoreTypeIcon name={typeName(s.typeId)} size={48} radius={14} />}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.storeName} numberOfLines={1}>{s.name}</Text>
                      <Text style={styles.storeSub} numberOfLines={1}>{[s.kind === 'available' && accessMeta(s.access).label, typeName(s.typeId), s.sub].filter(Boolean).join(' · ')}</Text>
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
                        <Icon name="exit-outline" size={15} color={D.burgundy} />
                        <Text style={styles.exitPillText}>Exit</Text>
                      </TouchableOpacity>
                    ) : <Icon name="chevron-forward" size={18} color={D.muted} />}
                  </TouchableOpacity>
                ))}
                <TouchableOpacity style={styles.addMore} activeOpacity={0.88} onPress={() => navigation.navigate('D2IRecommend', { typeId })}>
                  <Icon name="add-circle-outline" size={20} color={D.burgundy} />
                  <Text style={styles.addMoreText}>Add Your Favorite Store</Text>
                </TouchableOpacity>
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
  toggle: { flexDirection: 'row', backgroundColor: D.tint2, borderRadius: 14, padding: 4, marginHorizontal: 16, marginBottom: 12, gap: 4 },
  toggleBtn: { flex: 1, borderRadius: 10, paddingVertical: 9, alignItems: 'center' },
  toggleOn: { backgroundColor: D.burgundy },
  toggleText: { color: D.ink, fontWeight: '700', fontSize: 13.5 },
  toggleTextOn: { color: '#FFFFFF' },
  exitPill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: D.rose, borderRadius: 99, paddingHorizontal: 11, paddingVertical: 5 },
  exitPillText: { color: D.burgundy, fontWeight: '700', fontSize: 12 },
  joinPill: { backgroundColor: D.burgundy, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 5 },
  joinPillText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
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
  tile: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, paddingVertical: 9, paddingHorizontal: 12, borderWidth: 2, borderColor: 'transparent' },
  tileOn: { borderColor: D.burgundy },
  tileText: { flex: 1, fontSize: 16, fontWeight: '700', color: D.ink, lineHeight: 21 },
  secRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginBottom: 12 },
  secTitle: { fontSize: 21, fontWeight: '800', color: D.ink },
  viewAll: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  viewAllText: { color: D.burgundy, fontWeight: '700', fontSize: 14.5 },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, padding: 7, minHeight: 66 },
  rowImg: { width: 74, height: 52, borderRadius: 12 },
  cal: { width: 44, height: 44, borderRadius: 9, backgroundColor: '#FFFFFF', overflow: 'hidden', alignItems: 'center' },
  calHead: { alignSelf: 'stretch', height: 16, backgroundColor: '#F2D38A', alignItems: 'center', justifyContent: 'center' },
  calMonth: { color: D.ink, fontSize: 10, lineHeight: 13, fontWeight: '800', letterSpacing: 0.8 },
  calDay: { color: D.burgundy, fontSize: 20, lineHeight: 27, fontWeight: '800' },
  rowNoImg: { backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  rowPrize: { flex: 1, color: '#F7E7C4', fontSize: 12, fontWeight: '800' },
  rowTag: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rowTagText: { color: '#F7E7C4', fontSize: 12.5, fontWeight: '700' },
  rowTitle: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '800', marginTop: 1 },
  rowDate: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  rowDateText: { color: 'rgba(255,255,255,0.88)', fontSize: 11.5 },
  rowBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, marginLeft: 8, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  rowBadgeJoined: { backgroundColor: D.ok },
  rowBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  rowFrom: { color: 'rgba(255,255,255,0.7)', fontSize: 11, marginTop: 2 },
  rowGo: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginLeft: 6 },
  promo: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginTop: 18, borderRadius: 16, padding: 14 },
  promoRule: { width: 1, alignSelf: 'stretch', backgroundColor: '#E6B9C2' },
  promoText: { color: D.burgundy, fontSize: 15, fontWeight: '800', lineHeight: 21, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 6, marginBottom: 14 },
  type: { width: '33.33%', alignItems: 'center', paddingVertical: 10 },
  typeCount: { position: 'absolute', top: -2, right: -2, minWidth: 22, height: 22, borderRadius: 11, backgroundColor: D.burgundy, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, elevation: 5, borderWidth: 2, borderColor: D.paper },
  typeCountText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  typeName: { fontSize: 14, fontWeight: '700', color: D.ink, marginTop: 8, textAlign: 'center', paddingHorizontal: 4 },
  store: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: D.white, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: D.border },
  storeLogo: { width: 48, height: 48, borderRadius: 14, backgroundColor: D.tint },
  storeName: { fontSize: 15.5, fontWeight: '700', color: D.ink },
  storeSub: { fontSize: 12.5, color: D.muted, marginTop: 2 },
  pill: { backgroundColor: D.tint, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 11.5, fontWeight: '700', color: D.crimson },
  addMore: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 99, borderWidth: 1.5, borderColor: D.burgundy, borderStyle: 'dashed', marginTop: 4 },
  addMoreText: { color: D.burgundy, fontWeight: '700', fontSize: 15 },
});
