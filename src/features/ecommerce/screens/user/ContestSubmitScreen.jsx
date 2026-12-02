import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Image, TextInput, ActivityIndicator, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import * as tryBuyApi from '../../../../api/endpoints/tryBuy';
import { resolveImage } from '../../imageUrl';
import { showToast } from '../../toast';
import { PurpleHeader, PURPLE, PURPLE_SOFT, fmtDate } from './fashionContestUserUi';

// Participate, last step -- Submit to Contest. What goes in depends on the method chosen:
//   virtual_tryon  the try-on picture just made (params.photoUri, a server URL; nothing to pick)
//   shop_visit     a photo of the look taken in the shop
//   try_and_buy    one of the customer's Try & Buy requests at this store + a photo of the look
// The store reviews the entry before others can vote on it.
const PICK = { mediaType: 'photo', maxWidth: 1600, maxHeight: 1600, quality: 0.8 };
const LABEL = { virtual_tryon: 'Virtual Try-On', shop_visit: 'Shop Visit', try_and_buy: 'Try & Buy' };

export default function ContestSubmitScreen() {
  const navigation = useNavigation();
  const p = useRoute().params || {};
  const { orgId, id, title, method, productId, productName, vendorId, photoUri, remaining } = p;
  const insets = useSafeAreaInsets();
  const [photo, setPhoto] = useState(null);
  const [caption, setCaption] = useState('');
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [requests, setRequests] = useState(null); // Try & Buy requests at this store (try_and_buy only)
  const [requestId, setRequestId] = useState(p.requestId || null);

  useFocusEffect(
    useCallback(() => {
      if (method !== 'try_and_buy') return;
      tryBuyApi
        .listRequests()
        .then((r) => {
          const mine = (r.data.requests || []).filter(
            (x) => Number(x.org_id) === Number(orgId) && Number(x.vendor_id) === Number(vendorId) && x.status !== 'cancelled',
          );
          setRequests(mine);
          setRequestId((cur) => cur || (mine[0] ? mine[0].id : null));
        })
        .catch((e) => {
          setRequests([]);
          showToast(e.message || 'Could not load your Try & Buy requests');
        });
    }, [method, orgId, vendorId]),
  );

  const onAsset = (res) => {
    if (res?.didCancel) return;
    if (res?.errorCode) return showToast(res.errorMessage || 'Could not open the camera or gallery');
    const a = res?.assets?.[0];
    if (a?.uri) setPhoto({ uri: a.uri, name: a.fileName, type: a.type });
  };
  const pickPhoto = () =>
    Alert.alert('Your look', 'Add a clear, full-length photo of you in the outfit.', [
      { text: 'Take a photo', onPress: async () => onAsset(await launchCamera({ ...PICK, saveToPhotos: false })) },
      { text: 'Choose from gallery', onPress: async () => onAsset(await launchImageLibrary(PICK)) },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const shown = method === 'virtual_tryon' ? resolveImage(photoUri) : photo?.uri;
  const needsRequest = method === 'try_and_buy';
  const ready = !!shown && terms && (!needsRequest || !!requestId) && !busy;

  const submit = async () => {
    if (!shown) return showToast(method === 'virtual_tryon' ? 'Make your try-on first' : 'Add a photo of your look');
    if (needsRequest && !requestId) return showToast('Pick your Try & Buy request');
    if (!terms) return showToast('Please agree to the terms to enter');
    setBusy(true);
    try {
      const entry = await contestApi.submitEntry({
        contestId: id,
        orgId,
        method,
        productId,
        caption: caption.trim(),
        photo: method === 'virtual_tryon' ? null : photo,
        sourceRefId: needsRequest ? requestId : null,
        resultImageUrl: method === 'virtual_tryon' ? photoUri : null,
      });
      if (remaining?.length) {
        // Try & Buy contest booking with several products: enter the next one with the same booking.
        const [next, ...rest] = remaining;
        navigation.replace('UserContestSubmit', { orgId, id, title, method, requestId, remaining: rest, ...next });
        return;
      }
      navigation.replace('UserContestSuccess', { orgId, id, title, entry });
    } catch (e) {
      if (e.status === 409) {
        // Already entered: nothing to fix here, take them to the scoreboard where their entry is.
        Alert.alert('Already entered', e.message, [{ text: 'View scoreboard', onPress: () => navigation.replace('UserContestLeaderboard', { orgId, id, title }) }, { text: 'OK' }]);
      } else {
        Alert.alert('Could not submit', e.message || 'Please try again.');
      }
    }
    setBusy(false);
  };

  return (
    <View style={styles.container}>
      <PurpleHeader title="Submit to Contest" subtitle={title || 'Fashion Contest'} />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 100 }]} keyboardShouldPersistTaps="handled">
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{LABEL[method] || 'Entry'} · {productName}</Text>
        </View>

        {needsRequest ? (
          <>
            <Text style={styles.section}>Your Try & Buy booking</Text>
            {requests === null ? (
              <ActivityIndicator color={PURPLE} style={{ marginVertical: 12 }} />
            ) : requests.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.muted}>You have no Try & Buy booking for this store yet. Book one for this product, then come back to enter.</Text>
                <TouchableOpacity style={styles.outline} activeOpacity={0.85} onPress={() => navigation.navigate('EcommerceProductDetail', { id: productId, openTry: true })}>
                  <Text style={styles.outlineText}>Book Try & Buy</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.card}>
                {requests.map((r) => (
                  <TouchableOpacity key={r.id} style={styles.reqRow} activeOpacity={0.8} onPress={() => setRequestId(r.id)}>
                    <Icon name={requestId === r.id ? 'radio-button-on' : 'radio-button-off'} size={20} color={PURPLE} />
                    <Text style={styles.reqText}>Request #{r.id}{r.i_ts ? ` · ${fmtDate(r.i_ts)}` : ''}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </>
        ) : null}

        <Text style={styles.section}>Your contest photo</Text>
        <TouchableOpacity style={styles.photo} activeOpacity={method === 'virtual_tryon' ? 1 : 0.85} onPress={method === 'virtual_tryon' ? undefined : pickPhoto}>
          {shown ? (
            <Image source={{ uri: shown }} style={styles.photoImg} resizeMode="cover" />
          ) : (
            <>
              <Icon name="camera-outline" size={40} color={PURPLE} />
              <Text style={styles.photoText}>Tap to add your photo</Text>
            </>
          )}
        </TouchableOpacity>
        {method !== 'virtual_tryon' && shown ? (
          <TouchableOpacity onPress={pickPhoto}><Text style={styles.change}>Change photo</Text></TouchableOpacity>
        ) : null}

        <Text style={styles.section}>Caption (optional)</Text>
        <TextInput
          style={styles.input}
          value={caption}
          onChangeText={setCaption}
          placeholder="Say something about your look"
          placeholderTextColor="#9CA3AF"
          maxLength={300}
          multiline
        />

        <TouchableOpacity style={styles.check} activeOpacity={0.8} onPress={() => setTerms((v) => !v)}>
          <Icon name={terms ? 'checkbox' : 'square-outline'} size={22} color={PURPLE} />
          <Text style={styles.checkText}>
            I agree to the contest rules and terms, and that my photo can be shown to the store's members for voting once the store approves it.
          </Text>
        </TouchableOpacity>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity style={[styles.cta, !ready && styles.ctaOff]} activeOpacity={0.9} onPress={submit} disabled={busy}>
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.ctaText}>Submit entry</Text>}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F5FC' },
  body: { padding: 16 },
  badge: { alignSelf: 'flex-start', backgroundColor: PURPLE_SOFT, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  badgeText: { color: PURPLE, fontWeight: '800', fontSize: 12.5 },
  section: { fontSize: 14, fontWeight: '800', color: '#1F2937', marginTop: 16, marginBottom: 8 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#ECE6FA' },
  muted: { fontSize: 13, color: '#6B7280', lineHeight: 19 },
  outline: { marginTop: 12, borderWidth: 1.5, borderColor: PURPLE, borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
  outlineText: { color: PURPLE, fontWeight: '800', fontSize: 14 },
  reqRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  reqText: { fontSize: 14, color: '#1F2937', fontWeight: '600' },
  photo: { height: 300, borderRadius: 16, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1.5, borderColor: '#DDD1FA', borderStyle: 'dashed' },
  photoImg: { width: '100%', height: '100%' },
  photoText: { color: PURPLE, fontWeight: '700', marginTop: 8 },
  change: { color: PURPLE, fontWeight: '800', fontSize: 13, textAlign: 'center', marginTop: 10 },
  input: { backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#ECE6FA', padding: 12, minHeight: 70, textAlignVertical: 'top', color: '#1F2937', fontSize: 14 },
  check: { flexDirection: 'row', gap: 10, marginTop: 18, alignItems: 'flex-start' },
  checkText: { flex: 1, fontSize: 12.5, color: '#4B5563', lineHeight: 18 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#ECE6FA' },
  cta: { alignItems: 'center', justifyContent: 'center', backgroundColor: PURPLE, borderRadius: 14, paddingVertical: 15 },
  ctaOff: { opacity: 0.5 },
  ctaText: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '800' },
});
