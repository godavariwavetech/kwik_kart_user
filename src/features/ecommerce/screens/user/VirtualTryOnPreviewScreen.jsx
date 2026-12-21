// Virtual Try-On -- customer-facing screen (2026-11-23 UI, wired to credits 2026-11-26, layout
// reworked 2026-11-26 after client feedback).
// Photo -> POST /my/ai/virtual-try-on (server debits free -> plan -> purchased credits, 402 when
// empty -> VirtualTryOnPlans to buy). The AI test screen is VirtualTryOnScreen.jsx (route 'VirtualTryOn').
// Opened from the "Try it on you" button on a Try & Buy product page with
// route.params { productId, productName, colour, brand, size, price, images: [url] }.
//
// One area under the product card changes with the state (no duplicated sections):
//   initial / photo added  compact photo picker (small preview + camera / gallery + recent photos)
//   generating             loading box in the same area
//   result                 the generated image (main focus) + Download / Share / Try Again
//   try again              the picker again; the old result is replaced once a new one succeeds
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  StatusBar,
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  PermissionsAndroid,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { showToast } from '../../toast';
import { resolveImage } from '../../imageUrl';
import { saveAiImage, shareAiImage } from '../../components/AiImageActions';
import * as tryOnStore from '../../tryOnStore';
import * as aiApi from '../../../../api/endpoints/aiCustomer';
import { vtUsable } from '../../vtCredits';

const PURPLE = '#641E32';
const PURPLE_SOFT = '#F1E3E7';
const GREEN = '#4E7D5B';
const GREEN_SOFT = '#EAF1EA';
const DARK = '#641E32';
const LIGHT = '#7D6F70';
const BORDER = '#EADFD0';

const RECENT_KEY = 'vto_recent_photos';
const MAX_RECENT = 4;

const PICK_OPTS = { mediaType: 'photo', includeBase64: false, maxWidth: 1600, maxHeight: 1600, quality: 0.85 };

// New user action -> new key. Reused on retries of the same action so the server never charges twice.
const newRequestKey = () => `tryon-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export default function VirtualTryOnPreviewScreen({ navigation, route }) {
  // contest: { orgId, id, title } when opened from a Fashion Contest -- the finished look can then be entered.
  // exhibitionId: set when opened inside an exhibition, so that exhibition's credit grants apply.
  const { productId, productName, colour, brand, size, price, images = [], contest, exhibitionId } = route?.params || {};
  const productImages = images.filter(Boolean).map(resolveImage);
  const productIdx = 0; // the server uses the product's own first photo

  const [person, setPerson] = useState(null); // { uri, name, type }
  const [recent, setRecent] = useState([]); // last photos used, newest first
  const [info, setInfo] = useState(null); // GET /my/ai/plans -> { balance, free, ... }
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false); // "Use N credits?" before every try-on
  const [used, setUsed] = useState(null); // what the last try-on cost: { free, left, freeLeft, perCycle }
  const [result, setResult] = useState(null); // result image URL
  const [retry, setRetry] = useState(false); // "Try Again": show the picker although a result exists
  const [savedAt, setSavedAt] = useState(null); // when the shown result was saved on this phone
  const [pending, setPending] = useState(null); // an unfinished try-on to pick up: { key, person }
  const requestKey = useRef(null);

  // Coming back to this product: show the last look saved on the phone (works offline), and offer to
  // pick up a try-on that was started but never finished (screen off, app closed, network lost).
  useEffect(() => {
    if (!productId) return;
    let live = true;
    tryOnStore.latestFor(productId).then((rec) => {
      if (!live || !rec) return;
      setResult((cur) => cur || rec.uri);
      setSavedAt((cur) => cur || rec.createdAt);
    });
    tryOnStore.getPending(productId).then((p) => live && p && setPending(p));
    return () => {
      live = false;
    };
  }, [productId]);

  // Remaining credits: refreshed every time this screen is focused, so coming back from the
  // plans screen after a purchase shows the new balance straight away.
  useFocusEffect(
    useCallback(() => {
      let live = true;
      aiApi
        .getPlans(productId, exhibitionId)
        .then((r) => live && setInfo(r.data))
        .catch(() => {});
      return () => {
        live = false;
      };
    }, [productId, exhibitionId]),
  );
  // What this try-on can use: credit grants that apply here + platform credits (the server adds them up).
  const left = info ? vtUsable(info) : undefined;
  const perTry = info?.credits_per_try || 1; // credits one try-on uses (set by the server)
  const freeLeft = info?.balance?.free || 0;
  const perCycle = info?.free?.per_cycle || 0;
  const freeNext = !!info?.free?.configured && freeLeft > 0; // the next try-on is a free one

  useEffect(() => {
    AsyncStorage.getItem(RECENT_KEY)
      .then((v) => v && setRecent(JSON.parse(v)))
      .catch(() => {});
  }, []);
  const remember = (photo) =>
    setRecent((cur) => {
      const next = [photo, ...cur.filter((p) => p.uri !== photo.uri)].slice(0, MAX_RECENT);
      AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });

  const openPlans = () => navigation.navigate('VirtualTryOnPlans', { productId, productName });

  const onAsset = (r) => {
    const a = r?.assets?.[0];
    if (!a?.uri) return;
    const photo = { uri: a.uri, name: a.fileName || 'photo.jpg', type: a.type || 'image/jpeg' };
    setPerson(photo);
    remember(photo);
    requestKey.current = null;
  };
  const takePhoto = async () => {
    if (Platform.OS === 'android') {
      const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (ok !== PermissionsAndroid.RESULTS.GRANTED) return showToast('Camera permission is needed');
    }
    onAsset(await launchCamera({ ...PICK_OPTS, saveToPhotos: false, cameraType: 'front' }));
  };
  const choosePhoto = async () => onAsset(await launchImageLibrary(PICK_OPTS));
  const selectRecent = (photo) => {
    setPerson(photo);
    requestKey.current = null;
  };

  const tryOn = () => {
    if (busy) return;
    if (!person) return showToast('Add your photo first');
    if (!productId) return showToast('Open this from a product page');
    // Known empty -> straight to plans instead of a failed request.
    if (info && !(left > 0)) return openPlans();
    setConfirmOpen(true); // always ask first, showing how many credits this try-on uses
  };

  // resume: { key, person } of an unfinished try-on -- same key, so the server hands back the picture
  // it already made (or makes it once); the customer already confirmed this one, so no second prompt.
  const runTryOn = async (resume) => {
    setConfirmOpen(false);
    if (busy) return;
    const photo = resume?.person || person;
    if (resume) {
      setPerson(resume.person);
      requestKey.current = resume.key;
    }
    setBusy(true);
    setUsed(null);
    const before = info?.balance;
    if (!requestKey.current) requestKey.current = newRequestKey();
    // Remember this try-on until it finishes: if the app is closed or the network drops, it can be
    // picked up later with the same key (the server then returns the finished picture, no second charge).
    setPending(null);
    tryOnStore.setPending(productId, { key: requestKey.current, person: photo });
    try {
      const out = await aiApi.tryOn({ photo, productId, requestKey: requestKey.current, exhibitionId });
      setResult(out.result_image_url); // replaces any earlier result
      setSavedAt(null);
      setRetry(false);
      requestKey.current = null; // done -- the next tap is a new try-on
      tryOnStore.clearPending(productId);
      // Keep the look on the phone so it can be opened again later, even offline.
      tryOnStore.saveResult({ productId, productName, url: out.result_image_url }).then((rec) => rec && setSavedAt(rec.createdAt));
      // Credits were deducted on the server: re-read the balance and say which kind was used.
      aiApi
        .getPlans(productId, exhibitionId)
        .then((r) => {
          setInfo(r.data);
          const after = r.data.balance;
          if (before && out.cached !== true) {
            // left = what is usable now (grants + platform), so a try-on paid by a grant shows the grant's drop too.
            setUsed({ free: before.free > after.free, left: vtUsable(r.data), freeLeft: after.free, perCycle: r.data.free?.per_cycle });
          }
        })
        .catch(() => {});
      setBusy(false);
      return;
    } catch (e) {
      // The server looked at it and said no (not a dropped connection): nothing to pick up later.
      if (e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) tryOnStore.clearPending(productId);
      else setPending({ key: requestKey.current, person: photo });
      if (e.status === 402) {
        showToast('You are out of try-ons. Pick a plan to continue.');
        openPlans();
      } else {
        Alert.alert('Try-on failed', e.message || 'Please try again.');
      }
    }
    setBusy(false);
    // balance changed (or didn't) -- refetch so the chip is right
    aiApi.getPlans(productId, exhibitionId).then((r) => setInfo(r.data)).catch(() => {});
  };

  // Try Again: back to the picker with no photo selected; the old result stays until a new one is made.
  const tryAgain = () => {
    setPerson(null);
    setRetry(true);
    requestKey.current = null;
  };

  // Download/Share work on base64, so pull the result image down first.
  const withResultBase64 = async (fn) => {
    if (!result) return showToast('Make a try-on first');
    try {
      // A look saved on the phone is a file path; a fresh one is still a URL.
      const b64 = result.startsWith('file://')
        ? await ReactNativeBlobUtil.fs.readFile(result.replace('file://', ''), 'base64')
        : (await ReactNativeBlobUtil.fetch('GET', result)).base64();
      await fn(b64);
    } catch (e) {
      showToast('Could not get the picture');
    }
  };
  const download = () =>
    withResultBase64(async (b64) => {
      const saved = await saveAiImage(b64, 'kwikkart-tryon');
      if (saved) showToast('Saved to your gallery');
    });
  const share = () => withResultBase64((b64) => shareAiImage(b64, 'kwikkart-tryon'));

  const detail = [size ? `Size ${size}` : null, colour || null, price != null && price !== '' ? `₹${price}` : null]
    .filter(Boolean)
    .join(' · ');

  const showResult = !!result && !retry && !busy;

  // Footer line: which try-on this one will be. "Uses 1 of 3 free tries" counts the one about to be used.
  const usesText = busy
    ? 'This takes about 30-60 seconds'
    : left == null
      ? 'Takes about 30-60 seconds'
      : freeNext
        ? `Uses ${perCycle ? `${Math.min(Math.max(perCycle - freeLeft + 1, 1), perCycle)} of ${perCycle}` : '1'} free ${perCycle === 1 ? 'try' : 'tries'} · no payment`
        : left > 0
          ? `Uses 1 of your ${left} try-on${left === 1 ? '' : 's'}`
          : 'You have no try-ons left';

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={10}>
          <Icon name="arrow-back" size={24} color={DARK} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Virtual Try-On</Text>
        <TouchableOpacity
          style={[styles.betaTag, freeNext && styles.betaTagFree]}
          activeOpacity={0.8}
          onPress={openPlans}
        >
          <Icon name={freeNext ? 'gift-outline' : 'sparkles'} size={11} color={freeNext ? GREEN : PURPLE} />
          <Text style={[styles.betaTagText, freeNext && styles.betaTagTextFree]}>
            {left == null ? 'AI' : freeNext ? `FREE · ${freeLeft} left` : left > 0 ? `${left} left` : 'Get plan'}
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* Product -- always at the top */}
        <View style={styles.productCard}>
          <View style={styles.productThumb}>
            {productImages[productIdx] ? (
              <Image source={{ uri: productImages[productIdx] }} style={styles.productThumbImg} />
            ) : (
              <Icon name="image-outline" size={26} color="#B3A6A1" />
            )}
          </View>
          <View style={styles.flex1}>
            <Text style={styles.productCaption}>You are trying on</Text>
            {brand ? (
              <Text style={styles.productBrand} numberOfLines={1}>
                {String(brand).toUpperCase()}
              </Text>
            ) : null}
            <Text style={styles.productName} numberOfLines={2}>
              {productName || 'This product'}
            </Text>
            {detail ? <Text style={styles.productDetail}>{detail}</Text> : null}
          </View>
        </View>

        {showResult ? (
          /* Result state: the generated look replaces the upload area */
          <>
            <Text style={styles.sectionTitle}>Your look</Text>
            <View style={styles.resultBox}>
              <Image source={{ uri: result }} style={styles.resultImg} resizeMode="contain" />
            </View>

            {used ? (
              <View style={[styles.usedChip, used.free ? styles.usedChipFree : styles.usedChipPlain]}>
                <Icon name={used.free ? 'gift-outline' : 'sparkles-outline'} size={14} color={used.free ? GREEN : '#641E32'} />
                <Text style={[styles.usedChipText, used.free ? styles.usedTextFree : styles.usedTextPlain]}>
                  {used.free
                    ? `FREE try used · ${used.freeLeft}${used.perCycle ? ` of ${used.perCycle}` : ''} free ${used.freeLeft === 1 ? 'try' : 'tries'} left`
                    : `1 try-on used · ${used.left} left`}
                </Text>
              </View>
            ) : null}

            <View style={styles.resultActions}>
              <TouchableOpacity style={styles.actionBtn} activeOpacity={0.85} onPress={download}>
                <Icon name="download-outline" size={18} color={DARK} />
                <Text style={styles.actionText}>Download</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionBtn} activeOpacity={0.85} onPress={share}>
                <Icon name="share-social-outline" size={18} color={DARK} />
                <Text style={styles.actionText}>Share</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionBtn, styles.actionBtnPrimary]} activeOpacity={0.85} onPress={tryAgain}>
                <Icon name="refresh" size={18} color={PURPLE} />
                <Text style={[styles.actionText, styles.actionTextPrimary]}>Try Again</Text>
              </TouchableOpacity>
            </View>

            {savedAt ? (
              <View style={styles.savedNote}>
                <Icon name="checkmark-circle" size={16} color={GREEN} />
                <Text style={styles.savedText}>
                  Saved on this phone ({new Date(savedAt).toLocaleString()}). Open Virtual Try-On on this product anytime to see it again.
                </Text>
              </View>
            ) : null}

            <View style={styles.note}>
              <Icon name="information-circle-outline" size={16} color={LIGHT} />
              <Text style={styles.noteText}>This is an AI-made preview. Real colour, fit and fabric can look slightly different.</Text>
            </View>
          </>
        ) : busy ? (
          /* Generating state: same area */
          <>
            <Text style={styles.sectionTitle}>Creating your look</Text>
            <View style={styles.loadingBox}>
              {person ? <Image source={{ uri: person.uri }} style={styles.loadingThumb} resizeMode="cover" /> : null}
              <ActivityIndicator color={PURPLE} size="large" />
              <Text style={styles.loadingTitle}>Trying it on you…</Text>
              <Text style={styles.loadingSub}>This takes about 30-60 seconds. Please keep this screen open.</Text>
            </View>
          </>
        ) : (
          /* Initial / photo added / try again: compact photo picker */
          <>
            {pending ? (
              <View style={styles.pendingBox}>
                <Icon name="time-outline" size={20} color={PURPLE} />
                <View style={styles.flex1}>
                  <Text style={styles.pendingTitle}>Your last try-on wasn't finished</Text>
                  <Text style={styles.pendingSub}>Check for it now - you won't be charged again.</Text>
                </View>
                <TouchableOpacity style={styles.pendingBtn} activeOpacity={0.85} onPress={() => runTryOn(pending)}>
                  <Text style={styles.pendingBtnText}>Check now</Text>
                </TouchableOpacity>
              </View>
            ) : null}
            <Text style={styles.sectionTitle}>Your photo</Text>
            <View style={styles.pickCard}>
              <TouchableOpacity style={styles.pickPreview} activeOpacity={0.85} onPress={choosePhoto}>
                {person ? (
                  <Image source={{ uri: person.uri }} style={styles.pickPreviewImg} resizeMode="cover" />
                ) : (
                  <>
                    <Icon name="person-outline" size={28} color="#2B1A1F" />
                    <Text style={styles.pickPreviewText}>No photo yet</Text>
                  </>
                )}
              </TouchableOpacity>
              <View style={styles.pickRight}>
                <Text style={styles.pickHint}>
                  {person ? 'Looks good? Tap Try it on me.' : 'Add a clear, straight, full-length photo of you.'}
                </Text>
                <View style={styles.pickBtns}>
                  <TouchableOpacity style={styles.pickBtn} activeOpacity={0.85} onPress={takePhoto}>
                    <Icon name="camera-outline" size={16} color={PURPLE} />
                    <Text style={styles.pickBtnText}>Camera</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.pickBtn} activeOpacity={0.85} onPress={choosePhoto}>
                    <Icon name="image-outline" size={16} color={PURPLE} />
                    <Text style={styles.pickBtnText}>Gallery</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            {recent.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbRow} style={styles.thumbScroll}>
                {recent.map((p) => {
                  const on = person?.uri === p.uri;
                  return (
                    <TouchableOpacity
                      key={p.uri}
                      style={[styles.thumb, on && styles.thumbOn]}
                      activeOpacity={0.85}
                      onPress={() => selectRecent(p)}
                    >
                      <Image source={{ uri: p.uri }} style={styles.thumbImg} resizeMode="cover" />
                      {on ? (
                        <View style={styles.thumbCheck}>
                          <Icon name="checkmark" size={10} color="#FFFFFF" />
                        </View>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : null}

            <View style={styles.note}>
              <Icon name="lock-closed-outline" size={14} color={LIGHT} />
              <Text style={styles.noteText}>
                Face the camera, stand straight, good light. Your photo is used only for this preview and never shared with sellers.
              </Text>
            </View>
          </>
        )}
      </ScrollView>

      {/* Footer: the Try it on me button (hidden once the result is shown -- use Try Again) */}
      <View style={styles.footer}>
        {showResult && contest && /^https?:/i.test(result) ? (
          <TouchableOpacity
            style={[styles.backBtn, { backgroundColor: PURPLE, borderColor: PURPLE }]}
            activeOpacity={0.9}
            onPress={() =>
              navigation.navigate('UserContestSubmit', {
                orgId: contest.orgId,
                id: contest.id,
                title: contest.title,
                method: 'virtual_tryon',
                productId,
                productName,
                photoUri: result,
              })
            }
          >
            <Text style={[styles.backBtnText, { color: '#FFFFFF' }]}>Enter this look in the contest</Text>
          </TouchableOpacity>
        ) : showResult ? (
          <TouchableOpacity style={styles.backBtn} activeOpacity={0.9} onPress={() => navigation.goBack()}>
            <Text style={styles.backBtnText}>Back to product</Text>
          </TouchableOpacity>
        ) : (
          <>
            <View style={styles.usesRow}>
              <Text style={styles.usesText}>{usesText}</Text>
              {freeNext && !busy ? (
                <View style={styles.freePill}>
                  <Icon name="gift-outline" size={12} color={GREEN} />
                  <Text style={styles.freePillText}>FREE</Text>
                </View>
              ) : null}
            </View>
            <TouchableOpacity style={[styles.ctaWrap, busy && styles.ctaBusy]} activeOpacity={0.9} onPress={tryOn} disabled={busy}>
              <LinearGradient colors={[PURPLE, '#641E32']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cta}>
                {busy ? <ActivityIndicator color="#FFFFFF" /> : <Icon name="sparkles" size={17} color="#FFFFFF" />}
                <Text style={styles.ctaText}>
                  {busy ? 'Creating your look…' : info && !(left > 0) ? 'Get try-ons' : freeNext ? 'Try on for free' : 'Try it on me'}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          </>
        )}
      </View>

      {/* Confirm before any credits are used */}
      <Modal visible={confirmOpen} transparent animationType="slide" onRequestClose={() => setConfirmOpen(false)}>
        <View style={styles.backdrop}>
          <TouchableOpacity style={styles.backdropTap} activeOpacity={1} onPress={() => setConfirmOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetIcon}>
              <Icon name="sparkles" size={28} color={PURPLE} />
            </View>
            <Text style={styles.sheetTitle}>
              Use {perTry} credit{perTry === 1 ? '' : 's'} for this try-on?
            </Text>
            <Text style={styles.sheetSub}>
              {freeNext
                ? 'This one is covered by your free try-ons - no payment.'
                : 'Credits are deducted from your balance once your preview is ready.'}
            </Text>
            <View style={styles.sheetBox}>
              <View style={styles.sheetRow}>
                <Text style={styles.sheetLabel}>Credits to use</Text>
                <Text style={[styles.sheetValue, styles.sheetValueAccent]}>
                  {perTry} credit{perTry === 1 ? '' : 's'}
                  {freeNext ? ' (free)' : ''}
                </Text>
              </View>
              <View style={styles.sheetRow}>
                <Text style={styles.sheetLabel}>Your balance</Text>
                <Text style={styles.sheetValue}>
                  {left ?? 0} credit{left === 1 ? '' : 's'}
                </Text>
              </View>
              <View style={styles.sheetRow}>
                <Text style={styles.sheetLabel}>Balance after</Text>
                <Text style={styles.sheetValue}>
                  {Math.max((left ?? 0) - perTry, 0)} credit{(left ?? 0) - perTry === 1 ? '' : 's'}
                </Text>
              </View>
            </View>
            <View style={styles.sheetSafe}>
              <Icon name="shield-checkmark-outline" size={17} color={GREEN} />
              <Text style={styles.sheetSafeText}>No credit is used if the preview fails to generate.</Text>
            </View>
            <TouchableOpacity style={styles.sheetPrimary} activeOpacity={0.9} onPress={() => runTryOn()}>
              <Icon name="sparkles" size={17} color="#FFFFFF" />
              <Text style={styles.sheetPrimaryText}>Confirm & try on</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.sheetCancel} onPress={() => setConfirmOpen(false)}>
              <Text style={styles.sheetCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  container: { flex: 1, backgroundColor: '#F1E3E7' },
  header: {
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1E3E7',
  },
  headerTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: DARK },
  betaTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: PURPLE_SOFT,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  betaTagFree: { backgroundColor: GREEN_SOFT },
  betaTagText: { fontSize: 11, fontWeight: '700', color: PURPLE },
  betaTagTextFree: { color: GREEN },

  body: { padding: 16, paddingBottom: 24 },

  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#F1E3E7',
    backgroundColor: '#FFFFFF',
    shadowColor: PURPLE,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  productCaption: { fontSize: 10, fontWeight: '700', color: PURPLE, letterSpacing: 0.4, marginBottom: 3, textTransform: 'uppercase' },
  productThumb: {
    width: 56,
    height: 70,
    borderRadius: 14,
    backgroundColor: '#F1E3E7',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productThumbImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  productBrand: { fontSize: 10, fontWeight: '700', color: LIGHT, letterSpacing: 0.5, marginBottom: 1 },
  productName: { fontSize: 14, fontWeight: '700', color: DARK },
  productDetail: { fontSize: 12, color: LIGHT, marginTop: 3 },

  sectionTitle: { fontSize: 14, fontWeight: '700', color: DARK, marginTop: 18, marginBottom: 10 },

  // compact photo picker
  pickCard: {
    flexDirection: 'row',
    gap: 12,
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#F1E3E7',
    backgroundColor: '#FFFFFF',
    shadowColor: PURPLE,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  pickPreview: {
    width: 84,
    height: 108,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#641E32',
    backgroundColor: PURPLE_SOFT,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  pickPreviewImg: { width: '100%', height: '100%' },
  pickPreviewText: { fontSize: 10.5, color: LIGHT, marginTop: 4 },
  pickRight: { flex: 1, justifyContent: 'space-between' },
  pickHint: { fontSize: 12, color: LIGHT, lineHeight: 17 },
  pickBtns: { flexDirection: 'row', gap: 8 },
  pickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F1E3E7',
    backgroundColor: PURPLE_SOFT,
  },
  pickBtnText: { fontSize: 12.5, fontWeight: '700', color: PURPLE },

  thumbScroll: { marginTop: 10 },
  thumbRow: { gap: 8 },
  thumb: { width: 52, height: 66, borderRadius: 14, borderWidth: 2, borderColor: BORDER, overflow: 'hidden' },
  thumbOn: { borderColor: PURPLE },
  thumbImg: { width: '100%', height: '100%' },
  thumbCheck: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 15,
    height: 15,
    borderRadius: 8,
    backgroundColor: PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },

  savedNote: { flexDirection: 'row', gap: 6, marginTop: 12, alignItems: 'flex-start', padding: 10, borderRadius: 12, backgroundColor: GREEN_SOFT },
  savedText: { flex: 1, fontSize: 11, color: GREEN, lineHeight: 16 },
  pendingBox: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: PURPLE_SOFT },
  pendingTitle: { fontSize: 12.5, fontWeight: '700', color: DARK },
  pendingSub: { fontSize: 11, color: LIGHT, marginTop: 2 },
  pendingBtn: { backgroundColor: PURPLE, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  pendingBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  note: { flexDirection: 'row', gap: 6, marginTop: 12, alignItems: 'flex-start' },
  noteText: { flex: 1, fontSize: 11, color: LIGHT, lineHeight: 16 },

  // generating
  loadingBox: {
    minHeight: 230,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#F1E3E7',
    backgroundColor: '#F1E3E7',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 20,
  },
  loadingThumb: { width: 70, height: 90, borderRadius: 12, opacity: 0.85 },
  loadingTitle: { fontSize: 14, fontWeight: '700', color: DARK },
  loadingSub: { fontSize: 11.5, color: LIGHT, textAlign: 'center' },

  // result
  resultBox: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#F1E3E7',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    shadowColor: PURPLE,
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  resultImg: { width: '100%', aspectRatio: 2 / 3 },
  usedChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  usedChipFree: { backgroundColor: GREEN_SOFT },
  usedChipPlain: { backgroundColor: '#EADFD0' },
  usedChipText: { fontSize: 11.5, fontWeight: '700' },
  usedTextFree: { color: GREEN },
  usedTextPlain: { color: '#2B1A1F' },
  resultActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EADFD0',
    backgroundColor: '#FFFFFF',
  },
  actionBtnPrimary: { borderColor: PURPLE, backgroundColor: PURPLE_SOFT },
  actionText: { fontSize: 12.5, fontWeight: '700', color: DARK },
  actionTextPrimary: { color: PURPLE },

  footer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, shadowColor: '#2B1A1F', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: -3 }, elevation: 8 },
  usesRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  usesText: { flex: 1, fontSize: 11.5, color: LIGHT },
  freePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: GREEN_SOFT,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  freePillText: { fontSize: 11, fontWeight: '700', color: GREEN },
  ctaWrap: { marginTop: 8, borderRadius: 16, shadowColor: PURPLE, shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  cta: {
    borderRadius: 16,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  ctaBusy: { opacity: 0.7 },
  backBtn: { paddingVertical: 12, borderRadius: 16, borderWidth: 1, borderColor: '#641E32', backgroundColor: '#F1E3E7', alignItems: 'center' },
  backBtnText: { fontSize: 14, fontWeight: '700', color: DARK },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  backdropTap: { flex: 1 },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, paddingTop: 12, paddingBottom: 26 },
  sheetHandle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#EADFD0', marginBottom: 14 },
  sheetIcon: { alignSelf: 'center', width: 60, height: 60, borderRadius: 30, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: DARK, textAlign: 'center', marginTop: 14 },
  sheetSub: { fontSize: 13, color: LIGHT, textAlign: 'center', marginTop: 8, lineHeight: 18 },
  sheetBox: { marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: '#F1E3E7', borderWidth: 1, borderColor: '#F1E3E7' },
  sheetRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  sheetLabel: { fontSize: 13, color: LIGHT },
  sheetValue: { fontSize: 13, fontWeight: '700', color: DARK },
  sheetValueAccent: { color: PURPLE },
  sheetSafe: { flexDirection: 'row', gap: 8, marginTop: 14, alignItems: 'center' },
  sheetSafeText: { flex: 1, fontSize: 12, color: LIGHT },
  sheetPrimary: { marginTop: 16, backgroundColor: PURPLE, borderRadius: 16, paddingVertical: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  sheetPrimaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  sheetCancel: { alignItems: 'center', paddingVertical: 13 },
  sheetCancelText: { fontSize: 14, fontWeight: '700', color: LIGHT },
});
