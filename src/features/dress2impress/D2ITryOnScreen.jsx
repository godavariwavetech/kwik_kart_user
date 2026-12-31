import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Image, Modal, ActivityIndicator, Alert, Platform, PermissionsAndroid, Dimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useSelector, useDispatch } from 'react-redux';
import { addToCartWithStoreCheck } from '../ecommerce/addToCart';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import * as aiApi from '../../api/endpoints/aiCustomer';
import * as ecommerceApi from '../../api/endpoints/ecommerce';
import { resolveImage } from '../ecommerce/imageUrl';
import { showToast } from '../ecommerce/toast';
import { downloadImage } from '../ecommerce/components/AiImageActions';
import Skeleton from '../../components/ui/Skeleton';
import PremiumEmpty from '../../components/ui/PremiumEmpty';
import * as contestApi from '../../api/endpoints/fashionContestCustomer';
import { D, ctxOf, addSaved, loadPhoto, savePhoto, adoptRemotePhoto } from './d2i';
import LinearGradient from 'react-native-linear-gradient';
import { PrimaryButton, Chip } from './D2IUi';
import { ContestStrip, CreditPill, goPlans } from './D2IInfo';
import useEntered, { showAlreadyIn } from './useEntered';
import useCatalog, { money, sortProducts } from './useCatalog';

const W = Dimensions.get('window').width;
const PICK = { mediaType: 'photo', includeBase64: false, maxWidth: 1600, maxHeight: 1600, quality: 0.85 };
const GAP = 8;
const COLS = 4;
const TILE = Math.floor((W - 32 - GAP * (COLS - 1)) / COLS);
const SORTS = [['new', 'Newest'], ['low', 'Price ↑'], ['high', 'Price ↓']];
// New user action -> new key; reused on retries so the server never charges twice (same as ContestTryOnScreen).
// The few facts worth showing in the card: fabric / material / category / colour first, else the first two.
const pickAttrs = (list) => {
  const rows = (list || []).filter((r) => r && r.value && String(r.value).length <= 40);
  const key = rows.filter((r) => /fabric|material|categor|colou?r|fit|pattern|occasion/i.test(r.label || ''));
  return (key.length ? key : rows).slice(0, 3);
};
const newKey = () => `d2i-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

// Virtual Try-On for a contest: your photo, the stalls' outfits, and one tap on an outfit opens its details with
// "Try It On". Generation, credits (organisation / exhibition / stall grants, then platform credits) and the
// result gallery are the app's existing Virtual Try-On -- nothing is re-implemented here.
export default function D2ITryOnScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { contest, vendorId: startVendor } = route.params || {};
  const userId = useSelector((s) => s.auth.user?.id);
  const dispatch = useDispatch();
  const [adding, setAdding] = useState(false);
  const { id: contestId, orgId, exhibitionId } = useMemo(() => ctxOf(contest || {}), [contest]);
  const cat = useCatalog(contest);

  const [picked, setPicked] = useState(startVendor ? [startVendor] : []); // selected stall ids; [] = All
  const [sort, setSort] = useState('new');
  const [person, setPerson] = useState(null); // { uri, name, type }
  const [product, setProduct] = useState(null); // outfit whose modal is open
  const [detail, setDetail] = useState(null); // its full record (description, attributes)
  const [selected, setSelected] = useState(null); // outfit marked in the grid
  const [current, setCurrent] = useState(null); // { id, url, product } -- the latest generated look
  const [info, setInfo] = useState(null); // credits from GET /my/ai/plans
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false); // current look already downloaded to the phone
  const key = useRef(null);
  const afterPhoto = useRef(false); // Try It On was tapped without a photo: carry on once one is added
  // Come back to where you left off: your saved photo, and the last look made for this contest (both kept on the server).
  useEffect(() => {
    let live = true;
    (async () => {
      const local = await loadPhoto(userId);
      if (live && local) setPerson((cur) => cur || local);
      try {
        const g = (await contestApi.tryOnGallery(contestId, orgId)).data?.images || [];
        const last = g[0];
        if (!live || !last) return;
        setCurrent((cur) => cur || { id: last.id, url: last.result_image_url, product: { id: last.product_id, name: last.product_name, price: last.product_price, image_url: last.outfit_image_url } });
        setSaved(false);
        if (!local && last.input_image_url) {
          const p = await adoptRemotePhoto(userId, resolveImage(last.input_image_url));
          if (live && p) setPerson((cur) => cur || p);
        }
      } catch { /* offline: just the photo kept on this phone */ } finally { if (live) setRestoring(false); }
    })();
    return () => { live = false; };
  }, [userId, contestId, orgId]);
  // True until the saved look / photo are read, so the original photo never flashes before the AI look.
  const [restoring, setRestoring] = useState(true);
  const [liked, setLiked] = useState({});
  useFocusEffect(useCallback(() => {
    if (!exhibitionId && !orgId) return;
    ecommerceApi.listWishlist(orgId, null, exhibitionId || undefined)
      .then((res) => { const m = {}; (res.data?.products || []).forEach((p) => { m[p.id] = true; }); setLiked(m); }).catch(() => {});
  }, [exhibitionId, orgId]));

  const refreshCredits = useCallback((productId) =>
    aiApi.getPlans(productId || null, exhibitionId || undefined, { contestId, orgId })
      .then((r) => { setInfo(r.data); return r.data; }).catch(() => null), [exhibitionId, contestId, orgId]);
  useFocusEffect(useCallback(() => { refreshCredits(product?.id); }, [refreshCredits, product?.id]));

  const credits = info?.usable_total ?? info?.balance?.total ?? null;
  const perTry = info?.credits_per_try || 1;

  const shown = useMemo(() => {
    const rows = picked.length ? cat.products.filter((p) => picked.includes(p.vendor_id)) : cat.products;
    return sortProducts(rows, sort);
  }, [cat.products, picked, sort]);

  const toggleVendor = (id) => setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  // ---- the customer's own photo ----
  const onAsset = (r) => {
    if (r?.didCancel) return;
    if (r?.errorCode) return showToast(r.errorMessage || 'Could not open the camera or gallery');
    const a = r?.assets?.[0];
    if (!a?.uri) return;
    const picked = { uri: a.uri, name: a.fileName || 'photo.jpg', type: a.type || 'image/jpeg' };
    setPerson(picked);
    savePhoto(userId, picked).then((p) => { if (p?.uri !== picked.uri) setPerson(p); });
    key.current = null;
    if (afterPhoto.current) { afterPhoto.current = false; setTimeout(() => proceedRef.current?.(), 150); }
  };
  const proceedRef = useRef(null);
  const takePhoto = async () => {
    if (Platform.OS === 'android') {
      const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (ok !== PermissionsAndroid.RESULTS.GRANTED) return showToast('Camera permission is needed');
    }
    onAsset(await launchCamera({ ...PICK, saveToPhotos: false, cameraType: 'front' }));
  };
  const choosePhoto = async () => onAsset(await launchImageLibrary(PICK));
  const [photoSheet, setPhotoSheet] = useState(false);
  const photoMenu = () => setPhotoSheet(true);
  const closePhotoSheet = () => { setPhotoSheet(false); afterPhoto.current = false; };
  // Close the sheet first, then open the camera / gallery (two modals at once misbehave on Android).
  const pickFrom = (fn) => { setPhotoSheet(false); setTimeout(fn, 250); };

  // ---- outfit modal ----
  const openProduct = (p) => {
    setSelected(p);
    setProduct(p);
    setDetail(null);
    setConfirm(false);
    refreshCredits(p.id);
    ecommerceApi.getProduct(p.id).then((r) => setDetail(r.data?.product || {})).catch(() => setDetail({}));
  };
  const closeProduct = () => { if (!busy) { setProduct(null); setConfirm(false); } };

  // Credits check, then the confirm step.
  const proceed = () => {
    if (!product) return;
    if (info && !(credits > 0)) {
      setProduct(null);
      showToast('You are out of credits. Pick a plan to continue.');
      return navigation.navigate('VirtualTryOnPlans', { productId: product.id, productName: product.name, exhibitionId, contestId, orgId });
    }
    setConfirm(true);
  };
  proceedRef.current = proceed;
  // No photo yet: ask for one (camera / gallery), then carry on straight to the confirm step for this outfit.
  // Try & Buy lives on the product page (sizes sheet opens there); the cart adds a plain item or sends you there to pick a size.
  // In an exhibition contest a product is bought as that exhibition's (its stall's), so the order shows in the contest's Orders.
  const stallOf = (p) => (exhibitionId ? p.exhibition_stall_id || cat.products.find((x) => x.id === p.id)?.exhibition_stall_id || null : null);
  const openPage = (p, extra) => {
    const stallId = stallOf(p);
    setProduct(null);
    if (exhibitionId) navigation.navigate('ExhibitionProduct', { id: p.id, exhibitionId, stallId: stallId || undefined, ...extra });
    else navigation.navigate('EcommerceProductDetail', { id: p.id, ...extra });
  };
  const openTryBuy = () => openPage(product, { openTry: true });
  const addCart = async () => {
    const p = product;
    if (!p || adding) return;
    if (detail?.variants?.length) { showToast('Pick an option first'); return openPage(p); }
    setAdding(true);
    try {
      const ok = await addToCartWithStoreCheck(dispatch, {
        product_id: p.id, qty: 1, cart_org_id: detail?.org_id || p.org_id,
        // Always say which exhibition; without a known stall the server finds it, so the order never loses its place here.
        ...(exhibitionId ? { exhibition_id: exhibitionId, exhibition_stall_id: stallOf(p) || undefined } : {}),
      }, p.vendor_name);
      if (ok) showToast('Added to cart');
    } catch (e) { showToast(e.message || 'Could not add to cart'); }
    setAdding(false);
  };
  const askTryOn = () => {
    if (busy || !product) return;
    if (!person) { afterPhoto.current = true; photoMenu(); return; }
    proceed();
  };

  const generate = async () => {
    const p = product;
    setConfirm(false);
    if (busy || !p || !person) return;
    setProduct(null); // the loader shows on the photo behind the sheet
    setBusy(true);
    if (!key.current) key.current = newKey();
    try {
      // contestId: this look belongs to this contest only (the gallery lists by it).
      const out = await aiApi.tryOn({ photo: person, productId: p.id, requestKey: key.current, exhibitionId: exhibitionId || undefined, contestId: contestId || undefined });
      if (!out?.result_image_url) throw new Error('The server replied without an image.');
      key.current = null;
      const look = { id: out.id, url: out.result_image_url, product: p };
      setCurrent(look);
      setSaved(false);
      setProduct(null);
      // Keep every look: it is in the Saved List the moment it exists, so nothing is lost by moving on.
      await addSaved(userId, contestId, { resultId: out.id, url: out.result_image_url, productId: p.id, productName: p.name, productImage: p.image_url, vendorName: p.vendor_name, price: p.price });
      refreshCredits();
    } catch (e) {
      // The same key is kept: tapping Try It On again returns the picture the server already made (no second charge).
      if (e.status === 402) {
        setProduct(null);
        showToast('You are out of credits. Pick a plan to continue.');
        navigation.navigate('VirtualTryOnPlans', { productId: p.id, productName: p.name, exhibitionId, contestId, orgId });
      } else {
        Alert.alert('Try-on failed', e.message || 'Please try again.');
      }
    }
    setBusy(false);
  };

  // ---- bottom bar ----
  const save = async () => {
    if (!current) return showToast('Generate a try-on first');
    const ok = await downloadImage(current.url, 'dress2impress');
    if (ok) setSaved(true);
  };
  const tryAnother = () => {
    if (!current) return showToast('Pick an outfit and tap Try It On first');
    // The look is already in the Saved List (added when it was made); clear the pick so the next one starts fresh.
    setSelected(null);
    showToast('Saved to your list. Pick another outfit.');
  };
  const toggleLike = async (pid) => {
    if (!pid) return;
    const on = !liked[pid];
    setLiked((m) => ({ ...m, [pid]: on }));
    try { await (on ? ecommerceApi.addWishlist(pid) : ecommerceApi.removeWishlist(pid)); showToast(on ? 'Added to wishlist' : 'Removed from wishlist'); } catch (e) { setLiked((m) => ({ ...m, [pid]: !on })); showToast(e.message || 'Could not update your wishlist'); }
  };
  // One entry per person: someone who already entered is pointed to the scoreboard instead.
  const { check } = useEntered(contest);
  const [checking, setChecking] = useState(false);
  const participate = async () => {
    if (checking) return;
    setChecking(true);
    const already = await check();
    setChecking(false);
    if (already) return showAlreadyIn(navigation, contest);
    navigation.navigate('D2ISaved', { contest, justMadeId: current?.id || null });
  };

  const heroImg = current ? current.url : person?.uri;
  const rows = [];
  for (let i = 0; i < shown.length; i += COLS) rows.push(shown.slice(i, i + COLS));


  return (
    <LinearGradient colors={['#FFFFFF', '#FBF1F3', '#F7E6EA']} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={styles.page}>
      <View style={[styles.head, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity style={styles.headSide} onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Back">
          <Icon name="chevron-back" size={26} color={D.ink} />
        </TouchableOpacity>
        <Text style={styles.headTitle}>Virtual Try-On</Text>
        <View style={[styles.headSide, { alignItems: 'flex-end' }]}>
          {credits != null ? (
            <CreditPill balance={credits} onPress={() => goPlans(navigation, contest)} />
          ) : null}
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
        <ContestStrip contest={contest} />
        {/* Hero: the generated look, with your original photo inset */}
        <View style={styles.heroWrap}>
          {restoring ? (
            <Skeleton width={Math.round(W - 42)} height={Math.round((W - 42) * 0.98)} radius={24} />
          ) : heroImg ? (
            <View style={styles.hero}>
              <Image source={{ uri: resolveImage(heroImg) }} style={styles.heroImg} resizeMode="contain" />
              {(current || selected) ? (
                <TouchableOpacity style={styles.heart} onPress={() => toggleLike((current || { product: selected }).product.id)} activeOpacity={0.85} accessibilityLabel="Add to wishlist">
                  <Icon name={liked[(current ? current.product : selected).id] ? 'heart' : 'heart-outline'} size={22} color={liked[(current ? current.product : selected).id] ? '#B3402F' : D.burgundy} />
                </TouchableOpacity>
              ) : null}
              {current ? <View style={styles.aiBadge}><Icon name="sparkles" size={12} color="#FFFFFF" /><Text style={styles.aiBadgeText}>AI Generated</Text></View> : null}
              {person ? (
                <TouchableOpacity style={styles.orig} onPress={photoMenu} activeOpacity={0.9} accessibilityLabel="Change photo">
                  <Image source={{ uri: person.uri }} style={styles.origImg} />
                  <View style={styles.editDot}><Icon name="camera" size={11} color="#FFFFFF" /></View>
                  <View style={styles.origLabel}><Text style={styles.origText}>Original Photo</Text></View>
                </TouchableOpacity>
              ) : false ? (
                <TouchableOpacity style={styles.changePhoto} onPress={photoMenu}><Icon name="camera-outline" size={15} color={D.burgundy} /><Text style={styles.changeText}>Change photo</Text></TouchableOpacity>
              ) : null}
              {busy ? (
                <View style={styles.busy}>
                  <ActivityIndicator color="#FFFFFF" size="large" />
                  <Text style={styles.busyText}>Creating your look…</Text>
                </View>
              ) : null}
            </View>
          ) : (
            <TouchableOpacity activeOpacity={0.9} onPress={photoMenu} style={[styles.hero, styles.heroEmpty]}>
              <View style={styles.upIcon}><Icon name="sparkles" size={30} color={D.burgundy} /></View>
              <Text style={styles.emptyTitle}>See it on you</Text>
              <Text style={styles.emptySub}>Tap here to add your photo, then pick an outfit and tap Try It On.</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Stall filters */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          <Chip label="All" on={picked.length === 0} onPress={() => setPicked([])} />
          {cat.vendors.map((v) => <Chip key={v.id} label={v.business_name} on={picked.includes(v.id)} onPress={() => toggleVendor(v.id)} />)}
          <TouchableOpacity style={styles.sortBtn} onPress={() => { const n = SORTS[(SORTS.findIndex((x) => x[0] === sort) + 1) % SORTS.length]; setSort(n[0]); showToast(`Sorted: ${n[1]}`); }} accessibilityLabel="Sort outfits">
            <Icon name="filter-outline" size={24} color={D.burgundy} />
          </TouchableOpacity>
        </ScrollView>

        {/* Outfits */}
        <View style={{ paddingHorizontal: 16, marginTop: 6 }}>
          {cat.loading ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} width={TILE} height={TILE * 1.25} radius={14} />)}</View>
          ) : cat.error ? (
            <PremiumEmpty icon="cloud-offline-outline" title="Couldn't load the outfits" text={cat.error} cta="Try again" onPress={cat.reload} />
          ) : shown.length === 0 ? (
            <PremiumEmpty icon="shirt-outline" title="No outfits here" text="No outfits from the selected stalls yet. Pick another stall." />
          ) : rows.map((r, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: GAP, marginBottom: GAP }}>
              {r.map((p) => {
                const on = selected?.id === p.id;
                return (
                  <TouchableOpacity key={p.id} style={[styles.tile, on && styles.tileOn]} activeOpacity={0.88} onPress={() => openProduct(p)}>
                    <View style={styles.tileBox}>
                      <Image source={{ uri: resolveImage(p.image_url) }} style={styles.tileImg} resizeMode="contain" />
                      <TouchableOpacity style={styles.tileHeart} onPress={() => toggleLike(p.id)} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }} accessibilityLabel="Add to wishlist">
                        <Icon name={liked[p.id] ? 'heart' : 'heart-outline'} size={15} color={liked[p.id] ? '#B3402F' : D.burgundy} />
                      </TouchableOpacity>
                      {on ? <View style={styles.tick}><Icon name="checkmark" size={13} color="#FFFFFF" /></View> : null}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>
      </ScrollView>

      {/* Save / Try Another / Participate */}
      <View style={[styles.bar, { paddingBottom: insets.bottom + 12 }]}>
        {true ? (
          <>
            <TouchableOpacity style={styles.barBtn} onPress={save} activeOpacity={0.85}>
              <Icon name={saved ? 'checkmark-circle' : 'download-outline'} size={19} color={D.burgundy} />
              <Text style={styles.barText} numberOfLines={1}>{saved ? 'Saved' : 'Save'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.barBtn} onPress={tryAnother} activeOpacity={0.85}>
              <Icon name="sync-outline" size={19} color={D.burgundy} />
              <Text style={styles.barText} numberOfLines={1}>Try Another</Text>
            </TouchableOpacity>
          </>
        ) : null}
        <TouchableOpacity style={styles.barMain} onPress={participate} activeOpacity={0.88}>
          <MaterialCommunityIcons name="crown-outline" size={20} color="#FFFFFF" />
          <Text style={styles.barMainText}>Participate</Text>
        </TouchableOpacity>
      </View>

      {/* Your photo: camera or gallery */}
      <Modal visible={photoSheet} transparent animationType="fade" onRequestClose={closePhotoSheet}>
        <View style={styles.backdrop}>
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={closePhotoSheet} />
          <View style={styles.modal}>
            <TouchableOpacity style={styles.close} onPress={closePhotoSheet} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}><Icon name="close" size={22} color={D.ink} /></TouchableOpacity>
            <Text style={styles.photoTitle}>Upload your photo</Text>
            <Text style={styles.photoSub}>Use a clear, front-facing photo with good lighting.</Text>
            <View style={styles.photoRow}>
              <TouchableOpacity style={styles.photoOpt} onPress={() => pickFrom(takePhoto)} activeOpacity={0.85}>
                <View style={styles.photoIcon}><Icon name="camera-outline" size={28} color={D.burgundy} /></View>
                <Text style={styles.photoOptText}>Camera</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.photoOpt} onPress={() => pickFrom(choosePhoto)} activeOpacity={0.85}>
                <View style={styles.photoIcon}><Icon name="images-outline" size={28} color={D.burgundy} /></View>
                <Text style={styles.photoOptText}>Gallery</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Outfit details */}
      <Modal visible={!!product} transparent animationType="fade" onRequestClose={closeProduct}>
        <View style={styles.backdrop}>
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={closeProduct} />
          {product ? (
            <View style={styles.modal}>
              <TouchableOpacity style={styles.close} onPress={closeProduct} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}><Icon name="close" size={22} color={D.ink} /></TouchableOpacity>
              {confirm ? (
                <View style={{ alignItems: 'center', paddingVertical: 8 }}>
                  <View style={styles.confIcon}><Icon name="sparkles" size={24} color={D.burgundy} /></View>
                  <Text style={styles.confTitle}>Use {perTry} credit{perTry === 1 ? '' : 's'} for this try-on?</Text>
                  <Text style={styles.confSub}>Credits are deducted only after your try-on is generated successfully.</Text>
                  <View style={styles.confBox}>
                    <View style={styles.confRow}><Text style={styles.confLabel}>Available credits</Text><Text style={styles.confVal}>{credits ?? '-'}</Text></View>
                    <View style={styles.confRow}><Text style={styles.confLabel}>After this try-on</Text><Text style={styles.confVal}>{credits != null ? Math.max(credits - perTry, 0) : '-'}</Text></View>
                  </View>
                  <PrimaryButton label="Confirm & Generate" onPress={generate} style={{ alignSelf: 'stretch', marginTop: 14 }} />
                  <TouchableOpacity onPress={() => setConfirm(false)} style={{ padding: 12 }}><Text style={styles.cancel}>Cancel</Text></TouchableOpacity>
                </View>
              ) : (
                <>
                  <View style={{ flexDirection: 'row', gap: 14 }}>
                    <View>
                      <Image source={{ uri: resolveImage(product.image_url) }} style={styles.mImg} resizeMode="cover" />
                      <TouchableOpacity style={styles.tileHeart} onPress={() => toggleLike(product.id)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} activeOpacity={0.85} accessibilityLabel="Add to wishlist">
                        <Icon name={liked[product.id] ? 'heart' : 'heart-outline'} size={15} color={liked[product.id] ? '#B3402F' : D.burgundy} />
                      </TouchableOpacity>
                    </View>
                    <View style={{ flex: 1, paddingRight: 18 }}>
                      <Text style={styles.mName} numberOfLines={3}>{product.name}</Text>
                      <Text style={styles.mBy} numberOfLines={1}>by {product.vendor_name}</Text>
                      <Text style={styles.mPrice}>{money(product.price)}</Text>
                      {detail === null ? (
                        <View style={{ gap: 9, marginTop: 4 }}>{[0, 1, 2].map((i) => <Skeleton key={i} width="100%" height={14} radius={7} />)}</View>
                      ) : null}
                      {pickAttrs(detail?.attribute_list).map((r) => (
                        <View key={r.key || r.label} style={styles.attr}>
                          <Text style={styles.attrLabel} numberOfLines={1}>{r.label}</Text>
                          <Text style={styles.attrVal} numberOfLines={1}>{String(r.value)}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                  {detail === null ? (
                    <View style={{ marginTop: 14 }}>
                      <Skeleton width={90} height={14} radius={7} />
                      <Skeleton width="100%" height={12} radius={6} style={{ marginTop: 10 }} />
                      <Skeleton width="92%" height={12} radius={6} style={{ marginTop: 8 }} />
                      <Skeleton width="60%" height={12} radius={6} style={{ marginTop: 8 }} />
                    </View>
                  ) : null}
                  {detail?.description ? (
                    <View style={{ marginTop: 14 }}>
                      <Text style={styles.descTitle}>Description</Text>
                      <Text style={styles.desc} numberOfLines={5}>{detail.description}</Text>
                    </View>
                  ) : null}
                  {/* Virtual Try-On credits row (hidden for now; the count is in the header chip)
                  <View style={styles.creditRow}>
                    <Icon name="sparkles" size={15} color={D.burgundy} />
                    <Text style={[styles.creditRowText, { flex: 1 }]}>Virtual Try-On credits</Text>
                    <View style={styles.creditNum}><Text style={styles.creditNumText}>{credits == null ? '…' : credits}</Text></View>
                  </View>
                  */}
                  <View style={styles.actRow}>
                    <PrimaryButton label="Try It On" icon="camera-outline" onPress={askTryOn} busy={busy} style={{ flex: 1 }} />
                    <TouchableOpacity style={styles.cartBtn} onPress={addCart} activeOpacity={0.85} accessibilityLabel="Add to cart">
                      {adding ? <ActivityIndicator color={D.burgundy} /> : <Icon name="cart-outline" size={24} color={D.burgundy} />}
                    </TouchableOpacity>
                  </View>
                  {detail === null ? <Skeleton width="100%" height={46} radius={23} style={{ marginTop: 10 }} /> : detail?.try_buy?.available ? (
                    <TouchableOpacity style={styles.tryBuyBtn} onPress={openTryBuy} activeOpacity={0.88}>
                      <MaterialCommunityIcons name="truck-delivery-outline" size={20} color={D.burgundy} />
                      <Text style={styles.tryBuyText}>{detail.try_buy.label || 'Try & Buy'}</Text>
                    </TouchableOpacity>
                  ) : null}
                </>
              )}
            </View>
          ) : null}
        </View>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  actRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  cartBtn: { width: 50, height: 50, borderRadius: 25, borderWidth: 1.5, borderColor: D.burgundy, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  tryBuyBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10, borderRadius: 99, borderWidth: 1.5, borderColor: D.burgundy, backgroundColor: D.tint2, paddingVertical: 12 },
  tryBuyText: { color: D.burgundy, fontWeight: '800', fontSize: 15 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  headSide: { minWidth: 74 },
  headTitle: { fontSize: 19, fontWeight: '800', color: D.ink },
  creditNum: { backgroundColor: D.burgundy, borderRadius: 99, minWidth: 22, paddingHorizontal: 7, paddingVertical: 1, alignItems: 'center' },
  creditNumText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  heart: { position: 'absolute', top: 12, right: 12, width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', shadowColor: D.ink, shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
  stallPill: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'flex-start', marginLeft: 16, backgroundColor: D.white, borderRadius: 99, borderWidth: 1.5, borderColor: D.tint, paddingVertical: 11, paddingHorizontal: 22 },
  stallPillText: { fontSize: 18, fontWeight: '800', color: D.burgundy },
  credit: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: D.tint, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 3 },
  creditText: { color: D.burgundy, fontSize: 11.5, fontWeight: '800' },
  heroWrap: { marginHorizontal: 14, marginTop: 10, borderRadius: 30, backgroundColor: '#FFFFFF', padding: 7, shadowColor: D.burgundy, shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 5 },
  hero: { height: Math.round((W - 42) * 0.98), borderRadius: 24, backgroundColor: '#F3E3DA' },
  heroImg: { width: '100%', height: '100%', borderRadius: 24 },
  heroEmpty: { alignItems: 'center', justifyContent: 'center', height: Math.round((W - 42) * 0.5) },
  upIcon: { width: 62, height: 62, borderRadius: 31, backgroundColor: D.white, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: D.burgundy, marginTop: 10 },
  emptySub: { textAlign: 'center', paddingHorizontal: 24, fontSize: 12.5, color: D.muted, marginTop: 3 },
  pickBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: D.white, borderRadius: 99, borderWidth: 1.5, borderColor: D.burgundy, paddingVertical: 10, paddingHorizontal: 18 },
  pickText: { color: D.burgundy, fontWeight: '700', fontSize: 14 },
  aiBadge: { position: 'absolute', left: 10, top: 10, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: D.burgundy, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  aiBadgeText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  orig: { position: 'absolute', right: 12, bottom: 12, width: 96, height: 118, borderRadius: 18, overflow: 'hidden', borderWidth: 3, borderColor: '#FFFFFF', backgroundColor: '#FFFFFF', shadowColor: D.ink, shadowOpacity: 0.22, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  editDot: { position: 'absolute', top: 5, right: 5, width: 20, height: 20, borderRadius: 10, backgroundColor: D.burgundy, alignItems: 'center', justifyContent: 'center' },
  origImg: { width: '100%', height: '100%' },
  origLabel: { position: 'absolute', left: 4, right: 4, bottom: 4, backgroundColor: '#FFFFFF', borderRadius: 99, paddingVertical: 3, alignItems: 'center' },
  origText: { fontSize: 10.5, fontWeight: '800', color: D.ink },
  changePhoto: { position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 99, paddingHorizontal: 12, paddingVertical: 7 },
  changeText: { color: D.burgundy, fontWeight: '700', fontSize: 12.5 },
  busy: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(43,26,31,0.58)', alignItems: 'center', justifyContent: 'center', gap: 10 },
  busyText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  chips: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 14 },
  sortBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6 },
  sortText: { fontSize: 12.5, fontWeight: '700', color: D.burgundy },
  tile: { width: TILE, borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: 'transparent', padding: 3, shadowColor: D.ink, shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  tileOn: { borderColor: D.burgundy },
  tileBox: { height: TILE * 1.2, borderRadius: 12, backgroundColor: '#F3E3DA', overflow: 'hidden' },
  tileName: { fontSize: 12.5, fontWeight: '700', color: D.ink, marginTop: 7, paddingHorizontal: 3 },
  tilePrice: { fontSize: 12.5, fontWeight: '800', color: D.burgundy, marginTop: 1, marginBottom: 3, paddingHorizontal: 3 },
  steps: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginTop: 4, marginBottom: 4 },
  step: { alignItems: 'center', gap: 4, width: 78 },
  stepDot: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: D.border, alignItems: 'center', justifyContent: 'center' },
  stepDone: { backgroundColor: D.burgundy, borderColor: D.burgundy },
  stepNow: { borderColor: D.burgundy },
  stepNum: { fontSize: 12.5, fontWeight: '800', color: D.muted },
  stepText: { fontSize: 11.5, color: D.muted, fontWeight: '600' },
  stepLine: { flex: 1, height: 2, backgroundColor: D.border, marginTop: -16 },
  heroCompact: { height: undefined, minHeight: 190, paddingVertical: 20, paddingHorizontal: 16 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 14, alignSelf: 'stretch' },
  pickImgBox: { width: 112, height: 138, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  pickImg: { width: '100%', height: '100%' },
  pickKicker: { fontSize: 11.5, fontWeight: '800', color: D.rose, letterSpacing: 0.6, textTransform: 'uppercase' },
  pickName: { fontSize: 17, fontWeight: '800', color: D.ink, marginTop: 3 },
  pickPrice: { fontSize: 16, fontWeight: '800', color: D.burgundy, marginTop: 3 },
  tileImg: { width: '100%', height: '100%', mixBlendMode: 'multiply' },
  tileHeart: { position: 'absolute', top: 5, right: 5, width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', shadowColor: D.ink, shadowOpacity: 0.15, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  tick: { position: 'absolute', top: 6, left: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: D.burgundy, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#FFFFFF' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingTop: 12, backgroundColor: 'rgba(247,230,234,0.96)' },
  barBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: '#FFFFFF', borderRadius: 99, borderWidth: 2, borderColor: D.burgundy, paddingVertical: 13, paddingHorizontal: 6 },
  barText: { color: D.burgundy, fontWeight: '800', fontSize: 13 },
  barMain: { flex: 1.3, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: D.burgundy, borderRadius: 99, paddingVertical: 14, shadowColor: D.burgundy, shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 5 },
  barMainText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  photoTitle: { fontSize: 19, fontWeight: '800', color: D.ink, paddingRight: 30 },
  photoSub: { fontSize: 13, color: D.muted, marginTop: 4 },
  photoRow: { flexDirection: 'row', gap: 12, marginTop: 18 },
  photoOpt: { flex: 1, alignItems: 'center', gap: 8, backgroundColor: D.tint2, borderRadius: 18, borderWidth: 1.5, borderColor: D.tint, paddingVertical: 20 },
  photoIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  photoOptText: { fontSize: 15, fontWeight: '800', color: D.burgundy },
  backdrop: { flex: 1, backgroundColor: 'rgba(43,26,31,0.55)', justifyContent: 'center', paddingHorizontal: 18 },
  modal: { backgroundColor: '#FFFFFF', borderRadius: 26, padding: 18 },
  close: { position: 'absolute', right: 14, top: 14, zIndex: 2 },
  mImg: { width: 128, height: 168, borderRadius: 18, backgroundColor: D.tint },
  mName: { fontSize: 19, fontWeight: '800', color: D.ink, marginTop: 4 },
  mBy: { fontSize: 13.5, color: D.muted, marginTop: 4 },
  mPrice: { fontSize: 22, fontWeight: '800', color: D.burgundy, marginTop: 8, marginBottom: 6 },
  attr: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: D.border, paddingVertical: 7, gap: 8 },
  attrLabel: { fontSize: 12.5, color: D.muted, flexShrink: 1 },
  attrVal: { fontSize: 12.5, fontWeight: '700', color: D.ink, flexShrink: 1, textAlign: 'right' },
  descTitle: { fontSize: 14, fontWeight: '800', color: D.ink },
  desc: { fontSize: 13, color: D.ink, lineHeight: 18, marginTop: 3 },
  creditRow: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: D.tint2, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, marginTop: 14 },
  creditRowText: { color: D.burgundy, fontWeight: '700', fontSize: 13 },
  confIcon: { width: 54, height: 54, borderRadius: 27, backgroundColor: D.tint, alignItems: 'center', justifyContent: 'center' },
  confTitle: { fontSize: 18, fontWeight: '800', color: D.ink, marginTop: 12, textAlign: 'center' },
  confSub: { fontSize: 12.5, color: D.muted, textAlign: 'center', marginTop: 5, paddingHorizontal: 10 },
  confBox: { alignSelf: 'stretch', backgroundColor: D.tint2, borderRadius: 16, padding: 14, marginTop: 14, gap: 10 },
  confRow: { flexDirection: 'row', justifyContent: 'space-between' },
  confLabel: { color: D.ink, fontSize: 14 },
  confVal: { color: D.ink, fontSize: 15, fontWeight: '800' },
  cancel: { color: D.muted, fontWeight: '700', fontSize: 14.5 },
});
