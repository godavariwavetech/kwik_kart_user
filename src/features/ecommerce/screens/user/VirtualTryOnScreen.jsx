// Virtual Try-On (2026-11-20, test): a SEPARATE screen opened from the "Try it on you" button on
// Try & Buy product pages. The shopper adds a photo of themselves, picks one of the product's
// photos, and the backend (OpenAI image edit, key only on the server) returns a picture of them
// wearing it. Nothing is saved on the server; Download / Share keep it on the phone.
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
  StatusBar,
  Platform,
  Alert,
  PermissionsAndroid,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { showToast } from '../../toast';
import AiImageActions from '../../components/AiImageActions';
import { resolveImage } from '../../imageUrl';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';

const PURPLE = '#262522';
const PURPLE_SOFT = '#F4ECDD';
const DARK = '#262522';
const LIGHT = '#77736D';
const BORDER = '#EAE3D8';

const PICK_OPTS = { mediaType: 'photo', includeBase64: true, maxWidth: 1600, maxHeight: 1600, quality: 0.8 };
const OK_MIME = /^image\/(jpeg|jpg|png|webp)$/;

// The product photo is a URL; the backend wants base64, so download it here.
async function downloadAsBase64(url) {
  const res = await ReactNativeBlobUtil.fetch('GET', url);
  const status = res.info().status;
  if (status < 200 || status >= 300) throw new Error(`Product photo download failed (${status})`);
  const headers = res.info().headers || {};
  const type = String(headers['Content-Type'] || headers['content-type'] || 'image/jpeg').split(';')[0].trim().toLowerCase();
  return { base64: res.base64(), mime: OK_MIME.test(type) ? type : 'image/jpeg' };
}

export default function VirtualTryOnScreen({ navigation, route }) {
  const { productName, colour, images = [] } = route?.params || {};
  const productImages = images.filter(Boolean).map(resolveImage);

  const [person, setPerson] = useState(null); // { base64, mime, uri }
  const [productIdx, setProductIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // base64 jpeg
  const [seconds, setSeconds] = useState(null);

  const onAsset = (r) => {
    const a = r?.assets?.[0];
    if (!a?.base64) return;
    const mime = a.type || 'image/jpeg';
    setPerson({ base64: a.base64, mime, uri: `data:${mime};base64,${a.base64}` });
    setResult(null);
  };

  const pickPerson = () =>
    Alert.alert('Your photo', 'A clear, full-length photo of you, standing, works best.', [
      {
        text: 'Take Photo',
        onPress: async () => {
          if (Platform.OS === 'android') {
            const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
            if (ok !== PermissionsAndroid.RESULTS.GRANTED) return showToast('Camera permission is needed');
          }
          onAsset(await launchCamera({ ...PICK_OPTS, saveToPhotos: false, cameraType: 'front' }));
        },
      },
      { text: 'Choose from Gallery', onPress: async () => onAsset(await launchImageLibrary(PICK_OPTS)) },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const tryOn = async () => {
    if (!person) return showToast('Add your photo first');
    if (!productImages[productIdx]) return showToast('This product has no photo');
    if (busy) return;
    setBusy(true);
    setResult(null);
    const started = Date.now();
    try {
      const product = await downloadAsBase64(productImages[productIdx]);
      const res = await ecommerceApi.virtualTryOn({
        person_image: person.base64,
        person_mime: person.mime,
        product_image: product.base64,
        product_mime: product.mime,
        product_name: productName || undefined,
        color: colour || undefined,
      });
      const img = res.data?.data?.image;
      if (!img) throw new Error('No image came back');
      setResult(img);
      setSeconds(Math.round((Date.now() - started) / 1000));
    } catch (e) {
      Alert.alert('Try-on failed', e.response?.data?.message || e.message);
    }
    setBusy(false);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={10}>
          <Icon name="arrow-back" size={24} color={DARK} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Virtual Try-On</Text>
        <View style={styles.testTag}>
          <Text style={styles.testTagText}>TEST</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {productName ? (
          <Text style={styles.productName} numberOfLines={2}>
            {productName}
            {colour ? <Text style={styles.colour}>  ·  {colour}</Text> : null}
          </Text>
        ) : null}

        <Text style={styles.section}>1. Your photo</Text>
        <TouchableOpacity style={styles.personBox} onPress={pickPerson} activeOpacity={0.85}>
          {person ? (
            <Image source={{ uri: person.uri }} style={styles.personImage} resizeMode="cover" />
          ) : (
            <View style={styles.personEmpty}>
              <Icon name="person-circle-outline" size={52} color={PURPLE} />
              <Text style={styles.personEmptyText}>Add a full-length photo of yourself</Text>
            </View>
          )}
        </TouchableOpacity>
        {person ? (
          <TouchableOpacity onPress={pickPerson}>
            <Text style={styles.link}>Change photo</Text>
          </TouchableOpacity>
        ) : null}

        <Text style={styles.section}>2. Product photo</Text>
        {productImages.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbRow}>
            {productImages.map((uri, i) => (
              <TouchableOpacity
                key={`${uri}-${i}`}
                onPress={() => {
                  setProductIdx(i);
                  setResult(null);
                }}
                style={[styles.thumb, i === productIdx && styles.thumbSelected]}
                activeOpacity={0.85}
              >
                <Image source={{ uri }} style={styles.thumbImage} />
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : (
          <Text style={styles.muted}>This product has no photos.</Text>
        )}

        <TouchableOpacity
          style={[styles.cta, (!person || busy) && styles.ctaDisabled]}
          onPress={tryOn}
          activeOpacity={0.85}
          disabled={busy}
        >
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Icon name="sparkles" size={18} color="#FFFFFF" />}
          <Text style={styles.ctaText}>{busy ? 'Creating your look… (30-60 s)' : 'Try it on me'}</Text>
        </TouchableOpacity>

        {result ? (
          <View style={styles.resultBox}>
            <Text style={styles.section}>Your look{seconds ? <Text style={styles.muted}>  ({seconds} s)</Text> : null}</Text>
            <Image source={{ uri: `data:image/jpeg;base64,${result}` }} style={styles.resultImage} resizeMode="contain" />
            <AiImageActions base64={result} prefix="kwikkart-tryon" color={PURPLE} />
            <Text style={styles.note}>AI-made preview. Real colour and fit can differ slightly.</Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F4EF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EAE3D8',
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: DARK, flex: 1 },
  testTag: { backgroundColor: PURPLE_SOFT, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  testTagText: { fontSize: 11, fontWeight: '800', color: PURPLE },
  body: { padding: 16, paddingBottom: 40 },
  productName: { fontSize: 15, fontWeight: '600', color: DARK, marginBottom: 6 },
  colour: { fontWeight: '400', color: LIGHT },
  section: { fontSize: 15, fontWeight: '700', color: DARK, marginTop: 14, marginBottom: 8 },
  personBox: {
    height: 300,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: PURPLE,
    backgroundColor: PURPLE_SOFT,
    overflow: 'hidden',
  },
  personImage: { width: '100%', height: '100%' },
  personEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 20 },
  personEmptyText: { fontSize: 14, color: PURPLE, fontWeight: '600', textAlign: 'center' },
  link: { color: PURPLE, fontWeight: '600', marginTop: 8, textAlign: 'right' },
  thumbRow: { gap: 10 },
  thumb: { width: 84, height: 108, borderRadius: 8, borderWidth: 2, borderColor: BORDER, overflow: 'hidden' },
  thumbSelected: { borderColor: PURPLE },
  thumbImage: { width: '100%', height: '100%' },
  muted: { color: LIGHT, fontSize: 13, fontWeight: '400' },
  cta: {
    marginTop: 20,
    backgroundColor: PURPLE,
    borderRadius: 10,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaDisabled: { opacity: 0.6 },
  ctaText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  resultBox: { marginTop: 10 },
  resultImage: { width: '100%', aspectRatio: 2 / 3, borderRadius: 12, backgroundColor: '#F3F3F1' },
  note: { fontSize: 12, color: LIGHT, marginTop: 8, textAlign: 'center' },
});
