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
import ExhibitionHomeSkeleton, { StallGridSkeleton } from './ExhibitionSkeletons';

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
  LIVE: { label: 'LIVE NOW', dotColor: '#6FCF8A', bgColor: '#641E32' },
  UPCOMING: { label: 'UPCOMING', dotColor: '#BD96A1', bgColor: 'rgba(189, 150, 161, 0.92)' },
  COMPLETED: { label: 'COMPLETED', dotColor: '#B3A6A1', bgColor: 'rgba(51, 65, 85, 0.92)' },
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
            <Icon name="alert-circle-outline" size={36} color="#B3A6A1" />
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

  const heroImg = resolveImage(data?.exhibition?.banner_image);

  const renderHeader = () => (
    <View>
      {/* Exhibition hero: the banner (when the organiser set one) under a burgundy wash, else plain burgundy. */}
      <View style={styles.heroCard}>
        {heroImg ? <Image source={{ uri: heroImg }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: heroImg ? 'rgba(100,30,50,0.82)' : '#641E32' }]} />
        <View style={styles.heroRing} />
        <View style={styles.heroRingSm} />

        <View style={[styles.statusPill, { backgroundColor: 'rgba(249,243,234,0.14)' }]}>
          <View style={[styles.statusDot, { backgroundColor: statusInfo.dotColor }]} />
          <Text style={styles.statusText}>{statusInfo.label}</Text>
        </View>

        <Text style={styles.heroTitle}>{exhibition.name}</Text>

        <View style={styles.heroMetaRow}>
          <Icon name="calendar-outline" size={15} color="#BD96A1" />
          <Text style={styles.heroMetaText}>{exhibition.dates}</Text>
        </View>
        <View style={styles.heroMetaRow}>
          <Icon name="location-outline" size={15} color="#BD96A1" />
          <Text style={styles.heroMetaText} numberOfLines={2}>{exhibition.venue}</Text>
        </View>

        <View style={styles.heroFooterRow}>
          <View style={styles.stallCountChip}>
            <Icon name="storefront-outline" size={14} color="#BD96A1" />
            <Text style={styles.stallCountText}>{exhibition.totalStalls} Participating Stalls</Text>
          </View>
          {!isCompleted ? (
            <TouchableOpacity
              style={styles.addStallBtn}
              activeOpacity={0.85}
              onPress={() => navigation?.navigate('ExhibitionAddStall', { exhibitionId: exhibition.id, title: exhibition.name })}
            >
              <Icon name="add-circle-outline" size={15} color="#2B1A1F" />
              <Text style={styles.addStallText}>{hasPendingRequest ? 'Stall requested' : 'Add my stall'}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Lifecycle Info Notice for Upcoming or Completed */}
      {(isUpcoming || isCompleted) && (
        <View style={styles.lifecycleNotice}>
          <Icon name={isUpcoming ? 'time-outline' : 'archive-outline'} size={18} color="#8C5A69" />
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
        <View style={styles.titleBar} />
        {myRequests.length === 0 ? (
          <Text style={styles.reqEmpty}>You have not requested a stall in this exhibition yet.</Text>
        ) : myRequests.map((r) => {
          const st = APPROVAL[r.status] || { label: r.status || 'Requested', color: '#7D6F70', bg: '#F1E3E7' };
          return (
            <View key={String(r.id)} style={styles.reqCard}>
              <View style={[styles.reqAccent, { backgroundColor: st.color }]} />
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
                <Text style={[styles.reqNote, { color: '#B3402F' }]}>Reason: {r.rejection_reason}</Text>
              ) : null}
            </View>
          );
        })}
      </View>

      {/* Search Bar hidden for now. Uncomment to restore (the filtering by searchQuery is still wired up).
      <View style={styles.searchContainer}>
        <Icon name="search-outline" size={18} color="#7D6F70" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search stalls, stall number or products"
          placeholderTextColor="#B3A6A1"
          value={searchQuery}
          onChangeText={setSearchQuery}
          returnKeyType="search"
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Icon name="close-circle" size={18} color="#B3A6A1" />
          </TouchableOpacity>
        )}
      </View>
      */}

      {/* Category Filter Chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
        {categories.map((cat) => {
          const isSelected = selectedCategory === cat.id;
          return (
            <TouchableOpacity
              key={cat.id}
              activeOpacity={0.8}
              onPress={() => setSelectedCategory(cat.id)}
              style={[styles.chip, isSelected && styles.chipActive]}
            >
              <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>{cat.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Section Header + Stalls / Products Segmented Toggle */}
      <View style={styles.sectionHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sectionTitle}>{viewMode === 'PRODUCTS' ? 'All Products' : 'Participating Stalls'}</Text>
          <View style={styles.titleBar} />
        </View>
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
            <Icon name="image-outline" size={34} color="#B3A6A1" />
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
    <TouchableOpacity activeOpacity={0.9} style={styles.stallCard} onPress={() => handleEnterStall(item)}>
      <View style={styles.imageWrapper}>
        {item.image ? (
          <Image source={{ uri: resolveImage(item.image) }} style={styles.stallImage} resizeMode="cover" />
        ) : (
          <View style={[styles.stallImage, { alignItems: 'center', justifyContent: 'center' }]}>
            <Icon name="storefront-outline" size={34} color="#B3A6A1" />
          </View>
        )}
        <View style={styles.stallNumberBadge}>
          <Text style={styles.stallNumberText}>Stall {item.stallNumber}</Text>
        </View>
      </View>

      <View style={styles.cardBody}>
        <Text style={styles.stallName} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.stallCategory} numberOfLines={1}>{item.subCategory} • {item.productCount} items</Text>

        {item.virtualTryOnEnabled ? (
          <View style={styles.tryOnTag}>
            <Icon name="camera-outline" size={11} color="#8C5A69" />
            <Text style={styles.tryOnTagText}>Virtual Try-On</Text>
          </View>
        ) : null /* was an empty spacer that made every card taller; the button now sits at the bottom instead */}

        <TouchableOpacity style={styles.enterStallBtn} onPress={() => handleEnterStall(item)}>
          <Text style={styles.enterStallBtnText}>{isCompleted ? 'View History' : 'Enter Stall'}</Text>
          <Icon name="arrow-forward" size={13} color="#F4ECDF" />
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F4ECDF" />

      {/* Top App Header */}
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          {/* Menu icon: opens Switch Organization (MyMarts). */}
          <TouchableOpacity
            style={styles.roundBtn}
            onPress={() => navigation?.navigate('MyMarts')}
            accessibilityLabel="Switch organization"
            hitSlop={8}
          >
            <Icon name="menu" size={20} color="#2B1A1F" />
          </TouchableOpacity>
          <View style={{ marginLeft: 12 }}>
            {/* First two words of the exhibition name when it is long. */}
            <Text style={styles.headerTitle} numberOfLines={1}>{shortName(exhibition.name)}</Text>
            <Text style={styles.modeLabel}>EXHIBITION MODE</Text>
          </View>
        </View>

        <TouchableOpacity style={styles.roundBtn} onPress={handleShareExhibition} accessibilityLabel="Share exhibition link">
          <Icon name="share-social-outline" size={19} color="#2B1A1F" />
        </TouchableOpacity>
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
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#641E32']} tintColor="#641E32" />}
        ListEmptyComponent={
          viewMode === 'PRODUCTS' ? (
            productRows === null ? (
              <StallGridSkeleton />
            ) : (
              <View style={styles.emptyState}>
                <Icon name="cube-outline" size={36} color="#B3A6A1" />
                <Text style={styles.emptyTitle}>No products yet</Text>
                <Text style={styles.emptySubtitle}>The stalls here haven't listed any products.</Text>
              </View>
            )
          ) : (
            <View style={styles.emptyState}>
              <Icon name="storefront-outline" size={36} color="#B3A6A1" />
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
                <Icon name={isActive ? tab.icon : tab.inactiveIcon} size={22} color={isActive ? '#641E32' : '#7D6F70'} />
                <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>{tab.key}</Text>
                {isActive ? <View style={styles.tabDot} /> : <View style={styles.tabDotOff} />}
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaView>
  );
};

export default ExhibitionHomeScreen;

const INK = '#2B1A1F';
const BUR = '#641E32';
const GOLD = '#BD96A1';
const LINE = '#EADFD0';

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F4ECDF' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingTop: 8,
    paddingBottom: 12,
    backgroundColor: '#F4ECDF',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  roundBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: LINE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 19, fontWeight: '700', color: INK, letterSpacing: 0.2 },
  modeLabel: { fontSize: 10, fontWeight: '700', color: '#8C5A69', letterSpacing: 1.6, marginTop: 2 },

  listContent: { paddingHorizontal: HORIZONTAL_PADDING, paddingTop: 4, paddingBottom: 28 },

  heroCard: {
    backgroundColor: BUR,
    borderRadius: 28,
    padding: 20,
    marginBottom: 16,
    overflow: 'hidden',
    elevation: 4,
    shadowColor: BUR,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 14,
  },
  heroRing: { position: 'absolute', right: -50, top: -50, width: 170, height: 170, borderRadius: 85, borderWidth: 1, borderColor: 'rgba(194,162,102,0.35)' },
  heroRingSm: { position: 'absolute', right: -20, top: -20, width: 100, height: 100, borderRadius: 50, borderWidth: 1, borderColor: 'rgba(194,162,102,0.25)' },
  statusPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999, marginBottom: 14 },
  statusDot: { width: 7, height: 7, borderRadius: 4, marginRight: 7 },
  statusText: { color: '#F4ECDF', fontSize: 10.5, fontWeight: '700', letterSpacing: 1.2 },
  heroTitle: { fontSize: 26, fontWeight: '700', color: '#FFFFFF', lineHeight: 33, letterSpacing: 0.2, marginBottom: 12 },
  heroMetaRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 5 },
  heroMetaText: { color: '#EADFD0', fontSize: 13, fontWeight: '500', flexShrink: 1, lineHeight: 18 },
  heroFooterRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 18 },
  stallCountChip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(249,243,234,0.12)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  stallCountText: { color: '#F4ECDF', fontSize: 12, fontWeight: '600', letterSpacing: 0.2 },
  addStallBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: GOLD, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  addStallText: { color: INK, fontSize: 12, fontWeight: '700', letterSpacing: 0.2 },

  lifecycleNotice: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F1E3E7', borderRadius: 18, padding: 14, marginBottom: 16 },
  lifecycleNoticeText: { flex: 1, marginLeft: 10, fontSize: 12.5, color: '#8C5A69', fontWeight: '600', lineHeight: 18 },

  reqWrap: { marginBottom: 18 },
  reqEmpty: { fontSize: 13, color: '#7D6F70', marginTop: 12 },
  reqCard: { backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: LINE, padding: 14, paddingLeft: 18, marginTop: 12, overflow: 'hidden' },
  reqAccent: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  reqTop: { flexDirection: 'row', alignItems: 'center' },
  reqName: { fontSize: 14.5, fontWeight: '700', color: INK },
  reqSub: { fontSize: 12, color: '#7D6F70', marginTop: 2 },
  reqPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, marginLeft: 8 },
  reqPillText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.2 },
  reqNote: { fontSize: 12, color: '#8C5A69', marginTop: 8, lineHeight: 17 },

  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 999, borderWidth: 1, borderColor: LINE, paddingHorizontal: 16, height: 46, marginBottom: 12 },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 13.5, color: INK, paddingVertical: 0 },

  chipsScroll: { paddingBottom: 16 },
  chip: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: LINE, paddingHorizontal: 15, paddingVertical: 8, borderRadius: 999, marginRight: 8 },
  chipActive: { backgroundColor: BUR, borderColor: BUR },
  chipText: { fontSize: 12.5, fontWeight: '600', color: INK, letterSpacing: 0.2 },
  chipTextActive: { color: '#F4ECDF' },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  sectionTitle: { fontSize: 19, fontWeight: '700', color: INK, letterSpacing: 0.1 },
  titleBar: { width: 28, height: 3, borderRadius: 2, backgroundColor: GOLD, marginTop: 6 },
  segmentedControl: { flexDirection: 'row', backgroundColor: LINE, borderRadius: 999, padding: 3 },
  segmentBtn: { paddingHorizontal: 13, paddingVertical: 6, borderRadius: 999 },
  segmentBtnActive: { backgroundColor: '#FFFFFF' },
  segmentText: { fontSize: 12, fontWeight: '600', color: '#7D6F70' },
  segmentTextActive: { color: BUR, fontWeight: '700' },

  columnWrapper: { justifyContent: 'space-between', marginBottom: CARD_GAP },
  stallCard: {
    width: CARD_WIDTH,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: LINE,
    elevation: 2,
    shadowColor: INK,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
  },
  imageWrapper: { position: 'relative', width: '100%', height: 128, backgroundColor: '#EEE4D6' },
  stallImage: { width: '100%', height: '100%' },
  stallNumberBadge: { position: 'absolute', top: 10, left: 10, backgroundColor: 'rgba(249,243,234,0.95)', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  stallNumberText: { fontSize: 10.5, fontWeight: '700', color: BUR, letterSpacing: 0.3 },
  cardBody: { padding: 12, flex: 1 },
  stallName: { fontSize: 14, fontWeight: '700', color: INK, lineHeight: 19 },
  productPrice: { fontSize: 14.5, fontWeight: '700', color: BUR, marginTop: 2 },
  stallCategory: { fontSize: 11.5, color: '#7D6F70', marginTop: 3, marginBottom: 8 },
  tryOnTag: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', backgroundColor: '#F1E3E7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, marginBottom: 10 },
  tryOnTagText: { fontSize: 10.5, fontWeight: '700', color: '#8C5A69', marginLeft: 4 },
  enterStallBtn: {
    marginTop: 'auto', // pinned to the bottom: cards in one row share a height, buttons stay level
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: 999,
    paddingVertical: 9,
    backgroundColor: BUR,
  },
  enterStallBtnText: { fontSize: 12, fontWeight: '600', color: '#F4ECDF', letterSpacing: 0.3 },

  emptyState: { alignItems: 'center', paddingVertical: 40 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: INK, marginTop: 10 },
  retry: { color: BUR, fontWeight: '700', marginTop: 12 },
  emptySubtitle: { fontSize: 12.5, color: '#7D6F70', textAlign: 'center', marginTop: 4, paddingHorizontal: 24 },

  bottomBarSafe: { backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: LINE },
  bottomBar: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 8, paddingBottom: 4 },
  tabItem: { alignItems: 'center', justifyContent: 'center', minWidth: 64 },
  tabLabel: { fontSize: 11, fontWeight: '600', color: '#7D6F70', marginTop: 3, letterSpacing: 0.2 },
  tabLabelActive: { color: BUR, fontWeight: '700' },
  tabDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: GOLD, marginTop: 3 },
  tabDotOff: { width: 4, height: 4, marginTop: 3 },
});
