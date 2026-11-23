// Virtual Try-On -- customer-facing screen, STATIC UI only (2026-11-23).
// Layout and copy are final-ish; nothing here calls the backend. The buttons that will become
// real later (add photo, "Try it on me", Download / Share / Add to Try & Buy) just show a
// "coming soon" toast. The working AI test screen is VirtualTryOnScreen.jsx (route 'VirtualTryOn').
// Opened from the "Try it on you" button on a Try & Buy product page with
// route.params { productName, colour, images: [url] }.
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Image, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../../toast';
import { resolveImage } from '../../imageUrl';

const PURPLE = '#7B2FF7';
const PURPLE_SOFT = '#F3ECFF';
const DARK = '#1A1A1A';
const LIGHT = '#666666';
const BORDER = '#DADADA';

const TIPS = [
  { icon: 'body-outline', text: 'Stand straight, full length in the frame' },
  { icon: 'sunny-outline', text: 'Good light, plain background' },
  { icon: 'shirt-outline', text: 'Wear fitted clothes for the best result' },
];

const soon = () => showToast('Virtual try-on is coming soon');

export default function VirtualTryOnPreviewScreen({ navigation, route }) {
  const { productName, colour, images = [] } = route?.params || {};
  const productImages = images.filter(Boolean).map(resolveImage);
  const [productIdx, setProductIdx] = useState(0);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={10}>
          <Icon name="arrow-back" size={24} color={DARK} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Virtual Try-On</Text>
        <View style={styles.betaTag}>
          <Icon name="sparkles" size={11} color={PURPLE} />
          <Text style={styles.betaTagText}>AI</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* Product being tried */}
        <View style={styles.productCard}>
          <View style={styles.productThumb}>
            {productImages[productIdx] ? (
              <Image source={{ uri: productImages[productIdx] }} style={styles.productThumbImg} />
            ) : (
              <Icon name="image-outline" size={26} color="#B0B0B0" />
            )}
          </View>
          <View style={styles.flex1}>
            <Text style={styles.productName} numberOfLines={2}>
              {productName || 'This product'}
            </Text>
            {colour ? <Text style={styles.productColour}>Colour: {colour}</Text> : null}
            <Text style={styles.productHint}>See how it looks on you before you try it at home.</Text>
          </View>
        </View>

        {/* Step 1 -- your photo */}
        <Text style={styles.step}>1. Add your photo</Text>
        <TouchableOpacity style={styles.photoBox} activeOpacity={0.85} onPress={soon}>
          <View style={styles.photoCircle}>
            <Icon name="person-outline" size={44} color={PURPLE} />
          </View>
          <Text style={styles.photoTitle}>Add a full-length photo of yourself</Text>
          <Text style={styles.photoSub}>Your photo is used only to create this preview.</Text>
        </TouchableOpacity>
        <View style={styles.photoActions}>
          <TouchableOpacity style={styles.photoBtn} activeOpacity={0.85} onPress={soon}>
            <Icon name="camera-outline" size={18} color={PURPLE} />
            <Text style={styles.photoBtnText}>Take photo</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.photoBtn} activeOpacity={0.85} onPress={soon}>
            <Icon name="images-outline" size={18} color={PURPLE} />
            <Text style={styles.photoBtnText}>Choose from gallery</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.tipsBox}>
          <Text style={styles.tipsTitle}>For the best result</Text>
          {TIPS.map((t) => (
            <View key={t.text} style={styles.tipRow}>
              <Icon name={t.icon} size={16} color={PURPLE} />
              <Text style={styles.tipText}>{t.text}</Text>
            </View>
          ))}
        </View>

        {/* Step 2 -- which product photo */}
        <Text style={styles.step}>2. Pick the product photo</Text>
        {productImages.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbRow}>
            {productImages.map((uri, i) => (
              <TouchableOpacity
                key={`${uri}-${i}`}
                onPress={() => setProductIdx(i)}
                style={[styles.thumb, i === productIdx && styles.thumbOn]}
                activeOpacity={0.85}
              >
                <Image source={{ uri }} style={styles.thumbImg} />
                {i === productIdx ? (
                  <View style={styles.thumbCheck}>
                    <Icon name="checkmark" size={12} color="#FFFFFF" />
                  </View>
                ) : null}
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : (
          <Text style={styles.muted}>This product has no photos.</Text>
        )}

        <TouchableOpacity style={styles.cta} activeOpacity={0.9} onPress={soon}>
          <Icon name="sparkles" size={18} color="#FFFFFF" />
          <Text style={styles.ctaText}>Try it on me</Text>
        </TouchableOpacity>
        <Text style={styles.ctaNote}>Takes about 30-60 seconds</Text>

        {/* Step 3 -- result (placeholder until the AI is wired in) */}
        <Text style={styles.step}>3. Your look</Text>
        <View style={styles.resultBox}>
          <Icon name="shirt-outline" size={40} color="#C9B6F5" />
          <Text style={styles.resultTitle}>Your look will appear here</Text>
          <Text style={styles.resultSub}>Add your photo and tap "Try it on me".</Text>
        </View>

        <View style={styles.resultActions}>
          <TouchableOpacity style={[styles.actionBtn, styles.actionOff]} activeOpacity={0.85} onPress={soon}>
            <Icon name="download-outline" size={17} color={LIGHT} />
            <Text style={styles.actionText}>Download</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionBtn, styles.actionOff]} activeOpacity={0.85} onPress={soon}>
            <Icon name="share-social-outline" size={17} color={LIGHT} />
            <Text style={styles.actionText}>Share</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.disclaimer}>
          <Icon name="information-circle-outline" size={16} color={LIGHT} />
          <Text style={styles.disclaimerText}>
            This is an AI-made preview. Real colour, fit and fabric can look slightly different.
          </Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity style={styles.footerBtn} activeOpacity={0.9} onPress={() => navigation.goBack()}>
          <Text style={styles.footerBtnText}>Back to product</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EEEEEE',
  },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: DARK },
  betaTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: PURPLE_SOFT,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  betaTagText: { fontSize: 11, fontWeight: '800', color: PURPLE },

  body: { padding: 16, paddingBottom: 24 },

  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EEEEEE',
    backgroundColor: '#FAFAFA',
  },
  productThumb: {
    width: 62,
    height: 76,
    borderRadius: 8,
    backgroundColor: '#EEEEEE',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productThumbImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  productName: { fontSize: 15, fontWeight: '700', color: DARK },
  productColour: { fontSize: 12.5, color: LIGHT, marginTop: 2 },
  productHint: { fontSize: 12, color: PURPLE, marginTop: 6, fontWeight: '600' },

  step: { fontSize: 15, fontWeight: '700', color: DARK, marginTop: 20, marginBottom: 10 },

  photoBox: {
    height: 230,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: PURPLE,
    backgroundColor: PURPLE_SOFT,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  photoCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoTitle: { fontSize: 14.5, fontWeight: '700', color: PURPLE, marginTop: 12, textAlign: 'center' },
  photoSub: { fontSize: 12, color: LIGHT, marginTop: 4, textAlign: 'center' },
  photoActions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  photoBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PURPLE,
    backgroundColor: '#FFFFFF',
  },
  photoBtnText: { fontSize: 13, fontWeight: '700', color: PURPLE },

  tipsBox: { marginTop: 14, padding: 12, borderRadius: 12, backgroundColor: '#FAF7FF', gap: 8 },
  tipsTitle: { fontSize: 13, fontWeight: '700', color: DARK },
  tipRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tipText: { flex: 1, fontSize: 12.5, color: LIGHT },

  thumbRow: { gap: 10 },
  thumb: { width: 76, height: 98, borderRadius: 8, borderWidth: 2, borderColor: BORDER, overflow: 'hidden' },
  thumbOn: { borderColor: PURPLE },
  thumbImg: { width: '100%', height: '100%' },
  thumbCheck: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  muted: { fontSize: 13, color: LIGHT },

  cta: {
    marginTop: 22,
    backgroundColor: PURPLE,
    borderRadius: 12,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  ctaNote: { fontSize: 12, color: LIGHT, textAlign: 'center', marginTop: 6 },

  resultBox: {
    height: 220,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E7DDFB',
    backgroundColor: '#FBF9FF',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  resultTitle: { fontSize: 14, fontWeight: '700', color: DARK },
  resultSub: { fontSize: 12.5, color: LIGHT },
  resultActions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BORDER,
  },
  actionOff: { backgroundColor: '#F6F6F6' },
  actionText: { fontSize: 13, fontWeight: '600', color: LIGHT },

  disclaimer: { flexDirection: 'row', gap: 6, marginTop: 14, alignItems: 'flex-start' },
  disclaimerText: { flex: 1, fontSize: 12, color: LIGHT, lineHeight: 17 },

  footer: { paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#EEEEEE' },
  footerBtn: {
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: DARK,
    alignItems: 'center',
  },
  footerBtnText: { fontSize: 15, fontWeight: '700', color: DARK },
});
