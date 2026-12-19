import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, StatusBar, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import { showToast } from '../../toast';
import OutfitPhotoModal from './OutfitPhotoModal';
import { PURPLE, PURPLE_SOFT } from './fashionContestUserUi';

// Participate, step 1: pick HOW (Virtual Try-On / Shop Visit / Try & Buy). The products for the
// chosen method are picked on the next page (ContestProductsScreen).
const METHODS = [
  { key: 'virtual_tryon', icon: 'sparkles-outline', title: 'Virtual Try-On', text: 'Try contest outfits using your photo and AI.' },
  { key: 'shop_visit', icon: 'storefront-outline', title: 'Shop Visit', text: 'Visit the shop, try the outfit and upload your photo.' },
  { key: 'try_and_buy', icon: 'bag-handle-outline', title: 'Try & Buy', text: 'Book an outfit for home trial and upload your photo.' },
];

export default function ContestParticipateScreen() {
  const navigation = useNavigation();
  const { orgId, id, title, prize, when, entries, virtualTryOn } = useRoute().params || {};
  // Virtual Try-On is a method only when Super Admin has it on for this store type (Feature Access)
  // (and, for an exhibition contest, the exhibition has it on too). Try & Buy is offered in both modes.
  const insets = useSafeAreaInsets();
  const [method, setMethod] = useState(null);
  const [outfitOpen, setOutfitOpen] = useState(false);
  // How many products this store has for the contest. null = still loading, undefined = could not tell
  // (then everything behaves as before). 0 = a store with no products: only Virtual Try-On is offered,
  // using the customer's own outfit photo.
  const [productCount, setProductCount] = useState(null);
  useEffect(() => {
    let live = true;
    contestApi.listProducts(id, orgId)
      .then((r) => { if (live) setProductCount((r.data?.products || []).length); })
      .catch(() => { if (live) setProductCount(undefined); });
    return () => { live = false; };
  }, [id, orgId]);
  const noProducts = productCount === 0;
  const methods = METHODS.filter((m) => {
    if (m.key === 'virtual_tryon' && virtualTryOn === false) return false;
    return !noProducts || m.key === 'virtual_tryon';
  });
  useEffect(() => { if (noProducts && methods.length === 1) setMethod('virtual_tryon'); }, [noProducts, methods.length]);

  const next = () => {
    if (!method) return showToast('Choose how you want to participate');
    if (noProducts && method === 'virtual_tryon') return setOutfitOpen(true);
    navigation.navigate('UserContestProducts', { orgId, id, title, method });
  };
  // Already made a look for this store before: go straight to the gallery of those images.
  const onUseGallery = () => {
    setOutfitOpen(false);
    navigation.navigate('UserContestSubmit', { orgId, id, title, method: 'virtual_tryon', productName: 'Store outfit', outfitFlow: true, openGallery: true });
  };
  const onOutfitPhotos = ({ outfit, person }) => {
    setOutfitOpen(false);
    navigation.navigate('UserContestOutfitTryOn', { orgId, id, title, outfit, person });
  };

  const sub = [when, entries != null ? `${entries} ${entries === 1 ? 'entry' : 'entries'}` : null].filter(Boolean).join(' · ');

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <TouchableOpacity style={styles.back} activeOpacity={0.8} onPress={() => navigation.goBack()}>
          <Icon name="chevron-back" size={22} color="#1F2937" />
        </TouchableOpacity>
        <View style={styles.flex}>
          <Text style={styles.headerTitle}>Participate in Contest</Text>
          <Text style={styles.headerSub} numberOfLines={1}>{title || 'Fashion Contest'}</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 100 }]}>
        <View style={styles.banner}>
          <Text style={styles.bannerTitle} numberOfLines={2}>{title}</Text>
          {prize ? (
            <View style={styles.prizePill}>
              <Icon name="trophy-outline" size={13} color="#7A4B00" />
              <Text style={styles.prizeText}>Win {prize}</Text>
            </View>
          ) : null}
          {sub ? <Text style={styles.bannerSub}>{sub}</Text> : null}
        </View>

        <Text style={styles.section}>Choose How You Want to Participate</Text>
        {productCount === null ? <ActivityIndicator color={PURPLE} style={{ marginTop: 24 }} /> : null}
        {noProducts && !methods.length ? (
          <Text style={styles.methodText}>Virtual Try-On is not available for this store right now.</Text>
        ) : null}
        {productCount === null ? null : methods.map((m) => {
          const on = method === m.key;
          return (
            <TouchableOpacity key={m.key} style={[styles.method, on && styles.methodOn]} activeOpacity={0.85} onPress={() => setMethod(m.key)}>
              <View style={[styles.methodIcon, on && styles.methodIconOn]}>
                <Icon name={m.icon} size={22} color={on ? '#FFFFFF' : PURPLE} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.methodTitle}>{m.title}</Text>
                <Text style={styles.methodText}>{m.text}</Text>
              </View>
              <Icon name={on ? 'radio-button-on' : 'radio-button-off'} size={24} color={on ? PURPLE : '#C9C2E3'} />
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity style={[styles.cta, (!method || productCount === null) && styles.ctaOff]} activeOpacity={0.9} onPress={next} disabled={productCount === null}>
          <Text style={styles.ctaText}>Continue</Text>
        </TouchableOpacity>
      </View>
      <OutfitPhotoModal visible={outfitOpen} onClose={() => setOutfitOpen(false)} onContinue={onOutfitPhotos} onUseGallery={onUseGallery} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12, backgroundColor: '#FFFFFF' },
  back: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: '#E5E7EB', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#1F2937' },
  headerSub: { fontSize: 12, color: '#6B7280', marginTop: 1 },
  body: { padding: 16 },
  banner: { backgroundColor: '#4A1FB8', borderRadius: 18, padding: 18, minHeight: 110, justifyContent: 'flex-end' },
  bannerTitle: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  prizePill: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: '#FFD64D', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginTop: 8 },
  prizeText: { fontSize: 12, fontWeight: '800', color: '#7A4B00' },
  bannerSub: { fontSize: 12.5, color: '#E4DAFF', marginTop: 8 },
  section: { fontSize: 20, fontWeight: '800', color: '#111827', marginTop: 22, marginBottom: 14 },
  method: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#F8F5FF', borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1.5, borderColor: '#ECE6FA' },
  methodOn: { borderColor: PURPLE, backgroundColor: PURPLE_SOFT },
  methodIcon: { width: 48, height: 48, borderRadius: 12, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  methodIconOn: { backgroundColor: PURPLE },
  methodTitle: { fontSize: 15.5, fontWeight: '800', color: '#1F2937' },
  methodText: { fontSize: 12.5, color: '#6B7280', marginTop: 3, lineHeight: 17 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#ECE6FA' },
  cta: { alignItems: 'center', justifyContent: 'center', backgroundColor: PURPLE, borderRadius: 14, paddingVertical: 16 },
  ctaOff: { opacity: 0.5 },
  ctaText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
