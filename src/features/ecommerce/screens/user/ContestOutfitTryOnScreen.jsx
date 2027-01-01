import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Image, ActivityIndicator, Alert, Modal } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as aiApi from '../../../../api/endpoints/aiCustomer';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import { showToast } from '../../toast';
import { LightHeader, PURPLE, PURPLE_SOFT } from './fashionContestUserUi';

// Virtual Try-On for a contest at a store with NO products: the customer's own outfit photo (taken in the
// store) + their photo -> the AI look. The picture is saved against this store on the server, and
// "Continue" takes it to Contest Entry Details where it can be submitted (or swapped for another from the
// gallery). Credits are confirmed first and only charged once the picture exists.
const newKey = () => `tryon-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
const cr = (n) => `${n} Credit${n === 1 ? '' : 's'}`;

export default function ContestOutfitTryOnScreen() {
  const navigation = useNavigation();
  const { orgId, id, title, outfit, person, stallNumber, outfitName, d2i, contest } = useRoute().params || {};
  const insets = useSafeAreaInsets();
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { id, url, used, left }
  const [confirmOpen, setConfirmOpen] = useState(false);
  const key = useRef(null);

  const refresh = useCallback(() => aiApi.getPlans(undefined, undefined, { contestId: id, orgId }).then((r) => { setInfo(r.data); return r.data; }).catch(() => null), [id, orgId]);
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));
  // the store's credit grants are spent first, then the customer's own pools
  const balance = info?.usable_total ?? info?.balance?.total;
  const perTry = info?.credits_per_try || 1;

  const askGenerate = () => {
    if (busy) return;
    if (info && !(balance > 0)) {
      showToast('You are out of credits. Pick a plan to continue.');
      return navigation.navigate('VirtualTryOnPlans', { productName: 'Store outfit', contestId: id, orgId });
    }
    setConfirmOpen(true);
  };

  const generate = async () => {
    setConfirmOpen(false);
    if (busy) return;
    setBusy(true);
    const before = balance;
    if (!key.current) key.current = newKey();
    try {
      const out = await contestApi.outfitTryOn({ contestId: id, orgId, outfit, photo: person, requestKey: key.current });
      if (!out?.result_image_url || !out?.id) throw new Error('The server replied without an image.');
      key.current = null;
      const fresh = await refresh();
      const after = fresh?.usable_total ?? fresh?.balance?.total;
      const used = out.cached === true || before == null || after == null ? 0 : Math.max(before - after, 0);
      setResult({ id: out.id, url: out.result_image_url, used: used || (out.cached === true ? 0 : perTry), left: after ?? (before != null ? before - perTry : null) });
    } catch (e) {
      // The same key is kept, so tapping Generate again returns the picture the server already made (no second charge).
      if (e.status === 402) {
        showToast('You are out of credits. Pick a plan to continue.');
        navigation.navigate('VirtualTryOnPlans', { productName: 'Store outfit', contestId: id, orgId });
      } else {
        Alert.alert('Try-on failed', e.message || 'Please try again.');
      }
    }
    setBusy(false);
  };

  const goSubmit = () => {
    // Dress 2 Impress: the look goes to the new Saved List (then Submit / Your Performance), not the old entry form.
    if (d2i && contest) return navigation.navigate('D2ISaved', { contest, justMadeId: result.id });
    return navigation.navigate('UserContestSubmit', {
      orgId, id, title, method: 'virtual_tryon', productName: outfitName || 'Store outfit', tryonResultId: result.id, photoUri: result.url,
      stallNumber, outfitName, d2i, contest,
      creditsUsed: result.used, creditsLeft: result.left,
    });
  };

  // ---- result ----
  if (result) {
    return (
      <View style={styles.container}>
        <LightHeader title="Your AI Try-On" subtitle={title} />
        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 110 }]}>
          <View style={styles.resultBox}>
            <Image source={{ uri: result.url }} style={styles.resultImg} resizeMode="cover" fadeDuration={0} />
            <View style={styles.aiBadge}>
              <Icon name="sparkles" size={12} color="#FFFFFF" />
              <Text style={styles.aiBadgeText}>AI Generated</Text>
            </View>
            <View style={styles.original}>
              <Image source={{ uri: outfit.uri }} style={styles.originalImg} />
              <Text style={styles.originalText}>Outfit</Text>
            </View>
          </View>
          <View style={styles.genCard}>
            <View style={styles.flex}>
              <Text style={styles.genName}>Store outfit</Text>
              <Text style={styles.genSub}>AI Try-On Generated · {cr(result.used)} Used</Text>
            </View>
            {result.left != null ? (
              <View style={styles.remain}>
                <Text style={styles.remainLabel}>Remaining</Text>
                <Text style={styles.remainNum}>{result.left}</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.twoBtns}>
            <TouchableOpacity style={styles.outBtn} activeOpacity={0.85} onPress={() => navigation.goBack()}>
              <Text style={styles.outBtnText}>Try Another Outfit</Text>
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

  // ---- review the two photos, then generate ----
  return (
    <View style={styles.container}>
      <LightHeader title="Ready to Try" subtitle={title} />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 110 }]}>
        <Text style={styles.lead}>We'll show how this outfit looks on you.</Text>
        <View style={styles.pair}>
          <View style={styles.pairCol}>
            <Image source={{ uri: outfit?.uri }} style={styles.pairImg} resizeMode="cover" />
            <Text style={styles.pairLabel}>Store outfit</Text>
          </View>
          <Icon name="add" size={26} color={PURPLE} />
          <View style={styles.pairCol}>
            <Image source={{ uri: person?.uri }} style={styles.pairImg} resizeMode="cover" />
            <Text style={styles.pairLabel}>You</Text>
          </View>
        </View>
        <TouchableOpacity style={[styles.outBtn, { marginTop: 16 }]} activeOpacity={0.85} onPress={() => navigation.goBack()} disabled={busy}>
          <Text style={styles.outBtnText}>Change Photos</Text>
        </TouchableOpacity>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity style={[styles.cta, busy && styles.ctaOff]} activeOpacity={0.9} onPress={askGenerate} disabled={busy}>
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
            <View style={styles.sheetIcon}><Icon name="sparkles" size={26} color={PURPLE} /></View>
            <Text style={styles.sheetTitle}>Use {cr(perTry)} for this try-on?</Text>
            <Text style={styles.sheetSub}>Credits are deducted only after your try-on is generated successfully.</Text>
            <View style={styles.sheetBox}>
              <View style={styles.sheetRow}><Text style={styles.sheetLabel}>Available Credits</Text><Text style={styles.sheetVal}>{balance ?? '-'}</Text></View>
              <View style={[styles.sheetRow, styles.sheetLast]}>
                <Text style={styles.sheetLabel}>Credits After Try-On</Text>
                <Text style={[styles.sheetVal, { color: PURPLE }]}>{balance != null ? Math.max(balance - perTry, 0) : '-'}</Text>
              </View>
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
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  flex: { flex: 1 },
  body: { padding: 16 },
  lead: { fontSize: 14, color: '#7D6F70', textAlign: 'center', marginTop: 4 },
  pair: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 18 },
  pairCol: { flex: 1, alignItems: 'center' },
  pairImg: { width: '100%', aspectRatio: 0.75, borderRadius: 16, backgroundColor: PURPLE_SOFT },
  pairLabel: { fontSize: 13, fontWeight: '800', color: '#2B1A1F', marginTop: 8 },
  twoBtns: { flexDirection: 'row', gap: 10, marginTop: 14 },
  outBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: PURPLE, borderRadius: 12, paddingVertical: 12, backgroundColor: '#FFFFFF' },
  outBtnText: { color: PURPLE, fontSize: 13.5, fontWeight: '800' },
  resultBox: { backgroundColor: '#F1E3E7', borderRadius: 18 },
  resultImg: { width: '100%', height: 380, borderRadius: 18, backgroundColor: '#F1E3E7' },
  aiBadge: { position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: PURPLE, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4 },
  aiBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  original: { position: 'absolute', right: 10, bottom: 10, backgroundColor: '#FFFFFF', borderRadius: 10, padding: 4, alignItems: 'center', borderWidth: 1, borderColor: '#E6CFD6' },
  originalImg: { width: 52, height: 66, borderRadius: 6 },
  originalText: { fontSize: 10.5, fontWeight: '800', color: PURPLE, marginTop: 3 },
  genCard: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, backgroundColor: '#F3E6EA', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#F3E6EA' },
  genName: { fontSize: 16, fontWeight: '800', color: '#2B1A1F' },
  genSub: { fontSize: 12, fontWeight: '700', color: '#4E7D5B', marginTop: 4 },
  remain: { alignItems: 'flex-end' },
  remainLabel: { fontSize: 11, color: '#7D6F70' },
  remainNum: { fontSize: 16, fontWeight: '800', color: '#2B1A1F', marginTop: 2 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#F3E6EA' },
  cta: { alignItems: 'center', justifyContent: 'center', backgroundColor: PURPLE, borderRadius: 14, paddingVertical: 16 },
  ctaOff: { opacity: 0.6 },
  ctaText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  busyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  backdropTap: { flex: 1 },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 18 },
  sheetIcon: { alignSelf: 'center', width: 56, height: 56, borderRadius: 28, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: '#2B1A1F', textAlign: 'center', marginTop: 12 },
  sheetSub: { fontSize: 13, color: '#7D6F70', textAlign: 'center', marginTop: 6 },
  sheetBox: { marginTop: 16, marginBottom: 16, backgroundColor: '#F3E6EA', borderRadius: 14, borderWidth: 1, borderColor: '#F3E6EA', paddingHorizontal: 14 },
  sheetRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3E6EA' },
  sheetLast: { borderBottomWidth: 0 },
  sheetLabel: { fontSize: 14, color: '#7D6F70' },
  sheetVal: { fontSize: 14.5, fontWeight: '800', color: '#2B1A1F' },
  sheetCancel: { alignItems: 'center', paddingVertical: 14 },
  sheetCancelText: { fontSize: 14, fontWeight: '700', color: '#7D6F70' },
});
