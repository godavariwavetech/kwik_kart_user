import React, { useEffect, useState } from 'react';
import {
  Modal, View, Text, TouchableOpacity, Pressable, ScrollView, StyleSheet, TextInput, Image,
  Keyboard, Platform, ActivityIndicator, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import Feather from 'react-native-vector-icons/Feather';
import { VENDOR_GREEN } from '../vendorMock';
import { resolveImage } from '../../../imageUrl';
import { effectiveQty, fmtQty, amountFor, fmtMoney } from '../../../orderQty';
import { showToast } from '../../../toast';

const C = {
  ink: '#1A1A1A',
  gray: '#8A8A8A',
  line: '#EEEEEE',
  soft: '#F6F8F4',
  greenTint: '#EEF7E8',
  amber: '#DB8827',
  amberTint: '#FFF6EA',
  red: '#DC2626',
  redTint: '#FEECEC',
};

// Keyboard height while it's up (0 when down). An RN Modal isn't resized by the window's
// adjustResize, and KeyboardAvoidingView doesn't move it on Android, so the sheet is lifted by
// this much instead -- same on iOS, where the "will" events keep it in step with the keyboard.
function useKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => setHeight(e.endCoordinates?.height || 0));
    const hide = Keyboard.addListener(hideEvt, () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

// Edit Quantities bottom sheet (2026-10-23), replacing the inline editor on
// VendorOrderTrackingScreen. The vendor lowers a line they're short on (partial packs included)
// and, since 2026-10-24, can put in another available size of the same product instead -- 5 kg
// ordered, only 2 kg packs in stock: add 2 x 2 kg. The new total may not go above what the
// customer agreed to pay (the server refuses it too). `mode` picks the primary button: 'accept'
// on a new order saves any changes and accepts in one tap (no changes -> plain accept), 'save' on
// an already-accepted order just saves. The sheet is its own confirmation -- the app-wide
// confirm() overlay renders under an RN Modal.
//   variantOptions: { [product_id]: [{ variant_id, name, price, mrp }] } (GET order detail)
//   agreedTotal:    the items total as the customer placed it, the ceiling for the new one
// Clothes and Try & Buy (2026-11-25): a line with `whole_units` (from the server -- clothes, and
// every Try & Buy line) changes only by whole pieces, and the server offers no other size for it
// (the customer chose that size/colour). `tryBuy`: the items go out on trial at no charge, so the
// sheet counts pieces instead of rupees.
export default function VendorEditQtyModal({
  visible, orderNumber, items, variantOptions = {}, agreedTotal = 0, mode, busy, onClose, onSubmit, tryBuy = false,
}) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const keyboard = useKeyboardHeight();
  const [draft, setDraft] = useState({});
  // Sizes added in place of what's short: { [variant_id]: { product_id, variant_id, name, price, qty } }
  const [added, setAdded] = useState({});
  const [reason, setReason] = useState('');
  // Return-to-stock toggle retired (2026-10-24): stock now comes off when the order is delivered,
  // by its final quantities, so a reduced line never took anything off stock to give back.
  // const [restock, setRestock] = useState(false);

  // Fresh draft every time the sheet opens, from the order's current quantities.
  useEffect(() => {
    if (!visible) return;
    setDraft(Object.fromEntries(items.map((it) => [it.id, fmtQty(effectiveQty(it))])));
    setAdded({});
    setReason('');
    // setRestock(false);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const qtyOf = (it) => {
    const v = Number(String(draft[it.id] ?? '').replace(',', '.'));
    return Number.isFinite(v) ? v : NaN;
  };
  const whole = (it) => tryBuy || !!it.whole_units;
  // Whole-piece lines take digits only.
  const setQty = (it, v) => setDraft((d) => ({ ...d, [it.id]: whole(it) ? String(v).replace(/[^0-9]/g, '') : v }));
  const step = (it, delta) => {
    const cur = Number.isFinite(qtyOf(it)) ? qtyOf(it) : effectiveQty(it);
    const base = whole(it) ? Math.round(cur) : cur;
    const next = Math.min(effectiveQty(it), Math.max(0, Math.round((base + delta) * 1000) / 1000));
    setQty(it, fmtQty(next));
  };

  const addSize = (productId, opt) =>
    setAdded((a) => ({
      ...a,
      [opt.variant_id]: { product_id: productId, variant_id: opt.variant_id, name: opt.name, price: Number(opt.price), qty: 1 },
    }));
  const stepAdded = (variantId, delta) =>
    setAdded((a) => {
      const row = a[variantId];
      const qty = Math.min(999, Math.max(1, row.qty + delta));
      return { ...a, [variantId]: { ...row, qty } };
    });
  const removeAdded = (variantId) =>
    setAdded((a) => {
      const next = { ...a };
      delete next[variantId];
      return next;
    });
  const addedRows = Object.values(added);

  // Preview only -- the server recomputes every amount from its own prices.
  const oldTotal = items.reduce((s, it) => s + Number(it.unit_price) * effectiveQty(it), 0);
  const addedTotal = addedRows.reduce((s, r) => s + r.price * r.qty, 0);
  const newTotal = items.reduce((s, it) => s + Number(it.unit_price) * (qtyOf(it) || 0), 0) + addedTotal;
  const ceiling = agreedTotal || oldTotal;
  const overCeiling = newTotal > ceiling + 0.005;
  const changedCount = items.filter((it) => qtyOf(it) !== effectiveQty(it)).length + addedRows.length;
  // Try & Buy: pieces, not rupees (every trial item is at ₹0).
  const oldPieces = items.reduce((s, it) => s + effectiveQty(it), 0);
  const newPieces = items.reduce((s, it) => s + (qtyOf(it) || 0), 0);
  const allWhole = items.length > 0 && items.every(whole);
  const someWhole = items.some(whole);

  const submit = () => {
    const changes = [];
    for (const it of items) {
      const q = qtyOf(it);
      if (!Number.isFinite(q) || q < 0) return showToast(`Enter a valid quantity for ${it.product_name}`);
      if (whole(it) && !Number.isInteger(q)) return showToast(`${it.product_name}: whole pieces only`);
      if (q > effectiveQty(it)) return showToast(`${it.product_name}: quantity can only be reduced`);
      if (q !== effectiveQty(it)) changes.push({ item_id: it.id, qty: Math.round(q * 1000) / 1000 });
    }
    if (!changes.length && !addedRows.length && mode === 'save') return showToast('No quantity was changed');
    if (tryBuy ? newPieces <= 0 : newTotal <= 0) return showToast('Every item is at zero. Reject the order instead.');
    if (!tryBuy && overCeiling) {
      return showToast(`The new total can't be more than the customer's order (${fmtMoney(ceiling)}). Reduce something else or add fewer packs.`);
    }
    onSubmit({
      changes,
      added: addedRows.map((r) => ({ product_id: r.product_id, variant_id: r.variant_id, qty: r.qty })),
      reason: reason.trim() || undefined,
    });
  };

  const primaryLabel = mode === 'accept' ? (changedCount ? 'Update & Accept' : 'Accept Order') : 'Save Changes';
  // Sizes are offered once per product, under its first line.
  const firstLineOf = {};
  items.forEach((it) => {
    if (firstLineOf[it.product_id] === undefined) firstLineOf[it.product_id] = it.id;
  });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={busy ? undefined : onClose}
    >
      <View style={[styles.backdrop, { paddingBottom: keyboard }]}>
        <Pressable style={styles.flex} onPress={busy ? undefined : onClose} />
        <View style={[styles.sheet, { maxHeight: (windowHeight - keyboard) * 0.9 }]}>
          <View style={styles.grabber} />

          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <Feather name="edit-3" size={18} color={VENDOR_GREEN} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.title}>Edit Quantities</Text>
              <Text style={styles.subtitle}>Order #{orderNumber} · reduce what you can't supply</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} disabled={busy} hitSlop={8}>
              <Icon name="close" size={20} color={C.ink} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
            <View style={styles.tip}>
              <Icon name="information-circle" size={16} color={C.amber} />
              <Text style={styles.tipText}>
                {tryBuy
                  ? 'Remove the pieces you can\'t send for the trial. Whole pieces only -- sizes and colours can\'t be swapped, the customer picked them. The charge stays the Try & Buy delivery charge.'
                  : allWhole
                    ? 'Reduce or remove the pieces you can\'t supply. Whole pieces only -- sizes and colours can\'t be swapped, the customer picked them.'
                    : someWhole
                      ? 'Partial packs are allowed on groceries: 0.5 of a 500 g pack is 250 g, charged at half the price. Clothes can only be reduced in whole pieces.'
                      : 'Partial packs are allowed: 0.5 of a 500 g pack is 250 g, charged at half the price. Out of a size? Add another size of the same product instead.'}
              </Text>
            </View>

            {items.map((it) => {
              const max = effectiveQty(it);
              const q = qtyOf(it);
              const valid = Number.isFinite(q);
              const changed = valid && q !== max;
              const removed = valid && q === 0;
              const amount = valid ? amountFor(q, it.weight_label) : null;
              const sizes =
                firstLineOf[it.product_id] === it.id
                  ? (variantOptions[it.product_id] || []).filter((o) => !added[o.variant_id])
                  : [];
              return (
                <View key={it.id} style={[styles.itemCard, changed && styles.itemCardChanged]}>
                  <View style={styles.itemTop}>
                    <Image source={{ uri: resolveImage(it.image_url) }} style={[styles.thumb, removed && styles.dim]} />
                    <View style={styles.flex}>
                      <Text style={[styles.itemName, removed && styles.dim]} numberOfLines={2}>{it.product_name}</Text>
                      <Text style={styles.itemMeta}>
                        {it.weight_label ? `${it.weight_label} · ` : ''}
                        {tryBuy ? 'On trial' : `₹${it.unit_price} each`}
                      </Text>
                    </View>
                    {changed ? (
                      <View style={[styles.tag, removed ? styles.tagRed : styles.tagAmber]}>
                        <Text style={[styles.tagText, { color: removed ? C.red : C.amber }]}>
                          {removed ? 'Removed' : 'Reduced'}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.itemBottom}>
                    <View style={styles.stepper}>
                      <TouchableOpacity
                        style={[styles.stepBtn, (!valid || q <= 0) && styles.stepBtnOff]}
                        onPress={() => step(it, -1)}
                        disabled={busy || !valid || q <= 0}
                      >
                        <Icon name="remove" size={18} color={VENDOR_GREEN} />
                      </TouchableOpacity>
                      <TextInput
                        style={styles.stepInput}
                        value={draft[it.id]}
                        onChangeText={(v) => setQty(it, v)}
                        keyboardType={whole(it) ? 'number-pad' : 'decimal-pad'}
                        maxLength={8}
                        selectTextOnFocus
                        editable={!busy}
                      />
                      <TouchableOpacity
                        style={[styles.stepBtn, (!valid || q >= max) && styles.stepBtnOff]}
                        onPress={() => step(it, 1)}
                        disabled={busy || !valid || q >= max}
                      >
                        <Icon name="add" size={18} color={VENDOR_GREEN} />
                      </TouchableOpacity>
                    </View>
                    <View style={styles.lineRight}>
                      <Text style={styles.ofText}>of {fmtQty(max)}{amount ? ` · ${amount}` : ''}</Text>
                      {tryBuy ? null : (
                        <View style={styles.lineTotals}>
                          {changed ? <Text style={styles.struck}>{fmtMoney(Number(it.unit_price) * max)}</Text> : null}
                          <Text style={styles.lineTotal}>{valid ? fmtMoney(Number(it.unit_price) * q) : '—'}</Text>
                        </View>
                      )}
                    </View>
                  </View>

                  {sizes.length ? (
                    <View style={styles.sizes}>
                      <Text style={styles.sizesLabel}>Other sizes available</Text>
                      <View style={styles.sizeChips}>
                        {sizes.map((o) => (
                          <TouchableOpacity
                            key={o.variant_id}
                            style={styles.sizeChip}
                            activeOpacity={0.8}
                            onPress={() => addSize(it.product_id, o)}
                            disabled={busy}
                          >
                            <Icon name="add-circle-outline" size={15} color={VENDOR_GREEN} />
                            <Text style={styles.sizeChipText}>
                              {o.name} · ₹{Number(o.price)}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>
                  ) : null}
                </View>
              );
            })}

            {addedRows.map((r) => (
              <View key={r.variant_id} style={[styles.itemCard, styles.itemCardAdded]}>
                <View style={styles.itemTop}>
                  <View style={[styles.thumb, styles.addedIcon]}>
                    <Feather name="plus" size={20} color={VENDOR_GREEN} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.itemName} numberOfLines={2}>
                      {String(items.find((it) => it.product_id === r.product_id)?.product_name || '').split(' - ')[0]} - {r.name}
                    </Text>
                    <Text style={styles.itemMeta}>{r.name} · ₹{r.price} each</Text>
                  </View>
                  <TouchableOpacity onPress={() => removeAdded(r.variant_id)} disabled={busy} hitSlop={8}>
                    <Icon name="trash-outline" size={18} color={C.red} />
                  </TouchableOpacity>
                </View>
                <View style={styles.itemBottom}>
                  <View style={styles.stepper}>
                    <TouchableOpacity
                      style={[styles.stepBtn, r.qty <= 1 && styles.stepBtnOff]}
                      onPress={() => stepAdded(r.variant_id, -1)}
                      disabled={busy || r.qty <= 1}
                    >
                      <Icon name="remove" size={18} color={VENDOR_GREEN} />
                    </TouchableOpacity>
                    <Text style={styles.stepInput}>{r.qty}</Text>
                    <TouchableOpacity style={styles.stepBtn} onPress={() => stepAdded(r.variant_id, 1)} disabled={busy}>
                      <Icon name="add" size={18} color={VENDOR_GREEN} />
                    </TouchableOpacity>
                  </View>
                  <View style={styles.lineRight}>
                    <View style={[styles.tag, styles.tagGreen]}>
                      <Text style={[styles.tagText, { color: VENDOR_GREEN }]}>Added</Text>
                    </View>
                    <Text style={[styles.lineTotal, styles.addedTotal]}>{fmtMoney(r.price * r.qty)}</Text>
                  </View>
                </View>
              </View>
            ))}

            <Text style={styles.label}>Reason for the customer</Text>
            <View style={styles.reasonBox}>
              <Feather name="message-square" size={15} color={C.gray} />
              <TextInput
                style={styles.reasonInput}
                value={reason}
                onChangeText={setReason}
                placeholder={allWhole ? 'e.g. size L is out of stock' : 'e.g. only 2 kg packs in stock'}
                placeholderTextColor={C.gray}
                maxLength={255}
                editable={!busy}
              />
            </View>

            {/* Return to stock -- retired with stock-on-delivery (2026-10-24), see `restock` above.
            <View style={styles.restockRow}>
              <View style={styles.restockIcon}>
                <Feather name="package" size={16} color={VENDOR_GREEN} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.restockTitle}>Return to stock</Text>
                <Text style={styles.restockSub}>Put removed whole packs back in inventory</Text>
              </View>
              <Switch
                value={restock}
                onValueChange={setRestock}
                disabled={busy}
                trackColor={{ true: '#A6D88A', false: '#DDDDDD' }}
                thumbColor={restock ? VENDOR_GREEN : '#FFFFFF'}
              />
            </View>
            */}
          </ScrollView>

          {/* Clear of the phone's navigation bar when the keyboard is down; right on top of the
              keyboard when it's up. */}
          <View style={[styles.footer, { paddingBottom: keyboard ? 12 : 16 + insets.bottom }]}>
            {tryBuy ? (
              // Try & Buy: nothing is billed for the items, so the sheet counts pieces.
              <View style={styles.summary}>
                <View style={styles.flex}>
                  <Text style={styles.summaryLabel}>Pieces going out for trial</Text>
                  <Text style={styles.summarySub}>
                    {changedCount ? `${changedCount} change${changedCount > 1 ? 's' : ''}` : 'No changes yet'}
                  </Text>
                </View>
                <View style={styles.summaryRight}>
                  {changedCount ? <Text style={styles.struck}>{fmtQty(oldPieces)}</Text> : null}
                  <Text style={styles.summaryTotal}>{fmtQty(newPieces)}</Text>
                </View>
              </View>
            ) : (
            <View style={styles.summary}>
              <View style={styles.flex}>
                <Text style={styles.summaryLabel}>New items total</Text>
                {overCeiling ? (
                  <Text style={[styles.summarySub, styles.summaryWarn]}>
                    Above the customer's order of {fmtMoney(ceiling)}
                  </Text>
                ) : changedCount ? (
                  <Text style={styles.summarySub}>
                    {changedCount} change{changedCount > 1 ? 's' : ''}
                    {oldTotal > newTotal ? ` · customer saves ${fmtMoney(oldTotal - newTotal)}` : ''}
                  </Text>
                ) : (
                  <Text style={styles.summarySub}>No changes yet</Text>
                )}
              </View>
              <View style={styles.summaryRight}>
                {changedCount ? <Text style={styles.struck}>{fmtMoney(oldTotal)}</Text> : null}
                <Text style={[styles.summaryTotal, overCeiling && styles.summaryTotalWarn]}>{fmtMoney(newTotal)}</Text>
              </View>
            </View>
            )}

            <View style={styles.actions}>
              <TouchableOpacity style={[styles.btn, styles.cancelBtn]} activeOpacity={0.85} onPress={onClose} disabled={busy}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, styles.primaryBtn, (busy || overCeiling) && styles.btnBusy]}
                activeOpacity={0.85}
                onPress={submit}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Icon name={mode === 'accept' ? 'checkmark-circle' : 'save-outline'} size={18} color="#FFFFFF" />
                    <Text style={styles.primaryText}>{primaryLabel}</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 8,
  },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#DADADA', marginBottom: 8 },

  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 10 },
  headerIcon: {
    width: 40, height: 40, borderRadius: 12, backgroundColor: C.greenTint, alignItems: 'center', justifyContent: 'center',
  },
  title: { fontSize: 17, fontWeight: '800', color: C.ink },
  subtitle: { fontSize: 12, color: C.gray, marginTop: 2 },
  closeBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#F2F2F2', alignItems: 'center', justifyContent: 'center' },

  // Shrinks to fit inside the sheet's maxHeight, so a long item list scrolls between a fixed
  // header and footer instead of pushing the action buttons off screen (RN's flexShrink is 0).
  body: { flexGrow: 0, flexShrink: 1 },
  bodyContent: { paddingHorizontal: 16, paddingBottom: 16, paddingTop: 4 },

  tip: {
    flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: C.amberTint,
    borderRadius: 12, padding: 10, marginBottom: 12,
  },
  tipText: { flex: 1, fontSize: 12, color: '#7A5418', lineHeight: 17 },

  itemCard: { borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 12, marginBottom: 10, backgroundColor: '#FFFFFF' },
  itemCardChanged: { borderColor: '#F3D2A6', backgroundColor: '#FFFCF7' },
  itemCardAdded: { borderColor: '#CDE8BC', backgroundColor: '#F8FCF5' },
  itemTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 52, height: 52, borderRadius: 12, backgroundColor: '#EEEEEE' },
  addedIcon: { backgroundColor: C.greenTint, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.4 },
  itemName: { fontSize: 13, fontWeight: '700', color: C.ink, lineHeight: 18 },
  itemMeta: { fontSize: 11, color: C.gray, marginTop: 3 },
  tag: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  tagAmber: { backgroundColor: C.amberTint },
  tagRed: { backgroundColor: C.redTint },
  tagGreen: { backgroundColor: C.greenTint, alignSelf: 'flex-end' },
  tagText: { fontSize: 10, fontWeight: '800' },

  itemBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  stepper: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: C.soft, borderRadius: 12,
    borderWidth: 1, borderColor: '#E3ECDC',
  },
  stepBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  stepBtnOff: { opacity: 0.3 },
  stepInput: { minWidth: 48, paddingVertical: 4, fontSize: 15, fontWeight: '800', color: C.ink, textAlign: 'center' },
  lineRight: { alignItems: 'flex-end' },
  ofText: { fontSize: 11, color: C.gray },
  lineTotals: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 2 },
  lineTotal: { fontSize: 15, fontWeight: '800', color: VENDOR_GREEN },
  addedTotal: { marginTop: 4 },
  struck: { fontSize: 12, color: C.gray, textDecorationLine: 'line-through' },

  sizes: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line },
  sizesLabel: { fontSize: 11, fontWeight: '700', color: C.gray, marginBottom: 8 },
  sizeChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sizeChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: '#CDE8BC',
    backgroundColor: C.greenTint, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6,
  },
  sizeChipText: { fontSize: 12, fontWeight: '700', color: VENDOR_GREEN },

  label: { fontSize: 12, fontWeight: '700', color: C.ink, marginTop: 6, marginBottom: 6 },
  reasonBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: C.line,
    borderRadius: 12, paddingHorizontal: 12, backgroundColor: '#FAFAFA',
  },
  reasonInput: { flex: 1, paddingVertical: 10, fontSize: 13, color: C.ink },

  footer: {
    borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 16, paddingTop: 12,
    backgroundColor: '#FFFFFF',
  },
  summary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 12 },
  summaryLabel: { fontSize: 13, fontWeight: '700', color: C.ink },
  summarySub: { fontSize: 11, color: C.gray, marginTop: 2 },
  summaryWarn: { color: C.red, fontWeight: '700' },
  summaryRight: { alignItems: 'flex-end' },
  summaryTotal: { fontSize: 20, fontWeight: '800', color: VENDOR_GREEN },
  summaryTotalWarn: { color: C.red },

  actions: { flexDirection: 'row', gap: 10 },
  btn: { height: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
  cancelBtn: { flex: 1, borderWidth: 1.5, borderColor: '#DDDDDD', backgroundColor: '#FFFFFF' },
  cancelText: { fontSize: 15, fontWeight: '700', color: C.ink },
  primaryBtn: {
    flex: 1.6, backgroundColor: VENDOR_GREEN,
    shadowColor: VENDOR_GREEN, shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 4,
  },
  btnBusy: { opacity: 0.6 },
  primaryText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
});
