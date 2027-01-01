import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image, TextInput, Platform, PermissionsAndroid, Modal, Alert, ScrollView } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import * as contestApi from '../../api/endpoints/fashionContestCustomer';
import { downloadImage } from '../ecommerce/components/AiImageActions';
import { resolveImage } from '../ecommerce/imageUrl';
import Skeleton from '../../components/ui/Skeleton';
import { showToast } from '../ecommerce/toast';
import { goPlans } from './D2IInfo';
import { D, loadPhoto, savePhoto } from './d2i';
import { PrimaryButton } from './D2IUi';
import { isOwnImage } from './useEntered';

const PICK = { mediaType: 'photo', includeBase64: false, maxWidth: 1600, maxHeight: 1600, quality: 0.85 };

// Opens the camera or gallery and hands the picked photo to onChange.
async function pickPhoto(onChange, { camera, useCamera } = {}) {
  const done = (r) => {
    if (r?.didCancel) return;
    if (r?.errorCode) return showToast(r.errorMessage || 'Could not open the camera or gallery');
    const a = r?.assets?.[0];
    if (a?.uri) onChange({ uri: a.uri, name: a.fileName || 'photo.jpg', type: a.type || 'image/jpeg' });
  };
  if (!useCamera) return done(await launchImageLibrary(PICK));
  if (Platform.OS === 'android') {
    const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
    if (ok !== PermissionsAndroid.RESULTS.GRANTED) return showToast('Camera permission is needed');
  }
  done(await launchCamera({ ...PICK, saveToPhotos: false, ...(camera ? { cameraType: camera } : {}) }));
}
function askPhoto(onChange, camera) {
  Alert.alert('Add a photo', 'Choose where to get it', [
    { text: 'Camera', onPress: () => pickPhoto(onChange, { camera, useCamera: true }) },
    { text: 'Gallery', onPress: () => pickPhoto(onChange, { camera }) },
    { text: 'Cancel', style: 'cancel' },
  ]);
}

// A contest with no catalogue: the visitor adds the outfit they like, their own photo, then
// tries it on; or picks one of their saved try-on images to submit. Same screens / credits / entry rules as the app's
// existing "store outfit" Virtual Try-On.
const newKey = () => `d2i-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

// A contest with no catalogue. The visitor adds the outfit and their own photo here; Try It On
// opens the credits check; Generate makes the look on this same screen, then Save / Try Another / Participate.
// Participate opens the Dress 2 Impress Saved List (Submit to Contest -> Your Performance).
// credits: useContestCredits() of the contest page (one copy, so its header chip and this panel always agree).
export function EntryPanel({ navigation, contest, orgId, credits, entered = false }) {
  const userId = useSelector((st) => st.auth.user?.id);
  const [outfit, setOutfit] = useState(null);
  const [person, setPerson] = useState(null);
  const { info, balance, refresh: refreshPlans } = credits;
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { id, url } once generated
  const [downloaded, setDownloaded] = useState(false);
  const key = useRef(null);
  // This contest's try-ons; null until the first answer arrives (so "no try-ons" is not shown while loading).
  const [looks, setLooks] = useState(null);
  useFocusEffect(useCallback(() => {
    let live = true;
    contestApi.tryOnGallery(contest.id, orgId).then((r) => { if (live) setLooks((r.data?.images || []).filter((g) => isOwnImage(g.result_image_url, contest))); }).catch(() => { if (live) setLooks([]); });
    return () => { live = false; };
  }, [contest, orgId]));
  useEffect(() => { loadPhoto(userId).then((p) => { if (p) setPerson((cur) => cur || p); }); }, [userId]);
  const setMyPhoto = (p) => { setPerson(p); if (p) savePhoto(userId, p); };

  const perTry = info?.credits_per_try || 1;
  const plans = () => goPlans(navigation, contest);

  // Try It On: check the outfit and your photo, then show the credits (confirm step).
  const tryOn = () => {
    if (busy) return;
    if (!outfit) return showToast('Add the outfit you like from the stall');
    if (!person) return showToast('Add your own photo');
    if (info && !(balance > 0)) { showToast('You are out of credits. Pick a plan to continue.'); return plans(); }
    setConfirmOpen(true);
  };
  const generate = async () => {
    setConfirmOpen(false);
    if (busy) return;
    setBusy(true);
    if (!key.current) key.current = newKey();
    try {
      const out = await contestApi.outfitTryOn({ contestId: contest.id, orgId, outfit, photo: person, requestKey: key.current });
      if (!out?.result_image_url || !out?.id) throw new Error('The server replied without an image.');
      key.current = null;
      setResult({ id: out.id, url: out.result_image_url });
      setLooks((l) => [{ id: out.id, result_image_url: out.result_image_url }, ...(l || []).filter((x) => x.id !== out.id)]);
      setDownloaded(false);
      refreshPlans();
    } catch (e) {
      // The same key is kept, so Generate again returns the picture already made (no second charge).
      if (e.status === 402) { showToast('You are out of credits. Pick a plan to continue.'); plans(); }
      else Alert.alert('Try-on failed', e.message || 'Please try again.');
    }
    setBusy(false);
  };
  const save = async () => {
    if (!result) return showToast('Try on your look first');
    const ok = await downloadImage(result.url, 'dress2impress');
    if (ok) setDownloaded(true);
  };
  // Try Another: clear this try-on and the outfit, so a new outfit can be picked.
  const tryAnother = () => { setResult(null); setOutfit(null); setDownloaded(false); };
  const participate = () => {
    if (!result && !(looks || []).length) return showToast('Try on your look first');
    navigation.navigate('D2ISaved', { contest, justMadeId: result?.id || null });
  };
  const pickOutfit = () => askPhoto(setOutfit);
  const pickPerson = () => askPhoto(setMyPhoto, 'front');

  const strip = looks?.length ? (
    <View style={{ marginBottom: 12 }}>
      <Text style={s.topLabel}>Your try-ons</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {looks.map((g) => (
          <TouchableOpacity key={g.id} style={s.topThumb} onPress={() => navigation.navigate('D2ISaved', { contest, justMadeId: g.id })} activeOpacity={0.85} accessibilityLabel="Open this try-on">
            <Image source={{ uri: resolveImage(g.result_image_url) }} style={s.topThumbImg} resizeMode="cover" />
            {g.used ? <View style={s.topUsed}><Text style={s.topUsedText}>Entered</Text></View> : null}
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  ) : null;
  // Already entered: nothing left to upload, so only the try-ons they made are shown.
  if (entered) return <View style={{ marginTop: 6 }}>{strip}</View>;

  // Layout: one dashed box for the outfit (or the try-on once made), your photo chip, stall line, then Save / Try / Participate.
  return (
    <View style={{ marginTop: 6 }}>
      {/* Your try-ons for this contest, at the top. Tap one to see it in the Saved List; none yet -> the try-on plans. */}
      {looks === null ? (
        <Skeleton width="100%" height={90} radius={16} style={{ marginBottom: 12 }} />
      ) : looks.length ? (
        strip
      ) : (
        <TouchableOpacity style={s.noTry} onPress={plans} activeOpacity={0.85} accessibilityLabel="No try-ons yet, get try-on plans">
          <Icon name="images-outline" size={22} color={D.burgundy} />
          <View style={{ flex: 1 }}>
            <Text style={s.noTryTitle}>No try-ons yet</Text>
            <Text style={s.hint}>Tap to get try-on credits and make your first look.</Text>
          </View>
          <Icon name="chevron-forward" size={18} color={D.muted} />
        </TouchableOpacity>
      )}
      <View style={s.frame}>
        {/* Big picture: the generated look once made; until then the outfit picked from the stall */}
        {result ? (
          <Image source={{ uri: resolveImage(result.url) }} style={s.frameImg} resizeMode="cover" />
        ) : outfit ? (
          <TouchableOpacity style={s.frameImg} onPress={pickOutfit} activeOpacity={0.9} accessibilityLabel="Change outfit">
            <Image source={{ uri: outfit.uri }} style={s.frameImg} resizeMode="cover" />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={s.frameEmpty} onPress={pickOutfit} activeOpacity={0.85}>
            <Icon name="cloud-upload-outline" size={56} color={D.burgundy} />
            <Text style={s.dashTitle}>{'Upload your\nFavorite pick'}</Text>
            <Text style={s.dashFrom}>From the stall</Text>
          </TouchableOpacity>
        )}
        {result ? (
          <View style={s.aiTag}><Icon name="sparkles" size={12} color="#FFFFFF" /><Text style={s.aiTagText}>AI Generated</Text></View>
        ) : outfit ? (
          <View style={s.personTag}><Text style={s.personTagText}>Outfit</Text></View>
        ) : null}
        {/* Your photo, bottom-right */}
        <TouchableOpacity style={s.inset} onPress={pickPerson} activeOpacity={0.85} accessibilityLabel="Choose your photo">
          {person ? (
            <Image source={{ uri: person.uri }} style={s.insetImg} resizeMode="cover" />
          ) : (
            <View style={s.insetEmpty}><Icon name="add" size={30} color={D.burgundy} /></View>
          )}
          <Text style={s.insetLabel}>Your Photo</Text>
        </TouchableOpacity>
      </View>

      {/* Three buttons do not fit side by side next to the stall list: Try It On has its own row, Save / Try Another share one.
          What can't be used yet is dimmed. */}
      <TouchableOpacity style={[s.btn, s.btnWide, (busy || !!result) && s.btnOff]} onPress={tryOn} activeOpacity={0.85} disabled={busy || !!result}>
        <Icon name="sparkles-outline" size={18} color={D.burgundy} />
        <Text style={s.btnText} numberOfLines={1}>{busy ? 'Working…' : 'Try It On'}</Text>
      </TouchableOpacity>
      <View style={s.btns}>
        <TouchableOpacity style={[s.btn, !result && s.btnOff]} onPress={save} activeOpacity={0.85}>
          <Icon name={downloaded ? 'checkmark-circle' : 'download-outline'} size={17} color={D.burgundy} />
          <Text style={s.btnText} numberOfLines={1}>{downloaded ? 'Saved' : 'Save'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[s.btn, (busy || (!result && !outfit)) && s.btnOff]} onPress={tryAnother} activeOpacity={0.85} disabled={busy || (!result && !outfit)}>
          <Icon name="sync-outline" size={17} color={D.burgundy} />
          <Text style={s.btnText} numberOfLines={1} adjustsFontSizeToFit>Try Another</Text>
        </TouchableOpacity>
      </View>
      <PrimaryButton label="Participate" icon="crown-outline" onPress={participate} style={{ marginTop: 14 }} />

      <Modal visible={confirmOpen} transparent animationType="fade" onRequestClose={() => setConfirmOpen(false)}>
        <View style={s.backdrop}>
          <View style={s.sheet}>
            <Text style={s.sheetTitle}>Use {perTry} credit{perTry === 1 ? '' : 's'} for this try-on?</Text>
            <Text style={s.sheetSub}>Credits are deducted only after your try-on is generated successfully.</Text>
            <View style={s.creditBox}>
              <View style={s.cRow}><Text style={s.cLabel}>Virtual Try-On credits</Text><Text style={s.cVal}>{balance ?? '-'}</Text></View>
              <View style={s.cRow}><Text style={s.cLabel}>After this try-on</Text><Text style={s.cVal}>{balance != null ? Math.max(balance - perTry, 0) : '-'}</Text></View>
            </View>
            <PrimaryButton label="Generate" icon="creation" onPress={generate} style={{ alignSelf: 'stretch', marginTop: 14 }} />
            <TouchableOpacity onPress={() => setConfirmOpen(false)} style={{ padding: 12 }}><Text style={s.cancel}>Cancel</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// Shown once the visitor has an entry in this contest: the standings, with their own entry highlighted.
export function LeaderboardBlock({ navigation, contest, orgId }) {
  const [data, setData] = useState(null);
  useFocusEffect(useCallback(() => {
    let live = true;
    contestApi.getLeaderboard(contest.id, orgId).then((r) => { if (live) setData(r.data); }).catch(() => { if (live) setData({ mine: [], leaderboard: [] }); });
    return () => { live = false; };
  }, [contest.id, orgId]));
  if (!data) return <View style={{ marginTop: 22, gap: 8 }}><Skeleton width="100%" height={56} radius={14} /><Skeleton width="100%" height={56} radius={14} /></View>;
  if (!(data.mine || []).length) return null; // not participated: no leaderboard here
  const board = data.leaderboard || [];
  const crown = ['#D9A52B', '#9AA0A6', '#B87333'];
  return (
    <View style={{ marginTop: 22 }}>
      <View style={s.lbHead}>
        <Text style={s.secTitle}>Leaderboard</Text>
        <TouchableOpacity onPress={() => navigation.navigate('UserContestLeaderboard', { orgId, id: contest.id, title: contest.title })}><Text style={s.link}>View all</Text></TouchableOpacity>
      </View>
      {board.length === 0 ? <Text style={s.hint}>Your entry is under review. It joins the leaderboard once approved.</Text> : (
        <View style={{ gap: 8, marginTop: 8 }}>
          {board.slice(0, 5).map((b, i) => (
            <View key={b.entry_id} style={[s.lb, b.is_mine && s.lbMine]}>
              {i < 3 ? <MaterialCommunityIcons name="crown" size={24} color={crown[i]} style={{ width: 28 }} /> : <Text style={s.rank}>{b.rank}</Text>}
              {b.photo_url ? <Image source={{ uri: resolveImage(b.photo_url) }} style={s.lbImg} /> : <View style={[s.lbImg, { backgroundColor: D.tint }]} />}
              <Text style={s.lbName} numberOfLines={1}>{b.is_mine ? 'You' : b.user_name}</Text>
              <Text style={s.lbVotes}>{b.votes_count} votes</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  topLabel: { fontSize: 16, fontWeight: '800', color: D.ink, marginBottom: 8 },
  topThumb: { width: 78, height: 100, borderRadius: 14, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  topThumbImg: { width: '100%', height: '100%' },
  topUsed: { position: 'absolute', left: 5, bottom: 5, backgroundColor: 'rgba(43,26,31,0.72)', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  topUsedText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  noTry: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: D.tint2, borderRadius: 16, padding: 14, marginBottom: 12 },
  noTryTitle: { fontSize: 15, fontWeight: '800', color: D.ink },
  frame: { height: 400, borderRadius: 22, overflow: 'hidden', backgroundColor: '#F4E4E8' },
  frameImg: { width: '100%', height: '100%' },
  frameEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 150 },
  personTag: { position: 'absolute', left: 14, top: 14, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 7 },
  personTagText: { color: D.burgundy, fontWeight: '800', fontSize: 13 },
  inset: { position: 'absolute', right: 14, bottom: 14, width: 108, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#F1D8DE', padding: 6, alignItems: 'center' },
  insetImg: { width: 96, height: 104, borderRadius: 11 },
  insetEmpty: { width: 96, height: 104, borderRadius: 11, borderWidth: 1.5, borderStyle: 'dashed', borderColor: D.rose, backgroundColor: '#FBEDF0', alignItems: 'center', justifyContent: 'center' },
  insetLabel: { color: D.burgundy, fontWeight: '800', fontSize: 14, marginTop: 6, marginBottom: 2 },
  dashEmpty: { alignItems: 'center', justifyContent: 'center', paddingTop: 44, paddingBottom: 124 },
  dashTitle: { fontSize: 20, fontWeight: '700', color: D.deep, textAlign: 'center', lineHeight: 27, marginTop: 14 },
  dashFrom: { fontSize: 15, fontWeight: '700', color: D.burgundy, marginTop: 8 },
  dashImg: { width: '100%', height: 310, borderRadius: 16, backgroundColor: '#FFFFFF' },
  dashX: { position: 'absolute', top: 18, right: 18, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(43,26,31,0.6)', alignItems: 'center', justifyContent: 'center' },
  photoChip: { position: 'absolute', right: 16, bottom: 16, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: D.border, paddingLeft: 10, paddingRight: 18, paddingVertical: 10, shadowColor: D.burgundy, shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  photoChipImg: { width: 64, height: 64, borderRadius: 14 },
  photoChipIcon: { width: 64, height: 64, borderRadius: 14, backgroundColor: D.tint, alignItems: 'center', justifyContent: 'center' },
  photoChipText: { color: D.burgundy, fontWeight: '800', fontSize: 17 },
  resultCard: { backgroundColor: D.tint, borderRadius: 22, padding: 8, borderWidth: 1, borderColor: D.border },
  resultImg: { width: '100%', height: 340, borderRadius: 16, backgroundColor: '#FFFFFF' },
  aiTag: { position: 'absolute', left: 16, top: 16, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: D.burgundy, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  aiTagText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  creditRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: D.tint, borderRadius: 16, padding: 14, marginTop: 12 },
  resultName: { fontSize: 15, fontWeight: '800', color: D.ink },
  remain: { fontSize: 20, fontWeight: '800', color: D.ink },
  btns2: {},
  sheet: { backgroundColor: '#FFFFFF', borderRadius: 22, padding: 22, marginHorizontal: 18, alignItems: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(43,26,31,0.55)', justifyContent: 'center' },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: D.ink, textAlign: 'center' },
  sheetSub: { fontSize: 12.5, color: D.muted, textAlign: 'center', marginTop: 6 },
  creditBox: { alignSelf: 'stretch', backgroundColor: D.tint2, borderRadius: 14, padding: 12, marginTop: 14 },
  cRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  cLabel: { color: D.muted, fontSize: 13.5 },
  cVal: { color: D.ink, fontWeight: '800', fontSize: 14 },
  cancel: { color: D.muted, fontWeight: '700' },
  lead: { fontSize: 13.5, color: D.muted, lineHeight: 20, marginBottom: 4 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: D.border, padding: 14, marginTop: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  num: { width: 26, height: 26, borderRadius: 13, backgroundColor: D.burgundy, alignItems: 'center', justifyContent: 'center' },
  numText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  title: { fontSize: 15, fontWeight: '800', color: D.ink },
  hint: { fontSize: 12, color: D.muted, marginTop: 1 },
  previewBox: { marginTop: 10, height: 180, borderRadius: 14, backgroundColor: D.tint2, overflow: 'hidden' },
  preview: { width: '100%', height: '100%' },
  x: { position: 'absolute', top: 8, right: 8, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(43,26,31,0.7)', alignItems: 'center', justifyContent: 'center' },
  btns: { flexDirection: 'row', gap: 10, marginTop: 10 },
  btn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, borderWidth: 1.5, borderColor: D.burgundy, paddingVertical: 11, paddingHorizontal: 8, backgroundColor: '#FFFFFF' },
  btnWide: { flex: 0, marginTop: 14, paddingVertical: 13, backgroundColor: D.tint2 },
  btnOff: { opacity: 0.45 },
  btnText: { flexShrink: 1, color: D.burgundy, fontWeight: '800', fontSize: 13.5 },
  input: { marginTop: 10, backgroundColor: D.paper, borderRadius: 12, borderWidth: 1, borderColor: D.border, paddingHorizontal: 12, paddingVertical: 11, color: D.ink, fontSize: 14 },
  secTitle: { fontSize: 17, fontWeight: '800', color: D.ink },
  thumb: { width: 92, height: 120, borderRadius: 14, overflow: 'hidden', backgroundColor: D.tint },
  thumbImg: { width: '100%', height: '100%' },
  thumbTag: { position: 'absolute', left: 6, right: 6, bottom: 6, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 99, paddingVertical: 3, alignItems: 'center' },
  thumbTagText: { fontSize: 11, fontWeight: '800', color: D.burgundy },
  lbHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  link: { color: D.burgundy, fontWeight: '800', fontSize: 13.5 },
  lb: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: D.border, padding: 8 },
  lbMine: { borderColor: D.burgundy, backgroundColor: D.tint2 },
  rank: { width: 28, textAlign: 'center', fontWeight: '800', color: D.muted },
  lbImg: { width: 42, height: 42, borderRadius: 21 },
  lbName: { flex: 1, fontWeight: '700', color: D.ink },
  lbVotes: { fontWeight: '800', color: D.burgundy, fontSize: 12.5 },
});
