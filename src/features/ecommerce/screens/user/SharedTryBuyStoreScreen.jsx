import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  StatusBar,
  TextInput,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import * as tryBuyApi from '../../../../api/endpoints/tryBuy';
import { resolveImage } from '../../imageUrl';
import { showToast } from '../../toast';
import { SHARE_ACCENT, AvatarStack, firstNameOf, shareAddClosed, SHARE_CUTOFF_MESSAGE } from './sharedTryBuyUi';

function discountPercent(price, mrp) {
  const p = Number(price);
  const m = Number(mrp);
  if (!m || m <= p) return 0;
  return Math.round(((m - p) / m) * 100);
}

// Shared Try & Buy store page (2026-11-17, client mock): the seller's Try & Buy products for
// someone adding to a shared booking. Reached from the share link / code (SharedTryBuyJoin),
// from Switch organization for a Try & Buy guest (orgLanding 'trybuy'), and from the shared
// cart's "Add more". route.params: { shareId } or { orgId } (the store's open share is looked up).
export default function SharedTryBuyStoreScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const activeOrgId = useSelector((s) => s.auth.activeOrgId);
  const orgId = route?.params?.orgId || activeOrgId;

  const [shareId, setShareId] = useState(route?.params?.shareId || null);
  const [share, setShare] = useState(null);
  const [products, setProducts] = useState(null); // null = loading
  const [error, setError] = useState(null);
  const [none, setNone] = useState(false); // no open share in this store
  const [brand, setBrand] = useState(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    setError(null);
    try {
      let id = shareId;
      if (!id) {
        const r = await tryBuyApi.myShares(orgId);
        id = r.data.shares?.[0]?.id || null;
        if (!id) {
          setNone(true);
          setProducts([]);
          return;
        }
        setShareId(id);
      }
      const [s, p] = await Promise.all([tryBuyApi.getShare(id), tryBuyApi.shareProducts(id)]);
      setNone(false);
      setShare(s.data);
      setProducts(p.data.products || []);
    } catch (e) {
      setError(e.message || 'Could not load');
      setProducts((cur) => cur || []);
    }
  }, [shareId, orgId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const brands = useMemo(() => {
    const seen = new Map();
    (products || []).forEach((p) => {
      const b = String(p.brand || '').trim();
      if (b && !seen.has(b.toLowerCase())) seen.set(b.toLowerCase(), b);
    });
    return [...seen.values()].slice(0, 8);
  }, [products]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (products || []).filter(
      (p) =>
        (!brand || String(p.brand || '').trim().toLowerCase() === brand.toLowerCase()) &&
        (!q || `${p.name} ${p.brand || ''}`.toLowerCase().includes(q)),
    );
  }, [products, brand, query]);

  const me = share?.members?.find((m) => m.is_you);
  const myCount = me?.items_count || 0;
  const ownerFirst = firstNameOf(share?.owner?.name);
  const booked = share && share.status !== 'open';
  // Share from a placed order (2026-11-18): adding closes one hour before that order's slot.
  const addClosed = !booked && shareAddClosed(share);

  const goBack = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('MyMarts'));

  const openProduct = (p) =>
    shareAddClosed(share)
      ? showToast(SHARE_CUTOFF_MESSAGE)
      : navigation.navigate('EcommerceProductDetail', { id: p.id, openTry: true, shareId });

  const renderItem = ({ item }) => {
    const off = discountPercent(item.price, item.mrp);
    const out = item.is_available === 0 || (item.stock_qty != null && Number(item.stock_qty) <= 0);
    return (
      <TouchableOpacity style={styles.card} activeOpacity={0.9} onPress={() => openProduct(item)} disabled={booked}>
        <View style={styles.imageWrap}>
          <Image source={{ uri: resolveImage(item.image_url) }} style={[styles.image, out && styles.dim]} />
          <LinearGradient
            colors={['#B3402F', '#BD96A1']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={[styles.ribbon, out && styles.dim]}
          >
            <Icon name="home" size={10} color="#FFFFFF" />
            <Text style={styles.ribbonText}>Try & Buy</Text>
          </LinearGradient>
          {item.added_qty ? (
            <View style={styles.addedPill}>
              <Icon name="checkmark" size={12} color="#FFFFFF" />
              <Text style={styles.addedText}>Added</Text>
            </View>
          ) : null}
          {out ? (
            <View style={styles.outPill}>
              <Text style={styles.outText}>Out of stock</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.brand} numberOfLines={1}>
          {item.brand ? String(item.brand).toUpperCase() : item.name}
        </Text>
        {item.brand ? (
          <Text style={styles.name} numberOfLines={1}>
            {item.name}
          </Text>
        ) : null}
        <View style={styles.priceRow}>
          <Text style={styles.price}>₹{item.price}</Text>
          {off > 0 ? <Text style={styles.mrp}>₹{item.mrp}</Text> : null}
          {off > 0 ? <Text style={styles.off}>{off}% off</Text> : null}
        </View>
      </TouchableOpacity>
    );
  };

  const header = (
    <>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={goBack} hitSlop={10}>
          <Icon name="chevron-back" size={24} color="#2B1A1F" />
        </TouchableOpacity>
        <View style={styles.flex1}>
          <Text style={styles.storeName} numberOfLines={1}>
            {share?.vendor_name || 'Try & Buy'}
          </Text>
          {share ? (
            <Text style={styles.storeSub}>
              Try & Buy products · {(products || []).length} {(products || []).length === 1 ? 'item' : 'items'}
            </Text>
          ) : null}
        </View>
        {share ? (
          <TouchableOpacity onPress={() => setSearching((v) => !v)} hitSlop={10}>
            <Icon name={searching ? 'close' : 'search'} size={22} color="#2B1A1F" />
          </TouchableOpacity>
        ) : null}
      </View>

      {searching ? (
        <View style={styles.searchBox}>
          <Icon name="search" size={16} color="#7D6F70" />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search Try & Buy products"
            placeholderTextColor="#7D6F70"
            autoFocus
          />
        </View>
      ) : null}

      {share ? (
        <TouchableOpacity
          style={styles.banner}
          activeOpacity={0.85}
          onPress={() => navigation.navigate('SharedTryBuyCart', { shareId })}
        >
          <AvatarStack members={share.members} />
          <View style={styles.flex1}>
            <Text style={styles.bannerTitle} numberOfLines={1}>
              {share.is_owner ? 'Your shared Try & Buy' : `Adding to ${ownerFirst}'s Try & Buy`}
            </Text>
            <Text style={styles.bannerSub} numberOfLines={1}>
              {[share.vendor_name, share.slot?.text].filter(Boolean).join(' · ')}
            </Text>
          </View>
          <View style={styles.peoplePill}>
            <Icon name="people-outline" size={13} color={SHARE_ACCENT} />
            <Text style={styles.peopleText}>{share.members.length}</Text>
          </View>
        </TouchableOpacity>
      ) : null}

      {share && brands.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {[null, ...brands].map((b) => {
            const on = b === brand;
            return (
              <TouchableOpacity
                key={b || 'all'}
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => setBrand(b)}
                activeOpacity={0.85}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{b || 'All'}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      ) : null}

      {share ? (
        <View style={styles.note}>
          <Icon name="information-circle-outline" size={15} color="#7D6F70" />
          <Text style={styles.noteText}>
            {booked
              ? `This booking is already ${share.status}. New items can't be added.`
              : addClosed
              ? SHARE_CUTOFF_MESSAGE
              : `Only Try & Buy items from ${share.vendor_name} can be added to this booking`}
          </Text>
        </View>
      ) : null}
      {error ? (
        <TouchableOpacity style={styles.errorBox} onPress={load}>
          <Text style={styles.errorText}>{error}. Tap to retry.</Text>
        </TouchableOpacity>
      ) : null}
    </>
  );

  if (none) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <View style={styles.topBar}>
          <TouchableOpacity onPress={goBack} hitSlop={10}>
            <Icon name="chevron-back" size={24} color="#2B1A1F" />
          </TouchableOpacity>
          <Text style={[styles.storeName, styles.flex1]}>Try & Buy</Text>
        </View>
        <View style={styles.empty}>
          <Icon name="people-outline" size={42} color={SHARE_ACCENT} />
          <Text style={styles.emptyTitle}>No open shared Try & Buy</Text>
          <Text style={styles.emptyText}>
            Your access to this store is Try & Buy with friends. Ask a friend for their Try & Buy code, or see your
            past bookings.
          </Text>
          <TouchableOpacity style={styles.emptyBtn} onPress={() => navigation.navigate('SharedTryBuyJoin')}>
            <Text style={styles.emptyBtnText}>Join with a code</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.emptyLink} onPress={() => navigation.navigate('EcommerceTryBuyRequests')}>
            <Text style={styles.emptyLinkText}>My bookings</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.emptyLink} onPress={() => navigation.navigate('MyMarts')}>
            <Text style={styles.emptyLinkText}>Switch organization</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <FlatList
        data={products === null ? [] : shown}
        keyExtractor={(p) => String(p.id)}
        renderItem={renderItem}
        numColumns={2}
        columnWrapperStyle={styles.row}
        ListHeaderComponent={header}
        ListEmptyComponent={
          products === null ? (
            <ActivityIndicator style={styles.loader} color={SHARE_ACCENT} />
          ) : (
            <Text style={styles.emptyList}>No Try & Buy products to show.</Text>
          )
        }
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
      />

      {share ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={styles.flex1}>
            <Text style={styles.footerTitle}>
              {myCount} {myCount === 1 ? 'item' : 'items'} added by you
            </Text>
            <Text style={styles.footerSub}>
              {share.is_owner ? 'One delivery for everyone' : `Delivered with ${ownerFirst}'s order`}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.footerBtn}
            activeOpacity={0.9}
            onPress={() => navigation.navigate('SharedTryBuyCart', { shareId })}
          >
            <Text style={styles.footerBtnText}>View shared cart</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4ECDF' },
  flex1: { flex: 1 },
  list: { paddingBottom: 110 },
  row: { paddingHorizontal: 12, gap: 12 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  storeName: { fontSize: 18, fontWeight: '700', color: '#2B1A1F' },
  storeSub: { fontSize: 12, color: '#7D6F70', marginTop: 1 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#EEE4D6',
  },
  searchInput: { flex: 1, paddingVertical: 9, fontSize: 14, color: '#2B1A1F' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 12,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#641E32',
    backgroundColor: '#F1E3E7',
  },
  bannerTitle: { fontSize: 13.5, fontWeight: '700', color: '#2B1A1F' },
  bannerSub: { fontSize: 11.5, color: '#7D6F70', marginTop: 1 },
  peoplePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    borderColor: '#641E32',
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  peopleText: { fontSize: 12, fontWeight: '700', color: SHARE_ACCENT },
  chips: { gap: 8, paddingHorizontal: 12, paddingVertical: 12 },
  chip: {
    borderWidth: 1,
    borderColor: '#EADFD0',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: '#FFFFFF',
  },
  chipOn: { backgroundColor: SHARE_ACCENT, borderColor: SHARE_ACCENT },
  chipText: { fontSize: 13, fontWeight: '600', color: '#2B1A1F' },
  chipTextOn: { color: '#FFFFFF' },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: 12,
    marginBottom: 12,
    padding: 9,
    borderRadius: 8,
    backgroundColor: '#EEE4D6',
  },
  noteText: { flex: 1, fontSize: 12, color: '#7D6F70' },
  errorBox: { marginHorizontal: 12, marginBottom: 10, padding: 10, borderRadius: 8, backgroundColor: '#F8E9E6' },
  errorText: { fontSize: 12.5, fontWeight: '600', color: '#B3402F' },

  card: { flex: 1, maxWidth: '50%', marginBottom: 18 },
  imageWrap: { aspectRatio: 0.82, borderRadius: 14, overflow: 'hidden', backgroundColor: '#EEE4D6' },
  image: { width: '100%', height: '100%', resizeMode: 'cover' },
  dim: { opacity: 0.45 },
  ribbon: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  ribbonText: { fontSize: 10.5, fontWeight: '700', color: '#FFFFFF' },
  addedPill: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: SHARE_ACCENT,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  addedText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  outPill: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  outText: { fontSize: 11, fontWeight: '700', color: '#7D6F70' },
  brand: { fontSize: 13, fontWeight: '700', color: '#2B1A1F', marginTop: 8 },
  name: { fontSize: 12, color: '#7D6F70', marginTop: 2 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 5, marginTop: 4 },
  price: { fontSize: 14, fontWeight: '700', color: '#2B1A1F' },
  mrp: { fontSize: 11.5, color: '#7D6F70', textDecorationLine: 'line-through' },
  off: { fontSize: 11.5, fontWeight: '700', color: '#4E7D5B' },
  loader: { marginTop: 40 },
  emptyList: { textAlign: 'center', color: '#7D6F70', marginTop: 30 },

  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingTop: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EADFD0',
    elevation: 6,
  },
  footerTitle: { fontSize: 14, fontWeight: '700', color: '#2B1A1F' },
  footerSub: { fontSize: 12, color: '#7D6F70', marginTop: 1 },
  footerBtn: { backgroundColor: SHARE_ACCENT, borderRadius: 12, paddingHorizontal: 18, height: 46, justifyContent: 'center' },
  footerBtnText: { fontSize: 14.5, fontWeight: '700', color: '#FFFFFF' },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: '#2B1A1F', marginTop: 12 },
  emptyText: { fontSize: 13, color: '#7D6F70', marginTop: 6, textAlign: 'center', lineHeight: 19 },
  emptyBtn: { marginTop: 20, backgroundColor: SHARE_ACCENT, borderRadius: 12, paddingHorizontal: 26, paddingVertical: 13 },
  emptyBtnText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  emptyLink: { marginTop: 14 },
  emptyLinkText: { fontSize: 14, fontWeight: '700', color: SHARE_ACCENT },
});
