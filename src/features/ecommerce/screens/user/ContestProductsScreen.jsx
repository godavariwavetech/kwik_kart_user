import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Image, ActivityIndicator, Alert, StatusBar, Modal } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import PremiumEmpty from '../../../../components/ui/PremiumEmpty';
import { useDispatch, useSelector, shallowEqual } from 'react-redux';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import * as aiApi from '../../../../api/endpoints/aiCustomer';
import { addTryAtHomeItem, removeTryAtHomeLines, tryLinesOf } from '../../../../store/slices/tryAtHomeSlice';
import TryBuySelectSheet, { trySizesOf } from '../../components/TryBuySelectSheet';
import ContestTryOnGallerySheet, { useContestTryOns } from '../../components/ContestTryOnGallerySheet';
import { resolveImage } from '../../imageUrl';
import { activeBookings } from '../../contestBookings';
import { showToast } from '../../toast';
import { ContestPageSkeleton } from '../../components/ContestSkeletons';
import { PURPLE, PURPLE_SOFT } from './fashionContestUserUi';

// Participate, step 2: the products open for the contest, for the method chosen on the previous
// page. Virtual Try-On: pick one outfit, see the AI credits it costs, continue to the try-on.
// Shop Visit: pick one, continue to the photo page. Try & Buy: pick one or more (one seller), add
// them to the Try & Buy cart tagged with this contest. Products are the store's own products inside
// the contest's scope (GET /my/fashion-contests/:id/products).
const TITLES = { virtual_tryon: 'Choose Outfit', shop_visit: 'Choose Outfit', try_and_buy: 'Choose Products' };

export default function ContestProductsScreen() {
  const navigation = useNavigation();
  const { orgId, id, title, method } = useRoute().params || {};
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const tryItems = useSelector(tryLinesOf, shallowEqual);
  const isTry = method === 'try_and_buy';
  const isAi = method === 'virtual_tryon';

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [product, setProduct] = useState(null); // single pick (Virtual Try-On / Shop Visit)
  const [picked, setPicked] = useState([]); // Try & Buy picks
  const [sheetQueue, setSheetQueue] = useState([]); // Try & Buy products still to choose size/colour for
  const [preparing, setPreparing] = useState(false);
  const [credits, setCredits] = useState(null); // { balance, perTry } for Virtual Try-On
  // Virtual Try-On: the customer's earlier try-ons (from this contest or a product page) can be entered as they are.
  const earlier = useContestTryOns(id, orgId);
  const [earlierOpen, setEarlierOpen] = useState(false);
  const onPickEarlier = (g) => {
    setEarlierOpen(false);
    navigation.navigate('UserContestSubmit', {
      orgId, id, title, method: 'virtual_tryon', productName: 'Store outfit', outfitFlow: true,
      tryonResultId: g.id, photoUri: g.result_image_url,
    });
  };

  const load = useCallback(() => {
    setError(null);
    setData(null);
    contestApi
      .listProducts(id, orgId)
      .then((r) => setData(r.data))
      .catch((e) => setError(e.message || 'Could not load the contest products'));
  }, [id, orgId]);
  useEffect(load, [load]);

  useEffect(() => {
    if (!isAi) return;
    aiApi
      .getPlans()
      .then((r) => setCredits({ balance: r.data?.balance?.total ?? 0, perTry: r.data?.credits_per_try || 1 }))
      .catch(() => setCredits(null));
  }, [isAi]);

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
    // it, so it's cleared first, after confirming.
    const foreign = tryItems.some((it) => !(it.contest && it.contest.id === id));
    if (tryItems.length && foreign) {
      Alert.alert(
        'Clear your Try & Buy cart?',
        "This contest only allows its own product(s) in a Try & Buy booking. Your current Try & Buy cart will be cleared to add them.",
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Clear & continue', onPress: () => { dispatch(removeTryAtHomeLines(tryItems.map((it) => it.lineId))); loadAndQueue(fresh); } },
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
    if (isTry) return startTry();
    if (!product) return showToast('Choose an outfit');
    const base = { orgId, id, title, productId: product.id, productName: product.name, vendorId: product.vendor_id };
    if (isAi) {
      navigation.navigate('UserContestTryOn', {
        orgId, id, title,
        productId: product.id,
        productName: product.name,
        price: product.price,
        productImage: product.image_url,
      });
      setProduct(null); // closes the sheet so it does not stay open over the next screen
    } else {
      navigation.navigate('UserContestSubmit', { ...base, method });
    }
  };

  const isOn = (p) => (isTry ? picked.some((x) => x.id === p.id) : product?.id === p.id);
  const onPress = (p) => (isTry ? toggleTry(p) : setProduct(p));
  const ready = isTry ? picked.length > 0 : !!product;
  const showSheet = isAi && !!product;
  const cost = credits?.perTry || 1;
  const after = credits ? credits.balance - cost : null;
  const footerH = 90;

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <TouchableOpacity style={styles.back} activeOpacity={0.8} onPress={() => navigation.goBack()}>
          <Icon name="chevron-back" size={22} color="#2B1A1F" />
        </TouchableOpacity>
        <View style={styles.flex}>
          <Text style={styles.headerTitle}>{TITLES[method] || 'Choose Outfit'}</Text>
          <Text style={styles.headerSub} numberOfLines={1}>{title || 'Fashion Contest'}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + footerH + 16 }]}>
        {isAi && earlier.length ? (
          <TouchableOpacity style={styles.uploadCard} activeOpacity={0.85} onPress={() => setEarlierOpen(true)}>
            <View style={styles.uploadIcon}><Icon name="images-outline" size={16} color={PURPLE} /></View>
            <Text style={styles.uploadTitle} numberOfLines={1}>Choose from your earlier Try-Ons ({earlier.length})</Text>
            <Icon name="chevron-forward" size={16} color="#B3A6A1" />
          </TouchableOpacity>
        ) : null}
        {isAi ? (
          <TouchableOpacity style={styles.uploadCard} activeOpacity={0.85} onPress={() => navigation.navigate('UserContestOutfitPhotos', { orgId, id, title })}>
            <View style={styles.uploadIcon}><Icon name="cloud-upload-outline" size={16} color={PURPLE} /></View>
            <Text style={styles.uploadTitle} numberOfLines={1}>Upload your own outfit photo</Text>
            <Icon name="chevron-forward" size={16} color="#B3A6A1" />
          </TouchableOpacity>
        ) : null}
        {isTry ? <Text style={styles.hint}>Choose one or more products from one seller to book Try & Buy.</Text> : null}

        {error ? (
          <View style={styles.centerBox}>
            <Text style={styles.muted}>{error}</Text>
            <TouchableOpacity onPress={load}><Text style={styles.link}>Try again</Text></TouchableOpacity>
          </View>
        ) : !data ? (
          <ContestPageSkeleton />
        ) : data.products.length === 0 ? (
          <PremiumEmpty icon="shirt-outline" title="No products yet" text="No products are open for this contest yet. Check back soon." />
        ) : (
          <View style={styles.grid}>
            {data.products.map((p) => (
              <TouchableOpacity key={p.id} style={[styles.product, isOn(p) && styles.productOn]} activeOpacity={0.85} onPress={() => onPress(p)}>
                <Image source={{ uri: resolveImage(p.image_url) }} style={styles.productImg} />
                {isOn(p) ? <View style={styles.tick}><Icon name="checkmark" size={14} color="#FFFFFF" /></View> : null}
                <Text style={styles.productName} numberOfLines={2}>{p.name}</Text>
                {p.price != null ? <Text style={styles.productPrice}>₹{Number(p.price).toLocaleString('en-IN')}</Text> : null}
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      {/* The selected outfit: a bottom sheet over the page; tapping outside it closes it (clears the pick). */}
      <Modal visible={showSheet} transparent animationType="slide" onRequestClose={() => setProduct(null)}>
        <View style={styles.backdrop}>
          <TouchableOpacity style={styles.backdropTap} activeOpacity={1} onPress={() => setProduct(null)} />
          {showSheet ? (
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}>
          <View style={styles.grab} />
          <View style={styles.selRow}>
            <Image source={{ uri: resolveImage(product.image_url) }} style={styles.selImg} />
            <View style={styles.flex}>
              <Text style={styles.selLabel}>Selected Outfit</Text>
              <Text style={styles.selName} numberOfLines={2}>{product.name}</Text>
            </View>
          </View>
          {credits ? (
            <View style={styles.costBox}>
              <View style={styles.costRow}><Text style={styles.costLabel}>AI Try-On Cost</Text><Text style={styles.costVal}>{cost} Credit{cost === 1 ? '' : 's'}</Text></View>
              <View style={styles.costRow}><Text style={styles.costLabel}>Available Credits</Text><Text style={styles.costVal}>{credits.balance}</Text></View>
              <View style={[styles.costRow, styles.costLast]}>
                <Text style={styles.costLabel}>Credits After Try-On</Text>
                <Text style={[styles.costVal, { color: PURPLE }]}>{Math.max(after, 0)}</Text>
              </View>
            </View>
          ) : null}
          <View style={styles.note}>
            <Icon name="information-circle-outline" size={16} color="#7D6F70" />
            <Text style={styles.noteText}>Credits are deducted only after your try-on is generated successfully.</Text>
          </View>
          <TouchableOpacity style={styles.cta} activeOpacity={0.9} onPress={next}>
            <Text style={styles.ctaText}>Continue</Text>
          </TouchableOpacity>
        </View>
          ) : null}
        </View>
      </Modal>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity style={[styles.cta, (!ready || preparing) && styles.ctaOff]} activeOpacity={0.9} onPress={next} disabled={preparing}>
          {preparing ? <ActivityIndicator color="#FFFFFF" /> : (
            <Text style={styles.ctaText}>{isTry ? `Add to Try & Buy cart${picked.length ? ` (${picked.length})` : ''}` : 'Continue'}</Text>
          )}
        </TouchableOpacity>
      </View>

      <ContestTryOnGallerySheet visible={earlierOpen} images={earlier} onClose={() => setEarlierOpen(false)} onPick={onPickEarlier} />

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
  container: { flex: 1, backgroundColor: '#F3E6EA' },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12, backgroundColor: '#FFFFFF' },
  back: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: '#EADFD0', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#2B1A1F' },
  headerSub: { fontSize: 12, color: '#7D6F70', marginTop: 1 },
  body: { padding: 16 },
  credits: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#641E32', borderRadius: 18, padding: 16, marginBottom: 14 },
  coin: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#BD96A1', alignItems: 'center', justifyContent: 'center' },
  creditsLabel: { fontSize: 12.5, color: '#F3E6EA' },
  creditsNum: { fontSize: 28, fontWeight: '700', color: '#FFFFFF' },
  perTry: { backgroundColor: '#BD96A1', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  perTryText: { fontSize: 11.5, fontWeight: '700', color: '#2B1A1F' },
  hint: { fontSize: 13, color: '#7D6F70', marginBottom: 12 },
  uploadCard: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFFFF', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10, marginBottom: 8, borderWidth: 1, borderColor: PURPLE, borderStyle: 'dashed' },
  uploadIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  uploadTitle: { flex: 1, fontSize: 13, fontWeight: '700', color: '#2B1A1F' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  backdropTap: { flex: 1 },
  centerBox: { alignItems: 'center', paddingVertical: 40, gap: 8 },
  muted: { fontSize: 13, color: '#7D6F70', textAlign: 'center' },
  link: { color: PURPLE, fontWeight: '700', fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  product: { width: '48%', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 6, borderWidth: 2, borderColor: '#F3E6EA' },
  productOn: { borderColor: PURPLE },
  productImg: { width: '100%', aspectRatio: 3 / 4, borderRadius: 12, backgroundColor: PURPLE_SOFT },
  productName: { fontSize: 13, fontWeight: '700', color: '#2B1A1F', marginTop: 8, marginHorizontal: 4 },
  productPrice: { fontSize: 13, fontWeight: '700', color: PURPLE, marginTop: 2, marginHorizontal: 4, marginBottom: 4 },
  tick: { position: 'absolute', top: 12, right: 12, width: 24, height: 24, borderRadius: 14, backgroundColor: PURPLE, alignItems: 'center', justifyContent: 'center' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#F3E6EA' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 10, elevation: 18, shadowColor: '#2B1A1F', shadowOpacity: 0.15, shadowRadius: 12 },
  grab: { alignSelf: 'flex-start', width: 36, height: 4, borderRadius: 2, backgroundColor: '#F3E6EA', marginBottom: 12 },
  selRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  selImg: { width: 48, height: 60, borderRadius: 8, backgroundColor: PURPLE_SOFT },
  selLabel: { fontSize: 12, color: '#7D6F70' },
  selName: { fontSize: 18, fontWeight: '700', color: '#2B1A1F', marginTop: 2 },
  costBox: { backgroundColor: '#F3E6EA', borderRadius: 16, borderWidth: 1, borderColor: '#F3E6EA', marginTop: 14, paddingHorizontal: 14 },
  costRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3E6EA' },
  costLast: { borderBottomWidth: 0 },
  costLabel: { fontSize: 14, color: '#7D6F70' },
  costVal: { fontSize: 14.5, fontWeight: '700', color: '#2B1A1F' },
  note: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  noteText: { flex: 1, fontSize: 12, color: '#7D6F70' },
  cta: { alignItems: 'center', justifyContent: 'center', backgroundColor: PURPLE, borderRadius: 16, paddingVertical: 16, marginTop: 14 },
  ctaOff: { opacity: 0.5 },
  ctaText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
