// AI Photo Studio sheet (designs AI06-AI10) for the seller's Add Product form.
//   pick     choose a photo + an AI action, see its credit cost and the balance after it
//   confirm  "Deduct N credits?" -- AI never runs without this explicit confirmation
//   short    not enough credits -> buy a pack / continue without AI / pick another action
//   working  generating (credits are taken by the server only after the images exist)
//   results  pick which generated images to add (or regenerate / discard)
// Credits and costs are decided by the SERVER (GET /my/vendor/ai/studio, POST .../photo-studio);
// the numbers here are only what it reported. Regenerate is a new paid action -> confirmed again.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Modal,
  ActivityIndicator,
  Alert,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../../toast';
import * as aiSellerApi from '../../../../api/endpoints/aiSeller';
import { AI_PURPLE, AI_PURPLE_SOFT, AI_GREEN, AI_RED, AI_DARK, AI_LIGHT, newAiRequestKey } from './aiStudioTheme';

const GAP = 10;
const GRID_W = (Dimensions.get('window').width - 32 - GAP) / 2;
const cr = (n) => `${n} credit${n === 1 ? '' : 's'}`;

// photos: [{ uri, ref }] (ref is handed back to onAddImages so the parent knows where a photo came from)
// onAddImages(urls, photo)  /  onBuy()  /  onClose()
export default function AiPhotoStudioSheet({ visible, photos, onClose, onAddImages, onBuy }) {
  const [info, setInfo] = useState(null);
  const [loadErr, setLoadErr] = useState(null);
  const [step, setStep] = useState('pick');
  const [photoIdx, setPhotoIdx] = useState(0);
  const [actionKey, setActionKey] = useState('model_shot');
  const [result, setResult] = useState(null); // { urls, used, before, after }
  const [picked, setPicked] = useState([]); // selected result indexes
  const requestKey = useRef(null);

  const load = useCallback(async () => {
    setLoadErr(null);
    try {
      const res = await aiSellerApi.getStudio();
      setInfo(res.data);
      return res.data;
    } catch (e) {
      setLoadErr(e.message || 'Could not load AI credits');
      return null;
    }
  }, []);

  // Fresh balance every time the sheet opens (e.g. back from buying a pack).
  useEffect(() => {
    if (visible) {
      setStep((s) => (s === 'working' ? s : 'pick'));
      load();
    }
  }, [visible, load]);

  const actions = info?.actions || [];
  const action = actions.find((a) => a.key === actionKey) || actions[0];
  const total = info?.balance?.total ?? 0;
  const cost = action?.credits || 0;
  const enough = total >= cost;
  const photo = photos[photoIdx] || photos[0];
  const cheapest = actions.length ? Math.min(...actions.map((a) => a.credits)) : 0;

  const close = () => {
    if (step === 'working') return;
    setStep('pick');
    setResult(null);
    onClose();
  };

  const proceed = () => {
    if (!photo) return showToast('Add a product photo first');
    if (!action) return;
    setStep(enough ? 'confirm' : 'short');
  };

  const generate = async () => {
    if (!photo || !action) return;
    const before = total;
    requestKey.current = newAiRequestKey(); // a new paid action (also for Regenerate)
    setStep('working');
    try {
      const out = await aiSellerApi.runPhotoStudio({ photoUri: photo.uri, action: action.key, requestKey: requestKey.current });
      setInfo((cur) => (cur ? { ...cur, balance: out.balance } : cur));
      setResult({ urls: out.urls, used: out.credits_used, before, after: out.balance.total });
      setPicked(out.urls.map((_, i) => i));
      setStep('results');
    } catch (e) {
      if (e.status === 402) {
        await load();
        setStep('short');
      } else {
        setStep('pick');
        Alert.alert('AI Photo Studio', e.message || 'Could not create the images. You have not been charged.');
      }
    }
  };

  const addSelected = () => {
    const urls = (result?.urls || []).filter((_, i) => picked.includes(i));
    if (!urls.length) return showToast('Select at least one image');
    onAddImages(urls, photo);
    setStep('pick');
    setResult(null);
    onClose();
  };

  const discard = () =>
    Alert.alert('Discard these images?', `Your ${cr(result?.used || 0)} have already been used.`, [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setStep('pick');
          setResult(null);
          onClose();
        },
      },
    ]);

  const buy = () => {
    setStep('pick');
    onBuy();
  };

  // ---------- results: full screen ----------
  if (visible && step === 'results' && result) {
    return (
      <Modal visible animationType="slide" onRequestClose={discard}>
        <SafeAreaView style={styles.full} edges={['top', 'bottom']}>
          <View style={styles.fullHeader}>
            <TouchableOpacity onPress={discard} hitSlop={10}>
              <Icon name="arrow-back" size={24} color={AI_DARK} />
            </TouchableOpacity>
            <Text style={styles.fullTitle}>AI Photo Studio</Text>
            <View style={styles.chip}>
              <Icon name="sparkles" size={12} color="#fff" />
              <Text style={styles.chipText}>{cr(result.after)}</Text>
            </View>
          </View>
          <ScrollView contentContainerStyle={styles.resBody}>
            <View style={styles.okBox}>
              <Icon name="checkmark" size={22} color={AI_GREEN} />
              <View style={styles.flex1}>
                <Text style={styles.okTitle}>
                  {result.urls.length} {action?.name?.toLowerCase() || 'image'}
                  {result.urls.length === 1 ? '' : 's'} ready
                </Text>
                <Text style={styles.okSub}>
                  {cr(result.used)} deducted · balance {result.before} → {result.after}
                </Text>
              </View>
            </View>

            <View style={styles.selectRow}>
              <Text style={styles.h2}>Select images to add</Text>
              <Text style={styles.muted}>{picked.length} selected</Text>
            </View>
            <View style={styles.grid}>
              {result.urls.map((url, i) => {
                const on = picked.includes(i);
                return (
                  <TouchableOpacity
                    key={`${url}-${i}`}
                    activeOpacity={0.9}
                    style={[styles.gridItem, on && styles.gridItemOn]}
                    onPress={() => setPicked((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]))}
                  >
                    <Image source={{ uri: url }} style={styles.gridImg} resizeMode="cover" />
                    <View style={[styles.gridCheck, on && styles.gridCheckOn]}>
                      {on ? <Icon name="checkmark" size={14} color="#fff" /> : null}
                    </View>
                    <View style={styles.aiBadge}>
                      <Icon name="sparkles" size={11} color="#fff" />
                      <Text style={styles.aiBadgeText}>AI</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {photo ? (
              <View style={styles.fromCard}>
                <Image source={{ uri: photo.uri }} style={styles.fromThumb} />
                <View style={styles.flex1}>
                  <Text style={styles.fromTitle}>Made from your photo</Text>
                  <Text style={styles.muted}>Your original photo stays in the product too</Text>
                </View>
              </View>
            ) : null}

            <TouchableOpacity style={styles.regen} activeOpacity={0.9} onPress={proceed}>
              <Icon name="refresh" size={18} color={AI_PURPLE} />
              <Text style={styles.regenText}>Regenerate · {cr(cost)}</Text>
            </TouchableOpacity>
          </ScrollView>
          <View style={styles.footer}>
            <TouchableOpacity style={styles.discardBtn} onPress={discard} activeOpacity={0.9}>
              <Text style={styles.discardText}>Discard</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.addBtn, !picked.length && styles.btnOff]}
              onPress={addSelected}
              activeOpacity={0.9}
            >
              <Text style={styles.addBtnText}>
                Add {picked.length} image{picked.length === 1 ? '' : 's'}
              </Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>
    );
  }

  // ---------- pick / confirm / short / working: bottom sheet ----------
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={styles.backdropTap} activeOpacity={1} onPress={close} />
        <View style={styles.sheet}>
          <View style={styles.handle} />

          {step === 'working' ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={AI_PURPLE} />
              <Text style={styles.workTitle}>Creating your {action?.name?.toLowerCase() || 'images'}…</Text>
              <Text style={styles.workSub}>
                This takes up to a minute. Please keep the app open. Credits are taken only when the images are ready.
              </Text>
            </View>
          ) : step === 'confirm' ? (
            <View style={styles.popup}>
              <View style={styles.popIcon}>
                <Icon name="sparkles" size={30} color={AI_PURPLE} />
              </View>
              <View style={styles.paidTag}>
                <Icon name="sparkles" size={12} color={AI_PURPLE} />
                <Text style={styles.paidTagText}>Paid AI feature</Text>
              </View>
              <Text style={styles.popTitle}>Deduct {cr(cost)}?</Text>
              <Text style={styles.popSub}>This AI feature is paid. Credits will be deducted from your balance.</Text>
              <View style={styles.sumBox}>
                <Row label="AI action" value={`${action?.name}${action?.images > 1 ? ` · ${action.images} images` : ''}`} bold />
                <Row label="Credits to deduct" value={cr(cost)} accent />
                <Row label="Balance" value={`${total} → ${total - cost} credits`} bold />
              </View>
              <View style={styles.safeRow}>
                <Icon name="shield-checkmark-outline" size={18} color={AI_GREEN} />
                <Text style={styles.safeText}>
                  Credits are deducted only after the images are generated successfully. You can still upload your own
                  photos instead.
                </Text>
              </View>
              <TouchableOpacity style={styles.primary} activeOpacity={0.9} onPress={generate}>
                <Icon name="sparkles" size={17} color="#fff" />
                <Text style={styles.primaryText}>Confirm & generate</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.plain} onPress={() => setStep('pick')}>
                <Text style={styles.plainText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          ) : step === 'short' ? (
            <View style={styles.popup}>
              <View style={[styles.popIcon, styles.popIconRed]}>
                <Icon name="wallet-outline" size={30} color={AI_RED} />
              </View>
              <Text style={styles.popTitle}>Not enough AI credits</Text>
              <Text style={styles.popSub}>
                Buy credits to continue, or choose a cheaper action. You can always publish with your own photos.
              </Text>
              <View style={[styles.sumBox, styles.sumBoxRed]}>
                <Row label={`${action?.name} needs`} value={cr(cost)} bold />
                <Row label="Your balance" value={cr(total)} red />
                <Row label="Short by" value={cr(Math.max(cost - total, 0))} red />
              </View>
              <TouchableOpacity style={styles.primary} activeOpacity={0.9} onPress={buy}>
                <Icon name="sparkles" size={17} color="#fff" />
                <Text style={styles.primaryText}>
                  Buy a plan
                  {info?.plans?.some((p) => !p.is_trial) ? ` · from ₹${Math.min(...info.plans.filter((p) => !p.is_trial).map((p) => p.price))}` : ''}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.outline} activeOpacity={0.9} onPress={close}>
                <Text style={styles.outlineText}>Continue without AI</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.plain} onPress={() => setStep('pick')}>
                <Text style={styles.plainText}>Choose another action</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.sheetBody}>
              <View style={styles.sheetHead}>
                <Text style={styles.sheetTitle}>AI Photo Studio</Text>
                {info ? (
                  <View style={styles.chip}>
                    <Icon name="sparkles" size={12} color="#fff" />
                    <Text style={styles.chipText}>{cr(total)}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.muted}>Paid feature · credits are deducted from your balance</Text>

              {!info && !loadErr ? (
                <ActivityIndicator style={styles.loader} color={AI_PURPLE} />
              ) : loadErr ? (
                <View style={styles.loader}>
                  <Text style={styles.muted}>{loadErr}</Text>
                  <TouchableOpacity onPress={load} style={styles.retry}>
                    <Text style={styles.retryText}>Try again</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <Text style={styles.h2}>Photo to use</Text>
                  {photos.length ? (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbRow}>
                      {photos.map((p, i) => {
                        const on = i === photoIdx;
                        return (
                          <TouchableOpacity
                            key={`${p.uri.slice(-40)}-${i}`}
                            activeOpacity={0.9}
                            style={[styles.thumb, on && styles.thumbOn]}
                            onPress={() => setPhotoIdx(i)}
                          >
                            <Image source={{ uri: p.uri }} style={styles.thumbImg} />
                            {on ? (
                              <View style={styles.thumbCheck}>
                                <Icon name="checkmark" size={12} color="#fff" />
                              </View>
                            ) : null}
                          </TouchableOpacity>
                        );
                      })}
                    </ScrollView>
                  ) : (
                    <Text style={styles.muted}>Add a product photo first, then open the studio.</Text>
                  )}

                  <Text style={styles.h2}>Choose AI action</Text>
                  {actions.map((a) => {
                    const on = a.key === actionKey;
                    return (
                      <TouchableOpacity
                        key={a.key}
                        activeOpacity={0.9}
                        style={[styles.actionCard, on && styles.actionCardOn]}
                        onPress={() => setActionKey(a.key)}
                      >
                        <View style={[styles.box, on && styles.boxOn]}>
                          {on ? <Icon name="checkmark" size={14} color="#fff" /> : null}
                        </View>
                        <View style={styles.actionIcon}>
                          <Icon name={a.icon} size={20} color={AI_PURPLE} />
                        </View>
                        <View style={styles.flex1}>
                          <Text style={styles.actionName}>{a.name}</Text>
                          <Text style={styles.muted}>
                            {a.desc}
                            {a.images > 1 ? ` · ${a.images} images` : ''}
                          </Text>
                        </View>
                        <View style={styles.costPill}>
                          <Text style={styles.costText}>{cr(a.credits)}</Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}

                  <View style={[styles.summary, !enough && styles.summaryRed]}>
                    <Row label={`Selected: ${action?.name || ''}`} value={cr(cost)} accent={enough} red={!enough} />
                    <Row
                      label="Balance"
                      value={enough ? `${total} → ${total - cost} credits` : cr(total)}
                      bold={enough}
                      red={!enough}
                    />
                  </View>

                  <TouchableOpacity
                    style={[styles.primary, !photos.length && styles.btnOff, !enough && styles.primaryShort]}
                    activeOpacity={0.9}
                    onPress={proceed}
                    disabled={!photos.length}
                  >
                    {enough ? <Icon name="sparkles" size={17} color="#fff" /> : null}
                    <Text style={[styles.primaryText, !enough && styles.primaryTextShort]}>
                      {enough ? `Continue · ${cr(cost)}` : `Need ${cr(cost - total)} more`}
                    </Text>
                  </TouchableOpacity>
                  {cheapest && total < cheapest ? (
                    <TouchableOpacity style={styles.plain} onPress={buy}>
                      <Text style={[styles.plainText, { color: AI_PURPLE }]}>Buy AI credits</Text>
                    </TouchableOpacity>
                  ) : null}
                </>
              )}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

function Row({ label, value, bold, accent, red }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, bold && styles.rowBold, accent && { color: AI_PURPLE }, red && { color: AI_RED }]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  muted: { fontSize: 12.5, color: AI_LIGHT },
  h2: { fontSize: 16, fontWeight: '800', color: AI_DARK, marginTop: 18, marginBottom: 10 },
  btnOff: { opacity: 0.55 },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  backdropTap: { flex: 1 },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '92%' },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#D9D9D9', marginTop: 10 },
  sheetBody: { padding: 20, paddingBottom: 28 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  sheetTitle: { fontSize: 22, fontWeight: '800', color: AI_DARK },
  loader: { paddingVertical: 28, alignItems: 'center' },
  retry: { marginTop: 10, borderWidth: 1, borderColor: AI_PURPLE, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 8 },
  retryText: { color: AI_PURPLE, fontWeight: '700' },

  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: AI_PURPLE, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { color: '#fff', fontSize: 12.5, fontWeight: '700' },

  thumbRow: { gap: 10 },
  thumb: { width: 76, height: 92, borderRadius: 12, borderWidth: 2, borderColor: 'transparent', overflow: 'hidden', backgroundColor: '#EEE' },
  thumbOn: { borderColor: AI_PURPLE },
  thumbImg: { width: '100%', height: '100%' },
  thumbCheck: { position: 'absolute', top: 4, right: 4, width: 18, height: 18, borderRadius: 9, backgroundColor: AI_PURPLE, alignItems: 'center', justifyContent: 'center' },

  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E3E3E3',
    backgroundColor: '#fff',
    marginBottom: 10,
  },
  actionCardOn: { borderColor: AI_PURPLE, backgroundColor: '#FAF7FF' },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: '#C8C8C8', alignItems: 'center', justifyContent: 'center' },
  boxOn: { borderColor: AI_PURPLE, backgroundColor: AI_PURPLE },
  actionIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: AI_PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  actionName: { fontSize: 15, fontWeight: '700', color: AI_DARK },
  costPill: { backgroundColor: AI_PURPLE_SOFT, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  costText: { fontSize: 12.5, fontWeight: '700', color: AI_PURPLE },

  summary: { marginTop: 6, padding: 14, borderRadius: 14, backgroundColor: '#F6F2FF', borderWidth: 1, borderColor: '#E3D8FB' },
  summaryRed: { backgroundColor: '#FFF4F3', borderColor: '#F5CFCB' },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  rowLabel: { fontSize: 14, color: AI_LIGHT, flexShrink: 1 },
  rowValue: { fontSize: 14, fontWeight: '700', color: AI_DARK, marginLeft: 10, textAlign: 'right', flexShrink: 1 },
  rowBold: { fontWeight: '800' },

  primary: { marginTop: 14, backgroundColor: AI_PURPLE, borderRadius: 14, paddingVertical: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  primaryShort: { backgroundColor: '#E4E8E4' },
  primaryTextShort: { color: '#8A918A' },
  outline: { marginTop: 10, borderWidth: 1.5, borderColor: AI_GREEN, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  outlineText: { color: AI_GREEN, fontSize: 15, fontWeight: '800' },
  plain: { alignItems: 'center', paddingVertical: 13 },
  plainText: { fontSize: 15, fontWeight: '700', color: AI_LIGHT },

  popup: { padding: 22, paddingTop: 18, paddingBottom: 26, alignItems: 'stretch' },
  popIcon: { alignSelf: 'center', width: 70, height: 70, borderRadius: 35, backgroundColor: AI_PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  popIconRed: { backgroundColor: '#FDE7E5' },
  paidTag: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 12, backgroundColor: AI_PURPLE_SOFT, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5 },
  paidTagText: { fontSize: 13, fontWeight: '700', color: AI_PURPLE },
  popTitle: { fontSize: 22, fontWeight: '800', color: AI_DARK, textAlign: 'center', marginTop: 12 },
  popSub: { fontSize: 14, color: AI_LIGHT, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  sumBox: { marginTop: 16, padding: 14, borderRadius: 14, backgroundColor: '#F6F2FF', borderWidth: 1, borderColor: '#E3D8FB' },
  sumBoxRed: { backgroundColor: '#FFF4F3', borderColor: '#F5CFCB' },
  safeRow: { flexDirection: 'row', gap: 8, marginTop: 14, alignItems: 'flex-start' },
  safeText: { flex: 1, fontSize: 13, color: AI_LIGHT, lineHeight: 18 },

  center: { alignItems: 'center', padding: 36 },
  workTitle: { fontSize: 18, fontWeight: '800', color: AI_DARK, marginTop: 18, textAlign: 'center' },
  workSub: { fontSize: 13.5, color: AI_LIGHT, marginTop: 8, textAlign: 'center', lineHeight: 19 },

  full: { flex: 1, backgroundColor: '#F4F5F4' },
  fullHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#EEE' },
  fullTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: AI_DARK },
  resBody: { padding: 16, paddingBottom: 24 },
  okBox: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, backgroundColor: '#E8F6EC' },
  okTitle: { fontSize: 16, fontWeight: '800', color: AI_GREEN },
  okSub: { fontSize: 13, color: AI_DARK, marginTop: 2 },
  selectRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  gridItem: { width: GRID_W, height: GRID_W * 1.25, borderRadius: 16, borderWidth: 2.5, borderColor: 'transparent', overflow: 'hidden', backgroundColor: '#DDD' },
  gridItemOn: { borderColor: AI_PURPLE },
  gridImg: { width: '100%', height: '100%' },
  gridCheck: { position: 'absolute', top: 8, right: 8, width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: '#fff', backgroundColor: 'rgba(255,255,255,0.4)', alignItems: 'center', justifyContent: 'center' },
  gridCheckOn: { backgroundColor: AI_PURPLE, borderColor: AI_PURPLE },
  aiBadge: { position: 'absolute', left: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: AI_PURPLE, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  aiBadgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  fromCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E7E7E7' },
  fromThumb: { width: 50, height: 60, borderRadius: 8, backgroundColor: '#EEE' },
  fromTitle: { fontSize: 15, fontWeight: '700', color: AI_DARK },
  regen: { marginTop: 14, borderWidth: 1.5, borderColor: '#CDBDF5', borderRadius: 14, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#fff' },
  regenText: { fontSize: 15, fontWeight: '800', color: AI_PURPLE },
  footer: { flexDirection: 'row', gap: 12, padding: 16, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#EEE' },
  discardBtn: { flex: 1, borderWidth: 1.5, borderColor: AI_GREEN, borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  discardText: { color: AI_GREEN, fontSize: 16, fontWeight: '800' },
  addBtn: { flex: 1.6, backgroundColor: AI_GREEN, borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
  addBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
