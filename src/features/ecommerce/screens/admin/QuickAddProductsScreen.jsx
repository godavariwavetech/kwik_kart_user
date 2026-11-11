import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  StatusBar,
  Alert,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { Dropdown } from 'react-native-element-dropdown';
import Sound from 'react-native-nitro-sound';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { storeDrafts, sellerDrafts } from '../../../../api/endpoints/productDrafts';
import * as vendorsApi from '../../../../api/endpoints/vendors';
import { showToast } from '../../toast';
import { REVIEW, issueOf, issueList, heardPrices } from '../../draftReview';
import DraftFixModal from '../../components/DraftFixModal';

const C = {
  green: '#327C15',
  greenSoft: '#EAF7EB',
  dark: '#1A1A1A',
  light: '#666666',
  border: '#E3E3E3',
  white: '#FFFFFF',
  page: '#F6F7F6',
  red: REVIEW.red,
};

// Sarvam's REST speech-to-text takes clips up to 30 s -- stop a little before.
const MAX_CLIP_MS = 28000;

const LANGS = [
  { key: 'te-IN', label: 'తెలుగు', sub: 'Telugu + English' },
  { key: 'en-IN', label: 'English', sub: '' },
  { key: 'hi-IN', label: 'हिंदी', sub: 'Hindi' },
];

// Quick Add (2026-11-09): Speak / photograph products -> our server reads them with Sarvam and
// saves each one as a draft -> the seller reviews, edits, approves -> "Add Approved Products to
// Inventory" creates them through the regular Add Product endpoint. Drafts live on the server,
// so closing the app loses nothing.
// One batch at a time (2026-11-20): while any product is waiting in the review list (or a reading
// is running), Speak / Upload / + are locked until each one is added to inventory or deleted, so
// the list never piles up. The server enforces the same rule (409 pending_review).
// Edit opens DraftFixModal -- only the fields the review flagged -- instead of the full form.
// route.params: { orgId, mode: 'store' (Manage Products, default) | 'seller' (Vendor Products) }
export default function QuickAddProductsScreen() {
  const navigation = useNavigation();
  const { orgId, mode = 'store' } = useRoute().params || {};
  const isStore = mode !== 'seller';
  const api = useRef(isStore ? storeDrafts(orgId) : sellerDrafts()).current;
  const insets = useSafeAreaInsets();

  const [drafts, setDrafts] = useState(null); // null = loading
  const [approved, setApproved] = useState(new Set()); // ids marked Approve by the seller
  const [lang, setLang] = useState('te-IN');
  const [job, setJob] = useState(null); // { kind, step, text } while Sarvam reads
  const [lastRead, setLastRead] = useState(null); // { kind, text } -- what was heard / read
  const [submitting, setSubmitting] = useState(null); // progress text while adding to inventory
  const [vendors, setVendors] = useState([]);
  const [fixing, setFixing] = useState(null); // the draft open in DraftFixModal
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  const reload = useCallback(async () => {
    try {
      const res = await api.list();
      if (!mounted.current) return;
      const list = res.data.drafts || [];
      setDrafts(list);
      // Keep only marks on drafts that still exist and are still ready.
      setApproved((cur) => new Set([...cur].filter((id) => list.some((d) => d.id === id && d.ready))));
    } catch (e) {
      if (mounted.current) { setDrafts((cur) => cur || []); showToast(e.message); }
    }
  }, [api]);
  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  useEffect(() => {
    if (!isStore || !orgId) return;
    vendorsApi
      .list(orgId)
      .then((res) => {
        const ok = (res.data.vendors || []).filter((v) => v.approval_status === 2 && v.status === 1);
        setVendors(ok.map((v) => ({ label: v.business_name, value: v.id })));
      })
      .catch(() => setVendors([]));
  }, [isStore, orgId]);

  // ---- reading (voice / photo): upload, then follow the server's job until it finishes
  const follow = async (kind, started) => {
    let j = started;
    setJob({ kind, step: j.step });
    for (let i = 0; i < 150 && j.status === 'running'; i += 1) { // ~5 minutes
      await new Promise((r) => setTimeout(r, 2000));
      if (!mounted.current) return; // drafts still land on the server; the list shows them on return
      try {
        j = (await api.job(j.id)).data.job;
        setJob({ kind, step: j.step });
      } catch (e) {
        break;
      }
    }
    if (!mounted.current) return;
    setJob(null);
    if (j.text) setLastRead({ kind, text: j.text });
    if (j.status === 'done') {
      showToast(`${j.draft_ids.length} product${j.draft_ids.length > 1 ? 's' : ''} found — please review`);
    } else if (j.status === 'failed') {
      Alert.alert(kind === 'voice' ? 'Voice' : 'Photo', j.error || 'Could not read that. Please try again.');
    }
    reload();
  };

  const [recording, setRecording] = useState(false);
  const [recMs, setRecMs] = useState(0);
  const recRef = useRef(false);
  const recTimer = useRef(null);

  const stopRecording = async () => {
    if (!recRef.current) return;
    recRef.current = false;
    clearTimeout(recTimer.current);
    setRecording(false);
    try {
      const path = await Sound.stopRecorder();
      Sound.removeRecordBackListener?.();
      setJob({ kind: 'voice', step: 'Sending the recording…' });
      const res = await api.fromVoice(path, lang);
      await follow('voice', res.data.job);
    } catch (e) {
      setJob(null);
      Alert.alert('Voice', e.message || 'Could not send the recording. Please try again.');
    }
  };

  const speak = async () => {
    if (job || submitting) return;
    if (recRef.current) { stopRecording(); return; }
    if (lockedAlert()) return;
    if (Platform.OS === 'android') {
      const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
      if (ok !== PermissionsAndroid.RESULTS.GRANTED) {
        Alert.alert('Microphone', 'Please allow the microphone to speak product details.');
        return;
      }
    }
    try {
      setRecMs(0);
      Sound.addRecordBackListener?.((e) => setRecMs(e.currentPosition || 0));
      await Sound.startRecorder();
      recRef.current = true;
      setRecording(true);
      recTimer.current = setTimeout(stopRecording, MAX_CLIP_MS);
    } catch (e) {
      Alert.alert('Microphone', `Couldn't start recording: ${e.message}`);
    }
  };

  useEffect(() => () => {
    clearTimeout(recTimer.current);
    Sound.stopRecorder().catch(() => {});
    Sound.removeRecordBackListener?.();
  }, []);

  const readPhoto = async (fromCamera) => {
    const opts = { mediaType: 'photo', maxWidth: 2000, maxHeight: 2000, quality: 0.85 };
    if (fromCamera && Platform.OS === 'android') {
      const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (ok !== PermissionsAndroid.RESULTS.GRANTED) return;
    }
    const r = fromCamera ? await launchCamera(opts) : await launchImageLibrary(opts);
    const asset = r?.assets?.[0];
    if (r?.didCancel || !asset?.uri) {
      if (r?.errorMessage) Alert.alert('Photo', r.errorMessage);
      return;
    }
    try {
      setJob({ kind: 'image', step: 'Sending the photo…' });
      const res = await api.fromImage(asset, lang);
      await follow('image', res.data.job);
    } catch (e) {
      setJob(null);
      Alert.alert('Photo', e.message || 'Could not send the photo. Please try again.');
    }
  };

  const uploadImage = () => {
    if (job || recording || submitting) return;
    if (lockedAlert()) return;
    Alert.alert('Upload Product List Image', 'Handwritten or printed list.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Gallery', onPress: () => readPhoto(false) },
      { text: 'Camera', onPress: () => readPhoto(true) },
    ]);
  };

  // ---- review actions
  const save = async (d, patch) => {
    try {
      await api.update(d.id, { ...d.data, vendor_id: d.vendor_id, ...patch });
      reload();
    } catch (e) {
      showToast(e.message);
    }
  };

  const formRoute = isStore ? 'ProductFormAdmin' : 'VendorProductForm';
  const edit = (d) => setFixing(d);
  const fullForm = (d) => {
    setFixing(null);
    navigation.navigate(formRoute, { orgId, draft: d });
  };
  const onFixed = (next, opts) => {
    if (!opts?.keepOpen) setFixing(null);
    reload();
  };

  // One batch at a time: nothing new while products are waiting for review.
  const pendingCount = (drafts || []).length;
  const locked = pendingCount > 0;
  function lockedAlert() {
    if (!locked) return false;
    Alert.alert(
      'Finish these products first',
      `${pendingCount} product${pendingCount > 1 ? 's are' : ' is'} waiting for review. Add ${pendingCount > 1 ? 'them' : 'it'} to inventory or delete ${pendingCount > 1 ? 'them' : 'it'}, then you can add more.`,
    );
    return true;
  }
  const addByHand = () => {
    if (busy || lockedAlert()) return;
    navigation.navigate(formRoute, { orgId, draft: { data: {} } });
  };

  const remove = (ids) =>
    Alert.alert(ids.length > 1 ? `Delete ${ids.length} products?` : 'Delete this product?', 'It is removed from this list only.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.remove(ids);
            reload();
          } catch (e) {
            showToast(e.message);
          }
        },
      },
    ]);

  const toggleApprove = (d) => {
    if (approved.has(d.id)) {
      setApproved((cur) => { const n = new Set(cur); n.delete(d.id); return n; });
      return;
    }
    if (!d.ready) {
      const first = issueList(d).filter((x) => x.kind !== 'uncertain');
      Alert.alert('Not ready yet', `${first.slice(0, 4).map((x) => `• ${x.text}`).join('\n')}\n\nTap Edit to fix.`, [
        { text: 'Later', style: 'cancel' },
        { text: 'Edit', onPress: () => edit(d) },
      ]);
      return;
    }
    setApproved((cur) => new Set(cur).add(d.id));
  };

  const list = drafts || [];
  const ready = list.filter((d) => d.ready);
  const approveAllReady = () => setApproved(new Set(ready.map((d) => d.id)));

  // Store mode: one seller for every product that doesn't have one yet.
  const setSellerForAll = async (vendorId) => {
    const targets = list.filter((d) => !d.vendor_id);
    for (const d of targets) {
      try { await api.update(d.id, { ...d.data, vendor_id: vendorId }); } catch (e) { /* shown on the card */ }
    }
    reload();
  };

  const addToInventory = () => {
    const ids = list.filter((d) => approved.has(d.id)).map((d) => d.id);
    if (!ids.length) return;
    Alert.alert(
      `Add ${ids.length} product${ids.length > 1 ? 's' : ''} to inventory?`,
      'They go to the store’s product list and wait for the usual product review.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Add',
          onPress: async () => {
            setSubmitting(`Adding ${ids.length} product${ids.length > 1 ? 's' : ''}…`);
            try {
              const res = await api.approve(ids);
              const { added, failed } = res.data;
              setApproved(new Set());
              if (failed) {
                Alert.alert('Some were not added', `${added} added, ${failed} not added — the reason is shown on each. Fix it and tap Approve again.`);
              } else {
                showToast(`${added} product${added > 1 ? 's' : ''} added to inventory`);
              }
            } catch (e) {
              // The request itself failed (network). Each draft is safe to retry -- the server
              // never adds the same draft twice.
              Alert.alert('Could not add', `${e.message}\n\nNothing is lost — tap “Add Approved Products to Inventory” again.`);
            }
            setSubmitting(null);
            reload();
          },
        },
      ],
    );
  };

  // ---- rendering
  const renderDraft = ({ item: d }) => {
    const isApproved = approved.has(d.id);
    const variants = d.data.variants || [];
    const issues = issueList(d).filter((x) => x.kind !== 'ask');
    const category = [d.labels?.category, d.labels?.subcategory].filter(Boolean).join(' › ');
    const vendorName = isStore ? vendors.find((v) => v.value === d.vendor_id)?.label : null;
    return (
      <View style={[styles.card, isApproved && styles.cardApproved, d.status === 'failed' && styles.cardFailed]}>
        <View style={styles.cardTop}>
          <View style={styles.flex}>
            <Text style={[styles.name, !d.data.name && styles.nameMissing]} numberOfLines={2}>
              {d.data.name || 'Name not clear — tap Edit'}
            </Text>
            {d.flags?.name_original && d.flags.name_original !== d.data.name ? (
              <Text style={styles.original} numberOfLines={1}>{d.flags.name_original}</Text>
            ) : null}
          </View>
          <Icon name={d.source === 'image' ? 'image-outline' : d.source === 'voice' ? 'mic-outline' : 'create-outline'} size={16} color={C.light} />
        </View>

        {d.raw_text ? <Text style={styles.said} numberOfLines={2}>“{d.raw_text}”</Text> : null}

        {variants.length ? (
          <View style={styles.variants}>
            {variants.map((v, i) => (
              <View key={i} style={styles.fieldRow}>
                <Field d={d} k={`variants.${i}.name`} label="Pack" value={v.name} />
                <Field d={d} k={`variants.${i}.mrp`} label="MRP" value={v.mrp} money />
                <Field d={d} k={`variants.${i}.price`} label="Selling" value={v.price} money />
                <Field d={d} k={`variants.${i}.stock_qty`} label="Stock" value={v.stock_qty} />
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.fieldRow}>
            <Field d={d} k="weight_label" label="Pack" value={d.data.weight_label} />
            <Field d={d} k="mrp" label="MRP" value={d.data.mrp} money />
            <Field d={d} k="price" label="Selling" value={d.data.price} money />
            <Field d={d} k="stock_qty" label="Stock" value={d.data.stock_qty} />
          </View>
        )}

        <View style={[styles.catRow, tone(d, 'category_id') || tone(d, 'subcategory_id')]}>
          <Icon name="pricetag-outline" size={13} color={C.light} />
          <Text style={styles.catText} numberOfLines={1}>
            {category || (d.flags?.category_hint ? `Select category (looks like: ${d.flags.category_hint})` : 'Select category')}
          </Text>
        </View>
        {isStore ? (
          <Text style={[styles.seller, !d.vendor_id && { color: C.red }]}>
            Seller: {vendorName || (d.vendor_id ? '—' : 'not chosen')}
          </Text>
        ) : null}

        <HeardQuestion d={d} onSave={save} />

        {d.status === 'failed' && d.error ? <Text style={styles.failed}>Not added: {d.error}</Text> : null}
        {issues.length ? (
          <Text style={styles.issues} numberOfLines={3}>
            {issues.map((x) => x.text).join(' · ')}
          </Text>
        ) : null}

        <View style={styles.actions}>
          <TouchableOpacity style={styles.actBtn} onPress={() => edit(d)}>
            <Icon name="create-outline" size={16} color={C.green} />
            <Text style={styles.actText}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actBtn} onPress={() => remove([d.id])}>
            <Icon name="trash-outline" size={16} color={C.red} />
            <Text style={[styles.actText, { color: C.red }]}>Delete</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.approveBtn, isApproved && styles.approveBtnOn, !d.ready && styles.approveBtnDim]}
            onPress={() => toggleApprove(d)}
          >
            <Icon name={isApproved ? 'checkmark-circle' : 'checkmark-circle-outline'} size={16} color={isApproved ? C.white : C.green} />
            <Text style={[styles.approveText, isApproved && { color: C.white }]}>
              {isApproved ? 'Approved' : d.status === 'failed' ? 'Retry' : 'Approve'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const busy = !!job || !!submitting;
  const secs = Math.floor(recMs / 1000);

  const header = (
    <View>
      <View style={styles.langRow}>
        {LANGS.map((l) => (
          <TouchableOpacity
            key={l.key}
            style={[styles.lang, lang === l.key && styles.langOn]}
            onPress={() => setLang(l.key)}
            disabled={recording || busy}
          >
            <Text style={[styles.langText, lang === l.key && styles.langTextOn]}>{l.label}</Text>
            {l.sub ? <Text style={[styles.langSub, lang === l.key && styles.langTextOn]}>{l.sub}</Text> : null}
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity
        style={[styles.bigBtn, recording && styles.bigBtnRec, (busy || (locked && !recording)) && styles.dim]}
        activeOpacity={0.85}
        onPress={speak}
        disabled={busy}
      >
        <Icon name={recording ? 'stop-circle' : 'mic'} size={30} color={recording ? C.white : C.green} />
        <View style={styles.flex}>
          <Text style={[styles.bigText, recording && { color: C.white }]}>
            {recording ? `Listening… 0:${String(secs).padStart(2, '0')} — tap to stop` : 'Speak Product Details'}
          </Text>
          <Text style={[styles.bigSub, recording && { color: C.white }]}>
            {recording ? 'Up to 28 seconds per recording' : 'e.g. “టాటా సాల్ట్ ఒక కేజీ, MRP 30, అమ్మే ధర 25, స్టాక్ 50”'}
          </Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.bigBtn, (busy || recording || locked) && styles.dim]}
        activeOpacity={0.85}
        onPress={uploadImage}
        disabled={busy || recording}
      >
        <Icon name="camera" size={30} color={C.green} />
        <View style={styles.flex}>
          <Text style={styles.bigText}>Upload Product List Image</Text>
          <Text style={styles.bigSub}>Photo of a handwritten or printed list</Text>
        </View>
      </TouchableOpacity>

      {job ? (
        <View style={styles.progress}>
          <ActivityIndicator color={C.green} />
          <View style={styles.flex}>
            <Text style={styles.progressText}>{job.step || 'Working…'}</Text>
            <Text style={styles.progressSub}>This can take up to a minute. You can leave this screen — the products will be waiting here.</Text>
          </View>
        </View>
      ) : null}

      {lastRead && !job ? (
        <View style={styles.lastRead}>
          <Text style={styles.lastReadLabel}>{lastRead.kind === 'voice' ? 'We heard' : 'We read'}:</Text>
          <Text style={styles.lastReadText} numberOfLines={5}>{lastRead.text}</Text>
        </View>
      ) : null}

      {isStore && list.some((d) => !d.vendor_id) && vendors.length ? (
        <View style={styles.sellerBox}>
          <Text style={styles.sellerLabel}>Seller for these products</Text>
          <Dropdown
            style={styles.dropdown}
            placeholderStyle={styles.ddPlaceholder}
            selectedTextStyle={styles.ddText}
            itemTextStyle={styles.ddText}
            activeColor={C.greenSoft}
            labelField="label"
            valueField="value"
            maxHeight={260}
            data={vendors}
            value={null}
            placeholder="Select seller"
            onChange={(v) => setSellerForAll(v.value)}
          />
        </View>
      ) : null}

      {locked ? (
        <View style={styles.lockBox}>
          <Icon name="lock-closed-outline" size={16} color={REVIEW.amber} />
          <Text style={styles.lockText}>
            Finish the {pendingCount} product{pendingCount > 1 ? 's' : ''} below first — add {pendingCount > 1 ? 'them' : 'it'} to
            inventory or delete {pendingCount > 1 ? 'them' : 'it'}. Then you can add more.
          </Text>
        </View>
      ) : null}

      <View style={styles.listHead}>
        <Text style={styles.listTitle}>Review Products ({list.length})</Text>
        {list.length > 1 && !busy ? (
          <TouchableOpacity onPress={() => remove(list.map((d) => d.id))} hitSlop={6}>
            <Text style={[styles.link, { color: C.red }]}>Delete all</Text>
          </TouchableOpacity>
        ) : null}
        {ready.length ? (
          <TouchableOpacity onPress={approveAllReady} hitSlop={6}>
            <Text style={styles.link}>Approve all ready ({ready.length})</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );

  const approvedCount = list.filter((d) => approved.has(d.id)).length;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={C.white} />
      <View style={styles.header}>
        <TouchableOpacity style={styles.headBtn} onPress={() => navigation.goBack()} hitSlop={8}>
          <Icon name="arrow-back" size={20} color={C.dark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Add by Voice / Photo</Text>
        <TouchableOpacity style={[styles.headBtn, (busy || locked) && styles.dim]} onPress={addByHand} hitSlop={8} disabled={busy}>
          <Icon name="add" size={24} color={C.green} />
        </TouchableOpacity>
      </View>

      {drafts === null ? (
        <ActivityIndicator style={styles.loader} color={C.green} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(d) => String(d.id)}
          renderItem={renderDraft}
          ListHeaderComponent={header}
          ListEmptyComponent={<Text style={styles.empty}>No products yet. Speak, or upload a photo of your list.</Text>}
          contentContainerStyle={styles.listContent}
          onRefresh={reload}
          refreshing={false}
        />
      )}

      {list.length ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <TouchableOpacity
            style={[styles.cta, (!approvedCount || busy) && styles.dim]}
            activeOpacity={0.85}
            onPress={addToInventory}
            disabled={!approvedCount || busy}
          >
            {submitting ? (
              <ActivityIndicator color={C.white} />
            ) : (
              <Text style={styles.ctaText}>Add Approved Products to Inventory ({approvedCount})</Text>
            )}
          </TouchableOpacity>
          {!approvedCount ? <Text style={styles.ctaHint}>Tap Approve on each product you have checked.</Text> : null}
        </View>
      ) : null}

      {fixing ? (
        <DraftFixModal
          key={fixing.id}
          draft={fixing}
          api={api}
          isStore={isStore}
          vendors={vendors}
          onSaved={onFixed}
          onClose={() => setFixing(null)}
          onFullForm={fullForm}
        />
      ) : null}
    </SafeAreaView>
  );
}

function tone(d, key) {
  const i = issueOf(d, key);
  if (i === 'missing' || i === 'problem') return styles.vMissing;
  if (i === 'uncertain') return styles.vCheck;
  return null;
}

// One value on a review card, red when missing, amber when the AI wasn't sure.
function Field({ d, k, label, value, money }) {
  return (
    <View style={[styles.field, tone(d, k)]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Text style={styles.fieldValue} numberOfLines={1}>
        {value === null || value === undefined || value === '' ? '—' : money ? `₹${value}` : String(value)}
      </Text>
    </View>
  );
}

// "Heard ₹80 — MRP or selling price?" with one-tap answers (the seller is asked, never assumed).
function HeardQuestion({ d, onSave }) {
  const asks = heardPrices(d);
  if (!asks.length) return null;
  return (
    <View style={styles.ask}>
      {asks.map((h) => {
        const idx = h.key === 'product' ? null : Number(h.key.split('.')[1]);
        const target = idx === null ? d.data : d.data.variants?.[idx];
        const one = h.values.length === 1 ? h.values[0] : null;
        const setOn = (field) => {
          if (idx === null) return onSave(d, { [field]: one });
          const variants = (d.data.variants || []).map((v, i) => (i === idx ? { ...v, [field]: one } : v));
          return onSave(d, { variants });
        };
        return (
          <View key={h.key}>
            <Text style={styles.askText}>
              {h.label ? `${h.label}: ` : ''}heard {h.values.map((n) => `₹${n}`).join(', ')} — MRP or selling price?
            </Text>
            {one !== null ? (
              <View style={styles.askBtns}>
                {target?.mrp == null ? (
                  <TouchableOpacity style={styles.askBtn} onPress={() => setOn('mrp')}>
                    <Text style={styles.askBtnText}>MRP ₹{one}</Text>
                  </TouchableOpacity>
                ) : null}
                {target?.price == null ? (
                  <TouchableOpacity style={styles.askBtn} onPress={() => setOn('price')}>
                    <Text style={styles.askBtnText}>Selling price ₹{one}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : (
              <Text style={styles.askHint}>Tap Edit to put each price in place.</Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.page },
  flex: { flex: 1 },
  loader: { marginTop: 40 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12, backgroundColor: C.white,
    borderBottomWidth: 1, borderBottomColor: '#EEEEEE',
  },
  headBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 17, fontWeight: '700', color: C.dark },
  listContent: { padding: 16, paddingBottom: 32 },

  langRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  lang: { flex: 1, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: C.border, backgroundColor: C.white, alignItems: 'center' },
  langOn: { borderColor: C.green, backgroundColor: C.green },
  langText: { fontSize: 14, fontWeight: '700', color: C.dark },
  langSub: { fontSize: 10, color: C.light, marginTop: 1 },
  langTextOn: { color: C.white },

  bigBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 12,
    borderWidth: 1.5, borderColor: C.green, backgroundColor: C.greenSoft, marginBottom: 10,
  },
  bigBtnRec: { backgroundColor: C.red, borderColor: C.red },
  bigText: { fontSize: 16, fontWeight: '700', color: C.green },
  bigSub: { fontSize: 12, color: C.light, marginTop: 2 },
  dim: { opacity: 0.5 },

  progress: { flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12, borderRadius: 10, backgroundColor: C.white, borderWidth: 1, borderColor: '#EEEEEE', marginBottom: 10 },
  progressText: { fontSize: 14, fontWeight: '600', color: C.dark },
  progressSub: { fontSize: 11, color: C.light, marginTop: 2 },
  lastRead: { padding: 10, borderRadius: 8, backgroundColor: C.white, borderWidth: 1, borderColor: '#EEEEEE', marginBottom: 10 },
  lastReadLabel: { fontSize: 11, fontWeight: '700', color: C.light, marginBottom: 2 },
  lastReadText: { fontSize: 13, color: C.dark },

  sellerBox: { marginTop: 4, marginBottom: 6 },
  sellerLabel: { fontSize: 13, fontWeight: '600', color: C.dark, marginBottom: 6 },
  dropdown: { height: 44, borderWidth: 1, borderColor: C.border, borderRadius: 8, paddingHorizontal: 12, backgroundColor: C.white },
  ddPlaceholder: { fontSize: 14, color: '#9A9A9A' },
  ddText: { fontSize: 14, color: C.dark },

  lockBox: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 10, borderRadius: 10, backgroundColor: REVIEW.amberSoft, borderWidth: 1, borderColor: '#F2D19B', marginTop: 6 },
  lockText: { flex: 1, fontSize: 12, fontWeight: '600', color: REVIEW.amber, lineHeight: 17 },
  listHead: { marginTop: 14, marginBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  listTitle: { fontSize: 15, fontWeight: '700', color: C.dark },
  link: { fontSize: 13, fontWeight: '700', color: C.green },
  empty: { textAlign: 'center', color: C.light, marginTop: 24, fontSize: 13 },

  card: { backgroundColor: C.white, borderRadius: 12, borderWidth: 1, borderColor: '#EAEAEA', padding: 12, marginBottom: 10 },
  cardApproved: { borderColor: C.green, borderWidth: 2 },
  cardFailed: { borderColor: '#F3B8B8' },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  name: { fontSize: 16, fontWeight: '700', color: C.dark },
  nameMissing: { color: C.red },
  original: { fontSize: 13, color: C.light, marginTop: 1 },
  said: { fontSize: 12, color: '#777777', fontStyle: 'italic', marginTop: 4 },
  variants: { gap: 6 },
  fieldRow: { flexDirection: 'row', gap: 6, marginTop: 8 },
  field: { flex: 1, paddingVertical: 6, paddingHorizontal: 6, borderRadius: 6, backgroundColor: '#F6F6F6', borderWidth: 1, borderColor: 'transparent' },
  vMissing: { backgroundColor: REVIEW.redSoft, borderColor: '#F3B8B8' },
  vCheck: { backgroundColor: REVIEW.amberSoft, borderColor: '#F2D19B' },
  fieldLabel: { fontSize: 10, color: C.light },
  fieldValue: { fontSize: 13, fontWeight: '700', color: C.dark, marginTop: 1 },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, paddingVertical: 4, paddingHorizontal: 6, borderRadius: 6, borderWidth: 1, borderColor: 'transparent' },
  catText: { flex: 1, fontSize: 12, color: C.dark },
  seller: { fontSize: 12, color: C.light, marginTop: 4 },
  ask: { marginTop: 8, padding: 8, borderRadius: 8, backgroundColor: REVIEW.amberSoft, gap: 6 },
  askText: { fontSize: 12, fontWeight: '600', color: REVIEW.amber },
  askBtns: { flexDirection: 'row', gap: 8, marginTop: 6 },
  askBtn: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6, backgroundColor: C.white, borderWidth: 1, borderColor: '#F2D19B' },
  askBtnText: { fontSize: 12, fontWeight: '700', color: C.dark },
  askHint: { fontSize: 11, color: REVIEW.amber, marginTop: 2 },
  failed: { fontSize: 12, fontWeight: '600', color: C.red, marginTop: 8 },
  issues: { fontSize: 11, color: C.red, marginTop: 6 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  actBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, backgroundColor: '#F4F4F4' },
  actText: { fontSize: 13, fontWeight: '600', color: C.green },
  approveBtn: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1.5, borderColor: C.green },
  approveBtnOn: { backgroundColor: C.green },
  approveBtnDim: { borderColor: '#BBBBBB' },
  approveText: { fontSize: 13, fontWeight: '700', color: C.green },

  footer: { paddingHorizontal: 16, paddingTop: 10, backgroundColor: C.white, borderTopWidth: 1, borderTopColor: '#EEEEEE' },
  cta: { height: 50, borderRadius: 10, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: C.white, fontSize: 15, fontWeight: '700' },
  ctaHint: { textAlign: 'center', fontSize: 11, color: C.light, marginTop: 6 },
});
