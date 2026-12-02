import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Image, ActivityIndicator, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useDispatch, useSelector } from 'react-redux';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import { addTryAtHomeItem, clearTryAtHome } from '../../../../store/slices/tryAtHomeSlice';
import TryBuySelectSheet, { trySizesOf } from '../../components/TryBuySelectSheet';
import { resolveImage } from '../../imageUrl';
import { activeBookings } from '../../contestBookings';
import { showToast } from '../../toast';
import { PurpleHeader, PURPLE, PURPLE_SOFT } from './fashionContestUserUi';

// Participate: pick HOW (Virtual Try-On / Shop Visit / Try & Buy), pick the contest product, then
// continue into that method's flow. The products are the store's own products inside the contest's
// scope (GET /my/fashion-contests/:id/products), so an entry always belongs to this store.
const METHODS = [
  { key: 'virtual_tryon', icon: 'sparkles-outline', title: 'Virtual Try-On', text: 'See yourself in the outfit with AI and enter that look.' },
  { key: 'shop_visit', icon: 'storefront-outline', title: 'Shop Visit', text: 'Visit the shop, try the outfit on and enter a photo of your look.' },
  { key: 'try_and_buy', icon: 'bag-handle-outline', title: 'Try & Buy', text: 'Book Try & Buy at home, then enter a photo of your look.' },
];

export default function ContestParticipateScreen() {
  const navigation = useNavigation();
  const { orgId, id, title } = useRoute().params || {};
  const insets = useSafeAreaInsets();
  const [method, setMethod] = useState(null);
  const dispatch = useDispatch();
  const tryItems = useSelector((s) => s.tryAtHome?.items || []);
  const [product, setProduct] = useState(null);
  // Try & Buy: several contest products can be picked; each opens the Try & Buy size/colour sheet
  // in turn and goes into the existing Try & Buy cart tagged with this contest.
  const [picked, setPicked] = useState([]);
  const [sheetQueue, setSheetQueue] = useState([]); // product details still to choose size/colour for
  const [preparing, setPreparing] = useState(false);
  const isTry = method === 'try_and_buy';
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    setError(null);
    setData(null);
    contestApi
      .listProducts(id, orgId)
      .then((r) => setData(r.data))
      .catch((e) => setError(e.message || 'Could not load the contest products'));
  }, [id, orgId]);
  useEffect(load, [load]);

  const pickMethod = (key) => {
    setMethod(key);
    setProduct(null);
    setPicked([]);
  };

  const toggleTry = (p) => {
    setPicked((cur) => {
      if (cur.some((x) => x.id === p.id)) return cur.filter((x) => x.id !== p.id);
      // Try & Buy takes one seller per booking.
      if (cur.length && cur[0].vendor_id !== p.vendor_id) {
        showToast('Choose products from one seller for a Try & Buy booking');
        return cur;
      }
      return [...cur, p];
    });
  };

  const loadAndQueue = async (list = picked) => {
    setPreparing(true);
    try {
      const details = await Promise.all(list.map((p) => ecommerceApi.getProduct(p.id).then((r) => r.data.product)));
      const ok = details.filter((d) => d?.try_buy?.available && trySizesOf(d).length);
      if (ok.length < details.length) showToast('Some products are not available for Try & Buy and were skipped');
      if (!ok.length) { setPreparing(false); return; }
      setSheetQueue(ok);
    } catch (e) {
      showToast(e.message || 'Could not load the products');
    }
    setPreparing(false);
  };

  const startTry = async () => {
    if (!picked.length) return showToast('Choose at least one product');
    // A product already booked for this contest is not booked again: its progress (and the photo
    // upload, once it is delivered) is on the contest page.
    setPreparing(true);
    let fresh = picked;
    try {
      const { bookings } = await activeBookings(id);
      fresh = picked.filter((p) => !bookings.some((b) => Number(b.productId) === Number(p.id)));
    } catch (e) {
      fresh = picked;
    }
    setPreparing(false);
    if (!fresh.length) {
      showToast('You have already booked Try & Buy for this. Upload your photo after delivery.');
      navigation.navigate('UserFashionContestDetail', { orgId, id });
      return;
    }
    if (fresh.length < picked.length) showToast('Some products are already booked and were left out');
    // A contest only allows its own scoped product(s) in this booking -- any other Try & Buy
    // cart (the customer's own unrelated shopping, or a different contest's picks) can't share
    // it, so it's cleared first. Confirmed rather than silent, since those items may have been
    // picked deliberately and the customer should know why they're gone.
    const foreign = tryItems.some((it) => !(it.contest && it.contest.id === id));
    if (tryItems.length && foreign) {
      Alert.alert(
        'Clear your Try & Buy cart?',
        "This contest only allows its own product(s) in a Try & Buy booking. Your current Try & Buy cart will be cleared to add them.",
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Clear & continue', onPress: () => { dispatch(clearTryAtHome()); loadAndQueue(fresh); } },
        ],
      );
      return;
    }
    loadAndQueue(fresh);
  };

  const onTrySelected = (selections) => {
    selections.forEach(({ product: p, size, colour, qty }) => {
      dispatch(
        addTryAtHomeItem({
          qty,
          productId: p.id,
          variantId: size.id,
          variantName: size.name || null,
          color: colour,
          vendorId: p.vendor_id,
          vendorName: p.vendor_name,
          orgId: p.org_id,
          name: p.name,
          brand: p.brand,
          image: p.images?.[0]?.image_url || p.image_url || null,
          price: size.price,
          mrp: size.mrp,
          sizeOptions: trySizesOf(p).map((s) => ({ id: s.id, name: s.name || p.name })),
          colors: p.try_buy?.colors || [],
          contest: { id, orgId, title },
        }),
      );
    });
    if (sheetQueue.length > 1) {
      setSheetQueue((q) => q.slice(1));
    } else {
      setSheetQueue([]);
      setPreparing(false);
      navigation.navigate('EcommerceTryAtHomeCart');
    }
  };

  const next = () => {
    if (!method) return showToast('Choose how you want to participate');
    if (isTry) return startTry();
    if (!product) return showToast('Choose a product');
    const base = { orgId, id, title, productId: product.id, productName: product.name, vendorId: product.vendor_id };
    if (method === 'virtual_tryon') {
      navigation.navigate('VirtualTryOnPreview', {
        productId: product.id,
        productName: product.name,
        price: product.price,
        images: [resolveImage(product.image_url)],
        contest: { orgId, id, title },
      });
    } else {
      navigation.navigate('UserContestSubmit', { ...base, method });
    }
  };

  return (
    <View style={styles.container}>
      <PurpleHeader title="Participate" subtitle={title || 'Fashion Contest'} />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 100 }]}>
        <Text style={styles.section}>1. How do you want to participate?</Text>
        {METHODS.map((m) => (
          <TouchableOpacity key={m.key} style={[styles.method, method === m.key && styles.methodOn]} activeOpacity={0.85} onPress={() => pickMethod(m.key)}>
            <View style={styles.methodIcon}><Icon name={m.icon} size={22} color={PURPLE} /></View>
            <View style={styles.flex}>
              <Text style={styles.methodTitle}>{m.title}</Text>
              <Text style={styles.methodText}>{m.text}</Text>
            </View>
            <Icon name={method === m.key ? 'radio-button-on' : 'radio-button-off'} size={22} color={PURPLE} />
          </TouchableOpacity>
        ))}

        <Text style={styles.section}>{isTry ? '2. Choose your products' : '2. Choose a product'}</Text>
        {error ? (
          <View style={styles.centerBox}>
            <Text style={styles.muted}>{error}</Text>
            <TouchableOpacity onPress={load}><Text style={styles.link}>Try again</Text></TouchableOpacity>
          </View>
        ) : !data ? (
          <View style={styles.centerBox}><ActivityIndicator color={PURPLE} /></View>
        ) : data.products.length === 0 ? (
          <View style={styles.centerBox}><Text style={styles.muted}>No products are open for this contest yet.</Text></View>
        ) : (
          <View style={styles.grid}>
            {data.products.map((p) => (
              <TouchableOpacity key={p.id} style={[styles.product, (isTry ? picked.some((x) => x.id === p.id) : product?.id === p.id) && styles.productOn]} activeOpacity={0.85} onPress={() => (isTry ? toggleTry(p) : setProduct(p))}>
                <Image source={{ uri: resolveImage(p.image_url) }} style={styles.productImg} />
                <Text style={styles.productName} numberOfLines={2}>{p.name}</Text>
                {p.price != null ? <Text style={styles.productPrice}>₹{Number(p.price).toLocaleString('en-IN')}</Text> : null}
                {(isTry ? picked.some((x) => x.id === p.id) : product?.id === p.id) ? <View style={styles.tick}><Icon name="checkmark" size={12} color="#FFFFFF" /></View> : null}
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity style={[styles.cta, (!method || (isTry ? !picked.length : !product) || preparing) && styles.ctaOff]} activeOpacity={0.9} onPress={next} disabled={preparing}>
          {preparing ? <ActivityIndicator color="#FFFFFF" /> : (
            <>
              <Text style={styles.ctaText}>{isTry ? `Add to Try & Buy cart${picked.length ? ` (${picked.length})` : ''}` : 'Continue'}</Text>
              <Icon name="arrow-forward" size={18} color="#FFFFFF" />
            </>
          )}
        </TouchableOpacity>
      </View>
      {sheetQueue.length ? (
        <TryBuySelectSheet
          key={sheetQueue[0].id}
          product={sheetQueue[0]}
          destination={{ shared: false, text: `Adding to My Try & Buy · ${title || 'Fashion Contest'}`, cta: 'My Try & Buy' }}
          onClose={() => { setSheetQueue([]); setPreparing(false); }}
          onConfirm={onTrySelected}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F5FC' },
  flex: { flex: 1 },
  body: { padding: 16 },
  section: { fontSize: 14, fontWeight: '800', color: '#1F2937', marginTop: 8, marginBottom: 10 },
  method: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1.5, borderColor: '#ECE6FA' },
  methodOn: { borderColor: PURPLE, backgroundColor: PURPLE_SOFT },
  methodIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  methodTitle: { fontSize: 15, fontWeight: '800', color: '#1F2937' },
  methodText: { fontSize: 12.5, color: '#6B7280', marginTop: 2, lineHeight: 17 },
  centerBox: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  muted: { fontSize: 13, color: '#6B7280', textAlign: 'center' },
  link: { color: PURPLE, fontWeight: '800', fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  product: { width: '31.5%', backgroundColor: '#FFFFFF', borderRadius: 12, padding: 6, borderWidth: 1.5, borderColor: '#ECE6FA' },
  productOn: { borderColor: PURPLE },
  productImg: { width: '100%', aspectRatio: 3 / 4, borderRadius: 8, backgroundColor: PURPLE_SOFT },
  productName: { fontSize: 11.5, fontWeight: '700', color: '#1F2937', marginTop: 6 },
  productPrice: { fontSize: 11.5, fontWeight: '800', color: PURPLE, marginTop: 2 },
  tick: { position: 'absolute', top: 8, right: 8, width: 20, height: 20, borderRadius: 10, backgroundColor: PURPLE, alignItems: 'center', justifyContent: 'center' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#ECE6FA' },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: PURPLE, borderRadius: 14, paddingVertical: 15 },
  ctaOff: { opacity: 0.5 },
  ctaText: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '800' },
});
