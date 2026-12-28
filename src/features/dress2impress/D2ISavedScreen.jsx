import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image, FlatList, Dimensions, ActivityIndicator, Modal, TextInput, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import * as contestApi from '../../api/endpoints/fashionContestCustomer';
import { resolveImage } from '../ecommerce/imageUrl';
import { showToast } from '../ecommerce/toast';
import PremiumEmpty from '../../components/ui/PremiumEmpty';
import { D, SERIF, ctxOf, loadSaved } from './d2i';
import useEntered, { isOwnImage, showAlreadyIn } from './useEntered';
import { D2IHeader, PrimaryButton, Wave } from './D2IUi';

const W = Dimensions.get('window').width;
const CARD_W = Math.min(W - 120, 300);

// "Your Saved List": every look the customer generated for this contest (the server's gallery, so nothing is lost),
// carrying the outfit it was made from when this phone knows it. "Submit to Contest" opens the existing entry form.
export default function D2ISavedScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { contest, justMadeId, stallNumber, outfitName } = route.params || {};
  const userId = useSelector((s) => s.auth.user?.id);
  const { id, orgId } = useMemo(() => ctxOf(contest || {}), [contest]);
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [index, setIndex] = useState(0);
  const listRef = useRef(null);

  const load = useCallback(async () => {
    setError(null);
    const local = await loadSaved(userId, id);
    const byId = {};
    local.forEach((l) => { byId[String(l.resultId)] = l; });
    try {
      const r = await contestApi.tryOnGallery(id, orgId);
      const server = (r.data?.images || []).filter((g) => isOwnImage(g.result_image_url, contest));
      const merged = server.map((g) => ({ ...(byId[String(g.id)] || {}), resultId: g.id, url: g.result_image_url, used: !!g.used, productBrand: g.product_brand || null, productCode: g.product_code || null }));
      // A look this phone just made but the gallery doesn't list yet (e.g. a slow reply) is still shown.
      local.forEach((l) => { if (!merged.some((m) => String(m.resultId) === String(l.resultId)) && l.resultId) merged.push({ ...l, used: false }); });
      setItems(merged);
      const at = justMadeId ? merged.findIndex((m) => String(m.resultId) === String(justMadeId)) : 0;
      setIndex(at > 0 ? at : 0);
      if (at > 0) setTimeout(() => { try { listRef.current?.scrollToIndex({ index: at, animated: false }); } catch { /* not laid out yet */ } }, 60);
    } catch (e) {
      // Offline or the gallery failed: fall back to what this phone saved.
      setItems(local.map((l) => ({ ...l, used: false })));
      setError(e.message || 'Could not refresh your saved looks');
    }
  }, [id, orgId, userId, justMadeId, contest]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const go = (i) => {
    if (!items?.length) return;
    const n = Math.max(0, Math.min(items.length - 1, i));
    setIndex(n);
    try { listRef.current?.scrollToIndex({ index: n, animated: true }); } catch { /* ignore */ }
  };

  const cur = items?.[index];
  const user = useSelector((s) => s.auth.user);
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  // The look made on this phone just now (its stall details, if typed, were passed along).
  const mine = !!justMadeId && !!cur && String(cur.resultId) === String(justMadeId);
  const nameOk = (user?.name || '').trim().length >= 2;
  // Stall details are optional: an outfit look asks for them in a small form before it enters.
  const [stallOpen, setStallOpen] = useState(false);
  const [stallNo, setStallNo] = useState(stallNumber || '');
  const [stallNm, setStallNm] = useState(outfitName || '');
  // Product and outfit looks both enter straight from here (the name and the terms are needed).
  const direct = nameOk;
  const enter = async (extra) => {
    setBusy(true);
    try {
      const common = { contestId: id, orgId, method: 'virtual_tryon', participantName: user.name.trim(), caption: '' };
      const entry = cur.productId
        ? await contestApi.submitEntry({ ...common, productId: cur.productId, resultImageUrl: cur.url })
        : await contestApi.submitEntry({ ...common, tryonResultId: cur.resultId, ...extra });
      setStallOpen(false);
      navigation.replace('D2ISuccess', { contest, entry });
    } catch (e) {
      showToast(e.message || 'Could not submit your entry');
      setBusy(false);
    }
  };
  // One entry per person: a second try shows the scoreboard instead.
  const { check } = useEntered(contest);
  const submit = async () => {
    if (!cur) return showToast('Generate a look first');
    if (busy) return;
    setBusy(true);
    const already = await check();
    setBusy(false);
    if (already) return showAlreadyIn(navigation, contest);
    if (cur.used) return showToast('This look is already entered in the contest');
    if (direct) {
      if (!terms) return showToast('Please agree to the terms to enter');
      // An outfit look: the optional stall form first, then it enters.
      if (!cur.productId) return setStallOpen(true);
      return enter({});
    }
    const base = { orgId, id, title: contest.title, method: 'virtual_tryon', photoUri: cur.url, d2i: true, contest, ...(mine && stallNumber ? { stallNumber, outfitName } : {}) };
    // An outfit we know (made from a stall's product here) enters as that product; any other earlier try-on enters as
    // a gallery picture (the form then asks for its stall number and name, as it always has).
    if (cur.productId) navigation.navigate('UserContestSubmit', { ...base, productId: cur.productId, productName: cur.productName, productImage: cur.productImage });
    else navigation.navigate('UserContestSubmit', { ...base, productName: 'Store outfit', outfitFlow: true, tryonResultId: cur.resultId });
  };

  return (
    <View style={styles.page}>
      <D2IHeader onBack={() => navigation.goBack()} paddingTop={insets.top + 6}
        right={<TouchableOpacity onPress={() => navigation.navigate('MyNotifications')} accessibilityLabel="Notifications"><Icon name="notifications-outline" size={25} color={D.ink} /></TouchableOpacity>} />
      <Text style={styles.title}>Your Saved List</Text>

      {items === null ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={D.burgundy} size="large" /></View>
      ) : items.length === 0 ? (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <PremiumEmpty icon="images-outline" title="No saved looks yet" text={error || 'Try on an outfit and it will be saved here for the contest.'} cta="Try an outfit" onPress={() => navigation.goBack()} />
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <View style={styles.stage}>
            <TouchableOpacity style={styles.nav} onPress={() => go(index - 1)} disabled={index === 0} accessibilityLabel="Previous">
              <View style={[styles.navBtn, index === 0 && { opacity: 0.4 }]}><Icon name="chevron-back" size={20} color={D.ink} /></View>
              <Text style={styles.navText}>Previous</Text>
            </TouchableOpacity>
            <FlatList
              ref={listRef}
              data={items}
              keyExtractor={(x) => String(x.resultId)}
              horizontal
              pagingEnabled
              snapToInterval={CARD_W}
              decelerationRate="fast"
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0, width: CARD_W }}
              getItemLayout={(_, i) => ({ length: CARD_W, offset: CARD_W * i, index: i })}
              onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / CARD_W))}
              onScrollToIndexFailed={() => {}}
              renderItem={({ item }) => (
                <View style={{ width: CARD_W }}>
                  <View style={styles.card}>
                    <Image source={{ uri: resolveImage(item.url) }} style={styles.img} resizeMode="cover" fadeDuration={0} />
                    {item.used ? <View style={styles.used}><Text style={styles.usedText}>Entered</Text></View> : null}
                  </View>
                </View>
              )}
            />
            <TouchableOpacity style={styles.nav} onPress={() => go(index + 1)} disabled={index >= items.length - 1} accessibilityLabel="Next">
              <View style={[styles.navBtn, index >= items.length - 1 && { opacity: 0.4 }]}><Icon name="chevron-forward" size={20} color={D.ink} /></View>
              <Text style={styles.navText}>Next</Text>
            </TouchableOpacity>
          </View>
          {cur?.productBrand || cur?.productCode ? (
            <View style={styles.brandBox}>
              {cur.productBrand ? <Text style={styles.brandName} numberOfLines={1}>{cur.productBrand}</Text> : null}
              {cur.productCode ? <Text style={styles.brandNo} numberOfLines={1}>Brand no. {cur.productCode}</Text> : null}
            </View>
          ) : cur?.productName ? <Text style={styles.caption} numberOfLines={1}>{cur.productName}</Text> : null}
          <View style={styles.dots}>
            {items.slice(0, 8).map((x, i) => <View key={String(x.resultId)} style={[styles.dot, i === index && styles.dotOn]} />)}
          </View>
          {/* Every saved look, above the submit button; the selected one is highlighted. */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.thumbs} contentContainerStyle={styles.thumbsRow}>
            {items.map((x, i) => (
              <TouchableOpacity key={String(x.resultId)} onPress={() => go(i)} activeOpacity={0.85} accessibilityLabel={`Look ${i + 1}`} style={[styles.thumb, i === index && styles.thumbOn]}>
                <Image source={{ uri: resolveImage(x.url) }} style={styles.thumbImg} resizeMode="cover" />
              </TouchableOpacity>
            ))}
          </ScrollView>
          <View style={{ paddingHorizontal: 22, marginTop: 18 }}>
            {direct ? (
              <TouchableOpacity style={styles.terms} onPress={() => setTerms((t) => !t)} activeOpacity={0.8}>
                <Icon name={terms ? 'checkbox' : 'square-outline'} size={22} color={terms ? D.burgundy : D.muted} />
                <Text style={styles.termsText}>I agree to the contest rules and allow my photo to be displayed to contest members for voting.</Text>
              </TouchableOpacity>
            ) : null}
            <PrimaryButton label="Submit to Contest" icon="crown-outline" onPress={submit} busy={busy} />
          </View>
        </View>
      )}
      <Modal visible={stallOpen} transparent animationType="fade" onRequestClose={() => setStallOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Brand details</Text>
            <Text style={styles.sheetSub}>Optional. Tell the organisers the brand of this outfit.</Text>
            <TextInput style={styles.input} value={stallNm} onChangeText={setStallNm} placeholder="Brand name (optional)" placeholderTextColor="#B3A6A1" maxLength={100} autoCapitalize="words" />
            <TextInput style={styles.input} value={stallNo} onChangeText={setStallNo} placeholder="Brand number (optional)" placeholderTextColor="#B3A6A1" maxLength={30} autoCapitalize="characters" />
            <PrimaryButton label="Submit to Contest" icon="crown-outline" busy={busy} onPress={() => enter({ stallNumber: stallNo.trim() || undefined, outfitName: stallNm.trim() || undefined })} style={{ alignSelf: 'stretch', marginTop: 14 }} />
            <TouchableOpacity onPress={() => setStallOpen(false)} style={{ padding: 12 }}><Text style={styles.cancel}>Cancel</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
      <Wave height={64 + insets.bottom} />
    </View>
  );
}

const styles = StyleSheet.create({
  brandBox: { alignItems: 'center', marginTop: 12 },
  brandName: { fontSize: 18, fontWeight: '800', color: D.ink },
  brandNo: { fontSize: 13, color: D.muted, marginTop: 2 },
  backdrop: { flex: 1, backgroundColor: 'rgba(43,26,31,0.55)', justifyContent: 'center' },
  sheet: { backgroundColor: '#FFFFFF', borderRadius: 22, padding: 22, marginHorizontal: 18 },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: D.ink, textAlign: 'center' },
  sheetSub: { fontSize: 12.5, color: D.muted, textAlign: 'center', marginTop: 6, marginBottom: 10 },
  input: { backgroundColor: D.cream, borderRadius: 14, borderWidth: 1, borderColor: D.border, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: D.ink, marginTop: 10 },
  cancel: { color: D.muted, fontWeight: '700', textAlign: 'center' },
  page: { flex: 1, backgroundColor: D.paper },
  terms: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 14 },
  termsText: { flex: 1, color: D.ink, fontSize: 12.5, lineHeight: 17 },
  title: { ...SERIF, fontSize: 31, fontWeight: '700', color: D.deep, textAlign: 'center', marginTop: 8, marginBottom: 16 },
  stage: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  nav: { width: 58, alignItems: 'center', gap: 4 },
  navBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: D.white, alignItems: 'center', justifyContent: 'center', shadowColor: D.ink, shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  navText: { fontSize: 11.5, color: D.muted, fontWeight: '600' },
  card: { marginHorizontal: 6, borderRadius: 28, backgroundColor: D.white, padding: 6, shadowColor: D.burgundy, shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 5 },
  img: { width: '100%', aspectRatio: 0.68, borderRadius: 22, backgroundColor: D.tint },
  used: { position: 'absolute', left: 16, bottom: 16, backgroundColor: 'rgba(43,26,31,0.75)', borderRadius: 99, paddingHorizontal: 12, paddingVertical: 5 },
  usedText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  caption: { textAlign: 'center', color: D.ink, fontWeight: '700', fontSize: 14, marginTop: 14, paddingHorizontal: 24 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 7, marginTop: 12 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#EBC9D1' },
  dotOn: { backgroundColor: D.burgundy },
  thumbs: { flexGrow: 0, flexShrink: 0, marginTop: 14, minHeight: 80 },
  thumbsRow: { paddingHorizontal: 22, gap: 10 },
  thumb: { width: 58, height: 72, borderRadius: 14, overflow: 'hidden', borderWidth: 2.5, borderColor: 'transparent', opacity: 0.55 },
  thumbOn: { borderColor: D.burgundy, opacity: 1 },
  thumbImg: { width: '100%', height: '100%' },
});
