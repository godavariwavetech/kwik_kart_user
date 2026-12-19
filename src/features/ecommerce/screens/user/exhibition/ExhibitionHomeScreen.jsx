import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Image,
  ScrollView,
  Share,
  ActivityIndicator,
  StatusBar,
  Dimensions,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { useDispatch, useSelector } from 'react-redux';
import { useFocusEffect } from '@react-navigation/native';
import * as exhibitionsApi from '../../../../../api/endpoints/exhibitions';
import { fetchCart } from '../../../../../store/slices/ecommerceSlice';
import { resolveImage } from '../../../imageUrl';
import { showToast } from '../../../toast';
import { fmtRange, APPROVAL } from './exhibitionUi';
import ExhibitionHomeSkeleton from './ExhibitionSkeletons';

const { width } = Dimensions.get('window');
const CARD_GAP = 12;
const HORIZONTAL_PADDING = 16;
const CARD_WIDTH = (width - HORIZONTAL_PADDING * 2 - CARD_GAP) / 2;

// Filter chips: every stall, or one chip per store type present in this exhibition (built from the stalls).
// The old 'Virtual Try-On' chip is gone; the bottom Try-On tab is hidden too ('tryon' filter code kept).

// Header title: the whole name when it is 1-2 words, else its first two words and an ellipsis.
const shortName = (name) => {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  return words.length > 2 ? `${words.slice(0, 2).join(' ')}…` : words.join(' ');
};

const STATUS_META = {
  LIVE: { label: 'LIVE NOW', dotColor: '#22C55E', bgColor: 'rgba(22, 163, 74, 0.92)' },
  UPCOMING: { label: 'UPCOMING', dotColor: '#FACC15', bgColor: 'rgba(180, 83, 9, 0.92)' },
  COMPLETED: { label: 'COMPLETED', dotColor: '#CBD5E1', bgColor: 'rgba(51, 65, 85, 0.92)' },
};

const ExhibitionHomeScreen = ({ navigation, route }) => {
  const exhibitionId = route?.params?.exhibitionId;
  const dispatch = useDispatch();
  const cartCount = useSelector((st) => st.ecommerce.cart?.items?.length || 0);
  const [data, setData] = useState(null); // { exhibition, stats, roles }
  const [stallRows, setStallRows] = useState(null);
  const [myStallNames, setMyStallNames] = useState({}); // stall id -> the name my stall goes by (shop name for a pooled seller)
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [viewMode, setViewMode] = useState('STALLS'); // 'STALLS' | 'PRODUCTS'
  const [activeTab, setActiveTab] = useState('Stalls');
  // Opening an exhibition lands on its Contests tab first (once per open, only if Fashion Contests is on).
  const openedContestsRef = useRef(false);
  useEffect(() => {
    // Contests is the exhibition's home when Fashion Contests is on: that screen REPLACES this one and has its
    // own bottom bar; its Stalls tab returns here with skipContests so this doesn't bounce back.
    if (route?.params?.skipContests || openedContestsRef.current || !data?.exhibition?.fashion_contest_enabled) return;
    openedContestsRef.current = true;
    navigation?.replace('UserFashionContests', { exhibitionId, orgName: data.exhibition.name });
  }, [data, exhibitionId, navigation, route?.params?.skipContests]);
  const load = useCallback(async () => {
    try {
      const [d, st, mine] = await Promise.all([
        exhibitionsApi.getExhibition(exhibitionId),
        exhibitionsApi.listStalls(exhibitionId),
        // Only for the right display name of my own requests; a failure here must not break the screen.
        exhibitionsApi.myExhibitions().catch(() => null),
      ]);
      const names = {};
      const me = (mine?.data?.exhibitions || []).find((x) => String(x.id) === String(exhibitionId));
      (me?.stalls || []).forEach((x) => { names[x.id] = x.org_name; });
      setMyStallNames(names);
      setData(d.data);
      setStallRows(st.data.stalls);
      setError(null);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  }, [exhibitionId]);

  // Pull-to-refresh: reloads the exhibition (venue address, dates, stats, my stall requests) and its stalls
  // through the same load() as the first open. The ref blocks a second call while one is running; the
  // spinner always stops (load() catches its own errors).
  const [refreshing, setRefreshing] = useState(false);
  const refreshingRef = useRef(false);
  const onRefresh = useCallback(async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setRefreshing(true);
    try {
      const ok = await load();
      if (!ok) showToast('Could not refresh. Please try again.');
    } finally {
      refreshingRef.current = false;
      setRefreshing(false);
    }
  }, [load]);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useFocusEffect(useCallback(() => { dispatch(fetchCart()); }, [dispatch]));

  const exhibition = useMemo(() => {
    if (!data) return null;
    const e = data.exhibition;
    return {
      id: e.id,
      name: e.title,
      code: e.code,
      // Image the organiser uploaded while creating the exhibition; none -> the plain orange hero card.
      banner: e.banner_image ? resolveImage(e.banner_image) : null,
      dates: fmtRange(e.start_date, e.end_date),
      venue: e.venue_address || 'Venue to be announced',
      status: e.phase,
      shareUrl: 'https://kwikkart.in/exhibition/' + e.code,
      totalStalls: data.stats.approved_stalls,
      cartCount: cartCount,
    };
  }, [data, cartCount]);

  // Stalls this login has asked for in this exhibition (GET /exhibitions/:id -> my_stalls: pending / approved /
  // rejected, newest data from the server).
  const myRequests = data?.my_stalls || [];
  const hasPendingRequest = myRequests.some((r) => r.status === 'pending');

  const stalls = useMemo(
    () => (stallRows || []).map((s) => ({
      id: String(s.id),
      orgId: s.org_id,
      vendorId: s.vendor_id,
      stallNumber: s.stall_label || '-',
      name: s.org_name,
      subCategory: s.store_type_name || s.city || 'Store',
      storeType: s.store_type_name || null,
      productCount: s.product_count,
      virtualTryOnEnabled: !!s.virtual_try_on,
      image: s.banner_image || s.logo || null,
    })),
    [stallRows],
  );

  const statusInfo = STATUS_META[exhibition?.status] || STATUS_META.LIVE;
  const isCompleted = exhibition?.status === 'COMPLETED';
  const isUpcoming = exhibition?.status === 'UPCOMING';

  const categories = useMemo(() => {
    const types = [...new Set(stalls.map((x) => x.storeType).filter(Boolean))].sort();
    return [{ id: 'all', label: 'All Stalls', icon: null }, ...types.map((t) => ({ id: t, label: t, icon: null }))];
  }, [stalls]);

  const filteredStalls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stalls.filter((stall) => {
      const matchesSearch =
        !q ||
        stall.name.toLowerCase().includes(q) ||
        stall.stallNumber.toLowerCase().includes(q) ||
        stall.subCategory.toLowerCase().includes(q);
      const matchesCategory = selectedCategory === 'all' ? true
        : selectedCategory === 'tryon' ? stall.virtualTryOnEnabled
        : stall.storeType === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [stalls, searchQuery, selectedCategory]);

  // Products tab: every product of every approved stall of this exhibition (the same per-stall call the stall
  // screen uses, one per stall, first page each). Loaded when the tab is opened; null = loading.
  const [productRows, setProductRows] = useState(null);
  useEffect(() => {
    if (viewMode !== 'PRODUCTS' || !stallRows) return undefined;
    let live = true;
    setProductRows(null);
    Promise.all(
      stallRows.map((s) =>
        exhibitionsApi
          .stallProducts(exhibitionId, s.id, { page: 1, limit: 20 })
          .then((r) => (r.data.products || []).map((p) => ({
            key: `${s.id}-${p.id}`, id: p.id, name: p.name, price: Number(p.price) || 0, image: p.image_url,
            stallId: s.id, stallName: s.org_name, storeType: s.store_type_name || null,
          })))
          .catch(() => []),
      ),
    ).then((lists) => live && setProductRows([].concat(...lists)));
    return () => { live = false; };
  }, [viewMode, stallRows, exhibitionId]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (productRows || []).filter((p) => {
      const matchesSearch = !q || p.name.toLowerCase().includes(q) || String(p.stallName || '').toLowerCase().includes(q);
      const matchesCategory = selectedCategory === 'all' || selectedCategory === 'tryon' ? true : p.storeType === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [productRows, searchQuery, selectedCategory]);

  // The effect above is about to replace this screen with Contests: keep the skeleton up meanwhile so the
  // Stalls tab never flashes for a moment first.
  const redirectingToContests = !route?.params?.skipContests && !!data?.exhibition?.fashion_contest_enabled;

  if (!exhibition || redirectingToContests) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        {error ? (
          <View style={styles.emptyState}>
            <Icon name="alert-circle-outline" size={36} color="#94A3B8" />
            <Text style={styles.emptyTitle}>Could not open this exhibition</Text>
            <Text style={styles.emptySubtitle}>{error}</Text>
            <TouchableOpacity onPress={load}><Text style={styles.retry}>Try again</Text></TouchableOpacity>
          </View>
        ) : <ExhibitionHomeSkeleton />}
      </SafeAreaView>
    );
  }

  const handleShareExhibition = async () => {
    try {
      await Share.share({
        message: `Join ${exhibition.name} (${exhibition.dates} at ${exhibition.venue}) on KwikKart Exhibition Mode. Code: ${exhibition.code} ${exhibition.shareUrl}`,
      });
    } catch (error) {
      console.warn('Share error:', error);
    }
  };

  const handleEnterStall = (stall) => {
    navigation?.navigate('ExhibitionStall', {
      exhibitionId: exhibition.id,
      exhibitionStatus: exhibition.status,
      stallId: stall.id,
      stall: { ...stall, exhibitionName: exhibition.name, shareUrl: `${exhibition.shareUrl}/stall/${stall.stallNumber}` },
    });
  };

  // Cart / Orders screens are not built yet.
  // exhibitionId lets the cart's "Add More Items" come back here instead of the store home.
  const openCart = () => navigation?.navigate('EcommerceCheckout', { exhibitionId });

  const renderHeader = () => (
    <View>
      {/* Exhibition Hero Banner */}
      <View style={[styles.heroCard, exhibition.banner ? styles.heroCardWithBanner : null]}>
        {exhibition.banner ? (
          <>
            <Image source={{ uri: exhibition.banner }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            <View style={[StyleSheet.absoluteFill, styles.heroScrim]} />
          </>
        ) : null}
        <View style={[styles.statusPill, { backgroundColor: statusInfo.bgColor }]}>
          <View style={[styles.statusDot, { backgroundColor: statusInfo.dotColor }]} />
          <Text style={styles.statusText}>{statusInfo.label}</Text>
        </View>

        <Text style={styles.heroTitle}>{exhibition.name}</Text>

        <View style={styles.heroMetaRow}>
          <Icon name="calendar-outline" size={14} color="#FFF7ED" />
          <Text style={styles.heroMetaText}>{exhibition.dates}</Text>
          <Text style={styles.heroMetaDot}>•</Text>
          <Icon name="location-outline" size={14} color="#FFF7ED" />
          <Text style={styles.heroMetaText} numberOfLines={1}>
            {exhibition.venue}
          </Text>
        </View>

        <View style={styles.heroFooterRow}>
          <View style={styles.stallCountChip}>
            <Icon name="storefront-outline" size={14} color="#FFFFFF" />
            <Text style={styles.stallCountText}>
              {exhibition.totalStalls} Participating Stalls
            </Text>
          </View>
          {!isCompleted ? (
            <TouchableOpacity
              style={[styles.stallCountChip, { marginLeft: 8 }]}
              activeOpacity={0.85}
              onPress={() => navigation?.navigate('ExhibitionAddStall', { exhibitionId: exhibition.id, title: exhibition.name })}
            >
              <Icon name="add-circle-outline" size={14} color="#FFFFFF" />
              <Text style={styles.stallCountText}>{hasPendingRequest ? 'Stall requested' : 'Add my stall'}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Lifecycle Info Notice for Upcoming or Completed */}
      {(isUpcoming || isCompleted) && (
        <View style={styles.lifecycleNotice}>
          <Icon
            name={isUpcoming ? 'time-outline' : 'archive-outline'}
            size={16}
            color="#9A3412"
          />
          <Text style={styles.lifecycleNoticeText}>
            {isUpcoming
              ? 'This exhibition is upcoming. Preview stalls now and shop when it goes live.'
              : 'This exhibition has ended. Browsing is available in read-only history mode.'}
          </Text>
        </View>
      )}

      {/* Requested stalls: every stall this login has asked for here, with its status. */}
      <View style={styles.reqWrap}>
        <Text style={styles.sectionTitle}>Requested Stalls</Text>
        {myRequests.length === 0 ? (
          <Text style={styles.reqEmpty}>You have not requested a stall in this exhibition yet.</Text>
        ) : myRequests.map((r) => {
          const st = APPROVAL[r.status] || { label: r.status || 'Requested', color: '#475569', bg: '#F1F5F9' };
          return (
            <View key={String(r.id)} style={styles.reqCard}>
              <View style={styles.reqTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.reqName} numberOfLines={1}>{myStallNames[r.id] || r.org_name}</Text>
                  <Text style={styles.reqSub} numberOfLines={1}>
                    {exhibition.name}{r.stall_label ? ` \u2022 Stall ${r.stall_label}` : ''}
                  </Text>
                </View>
                <View style={[styles.reqPill, { backgroundColor: st.bg }]}>
                  <Text style={[styles.reqPillText, { color: st.color }]}>{st.label}</Text>
                </View>
              </View>
              {r.status === 'pending' ? (
                <Text style={styles.reqNote}>Request sent. The Exhibition Admin is reviewing it.</Text>
              ) : null}
              {r.status === 'rejected' && r.rejection_reason ? (
                <Text style={[styles.reqNote, { color: '#B42318' }]}>Reason: {r.rejection_reason}</Text>
              ) : null}
            </View>
          );
        })}
      </View>

      {/* Search Bar hidden for now. Uncomment to restore (the filtering by searchQuery is still wired up).
      <View style={styles.searchContainer}>
        <Icon name="search-outline" size={18} color="#64748B" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search stalls, stall number or products"
          placeholderTextColor="#94A3B8"
          value={searchQuery}
          onChangeText={setSearchQuery}
          returnKeyType="search"
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Icon name="close-circle" size={18} color="#94A3B8" />
          </TouchableOpacity>
        )}
      </View>
      */}

      {/* Category Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsScroll}
      >
        {categories.map((cat) => {
          const isSelected = selectedCategory === cat.id;
          return (
            <TouchableOpacity
              key={cat.id}
              activeOpacity={0.8}
              onPress={() => setSelectedCategory(cat.id)}
              style={[
                styles.chip,
                cat.isTryOn && !isSelected && styles.tryOnChip,
                isSelected && styles.chipActive,
              ]}
            >
              {cat.icon && (
                <Icon
                  name={cat.icon}
                  size={14}
                  color={isSelected ? '#FFFFFF' : cat.isTryOn ? '#C2410C' : '#475569'}
                  style={styles.chipIcon}
                />
              )}
              <Text
                style={[
                  styles.chipText,
                  cat.isTryOn && !isSelected && styles.tryOnChipText,
                  isSelected && styles.chipTextActive,
                ]}
              >
                {cat.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Virtual Try-On banner hidden for now ("Try eligible items live with Virtual Try-On") -- uncomment to restore.
      <TouchableOpacity
        activeOpacity={0.85}
        style={styles.tryOnBanner}
        onPress={() => setSelectedCategory('tryon')}
      >
        <View style={styles.tryOnBannerLeft}>
          <View style={styles.tryOnIconBox}>
            <Icon name="camera-outline" size={18} color="#EA580C" />
          </View>
          <Text style={styles.tryOnBannerText}>
            Try eligible items live with Virtual Try-On
          </Text>
        </View>
        <View style={styles.tryOnAction}>
          <Text style={styles.tryOnActionText}>Try Now</Text>
          <Icon name="arrow-forward" size={14} color="#EA580C" />
        </View>
      </TouchableOpacity>

      */}

      {/* Section Header + Stalls / Products Segmented Toggle */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{viewMode === 'PRODUCTS' ? 'All Products' : 'Participating Stalls'}</Text>
        <View style={styles.segmentedControl}>
          {['STALLS', 'PRODUCTS'].map((mode) => {
            const active = viewMode === mode;
            return (
              <TouchableOpacity
                key={mode}
                onPress={() => setViewMode(mode)}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {mode === 'STALLS' ? 'Stalls' : 'Products'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );

  // A product from any stall: opens the exhibition's own product page, inside that stall.
  const renderProductCard = ({ item }) => (
    <TouchableOpacity
      activeOpacity={0.9}
      style={styles.stallCard}
      onPress={() => navigation?.navigate('ExhibitionProduct', {
        id: item.id, exhibitionId: exhibition.id, stallId: item.stallId, exhibitionStatus: exhibition.status,
      })}
    >
      <View style={styles.imageWrapper}>
        {item.image ? (
          <Image source={{ uri: resolveImage(item.image) }} style={styles.stallImage} resizeMode="cover" />
        ) : (
          <View style={[styles.stallImage, { alignItems: 'center', justifyContent: 'center' }]}>
            <Icon name="image-outline" size={34} color="#94A3B8" />
          </View>
        )}
      </View>
      <View style={styles.cardBody}>
        <Text style={styles.stallName} numberOfLines={2}>{item.name}</Text>
        <Text style={styles.stallCategory} numberOfLines={1}>{item.stallName}</Text>
        <Text style={styles.productPrice}>₹{item.price.toFixed(2)}</Text>
      </View>
    </TouchableOpacity>
  );

  const renderStallCard = ({ item }) => (
    <TouchableOpacity
      activeOpacity={0.9}
      style={styles.stallCard}
      onPress={() => handleEnterStall(item)}
    >
      <View style={styles.imageWrapper}>
        {item.image ? (
          <Image source={{ uri: resolveImage(item.image) }} style={styles.stallImage} resizeMode="cover" />
        ) : (
          <View style={[styles.stallImage, { alignItems: 'center', justifyContent: 'center' }]}>
            <Icon name="storefront-outline" size={34} color="#94A3B8" />
          </View>
        )}
        <View style={styles.stallNumberBadge}>
          <Text style={styles.stallNumberText}>Stall {item.stallNumber}</Text>
        </View>
      </View>

      <View style={styles.cardBody}>
        <Text style={styles.stallName} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.stallCategory} numberOfLines={1}>
          {item.subCategory} • {item.productCount} items
        </Text>

        {item.virtualTryOnEnabled ? (
          <View style={styles.tryOnTag}>
            <Icon name="camera-outline" size={11} color="#C2410C" />
            <Text style={styles.tryOnTagText}>Virtual Try-On</Text>
          </View>
        ) : null /* was an empty spacer (tryOnSpacer) that made every card taller; the button now sits at the bottom instead */}

        <TouchableOpacity
          style={styles.enterStallBtn}
          onPress={() => handleEnterStall(item)}
        >
          <Text style={styles.enterStallBtnText}>
            {isCompleted ? 'View History' : 'Enter Stall'}
          </Text>
          <Icon name="arrow-forward" size={13} color="#0F172A" />
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />

      {/* Top App Header */}
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          {/* Header cart icon hidden. Uncomment to restore.
          <Icon name="cart" size={22} color="#F97316" />
          */}
          {/* "KwikKart" name hidden -- the exhibition name is shown instead. Uncomment to restore.
          <Text style={styles.brandTitle}>KwikKart</Text>
          */}
          {/* Menu icon at the left, vertically centred against the name + badge block: opens Switch Organization (MyMarts). */}
          <TouchableOpacity
            style={styles.menuBtn}
            onPress={() => navigation?.navigate('MyMarts')}
            accessibilityLabel="Switch organization"
            hitSlop={8}
          >
            <Icon name="menu" size={22} color="#1E293B" />
          </TouchableOpacity>
          <View>
            {/* First two words of the exhibition name when it is long, with the mode badge below it. */}
            <Text style={styles.headerTitle} numberOfLines={1}>{shortName(exhibition.name)}</Text>
            <View style={[styles.modeBadge, styles.modeBadgeBelow]}>
              <Text style={styles.modeBadgeText}>Exhibition Mode</Text>
            </View>
          </View>
        </View>

        <View style={styles.topActions}>
          {/* Switch icon hidden (the menu icon beside the exhibition name opens Switch Organization). Uncomment to restore.
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => navigation?.navigate('MyMarts')}
            accessibilityLabel="My Organizations"
          >
            <Icon name="swap-horizontal" size={22} color="#1E293B" />
          </TouchableOpacity>
          */}

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={handleShareExhibition}
            accessibilityLabel="Share exhibition link"
          >
            <Icon name="share-social-outline" size={21} color="#1E293B" />
          </TouchableOpacity>

          {/* Header cart icon hidden (the bottom Cart tab still opens the cart). Uncomment to restore.
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={openCart}
            accessibilityLabel="Open cart"
          >
            <Icon name="cart-outline" size={22} color="#1E293B" />
            {exhibition.cartCount > 0 && !isCompleted && (
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>{exhibition.cartCount}</Text>
              </View>
            )}
          </TouchableOpacity>
          */}
        </View>
      </View>

      {/* Main Scrollable Stalls Grid */}
      <FlatList
        data={viewMode === 'PRODUCTS' ? filteredProducts : filteredStalls}
        keyExtractor={(item) => (viewMode === 'PRODUCTS' ? item.key : item.id)}
        numColumns={2}
        ListHeaderComponent={renderHeader}
        renderItem={viewMode === 'PRODUCTS' ? renderProductCard : renderStallCard}
        columnWrapperStyle={styles.columnWrapper}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#F97316']} tintColor="#F97316" />}
        ListEmptyComponent={
          viewMode === 'PRODUCTS' ? (
            productRows === null ? (
              <View style={styles.emptyState}>
                <ActivityIndicator color="#F97316" />
                <Text style={styles.emptySubtitle}>Loading products…</Text>
              </View>
            ) : (
              <View style={styles.emptyState}>
                <Icon name="cube-outline" size={36} color="#94A3B8" />
                <Text style={styles.emptyTitle}>No products yet</Text>
                <Text style={styles.emptySubtitle}>The stalls here haven't listed any products.</Text>
              </View>
            )
          ) : (
            <View style={styles.emptyState}>
              <Icon name="storefront-outline" size={36} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No matching stalls found</Text>
              <Text style={styles.emptySubtitle}>
                Try searching by another stall name, stall number, or category.
              </Text>
            </View>
          )
        }
      />

      {/* Bottom Tab Bar */}
      <SafeAreaView edges={['bottom']} style={styles.bottomBarSafe}>
        <View style={styles.bottomBar}>
          {[
            // Contests first (only when the organizer switched Fashion Contests on), then Stalls.
            ...(data?.exhibition?.fashion_contest_enabled
              ? [{ key: 'Contests', icon: 'trophy', inactiveIcon: 'trophy-outline' }]
              : []),
            { key: 'Stalls', icon: 'storefront', inactiveIcon: 'storefront-outline' },
            { key: 'Cart', icon: 'cart', inactiveIcon: 'cart-outline' },
            { key: 'Orders', icon: 'receipt', inactiveIcon: 'receipt-outline' },
            { key: 'Profile', icon: 'person', inactiveIcon: 'person-outline' },
          ].map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={styles.tabItem}
                onPress={() => {
                  if (tab.key === 'Cart') return openCart();
                  // Only THIS exhibition's orders (the screen filters by exhibition_id, not by store).
                  if (tab.key === 'Orders') return navigation?.navigate('EcommerceYourOrders', { exhibitionId });
                  // The user's own profile (the same screen Store Mode has as its Profile tab).
                  if (tab.key === 'Profile') return navigation?.navigate('MartProfile', { showBack: true, exhibitionId });
                  // Reuses the store's Fashion Contests list, scoped to THIS exhibition only.
                  if (tab.key === 'Contests') {
                    return navigation?.navigate('UserFashionContests', { exhibitionId, orgName: exhibition.name });
                  }
                  setActiveTab(tab.key);
                  if (tab.key === 'Stalls') setSelectedCategory('all');
                }}
              >
                <Icon
                  name={isActive ? tab.icon : tab.inactiveIcon}
                  size={22}
                  color={isActive ? '#F97316' : '#64748B'}
                />
                <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>
                  {tab.key}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaView>
  );
};

export default ExhibitionHomeScreen;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    marginLeft: 6,
  },
  modeBadge: {
    marginLeft: 8,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  menuBtn: {
    marginRight: 10,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  modeBadgeBelow: {
    marginLeft: 0, // the icon is now beside the whole name+badge block, so the badge already starts under the name
    marginTop: 4,
    alignSelf: 'flex-start',
  },
  modeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#C2410C',
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBtn: {
    padding: 6,
    marginLeft: 8,
    position: 'relative',
  },
  cartBadge: {
    position: 'absolute',
    top: 1,
    right: 1,
    backgroundColor: '#EF4444',
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  cartBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingTop: 14,
    paddingBottom: 24,
  },
  heroCard: {
    backgroundColor: '#F97316',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    elevation: 3,
    shadowColor: '#EA580C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  heroCardWithBanner: {
    overflow: 'hidden',
    minHeight: 190,
    justifyContent: 'flex-end',
  },
  heroScrim: {
    backgroundColor: 'rgba(0,0,0,0.38)',
  },
  statusPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 10,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  statusText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  heroTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  heroMetaText: {
    color: '#FFF7ED',
    fontSize: 12.5,
    fontWeight: '500',
    marginLeft: 4,
    flexShrink: 1,
  },
  heroMetaDot: {
    color: '#FFEDD5',
    marginHorizontal: 6,
  },
  heroFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stallCountChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  stallCountText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 6,
  },
  lifecycleNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEDD5',
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  lifecycleNoticeText: {
    flex: 1,
    marginLeft: 8,
    fontSize: 12,
    color: '#9A3412',
    fontWeight: '500',
  },
  reqWrap: { marginBottom: 14 },
  reqEmpty: { fontSize: 12.5, color: '#64748B', marginTop: 6 },
  reqCard: { backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', padding: 12, marginTop: 8 },
  reqTop: { flexDirection: 'row', alignItems: 'center' },
  reqName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  reqSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  reqPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginLeft: 8 },
  reqPillText: { fontSize: 11, fontWeight: '700' },
  reqNote: { fontSize: 12, color: '#7A4B00', marginTop: 8, lineHeight: 17 },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 13.5,
    color: '#0F172A',
    paddingVertical: 0,
  },
  chipsScroll: {
    paddingBottom: 12,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    marginRight: 8,
  },
  tryOnChip: {
    backgroundColor: '#FFF7ED',
    borderColor: '#FDBA74',
  },
  chipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  chipIcon: {
    marginRight: 5,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
  },
  tryOnChipText: {
    color: '#C2410C',
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  tryOnBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
  },
  tryOnBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  tryOnIconBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#FFEDD5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  tryOnBannerText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#1E293B',
  },
  tryOnAction: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tryOnActionText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#EA580C',
    marginRight: 3,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  segmentedControl: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 10,
    padding: 2,
  },
  segmentBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  segmentTextActive: {
    color: '#0F172A',
    fontWeight: '700',
  },
  columnWrapper: {
    justifyContent: 'space-between',
    marginBottom: CARD_GAP,
  },
  stallCard: {
    width: CARD_WIDTH,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 2,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 5,
  },
  imageWrapper: {
    position: 'relative',
    width: '100%',
    height: 112,
    backgroundColor: '#F1F5F9',
  },
  stallImage: {
    width: '100%',
    height: '100%',
  },
  stallNumberBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  stallNumberText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F172A',
  },
  cardBody: {
    padding: 10,
    flex: 1, // fills the card, so the Enter Stall button can sit at the bottom
  },
  stallName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  productPrice: {
    fontSize: 14,
    fontWeight: '800',
    color: '#EA580C',
  },
  stallCategory: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
    marginBottom: 8,
  },
  tryOnTag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    marginBottom: 10,
  },
  tryOnTagText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#C2410C',
    marginLeft: 4,
  },
  tryOnSpacer: {
    height: 22,
    marginBottom: 10,
  },
  enterStallBtn: {
    marginTop: 'auto', // pinned to the bottom: cards in one row share a height, buttons stay level
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    paddingVertical: 7,
    backgroundColor: '#F8FAFC',
  },
  enterStallBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
    marginRight: 4,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#334155',
    marginTop: 10,
  },
  retry: {
    color: '#F97316',
    fontWeight: '700',
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    paddingHorizontal: 24,
  },
  bottomBarSafe: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  bottomBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 8,
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 64,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 3,
  },
  tabLabelActive: {
    color: '#F97316',
    fontWeight: '700',
  },
});
