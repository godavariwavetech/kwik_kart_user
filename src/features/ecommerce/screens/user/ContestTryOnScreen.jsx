import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Image, ActivityIndicator, Alert, Platform, PermissionsAndroid, Modal } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import * as aiApi from '../../../../api/endpoints/aiCustomer';
import { resolveImage } from '../../imageUrl';
import { showToast } from '../../toast';
import { LightHeader, PURPLE, PURPLE_SOFT } from './fashionContestUserUi';

// Virtual Try-On inside a Fashion Contest: Upload Your Photo -> generate (server debits the credits
// only once the picture exists) -> Your AI Try-On result -> Continue with This Look (entry details).
const PICK = { mediaType: 'photo', includeBase64: false, maxWidth: 1600, maxHeight: 1600, quality: 0.85 };
const GUIDES = [
  'Use a clear front-facing photo.',
  'Ensure good lighting.',
  'Keep your face visible.',
  'Avoid sunglasses and heavy filters.',
  'Follow outfit-specific photo framing guidance.',
];
// New user action -> new key; reused on retries so the server never charges twice.
const newKey = () => `tryon-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
const cr = (n) => `${n} Credit${n === 1 ? '' : 's'}`;

export default function ContestTryOnScreen() {
  const navigation = useNavigation();
  const { orgId, id, title, productId, productName, productImage, price } = useRoute().params || {};
  const insets = useSafeAreaInsets();
  const [person, setPerson] = useState(null); // { uri, name, type }
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { url, used, left }
  const [confirmOpen, setConfirmOpen] = useState(false); // "N credits will be used" before every try-on
  const key = useRef(null);

  const refresh = useCallback(() => aiApi.getPlans(productId, undefined, { contestId: id, orgId }).then((r) => { setInfo(r.data); return r.data; }).catch(() => null), [productId, id, orgId]);
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));

  const balance = info?.usable_total ?? info?.balance?.total;
  const perTry = info?.credits_per_try || 1;

  const onAsset = (r) => {
    if (r?.didCancel) return;
    if (r?.errorCode) return showToast(r.errorMessage || 'Could not open the camera or gallery');
    const a = r?.assets?.[0];
    if (!a?.uri) return;
    setPerson({ uri: a.uri, name: a.fileName || 'photo.jpg', type: a.type || 'image/jpeg' });
    key.current = null;
  };
  const takePhoto = async () => {
    if (Platform.OS === 'android') {
      const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (ok !== PermissionsAndroid.RESULTS.GRANTED) return showToast('Camera permission is needed');
    }
    onAsset(await launchCamera({ ...PICK, saveToPhotos: false, cameraType: 'front' }));
  };
  const choosePhoto = async () => onAsset(await launchImageLibrary(PICK));

  // Every try-on (first, after Change Photo, after Try Another Outfit) asks first, showing the credits.
  const askGenerate = () => {
    if (busy) return;
    if (!person) return showToast('Add your photo first');
    if (info && !(balance > 0)) {
      showToast('You are out of credits. Pick a plan to continue.');
      return navigation.navigate('VirtualTryOnPlans', { productId, productName, contestId: id, orgId });
    }
    setConfirmOpen(true);
  };

  const generate = async () => {
    setConfirmOpen(false);
    if (busy) return;
    if (!person) return showToast('Add your photo first');
    setBusy(true);
    const before = balance;
    if (!key.current) key.current = newKey();
    try {
      const out = await aiApi.tryOn({ photo: person, productId, requestKey: key.current });
      console.log('[contest-tryon] response', JSON.stringify(out));
      if (!out?.result_image_url) throw new Error(`The server replied without an image (${JSON.stringify(out)})`);
      key.current = null;
      const fresh = await refresh();
      const after = fresh?.usable_total ?? fresh?.balance?.total;
      const used = out.cached === true || before == null || after == null ? 0 : Math.max(before - after, 0);
      setResult({ url: out.result_image_url, used: used || (out.cached === true ? 0 : perTry), left: after ?? (before != null ? before - perTry : null) });
    } catch (e) {
      console.log('[contest-tryon] failed', e?.status, e?.message, JSON.stringify(e?.payload || null));
      // The same key is kept, so tapping Generate again returns the picture the server already made
      // (no second charge).
      if (e.status === 402) {
        showToast('You are out of credits. Pick a plan to continue.');
        navigation.navigate('VirtualTryOnPlans', { productId, productName, contestId: id, orgId });
      } else {
        Alert.alert('Try-on failed', e.message || 'Please try again.');
      }
    }
    setBusy(false);
  };

  const outfit = productImage ? resolveImage(productImage) : null;
  const goSubmit = () =>
    navigation.navigate('UserContestSubmit', {
      orgId, id, title, method: 'virtual_tryon', productId, productName, photoUri: result.url,
      productImage, creditsUsed: result.used, creditsLeft: result.left,
    });

  // ---- Your AI Try-On (result) ----
  if (result) {
    return (
      <View style={styles.container}>
        <LightHeader title="Your AI Try-On" subtitle={title} />
        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 110 }]}>
          <View style={styles.resultBox}>
            <Image
              source={{ uri: result.url }}
              style={styles.resultImg}
              resizeMode="cover"
              fadeDuration={0}
              onLoad={(ev) => console.log('[contest-tryon] image loaded', JSON.stringify(ev.nativeEvent?.source))}
              onError={(ev) => console.log('[contest-tryon] image error', JSON.stringify(ev.nativeEvent))}
            />
            <View style={styles.aiBadge}>
              <Icon name="sparkles" size={12} color="#FFFFFF" />
              <Text style={styles.aiBadgeText}>AI Generated</Text>
            </View>
            {outfit ? (
              <View style={styles.original}>
                <Image source={{ uri: outfit }} style={styles.originalImg} />
                <Text style={styles.originalText}>Original</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.genCard}>
            <View style={styles.flex}>
              <Text style={styles.genName} numberOfLines={1}>{productName}</Text>
              <Text style={styles.genSub}>
                <Icon name="checkmark-circle" size={12} color="#4E7D5B" /> AI Try-On Generated · {result.used} Credit{result.used === 1 ? '' : 's'} Used
              </Text>
            </View>
            {result.left != null ? (
              <View style={styles.remain}>
                <Text style={styles.remainLabel}>Remaining</Text>
                <View style={styles.remainRow}>
                  <Icon name="logo-bitcoin" size={13} color="#8C5A69" />
                  <Text style={styles.remainNum}>{result.left}</Text>
                </View>
              </View>
            ) : null}
          </View>
          <View style={styles.twoBtns}>
            <TouchableOpacity style={styles.outBtn} activeOpacity={0.85} onPress={() => navigation.goBack()}>
              <Text style={styles.outBtnText}>Try Another Outfit</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.outBtn} activeOpacity={0.85} onPress={() => { setResult(null); setPerson(null); }}>
              <Text style={styles.outBtnText}>Change Photo</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          <TouchableOpacity style={styles.cta} activeOpacity={0.9} onPress={goSubmit}>
            <Text style={styles.ctaText}>Continue with This Look</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // ---- Upload Your Photo ----
  return (
    <View style={styles.container}>
      <LightHeader title="Upload Your Photo" subtitle="Add your photo for Virtual Try-On" />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 110 }]}>
        <View style={styles.outfitCard}>
          {outfit ? <Image source={{ uri: outfit }} style={styles.outfitImg} /> : <View style={[styles.outfitImg, styles.center]}><Icon name="shirt-outline" size={20} color={PURPLE} /></View>}
          <View style={styles.flex}>
            <Text style={styles.selLabel}>Selected Outfit</Text>
            <Text style={styles.selName} numberOfLines={1}>{productName}</Text>
          </View>
          <View style={styles.pill}>
            <Icon name="logo-bitcoin" size={13} color="#8C5A69" />
            <Text style={styles.pillText}>{cr(perTry)}</Text>
          </View>
        </View>

        <TouchableOpacity style={styles.drop} activeOpacity={0.85} onPress={choosePhoto} disabled={busy}>
          {person ? (
            <Image source={{ uri: person.uri }} style={styles.dropImg} resizeMode="cover" />
          ) : (
            <>
              <View style={styles.upIcon}><Icon name="cloud-upload-outline" size={24} color={PURPLE} /></View>
              <Text style={styles.dropTitle}>Upload Your Photo</Text>
              <Text style={styles.dropSub}>Choose a clear, front-facing photo.</Text>
            </>
          )}
        </TouchableOpacity>

        <View style={styles.twoBtns}>
          <TouchableOpacity style={styles.outBtn} activeOpacity={0.85} onPress={takePhoto} disabled={busy}>
            <Text style={styles.outBtnText}>Take Photo</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.outBtn} activeOpacity={0.85} onPress={choosePhoto} disabled={busy}>
            <Text style={styles.outBtnText}>Choose from Gallery</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.guides}>
          <Text style={styles.guidesTitle}>Photo Guidelines</Text>
          {GUIDES.map((g) => (
            <View key={g} style={styles.guideRow}>
              <Icon name="checkmark" size={16} color="#4E7D5B" />
              <Text style={styles.guideText}>{g}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity style={[styles.cta, (!person || busy) && styles.ctaOff]} activeOpacity={0.9} onPress={askGenerate} disabled={busy}>
          {busy ? (
            <View style={styles.busyRow}>
              <ActivityIndicator color="#FFFFFF" />
              <Text style={styles.ctaText}>Creating your look… (30-60 sec)</Text>
            </View>
          ) : (
            <Text style={styles.ctaText}>Generate Try-On ({cr(perTry)})</Text>
          )}
        </TouchableOpacity>
      </View>

      <Modal visible={confirmOpen} transparent animationType="slide" onRequestClose={() => setConfirmOpen(false)}>
        <View style={styles.backdrop}>
          <TouchableOpacity style={styles.backdropTap} activeOpacity={1} onPress={() => setConfirmOpen(false)} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.grab} />
            <View style={styles.sheetIcon}><Icon name="sparkles" size={26} color={PURPLE} /></View>
            <Text style={styles.sheetTitle}>Use {cr(perTry)} for this try-on?</Text>
            <Text style={styles.sheetSub}>AI credits are used to generate your look.</Text>
            <View style={styles.sheetBox}>
              <View style={styles.sheetRow}><Text style={styles.sheetLabel}>AI Try-On Cost</Text><Text style={styles.sheetVal}>{cr(perTry)}</Text></View>
              <View style={styles.sheetRow}><Text style={styles.sheetLabel}>Available Credits</Text><Text style={styles.sheetVal}>{balance ?? '-'}</Text></View>
              <View style={[styles.sheetRow, styles.sheetLast]}>
                <Text style={styles.sheetLabel}>Credits After Try-On</Text>
                <Text style={[styles.sheetVal, { color: PURPLE }]}>{balance != null ? Math.max(balance - perTry, 0) : '-'}</Text>
              </View>
            </View>
            <View style={styles.sheetNote}>
              <Icon name="information-circle-outline" size={16} color="#7D6F70" />
              <Text style={styles.sheetNoteText}>Credits are deducted only after your try-on is generated successfully.</Text>
            </View>
            <TouchableOpacity style={styles.cta} activeOpacity={0.9} onPress={generate}>
              <Text style={styles.ctaText}>Confirm & Generate</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.sheetCancel} onPress={() => setConfirmOpen(false)}>
              <Text style={styles.sheetCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4ECDF' },
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  body: { padding: 16 },
  outfitCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#F3E6EA', borderRadius: 16, padding: 10, borderWidth: 1, borderColor: '#F3E6EA' },
  outfitImg: { width: 44, height: 54, borderRadius: 8, backgroundColor: PURPLE_SOFT },
  selLabel: { fontSize: 11.5, color: '#7D6F70' },
  selName: { fontSize: 16, fontWeight: '700', color: '#2B1A1F', marginTop: 2 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#BD96A1', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  pillText: { fontSize: 12, fontWeight: '700', color: '#8C5A69' },
  drop: { marginTop: 14, height: 190, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#641E32', backgroundColor: '#F3E6EA', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  dropImg: { width: '100%', height: '100%' },
  upIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  dropTitle: { fontSize: 16, fontWeight: '700', color: '#2B1A1F', marginTop: 12 },
  dropSub: { fontSize: 12.5, color: '#7D6F70', marginTop: 4 },
  twoBtns: { flexDirection: 'row', gap: 10, marginTop: 14 },
  outBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: PURPLE, borderRadius: 14, paddingVertical: 12, backgroundColor: '#FFFFFF' },
  outBtnText: { color: PURPLE, fontSize: 13.5, fontWeight: '700' },
  guides: { marginTop: 16, backgroundColor: '#F3E6EA', borderRadius: 16, padding: 14 },
  guidesTitle: { fontSize: 14.5, fontWeight: '700', color: '#2B1A1F', marginBottom: 8 },
  guideRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  guideText: { flex: 1, fontSize: 13, color: '#2B1A1F' },
  resultBox: { backgroundColor: '#F3E6EA', borderRadius: 20 },
  resultImg: { width: '100%', height: 380, borderRadius: 20, backgroundColor: '#F3E6EA' },
  aiBadge: { position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: PURPLE, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 },
  aiBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  original: { position: 'absolute', right: 10, bottom: 10, backgroundColor: '#FFFFFF', borderRadius: 12, padding: 4, alignItems: 'center', borderWidth: 1, borderColor: '#F3E6EA' },
  originalImg: { width: 52, height: 66, borderRadius: 6 },
  originalText: { fontSize: 10.5, fontWeight: '700', color: PURPLE, marginTop: 3 },
  genCard: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, backgroundColor: '#F3E6EA', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#F3E6EA' },
  genName: { fontSize: 16, fontWeight: '700', color: '#2B1A1F' },
  genSub: { fontSize: 12, fontWeight: '700', color: '#4E7D5B', marginTop: 4 },
  remain: { alignItems: 'flex-end' },
  remainLabel: { fontSize: 11, color: '#7D6F70' },
  remainRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  remainNum: { fontSize: 16, fontWeight: '700', color: '#2B1A1F' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#F3E6EA' },
  cta: { alignItems: 'center', justifyContent: 'center', backgroundColor: PURPLE, borderRadius: 16, paddingVertical: 16 },
  ctaOff: { opacity: 0.45 },
  ctaText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  busyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  backdropTap: { flex: 1 },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 10 },
  grab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#F3E6EA', marginBottom: 14 },
  sheetIcon: { alignSelf: 'center', width: 56, height: 56, borderRadius: 28, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: '#2B1A1F', textAlign: 'center', marginTop: 12 },
  sheetSub: { fontSize: 13, color: '#7D6F70', textAlign: 'center', marginTop: 6 },
  sheetBox: { marginTop: 16, backgroundColor: '#F3E6EA', borderRadius: 16, borderWidth: 1, borderColor: '#F3E6EA', paddingHorizontal: 14 },
  sheetRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3E6EA' },
  sheetLast: { borderBottomWidth: 0 },
  sheetLabel: { fontSize: 14, color: '#7D6F70' },
  sheetVal: { fontSize: 14.5, fontWeight: '700', color: '#2B1A1F' },
  sheetNote: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12 },
  sheetNoteText: { flex: 1, fontSize: 12, color: '#7D6F70' },
  sheetCancel: { alignItems: 'center', paddingVertical: 14 },
  sheetCancelText: { fontSize: 14, fontWeight: '700', color: '#7D6F70' },
});
