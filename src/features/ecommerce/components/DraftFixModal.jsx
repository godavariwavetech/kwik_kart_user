import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { Dropdown } from 'react-native-element-dropdown';
import ProductStructureFields, { useProductStructure } from './ProductStructureFields';
import { REVIEW, issueList, issueOf, heardPrices } from '../draftReview';
import { showToast } from '../toast';

// Quick Add "Edit" (2026-11-20): instead of the whole Add Product page, a sheet with only what the
// review found -- the missing fields, values that can't be accepted (MRP < price), the ones the
// AI wasn't sure of, and heard prices to place. Fields stay on the sheet while being typed in
// (the set is fixed when it opens, and grows if a save turns up something new). Anything else
// (photos, description, ...) is one tap away on the full form.
//   draft: a draft from api/endpoints/productDrafts   api: storeDrafts(orgId) | sellerDrafts()
//   vendors: [{label, value}] (store mode only)        onSaved(draft), onClose(), onFullForm(draft)

const GREEN = '#327C15';
const PRODUCT_FIELDS = [
  { key: 'name', label: 'Product name' },
  { key: 'brand', label: 'Brand' },
  { key: 'weight_label', label: 'Pack / unit', placeholder: 'e.g. 1 kg' },
  { key: 'mrp', label: 'MRP', money: true },
  { key: 'price', label: 'Selling price', money: true },
  { key: 'stock_qty', label: 'Stock', number: true, placeholder: 'How many?' },
];
const VARIANT_FIELDS = [
  { key: 'name', label: 'Quantity', placeholder: 'e.g. 500 g' },
  { key: 'mrp', label: 'MRP', money: true },
  { key: 'price', label: 'Selling price', money: true },
  { key: 'stock_qty', label: 'Stock', number: true, placeholder: 'How many?' },
];
const CATEGORY_KEYS = ['category_id', 'subcategory_id', 'attributes'];

// Every field key the review points at, in the draft's own key format.
function keysToShow(d) {
  const out = new Set();
  const add = (k) => {
    if (k === 'category') out.add('category_id');
    else if (k === 'variants') (d.data.variants || []).forEach((_, i) => out.add(`variants.${i}.name`));
    else out.add(k);
  };
  (d.missing || []).forEach(add);
  (d.problems || []).forEach((p) => add(p.field));
  (d.flags?.uncertain || []).forEach(add);
  Object.keys(d.flags?.heard_prices || {}).forEach((k) => {
    const base = k === 'product' ? '' : `${k}.`;
    add(`${base}price`);
    add(`${base}mrp`);
  });
  return out;
}

const str = (v) => (v === null || v === undefined ? '' : String(v));

export default function DraftFixModal({ draft, api, isStore, vendors, onSaved, onClose, onFullForm }) {
  const insets = useSafeAreaInsets();
  const [d, setD] = useState(draft);
  const [shown, setShown] = useState(() => keysToShow(draft));
  const [form, setForm] = useState(() => ({ ...draft.data, variants: (draft.data.variants || []).map((v) => ({ ...v })) }));
  const [vendorId, setVendorId] = useState(draft.vendor_id || null);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);

  const showCategory = CATEGORY_KEYS.some((k) => shown.has(k));
  const structure = useProductStructure(undefined, {
    category_id: draft.data.category_id || null,
    subcategory_id: draft.data.subcategory_id || null,
    attributes: draft.data.attributes || {},
    department_id: draft.labels?.department_id ?? null,
  });

  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setVariant = (i, key, value) =>
    setForm((f) => ({ ...f, variants: f.variants.map((v, j) => (j === i ? { ...v, [key]: value } : v)) }));

  const variantIdx = useMemo(() => {
    const s = new Set();
    shown.forEach((k) => {
      const m = k.match(/^variants\.(\d+)\./);
      if (m) s.add(Number(m[1]));
    });
    return [...s].sort((a, b) => a - b);
  }, [shown]);

  const asks = heardPrices(d);
  const issues = issueList(d).filter((x) => x.kind !== 'ask');
  const nothingToShow = !shown.size;

  const save = async () => {
    if (saving) return;
    setTried(true);
    const body = { ...d.data, ...form, vendor_id: isStore ? vendorId : d.vendor_id };
    if (showCategory) {
      body.category_id = structure.categoryId || null;
      body.subcategory_id = structure.categoryId ? structure.subcategoryId || null : null;
      body.attributes = structure.categoryId ? structure.cleanAttributes() : {};
    }
    if (!String(body.name || '').trim()) {
      showToast('Enter the product name');
      return;
    }
    setSaving(true);
    try {
      const res = await api.update(d.id, body);
      const next = res.data.draft;
      if (next.ready) {
        showToast('All details filled — tap Approve');
        onSaved(next);
        return;
      }
      // Still something to fix: stay open on the fresh review, adding any new field to the sheet.
      setD(next);
      setShown((cur) => new Set([...cur, ...keysToShow(next)]));
      onSaved(next, { keepOpen: true });
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  const fieldBox = (key, def, value, onChange) => {
    const issue = issueOf(d, key);
    const problem = (d.problems || []).find((p) => p.field === key)?.message;
    return (
      <View key={key} style={styles.field}>
        <Text style={styles.label}>{def.label}</Text>
        <View style={[styles.inputBox, issue === 'missing' || issue === 'problem' ? styles.inputBad : issue === 'uncertain' ? styles.inputCheck : null]}>
          {def.money ? <Text style={styles.prefix}>₹</Text> : null}
          <TextInput
            style={styles.input}
            value={str(value)}
            onChangeText={onChange}
            placeholder={def.placeholder || (def.money ? '0' : '')}
            placeholderTextColor="#B0B0B0"
            keyboardType={def.money ? 'decimal-pad' : def.number ? 'number-pad' : 'default'}
          />
        </View>
        {issue === 'missing' ? <Text style={styles.hintBad}>Missing — please fill</Text> : null}
        {issue === 'problem' ? <Text style={styles.hintBad}>{problem}</Text> : null}
        {issue === 'uncertain' ? <Text style={styles.hintCheck}>Please check this value</Text> : null}
      </View>
    );
  };

  // "Heard ₹120 — MRP or selling price?" as one-tap chips that fill the field below.
  const askChips = (key) => {
    const a = asks.find((h) => h.key === key);
    if (!a) return null;
    const idx = key === 'product' ? null : Number(key.split('.')[1]);
    const put = (field, n) => (idx === null ? setField(field, n) : setVariant(idx, field, n));
    return (
      <View style={styles.ask}>
        <Text style={styles.askText}>Heard {a.values.map((n) => `₹${n}`).join(', ')} — which price is it?</Text>
        <View style={styles.askBtns}>
          {a.values.map((n) => (
            <React.Fragment key={n}>
              <TouchableOpacity style={styles.askBtn} onPress={() => put('mrp', n)}>
                <Text style={styles.askBtnText}>MRP ₹{n}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.askBtn} onPress={() => put('price', n)}>
                <Text style={styles.askBtnText}>Selling ₹{n}</Text>
              </TouchableOpacity>
            </React.Fragment>
          ))}
        </View>
      </View>
    );
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <TouchableOpacity style={styles.backdropTap} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={styles.head}>
            <View style={styles.flex}>
              <Text style={styles.title} numberOfLines={1}>{d.data.name || 'New product'}</Text>
              <Text style={styles.sub}>Fill in what's missing</Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={10}>
              <Icon name="close" size={22} color="#1A1A1A" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {d.raw_text ? (
              <View style={styles.said}>
                <Icon name={d.source === 'image' ? 'image-outline' : 'mic-outline'} size={14} color="#555555" />
                <Text style={styles.saidText}>“{d.raw_text}”</Text>
              </View>
            ) : null}
            {d.error ? <Text style={styles.failed}>Last try failed: {d.error}</Text> : null}
            {issues.length ? (
              <View style={styles.issueBox}>
                {issues.map((x, i) => (
                  <Text key={i} style={[styles.issue, { color: x.kind === 'uncertain' ? REVIEW.amber : REVIEW.red }]}>
                    {x.kind === 'uncertain' ? '• ' : '! '}
                    {x.text}
                  </Text>
                ))}
              </View>
            ) : null}
            {nothingToShow ? <Text style={styles.ok}>Nothing is missing. You can approve this product.</Text> : null}

            {askChips('product')}
            {PRODUCT_FIELDS.filter((f) => shown.has(f.key)).map((f) =>
              fieldBox(f.key, f, form[f.key], (v) => setField(f.key, v)),
            )}

            {isStore && shown.has('vendor_id') ? (
              <View style={styles.field}>
                <Text style={styles.label}>Seller</Text>
                <Dropdown
                  style={[styles.dropdown, issueOf(d, 'vendor_id') && !vendorId && styles.inputBad]}
                  placeholderStyle={styles.ddPlaceholder}
                  selectedTextStyle={styles.ddText}
                  itemTextStyle={styles.ddText}
                  activeColor="#EAF7EB"
                  labelField="label"
                  valueField="value"
                  maxHeight={260}
                  data={vendors || []}
                  value={vendorId}
                  placeholder="Select seller"
                  onChange={(v) => setVendorId(v.value)}
                />
                {issueOf(d, 'vendor_id') && !vendorId ? <Text style={styles.hintBad}>Missing — please choose</Text> : null}
              </View>
            ) : null}

            {showCategory ? (
              <View style={styles.catBox}>
                {d.flags?.category_hint && !structure.categoryId ? (
                  <Text style={styles.hintCheck}>Looks like: {d.flags.category_hint}</Text>
                ) : null}
                <ProductStructureFields structure={structure} showErrors={tried} theme={{ accent: GREEN }} />
              </View>
            ) : null}

            {variantIdx.map((i) => {
              const v = form.variants[i] || {};
              return (
                <View key={i} style={styles.variant}>
                  <Text style={styles.variantTitle}>{v.name || `Option ${i + 1}`}</Text>
                  {askChips(`variants.${i}`)}
                  {VARIANT_FIELDS.filter((f) => shown.has(`variants.${i}.${f.key}`)).map((f) =>
                    fieldBox(`variants.${i}.${f.key}`, f, v[f.key], (val) => setVariant(i, f.key, val)),
                  )}
                </View>
              );
            })}

            <TouchableOpacity style={styles.fullForm} onPress={() => onFullForm(d)}>
              <Text style={styles.fullFormText}>Edit all details (photos, description…)</Text>
              <Icon name="chevron-forward" size={16} color={GREEN} />
            </TouchableOpacity>
          </ScrollView>

          <TouchableOpacity style={[styles.saveBtn, saving && styles.dim]} onPress={save} disabled={saving} activeOpacity={0.85}>
            {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.saveText}>Save</Text>}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  backdropTap: { flex: 1 },
  sheet: { maxHeight: '88%', backgroundColor: '#FFFFFF', borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingHorizontal: 16, paddingTop: 14 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 8 },
  title: { fontSize: 17, fontWeight: '700', color: '#1A1A1A' },
  sub: { fontSize: 12, color: '#666666', marginTop: 2 },
  body: { flexGrow: 0 },
  said: { flexDirection: 'row', gap: 6, alignItems: 'flex-start', backgroundColor: '#F7F7F5', borderRadius: 8, padding: 8, marginBottom: 8 },
  saidText: { flex: 1, fontSize: 12, color: '#333333', fontStyle: 'italic' },
  failed: { fontSize: 12, fontWeight: '600', color: REVIEW.red, marginBottom: 6 },
  issueBox: { marginBottom: 10 },
  issue: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  ok: { fontSize: 13, fontWeight: '600', color: GREEN, marginVertical: 10 },
  field: { marginBottom: 10 },
  label: { fontSize: 13, fontWeight: '600', color: '#1A1A1A', marginBottom: 5 },
  inputBox: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#D9D9D9', borderRadius: 8, paddingHorizontal: 10, backgroundColor: '#FFFFFF' },
  inputBad: { borderColor: '#F3B8B8', backgroundColor: REVIEW.redSoft },
  inputCheck: { borderColor: '#F2D19B', backgroundColor: REVIEW.amberSoft },
  prefix: { fontSize: 14, color: '#555555', marginRight: 4 },
  input: { flex: 1, paddingVertical: 9, fontSize: 14, color: '#1A1A1A' },
  hintBad: { fontSize: 11, color: REVIEW.red, marginTop: 3 },
  hintCheck: { fontSize: 11, color: REVIEW.amber, marginTop: 3, marginBottom: 4 },
  dropdown: { height: 44, borderWidth: 1, borderColor: '#D9D9D9', borderRadius: 8, paddingHorizontal: 12, backgroundColor: '#FFFFFF' },
  ddPlaceholder: { fontSize: 14, color: '#9A9A9A' },
  ddText: { fontSize: 14, color: '#1A1A1A' },
  catBox: { marginBottom: 6 },
  variant: { borderWidth: 1, borderColor: '#EEEEEE', borderRadius: 12, padding: 10, marginBottom: 10 },
  variantTitle: { fontSize: 13, fontWeight: '700', color: '#1A1A1A', marginBottom: 8 },
  ask: { padding: 8, borderRadius: 8, backgroundColor: REVIEW.amberSoft, marginBottom: 10 },
  askText: { fontSize: 12, fontWeight: '600', color: REVIEW.amber },
  askBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  askBtn: { paddingVertical: 6, paddingHorizontal: 10, borderRadius: 6, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#F2D19B' },
  askBtnText: { fontSize: 12, fontWeight: '700', color: '#1A1A1A' },
  fullForm: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 12 },
  fullFormText: { fontSize: 13, fontWeight: '600', color: GREEN },
  saveBtn: { height: 48, borderRadius: 12, backgroundColor: GREEN, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  saveText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  dim: { opacity: 0.6 },
});
