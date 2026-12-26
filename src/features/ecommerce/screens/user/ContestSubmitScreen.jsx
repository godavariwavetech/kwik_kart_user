import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Image, TextInput, ActivityIndicator, Alert, Modal } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import * as tryBuyApi from '../../../../api/endpoints/tryBuy';
import { resolveImage } from '../../imageUrl';
import { removeBooking } from '../../contestBookings';
import { showToast } from '../../toast';
import { PurpleHeader, LightHeader, PURPLE, PURPLE_SOFT, fmtDate } from './fashionContestUserUi';

// Participate, last step -- Submit to Contest. What goes in depends on the method chosen:
//   virtual_tryon  the try-on picture just made (params.photoUri, a server URL; nothing to pick)
//   shop_visit     a photo of the look taken in the shop, required now
//   try_and_buy    one of the customer's Try & Buy requests at this store + a photo of the look --
//                  the photo is OPTIONAL here: the product takes time to be delivered and tried
//                  on, so everything else (product, booking, caption, terms) can be saved now and
//                  the photo added later (resumeEntryId mode below), once it's actually arrived.
// The store reviews the entry before others can vote on it (unless the contest auto-approves).
//
// resumeEntryId (params): finishing an 'awaiting_photo' try_and_buy entry from a previous visit --
// product/booking/caption/terms are already locked in server-side, this screen then only needs
// the photo (contestApi.addEntryPhoto), reached from "Add photo" on My entries (Scoreboard screen).
const PICK = { mediaType: 'photo', maxWidth: 1600, maxHeight: 1600, quality: 0.8 };
const LABEL = { virtual_tryon: 'Virtual Try-On', shop_visit: 'Shop Visit', try_and_buy: 'Try & Buy' };

export default function ContestSubmitScreen() {
  const navigation = useNavigation();
  const p = useRoute().params || {};
  const { orgId, id, title, method, productId, productName, vendorId, photoUri, remaining, resumeEntryId, tryonResultId } = p;
  // Virtual Try-On for a store with no products: the picture is one from the customer's own gallery (by id).
  const outfitFlow = method === 'virtual_tryon' && !productId && (!!tryonResultId || !!p.outfitFlow);
  const [picked, setPicked] = useState(tryonResultId ? { id: tryonResultId, url: photoUri } : null);
  // Stall number + outfit name for that entry: they arrive from the outfit-photos screen; when the customer
  // reuses an earlier try-on image from the gallery they are typed here. Both are required.
  const [stallNumber, setStallNumber] = useState(p.stallNumber || '');
  const [outfitName, setOutfitName] = useState(p.outfitName || '');
  const outfitDetailsOk = !outfitFlow || (stallNumber.trim().length > 0 && outfitName.trim().length > 0);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [gallery, setGallery] = useState(null); // null = loading
  const [galleryErr, setGalleryErr] = useState(null);
  useEffect(() => { if (p.openGallery) openGallery(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const openGallery = () => {
    setGalleryOpen(true);
    setGallery(null);
    setGalleryErr(null);
    contestApi.tryOnGallery(id, orgId).then((r) => setGallery(r.data?.images || [])).catch((e) => { setGallery([]); setGalleryErr(e.message || 'Could not load your images'); });
  };
  const isResume = !!resumeEntryId;
  const insets = useSafeAreaInsets();
  const [photo, setPhoto] = useState(null);
  const user = useSelector((s) => s.auth.user);
  // The name to announce if this entry wins -- prefilled from the account, editable.
  const [fullName, setFullName] = useState(user?.name || '');
  const [caption, setCaption] = useState('');
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [requests, setRequests] = useState(null); // Try & Buy requests at this store (try_and_buy only)
  const [requestId, setRequestId] = useState(p.requestId || null);

  useFocusEffect(
    useCallback(() => {
      if (isResume || method !== 'try_and_buy' || p.requestId) return;
      tryBuyApi
        .listRequests()
        .then((r) => {
          const mine = (r.data.requests || []).filter(
            // Exhibition contest: no store org (it spans several stalls), so the seller alone identifies the request.
            (x) => (!orgId || Number(x.org_id) === Number(orgId)) && Number(x.vendor_id) === Number(vendorId) && x.status !== 'cancelled',
          );
          setRequests(mine);
          setRequestId((cur) => cur || (mine[0] ? mine[0].id : null));
        })
        .catch((e) => {
          setRequests([]);
          showToast(e.message || 'Could not load your Try & Buy requests');
        });
    }, [isResume, method, orgId, vendorId, p.requestId]),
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

  const shown = method === 'virtual_tryon' ? resolveImage(outfitFlow ? picked?.url : photoUri) : photo?.uri;
  const needsRequest = !isResume && method === 'try_and_buy';
  // try_and_buy's photo can be added later -- virtual_tryon already has one (shown is always
  // true for it) and shop_visit is photographed on the spot, so only try_and_buy is deferrable.
  // The entry is only saved with its photo, for every method (a Try & Buy customer reaches this
  // screen after the product is delivered, with the booking already chosen).
  const photoRequired = true;
  const ready = isResume
    ? (!!photo?.uri && !busy)
    : (!photoRequired || !!shown) && fullName.trim().length >= 2 && terms && (!needsRequest || !!requestId) && outfitDetailsOk && !busy;

  // A duplicate 409 for a draft the customer already started (submit's own dup check) -- offer to
  // jump straight into finishing it instead of a dead-end "already entered" message.
  const goToDraftResume = (entryId) =>
    Alert.alert(
      'Already started',
      "You already started this entry. Add your photo now, or come back later once you've tried the product.",
      [
        { text: 'Add photo now', onPress: () => navigation.replace('UserContestSubmit', { orgId, id, title, resumeEntryId: entryId, productName }) },
        { text: 'Later', style: 'cancel', onPress: () => navigation.replace('UserContestLeaderboard', { orgId, id, title }) },
      ],
    );

  const submitPhotoOnly = async () => {
    if (!photo?.uri) return showToast('Add a photo of your look');
    setBusy(true);
    try {
      const entry = await contestApi.addEntryPhoto(resumeEntryId, photo);
      navigation.replace('UserContestSuccess', { orgId, id, title, entry });
    } catch (e) {
      Alert.alert('Could not save your photo', e.message || 'Please try again.');
    }
    setBusy(false);
  };

  const submit = async () => {
    if (isResume) return submitPhotoOnly();
    if (photoRequired && !shown) return showToast(method === 'virtual_tryon' ? 'Make your try-on first' : 'Add a photo of your look');
    if (needsRequest && !requestId) return showToast('Pick your Try & Buy request');
    if (outfitFlow && !stallNumber.trim()) return showToast('Enter the stall number');
    if (outfitFlow && !outfitName.trim()) return showToast('Enter the stall name');
    if (fullName.trim().length < 2) return showToast('Enter your name');
    if (!terms) return showToast('Please agree to the terms to enter');
    setBusy(true);
    try {
      const entry = await contestApi.submitEntry({
        contestId: id,
        orgId,
        method,
        productId,
        caption: caption.trim(),
        participantName: fullName.trim(),
        photo: method === 'virtual_tryon' ? null : photo,
        sourceRefId: needsRequest ? requestId : null,
        resultImageUrl: method === 'virtual_tryon' && !outfitFlow ? photoUri : null,
        tryonResultId: outfitFlow ? picked?.id : null,
        stallNumber: outfitFlow ? stallNumber.trim() : null,
        outfitName: outfitFlow ? outfitName.trim() : null,
      });
      if (method === 'try_and_buy') removeBooking(requestId, productId);
      if (remaining?.length) {
        // Try & Buy contest booking with several products: enter the next one with the same booking.
        const [next, ...rest] = remaining;
        navigation.replace('UserContestSubmit', { orgId, id, title, method, requestId, remaining: rest, ...next });
        return;
      }
      // Dress 2 Impress: carry on to Your Performance instead of the plain success page.
      if (p.d2i && p.contest) { navigation.replace('D2IPerformance', { contest: p.contest, entry }); return; }
      navigation.replace('UserContestSuccess', { orgId, id, title, entry, productName, method });
    } catch (e) {
      if (e.status === 409) {
        if (e.payload?.awaiting_photo) goToDraftResume(e.payload.entry_id);
        // Already approved/pending entry: nothing to fix here, take them to the scoreboard.
        else Alert.alert('Already entered', e.message, [{ text: 'View scoreboard', onPress: () => navigation.replace('UserContestLeaderboard', { orgId, id, title }) }, { text: 'OK' }]);
      } else {
        Alert.alert('Could not submit', e.message || 'Please try again.');
      }
    }
    setBusy(false);
  };

  // Virtual Try-On: the "Contest Entry Details" layout (the look is already made).
  if (method === 'virtual_tryon' && !isResume) {
    const named = !!user?.name?.trim();
    return (
      <View style={styles.vContainer}>
        <LightHeader title="Contest Entry Details" subtitle={title || 'Fashion Contest'} />
        <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 100 }]} keyboardShouldPersistTaps="handled">
          <View style={styles.vSummary}>
            {shown ? <Image source={{ uri: shown }} style={styles.vImg} resizeMode="cover" /> : <View style={styles.vImg} />}
            <View style={styles.flex1}>
              <Text style={styles.vTitle} numberOfLines={2}>{title}</Text>
              <Text style={styles.vOutfit} numberOfLines={1}>Outfit: {productName}</Text>
              {p.creditsUsed != null ? (
                <View style={styles.vPill}>
                  <Icon name="logo-bitcoin" size={12} color="#8C5A69" />
                  <Text style={styles.vPillText}>{p.creditsUsed} Credit{p.creditsUsed === 1 ? '' : 's'} Used</Text>
                </View>
              ) : null}
              {p.creditsLeft != null ? <Text style={styles.vLeft}>Remaining credits: {p.creditsLeft}</Text> : null}
            </View>
          </View>

          {outfitFlow ? (
            <TouchableOpacity style={styles.vGalleryBtn} activeOpacity={0.85} onPress={openGallery}>
              <Icon name="images-outline" size={18} color={PURPLE} />
              <Text style={styles.vGalleryText}>Upload Image · choose from my Try-Ons</Text>
            </TouchableOpacity>
          ) : null}

          {outfitFlow ? (
            <View style={styles.vInfo}>
              <View style={styles.vRow}>
                <Text style={styles.vLabel}>Stall number <Text style={styles.req}>*</Text></Text>
                <TextInput style={styles.vNameInput} value={stallNumber} onChangeText={setStallNumber} placeholder="e.g. A-12" placeholderTextColor="#B3A6A1" maxLength={30} autoCapitalize="characters" />
              </View>
              <View style={[styles.vRow, styles.vRowLast]}>
                <Text style={styles.vLabel}>Stall name <Text style={styles.req}>*</Text></Text>
                <TextInput style={styles.vNameInput} value={outfitName} onChangeText={setOutfitName} placeholder="Stall name" placeholderTextColor="#B3A6A1" maxLength={100} autoCapitalize="words" />
              </View>
            </View>
          ) : null}

          <View style={styles.vInfo}>
            <View style={styles.vRow}>
              <Text style={styles.vLabel}>Customer name</Text>
              {named ? (
                <View style={styles.vLocked}>
                  <Text style={styles.vVal}>{user.name.trim()}</Text>
                  <Icon name="lock-closed-outline" size={12} color="#B3A6A1" />
                </View>
              ) : (
                <TextInput style={styles.vNameInput} value={fullName} onChangeText={setFullName} placeholder="Your name" placeholderTextColor="#B3A6A1" maxLength={100} />
              )}
            </View>
            <View style={[styles.vRow, styles.vRowLast]}>
              <Text style={styles.vLabel}>Contest ID</Text>
              <Text style={styles.vVal}>FC-{id}</Text>
            </View>
          </View>

          <Text style={styles.vSection}>Add a Caption</Text>
          <View style={styles.vCaption}>
            <TextInput
              style={styles.vCaptionInput}
              value={caption}
              onChangeText={setCaption}
              placeholder="Say something about your look"
              placeholderTextColor="#B3A6A1"
              maxLength={150}
              multiline
            />
            <Text style={styles.vCount}>{caption.length}/150</Text>
          </View>

          <TouchableOpacity style={styles.vAgree} activeOpacity={0.8} onPress={() => setTerms((v) => !v)}>
            <Icon name={terms ? 'checkbox' : 'square-outline'} size={22} color={PURPLE} />
            <Text style={styles.checkText}>I agree to the contest rules and allow my photo to be displayed to contest members for voting.</Text>
          </TouchableOpacity>
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
          <TouchableOpacity style={[styles.cta, !ready && styles.ctaOff]} activeOpacity={0.9} onPress={submit} disabled={busy}>
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.ctaText}>Submit Entry</Text>}
          </TouchableOpacity>
        </View>

        <Modal visible={galleryOpen} transparent animationType="slide" onRequestClose={() => setGalleryOpen(false)}>
          <View style={styles.gBackdrop}>
            <TouchableOpacity style={styles.gTap} activeOpacity={1} onPress={() => setGalleryOpen(false)} />
            <View style={[styles.gSheet, { paddingBottom: insets.bottom + 14 }]}>
              <View style={styles.gGrab} />
              <Text style={styles.gTitle}>Your Virtual Try-Ons</Text>
              <Text style={styles.gSub}>Only pictures made with Virtual Try-On for this store can be entered.</Text>
              {gallery === null ? (
                <ActivityIndicator color={PURPLE} style={{ marginVertical: 40 }} />
              ) : gallery.length === 0 ? (
                <View style={styles.gEmpty}>
                  <Icon name="images-outline" size={34} color="#B3A6A1" />
                  <Text style={styles.gEmptyText}>{galleryErr || 'No Virtual Try-On images for this store yet.'}</Text>
                </View>
              ) : (
                <ScrollView contentContainerStyle={styles.gGrid} showsVerticalScrollIndicator={false}>
                  {gallery.map((g) => {
                    const on = picked?.id === g.id;
                    return (
                      <TouchableOpacity
                        key={g.id}
                        style={[styles.gCell, on && styles.gCellOn, g.used && { opacity: 0.45 }]}
                        activeOpacity={0.85}
                        disabled={g.used}
                        onPress={() => { setPicked({ id: g.id, url: g.result_image_url }); setGalleryOpen(false); }}
                      >
                        <Image source={{ uri: resolveImage(g.result_image_url) }} style={styles.gImg} resizeMode="cover" />
                        {on ? <View style={styles.gTick}><Icon name="checkmark" size={14} color="#FFFFFF" /></View> : null}
                        {g.used ? <View style={styles.gUsed}><Text style={styles.gUsedText}>Entered</Text></View> : null}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <PurpleHeader title={isResume ? 'Add your photo' : 'Submit to Contest'} subtitle={title || 'Fashion Contest'} />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 100 }]} keyboardShouldPersistTaps="handled">
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{isResume ? (productName || 'Entry') : `${LABEL[method] || 'Entry'} · ${productName}`}</Text>
        </View>
        {isResume ? (
          <Text style={[styles.muted, { marginTop: 10 }]}>
            Your Try & Buy booking for this is already in. Add a photo of you in the outfit to finish the entry.
          </Text>
        ) : null}

        {needsRequest && !p.requestId ? (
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

        <Text style={styles.section}>Your contest photo{!photoRequired ? ' (optional for now)' : ''}</Text>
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
        {!photoRequired && !shown ? (
          <Text style={styles.muted}>
            Haven't received the product yet? Skip this for now -- you can add the photo later from My entries on the Scoreboard screen, once you've tried it on.
          </Text>
        ) : null}

        {!isResume ? (
          <>
            <Text style={styles.section}>Your name</Text>
            <TextInput
              style={styles.nameInput}
              value={fullName}
              onChangeText={setFullName}
              placeholder="Full name"
              placeholderTextColor="#B3A6A1"
              maxLength={100}
              autoCapitalize="words"
            />
            <Text style={styles.muted}>This name is used to announce the winners, if you win.</Text>

            <Text style={styles.section}>Caption (optional)</Text>
            <TextInput
              style={styles.input}
              value={caption}
              onChangeText={setCaption}
              placeholder="Say something about your look"
              placeholderTextColor="#B3A6A1"
              maxLength={300}
              multiline
            />

            <TouchableOpacity style={styles.check} activeOpacity={0.8} onPress={() => setTerms((v) => !v)}>
              <Icon name={terms ? 'checkbox' : 'square-outline'} size={22} color={PURPLE} />
              <Text style={styles.checkText}>
                I agree to the contest rules and terms, and that my photo can be shown to the store's members for voting once the store approves it.
              </Text>
            </TouchableOpacity>
          </>
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity style={[styles.cta, !ready && styles.ctaOff]} activeOpacity={0.9} onPress={submit} disabled={busy}>
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.ctaText}>{isResume ? 'Submit photo' : !photoRequired && !shown ? 'Save entry (add photo later)' : 'Submit entry'}</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3E6EA' },
  vContainer: { flex: 1, backgroundColor: '#F4ECDF' },
  vGalleryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1.5, borderColor: PURPLE, borderRadius: 12, paddingVertical: 12, marginTop: 12, backgroundColor: '#FFFFFF' },
  req: { color: '#B3402F' },
  vGalleryText: { color: PURPLE, fontSize: 13.5, fontWeight: '700' },
  gBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  gTap: { flex: 1 },
  gSheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 10, maxHeight: '75%' },
  gGrab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#F3E6EA', marginBottom: 12 },
  gTitle: { fontSize: 18, fontWeight: '700', color: '#2B1A1F' },
  gSub: { fontSize: 12.5, color: '#7D6F70', marginTop: 3, marginBottom: 12 },
  gGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingBottom: 8 },
  gCell: { width: '31%', aspectRatio: 0.75, borderRadius: 12, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent', backgroundColor: PURPLE_SOFT },
  gCellOn: { borderColor: PURPLE },
  gImg: { width: '100%', height: '100%' },
  gTick: { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: PURPLE, alignItems: 'center', justifyContent: 'center' },
  gUsed: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(43,26,31,0.65)', paddingVertical: 3, alignItems: 'center' },
  gUsedText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '700' },
  gEmpty: { alignItems: 'center', paddingVertical: 36, gap: 8 },
  gEmptyText: { fontSize: 13, color: '#7D6F70', textAlign: 'center' },
  vSummary: { flexDirection: 'row', gap: 12, backgroundColor: '#F3E6EA', borderRadius: 18, padding: 12, borderWidth: 1, borderColor: '#F3E6EA' },
  vImg: { width: 78, height: 100, borderRadius: 12, backgroundColor: PURPLE_SOFT },
  vTitle: { fontSize: 17, fontWeight: '700', color: '#2B1A1F' },
  vOutfit: { fontSize: 12.5, color: '#7D6F70', marginTop: 4 },
  vPill: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', backgroundColor: '#BD96A1', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, marginTop: 8 },
  vPillText: { fontSize: 11.5, fontWeight: '700', color: '#8C5A69' },
  vLeft: { fontSize: 12, color: '#7D6F70', marginTop: 6 },
  vInfo: { marginTop: 14, borderRadius: 16, borderWidth: 1, borderColor: '#F3E6EA', backgroundColor: '#FFFFFF', paddingHorizontal: 14 },
  vRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#F3E6EA' },
  vRowLast: { borderBottomWidth: 0 },
  vLabel: { fontSize: 13, color: '#7D6F70' },
  vVal: { fontSize: 14, fontWeight: '700', color: '#2B1A1F' },
  vLocked: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  vNameInput: { minWidth: 140, textAlign: 'right', fontSize: 14, fontWeight: '700', color: '#2B1A1F', padding: 0 },
  vSection: { fontSize: 15, fontWeight: '700', color: '#2B1A1F', marginTop: 18, marginBottom: 8 },
  vCaption: { borderWidth: 1.5, borderColor: PURPLE, borderRadius: 16, padding: 12, minHeight: 96 },
  vCaptionInput: { fontSize: 14, color: '#2B1A1F', minHeight: 56, textAlignVertical: 'top', padding: 0 },
  vCount: { textAlign: 'right', fontSize: 11.5, color: '#7D6F70', marginTop: 4 },
  vAgree: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: '#F3E6EA', borderRadius: 14, padding: 12, marginTop: 14 },
  body: { padding: 16 },
  badge: { alignSelf: 'flex-start', backgroundColor: PURPLE_SOFT, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  badgeText: { color: PURPLE, fontWeight: '700', fontSize: 12.5 },
  flex1: { flex: 1 },
  nameInput: { backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#F3E6EA', padding: 12, color: '#2B1A1F', fontSize: 14, marginBottom: 6 },
  explain: { flexDirection: 'row', gap: 12, backgroundColor: PURPLE_SOFT, borderRadius: 16, padding: 14, marginTop: 16 },
  explainTitle: { fontSize: 14.5, fontWeight: '700', color: '#2B1A1F' },
  explainText: { fontSize: 13, color: '#7D6F70', lineHeight: 20, marginTop: 6 },
  section: { fontSize: 14, fontWeight: '700', color: '#2B1A1F', marginTop: 16, marginBottom: 8 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, borderWidth: 1, borderColor: '#F3E6EA' },
  muted: { fontSize: 13, color: '#7D6F70', lineHeight: 19 },
  outline: { marginTop: 12, borderWidth: 1.5, borderColor: PURPLE, borderRadius: 14, paddingVertical: 11, alignItems: 'center' },
  outlineText: { color: PURPLE, fontWeight: '700', fontSize: 14 },
  reqRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  reqText: { fontSize: 14, color: '#2B1A1F', fontWeight: '600' },
  photo: { height: 300, borderRadius: 18, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1.5, borderColor: '#F3E6EA', borderStyle: 'dashed' },
  photoImg: { width: '100%', height: '100%' },
  photoText: { color: PURPLE, fontWeight: '700', marginTop: 8 },
  change: { color: PURPLE, fontWeight: '700', fontSize: 13, textAlign: 'center', marginTop: 10 },
  input: { backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#F3E6EA', padding: 12, minHeight: 70, textAlignVertical: 'top', color: '#2B1A1F', fontSize: 14 },
  check: { flexDirection: 'row', gap: 10, marginTop: 18, alignItems: 'flex-start' },
  checkText: { flex: 1, fontSize: 12.5, color: '#7D6F70', lineHeight: 18 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#F3E6EA' },
  cta: { alignItems: 'center', justifyContent: 'center', backgroundColor: PURPLE, borderRadius: 16, paddingVertical: 15 },
  ctaOff: { opacity: 0.5 },
  ctaText: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '700' },
});
