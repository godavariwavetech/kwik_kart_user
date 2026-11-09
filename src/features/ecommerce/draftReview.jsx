import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

// Quick Add review hints (2026-11-09), shared by QuickAddProductsScreen and the two Add Product
// forms in draft mode. A draft (api/endpoints/productDrafts.js) carries:
//   missing   -- fields the server says must be filled before approval
//   problems  -- [{field, message}] values that are filled but can't be accepted (MRP < price)
//   flags.uncertain     -- fields the AI filled but wasn't sure about -> "please check"
//   flags.heard_prices  -- { product | 'variants.N': [n] } prices said without saying MRP or
//                          selling price -> the seller is asked which

export const REVIEW = {
  red: '#D32F2F',
  redSoft: '#FDECEC',
  amber: '#B26A00',
  amberSoft: '#FFF4E0',
};

const LABELS = {
  name: 'Product name',
  vendor_id: 'Seller',
  price: 'Selling price',
  mrp: 'MRP',
  stock_qty: 'Stock',
  weight_label: 'Pack / unit',
  brand: 'Brand',
  category_id: 'Category',
  subcategory_id: 'Subcategory',
  attributes: 'Catalog details',
  variants: 'Pack sizes',
};

export function fieldLabel(key, draft) {
  const m = String(key).match(/^variants\.(\d+)\.(\w+)$/);
  if (m) {
    const v = draft?.data?.variants?.[Number(m[1])];
    const which = v?.name || `Option ${Number(m[1]) + 1}`;
    return `${which}: ${m[2] === 'name' ? 'quantity' : LABELS[m[2]] || m[2]}`;
  }
  return LABELS[key] || key;
}

// 'missing' | 'problem' | 'uncertain' | null for one field key.
export function issueOf(draft, key) {
  if (!draft) return null;
  if ((draft.missing || []).includes(key)) return 'missing';
  if ((draft.problems || []).some((p) => p.field === key)) return 'problem';
  if ((draft.flags?.uncertain || []).includes(key)) return 'uncertain';
  return null;
}

// Short text under a form field, or undefined.
export function issueHint(draft, key) {
  const i = issueOf(draft, key);
  if (i === 'missing') return 'Missing — please fill';
  if (i === 'problem') return (draft.problems || []).find((p) => p.field === key)?.message;
  if (i === 'uncertain') return 'Please check this value';
  return undefined;
}

// [{ key: 'product' | 'variants.N', label, values: [n] }] -- the prices to ask about.
export function heardPrices(draft) {
  const h = draft?.flags?.heard_prices || {};
  return Object.keys(h).map((key) => {
    const m = key.match(/^variants\.(\d+)$/);
    const v = m ? draft?.data?.variants?.[Number(m[1])] : null;
    return { key, label: m ? v?.name || `Option ${Number(m[1]) + 1}` : null, values: h[key] || [] };
  });
}

const money = (n) => `₹${Number(n)}`;

// Everything still to look at, as plain sentences, most important first.
export function issueList(draft) {
  if (!draft) return [];
  const out = [];
  heardPrices(draft).forEach((h) => {
    out.push({
      kind: 'ask',
      text: `${h.label ? `${h.label}: ` : ''}heard ${h.values.map(money).join(', ')} — is it the MRP or the selling price?`,
    });
  });
  (draft.missing || []).forEach((k) => out.push({ kind: 'missing', text: `${fieldLabel(k, draft)} missing` }));
  (draft.problems || []).forEach((p) => out.push({ kind: 'missing', text: p.message }));
  (draft.flags?.uncertain || []).forEach((k) => out.push({ kind: 'uncertain', text: `Check ${fieldLabel(k, draft).toLowerCase()}` }));
  return out;
}

// Top of the form in draft mode: what was said / written, and what needs attention.
export function DraftReviewBanner({ draft }) {
  if (!draft) return null;
  const issues = issueList(draft);
  const said = draft.raw_text;
  const original = draft.flags?.name_original;
  return (
    <View style={styles.banner}>
      {said ? (
        <View style={styles.saidRow}>
          <Icon name={draft.source === 'image' ? 'image-outline' : 'mic-outline'} size={14} color="#555555" />
          <Text style={styles.said}>“{said}”</Text>
        </View>
      ) : null}
      {original && original !== draft.data?.name ? (
        <Text style={styles.original}>Name as said: {original}</Text>
      ) : null}
      {draft.error ? <Text style={[styles.issue, { color: REVIEW.red }]}>Last try failed: {draft.error}</Text> : null}
      {issues.map((it, i) => (
        <Text
          key={i}
          style={[styles.issue, { color: it.kind === 'uncertain' ? REVIEW.amber : REVIEW.red }]}
        >
          {it.kind === 'uncertain' ? '• ' : '! '}
          {it.text}
        </Text>
      ))}
      {!issues.length && !draft.error ? <Text style={styles.ok}>All details filled</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#F7F7F5',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ECECEC',
    padding: 12,
    marginBottom: 16,
  },
  saidRow: { flexDirection: 'row', gap: 6, alignItems: 'flex-start', marginBottom: 6 },
  said: { flex: 1, fontSize: 13, color: '#333333', fontStyle: 'italic' },
  original: { fontSize: 12, color: '#555555', marginBottom: 6 },
  issue: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  ok: { fontSize: 12, fontWeight: '600', color: '#327C15' },
});
