import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Image, Modal, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, usePreventRemove } from '@react-navigation/native';
import * as discoverApi from '../../api/endpoints/discover';
import * as orgsApi from '../../api/endpoints/orgs';
import { showToast, confirm } from '../ecommerce/toast';
import { useDispatch, useStore } from 'react-redux';
import { enterContest, exitContest, fetchCart } from '../../store/slices/ecommerceSlice';
import { fetchAccess } from '../../store/slices/accessSlice';
import * as ecommerceApi from '../../api/endpoints/ecommerce';
import D2ITabBar from './D2ITabBar';
import YourOrdersScreen from '../ecommerce/screens/user/YourOrdersScreen';
import WishlistScreen from '../ecommerce/screens/user/Wishlist';
import CheckoutScreen from '../ecommerce/screens/user/CheckoutScreen';
import BurgundyHeader from '../ecommerce/components/BurgundyHeader';
import { CheckoutSkeleton } from '../ecommerce/components/StoreSkeletons';
import { ECOM } from '../ecommerce/palette';
import ProfileScreen from '../ecommerce/screens/user/UserProfile';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { resolveImage } from '../ecommerce/imageUrl';
import Skeleton from '../../components/ui/Skeleton';
import PremiumEmpty from '../../components/ui/PremiumEmpty';
import { D, ctxOf } from './d2i';
import { PrimaryButton } from './D2IUi';
import { ContestBanner, CreditPill, goPlans, useContestCredits } from './D2IInfo';
import { EntryPanel, LeaderboardBlock } from './D2IEntry';
import useEntered, { isOwnImage } from './useEntered';
import D2IPerformanceScreen from './D2IPerformanceScreen';
import { contestCartOrg } from './contestCart';
import useCatalog, { money, sortProducts } from './useCatalog';

const PRICES = [['all', 'Any price', 0, Infinity], ['u500', 'Under ₹500', 0, 500], ['m', '₹500 – ₹1,000', 500, 1000], ['o1k', 'Above ₹1,000', 1000, Infinity]];
// The few facts worth showing: fabric / material / category / colour first, else the first three.
const pickAttrs = (list) => {
  const rows = (list || []).filter((r) => r && r.value && String(r.value).length <= 40);
  const key = rows.filter((r) => /fabric|material|categor|colou?r|fit|pattern|occasion/i.test(r.label || ''));
  return (key.length ? key : rows).slice(0, 3);
};
const SORTS = [['new', 'Newest first'], ['low', 'Price: low to high'], ['high', 'Price: high to low']];

// Contest Details: full-width contest details, then a vertical side bar (All + stalls) beside then each stall's products.
// "Choose Your Collection" carries on to the Virtual Try-On.
export default function D2IContestScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const contest = route.params?.contest;
  const access = contest?.access_type || 'public';
  const exId = contest?.exhibition_id || null;
  const [action, setAction] = useState(contest?.action || 'open');
  const [granted, setGranted] = useState(false);
  const [busy, setBusy] = useState(false);
  const dispatch = useDispatch();
  // Bottom-bar tab. Home is this contest; the other four show that screen's content right here, for this
  // contest's exhibition (or store), so the visitor never leaves the contest.
  const [tab, setTab] = useState('Home');
  // A store-created contest is its own place: while this screen is open its cart, wishlist and orders are the
  // contest's (ecommerceSlice.activeContest). The store is NOT made the active one: that would restart the app on the
  // store's home.
  // Someone who has not joined the store yet only looks at it; the scope starts once they join.
  const mustJoinStore = !exId && contest?.action === 'join' && !granted;
  const scopeId = !exId && contest?.org_id && !mustJoinStore ? contest.id : null;
  const enter = useCallback(() => {
    if (scopeId) dispatch(enterContest({ id: scopeId, orgId: contest.org_id, title: contest.title }));
  }, [dispatch, scopeId, contest]);
  useLayoutEffect(() => {
    if (!scopeId) return undefined;
    enter();
    dispatch(fetchAccess(contest.org_id));
    return () => dispatch(exitContest(scopeId));
  }, [dispatch, enter, scopeId, contest]);
  useFocusEffect(enter);
  // The phone's Back from Orders, Wishlist, Cart or Profile goes to the contest's Home tab; from there it leaves.
  usePreventRemove(!!scopeId && tab !== 'Home', () => setTab('Home'));
  // "Back to the contest" from a screen on top of it (contestNav.js).
  const homeAt = route.params?.homeAt;
  useEffect(() => { if (homeAt) setTab('Home'); }, [homeAt]);
  // The hosted screens get a navigation whose Back / "Continue shopping" lead back to this contest's Home tab.
  const hostNav = useMemo(() => ({
    ...navigation,
    goBack: () => setTab('Home'),
    navigate: (name, params) => (name === 'ExhibitionHome' ? setTab('Home') : navigation.navigate(name, params)),
    popTo: (name, ...rest) => (name === 'ExhibitionHome' || name === 'D2IContest' ? setTab('Home') : navigation.popTo(name, ...rest)),
    // A hosted screen must not replace the contest it sits in: open the next one on top.
    ...(scopeId ? { replace: (name, params) => navigation.navigate(name, params) } : {}),
  }), [navigation, scopeId]);
  const pickedAddressId = route.params?.selectedAddressId; // handed back by the address list, for the Cart tab
  const hostRoute = useMemo(() => ({ key: `d2i-${tab}`, name: `D2I${tab}`, params: { exhibitionId: exId, orgId: contest?.org_id, embedded: true, showBack: true, contests: true, contest, addressTarget: 'D2IContest', selectedAddressId: pickedAddressId } }), [tab, exId, contest, pickedAddressId]);
  // Joined: the visitor has an entry here, joined it just now, is approved / a member of a non-public one, or it is
  // a store contest (only that store's members see those). Anything else has to join, request or enter a code first.
  const joined = !!contest && !mustJoinStore && (!!contest.joined || granted || !exId || (access !== 'public' && action === 'open'));
  // Before joining, a public contest still shows its collection (look only); a tap on a product asks to join.
  const cat = useCatalog(contest, joined ? true : (access === 'public' ? 'preview' : false));
  // Exhibition contest: the Cart tab shows its own stalls' cart, not the cart of the store browsed last. The tab opens
  // at once; when the cart already loaded is not these stalls', a skeleton shows until the right one is found.
  const store = useStore();
  const [findingCart, setFindingCart] = useState(false);
  const pickTab = async (next) => {
    setTab(next);
    if (next !== 'Cart' || !exId || !cat.products.length || findingCart) return;
    const vendorIds = [...new Set(cat.products.map((p) => Number(p.vendor_id)))];
    const { cart, cartOrgId } = store.getState().ecommerce;
    // Stalls all in one store: that store's cart, nothing to look for.
    const orgIds = [...new Set(cat.products.map((p) => Number(p.org_id)).filter(Boolean))];
    const onlyOrg = orgIds.length === 1 ? orgIds[0] : null;
    // Already the right cart: it refreshes itself on opening.
    if ((onlyOrg && Number(cartOrgId) === onlyOrg) || (cart?.items || []).some((i) => vendorIds.includes(Number(i.vendor_id)))) return;
    setFindingCart(true);
    try {
      const orgId = onlyOrg
        || contestCartOrg((await ecommerceApi.getCart()).data?.items, vendorIds, cartOrgId)
        || cat.products[0].org_id;
      if (orgId) await dispatch(fetchCart(orgId));
    } catch { /* the Cart tab shows what it can */ }
    setFindingCart(false);
  };
  const [vendorId, setVendorId] = useState(null); // null = All
  const [sort, setSort] = useState('new');
  const [sortOpen, setSortOpen] = useState(false);
  // Tapping a product card opens its details (view only; the try-on is the next step).
  const [viewing, setViewing] = useState(null);
  const [detail, setDetail] = useState(null);
  const [shownColour, setShownColour] = useState(null); // the colour whose photo the pop-up shows
  // The product's colours, each with its photo. A design saved as one colour has no siblings: its own photo is the one
  // swatch, named by its Colours attribute.
  const colours = (() => {
    const opts = Array.isArray(detail?.colour_options) ? detail.colour_options.filter((o) => o && (o.colour || o.image_url)) : [];
    if (opts.length || !viewing || !detail) return opts;
    const a = (detail.attribute_list || []).find((x) => /colou?r/i.test(x.label || '') && x.value);
    return a ? [{ product_id: viewing.id, colour: String(a.value), image_url: viewing.image_url }] : [];
  })();
  // Tapping a colour shows that colour's photo and price.
  const pickColour = (c) => {
    setShownColour(c);
    if (c.product_id === viewing.id || c.price !== undefined) return;
    ecommerceApi.getProduct(c.product_id).then((res) => {
      const p = res.data?.product;
      if (p) setShownColour((cur) => (cur && cur.product_id === c.product_id ? { ...cur, price: p.price, image_url: cur.image_url || p.image_url } : cur));
    }).catch(() => {});
  };
  const openProduct = (p) => {
    setViewing(p);
    setDetail(null);
    setShownColour(null);
    ecommerceApi.getProduct(p.id).then((res) => setDetail(res.data?.product || {})).catch(() => setDetail({}));
  };

  // Coming back (e.g. after entering the invite code, or an organiser's decision): re-read this contest's state.
  useFocusEffect(useCallback(() => {
    if (!exId || !contest || contest.joined) return;
    discoverApi.contest(contest.id).then((r) => {
      const c = r.data?.contest;
      if (c) setAction(c.action);
    }).catch(() => {});
    if (access === 'invite_only') discoverApi.exhibition(exId).then((r) => { if (r.data?.exhibition?.is_member) setGranted(true); }).catch(() => {});
  }, [exId, contest, access]));
  const [price, setPrice] = useState('all');
  // Edited inside the sheet, applied with the Apply button.
  const [dSort, setDSort] = useState('new');
  const [dPrice, setDPrice] = useState('all');
  const openFilters = () => { setDSort(sort); setDPrice(price); setSortOpen(true); };
  const apply = () => { setSort(dSort); setPrice(dPrice); setSortOpen(false); };
  const reset = () => { setDSort('new'); setDPrice('all'); };
  const filtersOn = sort !== 'new' || price !== 'all';

  const groups = useMemo(() => {
    const by = {};
    const [, , lo, hi] = PRICES.find((x) => x[0] === price) || PRICES[0];
    cat.products.filter((p) => Number(p.price) >= lo && (hi === Infinity || Number(p.price) < hi)).forEach((p) => { (by[p.vendor_id] = by[p.vendor_id] || []).push(p); });
    return cat.vendors
      .filter((v) => (vendorId ? v.id === vendorId : true) && by[v.id]?.length)
      .map((v) => ({ vendor: v, products: sortProducts(by[v.id], sort) }));
  }, [cat.products, cat.vendors, vendorId, sort, price]);

  const credits = useContestCredits(contest);
  const plans = () => goPlans(navigation, contest);
  // Pull to refresh: the collection, this contest's join status and the leaderboard / saved looks.
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.allSettled([
        Promise.resolve(cat.reload && cat.reload()),
        credits.refresh(),
        exId && contest ? discoverApi.contest(contest.id).then((x) => { const c = x.data?.contest; if (c) setAction(c.action); }) : null,
      ]);
    } finally {
      setRefreshKey((k) => k + 1);
      setRefreshing(false);
    }
  };
  // Has this visitor submitted a look here? ("joined" alone is not enough: they may have joined and not entered yet.)
  // null until known; a rejected entry does not count, so they can upload again.
  const { entered, entry } = useEntered(contest, joined, refreshKey);
  const [lookRatio, setLookRatio] = useState(3 / 4); // of the submitted image, so all of it is shown
  if (!contest) return null;
  // A contest whose stalls have no catalogue (e.g. an exhibition with no stalls) carries on with the app's existing
  // "your own outfit photo" Virtual Try-On, which uses the same credits.
  const noCatalog = !cat.loading && !cat.error && cat.products.length === 0;
  const joinNow = async () => {
    setBusy(true);
    try {
      if (mustJoinStore) {
        const r = await orgsApi.joinOrg(contest.org_id).catch((e) => {
          if (e.status === 409 && /already a member/i.test(e.message || '')) return null; // joined meanwhile
          throw e;
        });
        if (r && r.data?.membership_status !== 2) { showToast('Join request sent to the store'); setBusy(false); return false; }
        showToast(`You joined ${contest.org_name || 'the store'}`);
      } else await discoverApi.joinExhibition(exId);
      setGranted(true);
      credits.refresh();
      setBusy(false);
      return true;
    } catch (e) { showToast(e.message || 'Could not join. Please try again.'); }
    setBusy(false);
    return false;
  };
  const tapProduct = (p) => {
    if (joined) return openProduct(p);
    return confirm({ title: 'Join to view', message: mustJoinStore ? `Join ${contest.org_name || 'this store'} to see the product details and try outfits on.` : 'Join this contest to see the product details and try outfits on.', confirmText: 'Join', cancelText: 'Not now' })
      .then(async (ok) => { if (ok && (await joinNow())) openProduct(p); });
  };
  const requestNow = async () => {
    setBusy(true);
    try {
      await discoverApi.requestContest(contest.id);
      setAction('pending');
      showToast('Request sent. We will notify you.');
    } catch (e) {
      if (e.payload?.code === 'exhibition_membership_required' && e.payload?.exhibition_id) {
        showToast('Join the exhibition first, then request this contest.');
        navigation.navigate('DiscoverExhibitionDetail', { id: e.payload.exhibition_id });
      } else showToast(e.message || 'Could not send the request');
    }
    setBusy(false);
  };
  const go = () => (noCatalog
    ? navigation.navigate('UserContestOutfitPhotos', { orgId: ctxOf(contest).orgId, id: contest.id, title: contest.title })
    : navigation.navigate('D2ITryOn', { contest, vendorId }));

  const Hosted = { Orders: YourOrdersScreen, Wishlist: WishlistScreen, Cart: CheckoutScreen, Scoreboard: D2IPerformanceScreen, Profile: ProfileScreen }[tab];
  return (
    <View style={styles.page}>
      {tab !== 'Home' && joined ? <View style={{ flex: 1 }}>{tab === 'Cart' && findingCart ? (
        <View style={{ flex: 1, backgroundColor: ECOM.bg }}>
          <BurgundyHeader title="Checkout" onBack={() => setTab('Home')} />
          <View style={{ padding: 16 }}><CheckoutSkeleton /></View>
        </View>
      ) : <Hosted navigation={hostNav} route={hostRoute} />}</View> : null}
      {tab === 'Home' || !joined ? <View style={{ flex: 1 }}>
      <View style={[styles.head, { paddingTop: insets.top + 8 }]}>
        <View style={styles.headSide}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Back">
          <Icon name="chevron-back" size={26} color={D.ink} />
        </TouchableOpacity>
        </View>
        <Text style={styles.headTitle} numberOfLines={1}>Contest Details</Text>
        <View style={[styles.headSide, styles.headRight]}>
        <CreditPill balance={credits.balance} onPress={plans} />
        {noCatalog ? null : <TouchableOpacity onPress={openFilters} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Filters">
          <Icon name="options-outline" size={24} color={D.burgundy} />
          {filtersOn ? <View style={styles.dot} /> : null}
        </TouchableOpacity>}
        </View>
      </View>

      <View style={styles.body}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 96, paddingHorizontal: 16 }} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={D.burgundy} colors={[D.burgundy]} />}>
          {/* Every contest detail, where the banner picture used to be */}
          <ContestBanner contest={contest} />
          {/* Below the banner: a vertical side bar (All + stalls) on the left, the products on the right */}
          {!joined && !(access === 'public' && !cat.error) ? (
            <View style={styles.locked}>
              <View style={styles.lockIcon}><Icon name={access === 'public' ? 'sparkles-outline' : 'lock-closed-outline'} size={26} color={D.crimson} /></View>
              <Text style={styles.lockTitle}>{access === 'public' ? 'Join to see the collection' : access === 'private' ? 'Private contest' : 'Invite-only contest'}</Text>
              <Text style={styles.lockText}>{access === 'public' ? 'Join this contest to browse the stalls and try outfits on.' : access === 'private' ? (action === 'pending' ? 'Your request is with the organiser. We will notify you once it is decided.' : action === 'rejected' ? 'Your request was not approved this time.' : 'Send a request and the organiser will review it.') : 'Enter the code you were given to join.'}</Text>
            </View>
          ) : (
          <View style={styles.split}>
            {exId && cat.vendors.length > 0 ? (
              <View style={styles.rail}>
                <TouchableOpacity style={[styles.railItem, !vendorId && styles.railOn]} onPress={() => setVendorId(null)} activeOpacity={0.85}>
                  <Icon name="grid-outline" size={22} color={!vendorId ? '#FFFFFF' : D.ink} />
                  <Text style={[styles.railText, !vendorId && { color: '#FFFFFF' }]}>All</Text>
                </TouchableOpacity>
                {cat.vendors.map((v) => {
                  const on = vendorId === v.id;
                  return (
                    <TouchableOpacity key={v.id} style={[styles.railItem, on && styles.railOn]} onPress={() => setVendorId(on ? null : v.id)} activeOpacity={0.85}>
                      <MaterialCommunityIcons name="tag-outline" size={22} color={on ? '#FFFFFF' : D.ink} />
                      <Text style={[styles.railText, on && { color: '#FFFFFF' }]} numberOfLines={2}>{v.business_name}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
          {cat.loading ? (
            <View style={styles.grid}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} width="48%" height={210} radius={16} style={{ marginBottom: 12 }} />)}</View>
          ) : cat.error ? (
            <PremiumEmpty icon="cloud-offline-outline" title="Couldn't load the collection" text={cat.error} cta="Try again" onPress={cat.reload} />
          ) : noCatalog && joined && entered === null ? (
            <View style={{ gap: 12 }}><Skeleton width="100%" height={64} radius={16} /><Skeleton width="100%" height={90} radius={16} /></View>
          ) : noCatalog && joined ? (
            <View>
              {entered ? <>
              <View style={styles.joinedCard}>
                <Icon name="checkmark-circle" size={26} color={D.burgundy} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.joinedTitle}>You're already joined in this contest</Text>
                  <Text style={styles.joinedSub}>See your votes and rank on the scoreboard.</Text>
                </View>
              </View>
              <PrimaryButton label="Show Scoreboard" icon="chart-bar" style={styles.scoreBtn} onPress={() => navigation.navigate('D2IPerformance', { contest })} />
              {isOwnImage(entry?.photo_url, contest) ? (
                <>
                <Text style={styles.submittedTitle}>Your Submitted Try-on Image</Text>
                <Image
                  source={{ uri: resolveImage(entry.photo_url) }} style={[styles.submitted, { aspectRatio: lookRatio }]} resizeMode="cover" accessibilityLabel="Your submitted look"
                  onLoad={({ nativeEvent: { source: im } }) => { if (im?.width && im?.height) setLookRatio(im.width / im.height); }}
                />
                </>
              ) : null}
              </> : null}
              {/* "Your try-ons" after entering, hidden for now: the submitted image above is shown instead. To bring it back, drop the !entered check. */}
              {!entered ? <EntryPanel key={`e${refreshKey}`} credits={credits} entered={entered} navigation={navigation} contest={contest} orgId={ctxOf(contest).orgId} /> : null}
            </View>
          ) : groups.length === 0 ? (
            noCatalog
              ? <PremiumEmpty icon="shirt-outline" title="No products yet" text="This contest has no products listed yet. Join to add your own outfit and try it on." />
              : <PremiumEmpty icon="shirt-outline" title="No outfits match" text="No outfits match these filters. Try Reset in the filters." />
          ) : groups.map((g) => (
            <View key={g.vendor.id}>
              <View style={styles.stallHead}>
                <MaterialCommunityIcons name="storefront-outline" size={18} color={D.crimson} />
                <Text style={styles.stallName} numberOfLines={1}>{g.vendor.business_name}</Text>
              </View>
              <View style={styles.grid}>
                {g.products.map((p) => (
                  <TouchableOpacity key={p.id} style={styles.card} activeOpacity={0.88} onPress={() => tapProduct(p)} testID="d2i-product-card">
                    <Image source={{ uri: resolveImage(p.image_url) }} style={styles.cardImg} resizeMode="cover" />
                    <View style={styles.cardInfo}>
                      <Text style={styles.cardName} numberOfLines={1}>{p.name}</Text>
                      <Text style={styles.cardPrice}>{money(p.price)}</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ))}
            </View>
          </View>
          )}
          {/* Entered: the Scoreboard tab has this */}
          {joined && !cat.loading && !noCatalog && entered === false ? <LeaderboardBlock key={`l${refreshKey}`} navigation={navigation} contest={contest} orgId={ctxOf(contest).orgId} /> : null}
        </ScrollView>
      </View>

      <View style={[styles.foot, { bottom: joined ? 16 : insets.bottom + 16 }]} pointerEvents="box-none">
        {joined && noCatalog ? null : joined ? (
          <PrimaryButton label="Continue" style={styles.fab} onPress={go} disabled={cat.loading || !!cat.error} />
        ) : mustJoinStore || access === 'public' ? (
          <PrimaryButton label={mustJoinStore ? 'Join Store to Continue' : 'Join to Continue'} style={styles.fab} onPress={joinNow} busy={busy} />
        ) : access === 'private' ? (
          action === 'pending' ? <PrimaryButton label="Request Pending" style={styles.fab} disabled onPress={() => {}} />
            : action === 'rejected' ? <PrimaryButton label="Not approved" style={styles.fab} disabled onPress={() => {}} />
              : <PrimaryButton label="Request to Join" style={styles.fab} onPress={requestNow} busy={busy} />
        ) : (
          <PrimaryButton label="Enter Code to Join" style={styles.fab} onPress={() => navigation.navigate('JoinExhibition')} />
        )}
      </View>
      </View> : null}
      {joined ? <D2ITabBar active={tab} onSelect={pickTab} scoreboard={tab === 'Scoreboard' || (!!entered && cat.products.length > 0)} /> : null}

      <Modal visible={!!viewing} transparent animationType="fade" onRequestClose={() => setViewing(null)}>
        <View style={styles.pdBackdrop}>
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setViewing(null)} />
          {viewing ? (
            <View style={styles.pdModal}>
              <TouchableOpacity style={styles.pdClose} onPress={() => setViewing(null)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Close"><Icon name="close" size={22} color={D.ink} /></TouchableOpacity>
              <View style={{ flexDirection: 'row', gap: 14 }}>
                <Image source={{ uri: resolveImage(shownColour?.image_url || viewing.image_url) }} style={styles.pdImg} resizeMode="cover" />
                <View style={{ flex: 1, paddingRight: 18 }}>
                  <Text style={styles.pdName} numberOfLines={3}>{viewing.name}</Text>
                  {viewing.vendor_name ? <Text style={styles.pdBy} numberOfLines={1}>by {viewing.vendor_name}</Text> : null}
                  <Text style={styles.pdPrice}>{money(shownColour?.price ?? viewing.price)}</Text>
                  {detail === null ? (
                    <View style={{ gap: 9, marginTop: 4 }}>
                      {[0, 1, 2].map((i) => <Skeleton key={i} width="100%" height={14} radius={7} />)}
                    </View>
                  ) : null}
                  {pickAttrs(colours.length ? (detail?.attribute_list || []).filter((a) => !/colou?r/i.test(a.label || '')) : detail?.attribute_list).map((a) => (
                    <View key={a.key || a.label} style={styles.pdAttr}>
                      <Text style={styles.pdAttrLabel} numberOfLines={1}>{a.label}</Text>
                      <Text style={styles.pdAttrVal} numberOfLines={1}>{String(a.value)}</Text>
                    </View>
                  ))}
                </View>
              </View>
              {detail === null ? (
                <View style={{ marginTop: 16 }}>
                  <Skeleton width={110} height={14} radius={7} />
                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>{[0, 1, 2].map((i) => <Skeleton key={i} width={56} height={56} radius={14} />)}</View>
                  <Skeleton width={90} height={14} radius={7} style={{ marginTop: 16 }} />
                  <Skeleton width="100%" height={12} radius={6} style={{ marginTop: 10 }} />
                  <Skeleton width="92%" height={12} radius={6} style={{ marginTop: 8 }} />
                  <Skeleton width="60%" height={12} radius={6} style={{ marginTop: 8 }} />
                </View>
              ) : null}
              {colours.length ? (
                <View style={{ marginTop: 14 }}>
                  <Text style={styles.pdDescTitle}>Available colours</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingTop: 8 }}>
                    {colours.map((c, i) => {
                      const on = (shownColour ? shownColour.product_id : viewing.id) === c.product_id;
                      return (
                        <TouchableOpacity key={c.product_id} style={styles.swatch} activeOpacity={0.85} onPress={() => pickColour(c)} accessibilityLabel={`Colour ${c.colour || i + 1}`}>
                          <View style={[styles.swatchThumb, on && styles.swatchOn]}>
                            {c.image_url ? <Image source={{ uri: resolveImage(c.image_url) }} style={styles.swatchImg} /> : <Icon name="color-palette-outline" size={20} color={D.muted} />}
                          </View>
                          <Text style={[styles.swatchName, on && { color: D.burgundy, fontWeight: '800' }]} numberOfLines={1}>{c.colour || `Option ${i + 1}`}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : null}
              {detail?.description ? (
                <View style={{ marginTop: 14 }}>
                  <Text style={styles.pdDescTitle}>Description</Text>
                  <Text style={styles.pdDesc} numberOfLines={6}>{detail.description}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </Modal>

      <Modal visible={sortOpen} transparent animationType="slide" onRequestClose={() => setSortOpen(false)}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={() => setSortOpen(false)}>
          <TouchableOpacity activeOpacity={1} style={[styles.sheet, { paddingBottom: insets.bottom + 18 }]}>
            <View style={styles.grab} />
            <View style={styles.sheetHead}>
              <Text style={styles.sheetTitle}>Filters</Text>
              <TouchableOpacity onPress={reset}><Text style={styles.resetText}>Reset</Text></TouchableOpacity>
            </View>
            <Text style={styles.sheetLabel}>Sort by</Text>
            <View style={styles.optWrap}>
              {SORTS.map(([k, label]) => (
                <TouchableOpacity key={k} style={[styles.opt, dSort === k && styles.optOn]} onPress={() => setDSort(k)} activeOpacity={0.85}>
                  <Text style={[styles.optText, dSort === k && { color: '#FFFFFF' }]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.sheetLabel}>Price</Text>
            <View style={styles.optWrap}>
              {PRICES.map(([k, label]) => (
                <TouchableOpacity key={k} style={[styles.opt, dPrice === k && styles.optOn]} onPress={() => setDPrice(k)} activeOpacity={0.85}>
                  <Text style={[styles.optText, dPrice === k && { color: '#FFFFFF' }]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={{ marginTop: 22 }}><PrimaryButton label="Apply" onPress={apply} /></View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  joinedCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: D.tint2, borderRadius: 16, padding: 14, marginBottom: 12 },
  joinedTitle: { fontSize: 15, fontWeight: '800', color: D.ink },
  joinedSub: { fontSize: 12.5, color: D.muted, marginTop: 2 },
  submittedTitle: { color: D.ink, fontSize: 16, fontWeight: '800', marginBottom: 10 },
  submitted: { width: '100%', borderRadius: 22, backgroundColor: D.tint },
  scoreBtn: { alignSelf: 'center', paddingHorizontal: 28, marginBottom: 14 },
  page: { flex: 1, backgroundColor: D.paper },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 10 },
  headSide: { width: 94, flexDirection: 'row', alignItems: 'center' },
  headRight: { justifyContent: 'flex-end', gap: 10 },
  headTitle: { fontSize: 19, fontWeight: '800', color: D.ink },
  body: { flex: 1 },
  split: { flexDirection: 'row', marginTop: 14, gap: 10 },
  rail: { width: 74, alignSelf: 'stretch', backgroundColor: D.tint2, borderRadius: 22, paddingVertical: 10, alignItems: 'center', gap: 10 },
  railItem: { width: 62, minHeight: 70, borderRadius: 16, backgroundColor: D.white, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 3, paddingVertical: 8, borderWidth: 1, borderColor: D.border },
  railOn: { backgroundColor: D.burgundy, borderColor: D.burgundy },
  railText: { fontSize: 11, fontWeight: '700', color: D.ink, textAlign: 'center' },
  stallHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18, marginBottom: 10 },
  stallName: { flex: 1, fontSize: 17, fontWeight: '800', color: D.ink },
  stallCount: { backgroundColor: D.tint, color: D.crimson, fontWeight: '800', fontSize: 12, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 2, overflow: 'hidden' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 4 },
  card: { width: '48.5%', marginBottom: 12, borderRadius: 16, overflow: 'hidden', backgroundColor: D.white, borderWidth: 1, borderColor: D.border },
  cardImg: { width: '100%', aspectRatio: 0.78, backgroundColor: D.tint },
  cardInfo: { paddingHorizontal: 10, paddingVertical: 8 },
  cardName: { fontSize: 13.5, fontWeight: '700', color: D.ink },
  cardPrice: { fontSize: 13, fontWeight: '800', color: D.burgundy, marginTop: 2 },
  // The action button floats, small and centred, over the page instead of a full-width bar.
  foot: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  fab: { alignSelf: 'center', paddingHorizontal: 34, paddingVertical: 12, shadowColor: D.ink, shadowOpacity: 0.28, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 8 },
  locked: { alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24 },
  lockIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: D.tint, alignItems: 'center', justifyContent: 'center' },
  lockTitle: { fontSize: 18, fontWeight: '800', color: D.ink, marginTop: 14 },
  lockText: { fontSize: 14, color: D.muted, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  pdBackdrop: { flex: 1, backgroundColor: 'rgba(43,26,31,0.55)', justifyContent: 'center', paddingHorizontal: 18 },
  pdModal: { backgroundColor: '#FFFFFF', borderRadius: 26, padding: 18 },
  pdClose: { position: 'absolute', right: 14, top: 14, zIndex: 2 },
  pdImg: { width: 128, height: 168, borderRadius: 18, backgroundColor: D.tint },
  pdName: { fontSize: 19, fontWeight: '800', color: D.ink, marginTop: 4 },
  pdBy: { fontSize: 13.5, color: D.muted, marginTop: 4 },
  pdPrice: { fontSize: 22, fontWeight: '800', color: D.burgundy, marginTop: 8, marginBottom: 6 },
  pdAttr: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: D.border, paddingVertical: 7, gap: 8 },
  pdAttrLabel: { fontSize: 12.5, color: D.muted, flexShrink: 1 },
  pdAttrVal: { fontSize: 12.5, fontWeight: '700', color: D.ink, flexShrink: 1, textAlign: 'right' },
  swatch: { width: 62, alignItems: 'center' },
  swatchThumb: { width: 56, height: 56, borderRadius: 14, borderWidth: 2, borderColor: D.border, backgroundColor: D.tint2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  swatchOn: { borderColor: D.burgundy },
  swatchImg: { width: '100%', height: '100%' },
  swatchName: { fontSize: 11.5, color: D.muted, marginTop: 4, fontWeight: '600' },
  pdDescTitle: { fontSize: 14, fontWeight: '800', color: D.ink },
  pdDesc: { fontSize: 13, color: D.ink, lineHeight: 18, marginTop: 3 },
  backdrop: { flex: 1, backgroundColor: 'rgba(43,26,31,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 10 },
  grab: { width: 44, height: 5, borderRadius: 3, backgroundColor: D.border, alignSelf: 'center', marginBottom: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: D.ink },
  resetText: { fontSize: 14, fontWeight: '700', color: D.crimson },
  sheetLabel: { fontSize: 14, fontWeight: '800', color: D.muted, marginTop: 18, marginBottom: 10 },
  optWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opt: { borderWidth: 1, borderColor: D.border, backgroundColor: D.paper, borderRadius: 99, paddingHorizontal: 16, paddingVertical: 10 },
  optOn: { backgroundColor: D.burgundy, borderColor: D.burgundy },
  optText: { fontSize: 14, fontWeight: '700', color: D.ink },
  dot: { position: 'absolute', top: -2, right: -3, width: 9, height: 9, borderRadius: 5, backgroundColor: D.crimson },
});
