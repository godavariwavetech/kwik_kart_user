import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Switch, TouchableOpacity, StatusBar, ActivityIndicator, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { format } from 'date-fns';
import VendorHeader from './components/VendorHeader';
import VendorCalendarModal from './components/VendorCalendarModal';
import Button from '../../../../components/ui/Button';
import FormScreen from '../../../../components/ui/FormScreen';
import { FooterBar } from '../../../onboarding/components/createEventUi';
import { TextField, SelectField, FieldLabel } from '../../../../components/ui/adminForm';
import { VENDOR_GREEN } from './vendorMock';
import * as vendorPortalApi from '../../../../api/endpoints/vendorPortal';
import { showToast } from '../../toast';

// Create / edit a seller coupon (2026-11-19). POST / PUT /my/vendor/coupons. The server
// re-validates everything (own products only, limits, dates); this only helps fill it in.
const TYPES = [
  { key: 'percentage', label: 'Percentage (%)' },
  { key: 'fixed', label: 'Fixed Amount (₹)' },
];
const APPLIES = [
  { key: 1, label: 'All my products' },
  { key: 2, label: 'Selected products' },
  { key: 3, label: 'Selected categories' },
];

const str = (v) => (v === null || v === undefined ? '' : String(Number(v) % 1 === 0 ? Number(v) : v));
const toDate = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d) ? null : d;
};
const dayStr = (d) => (d ? format(d, 'yyyy-MM-dd') : null);
const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

function Segments({ options, value, onSelect }) {
  return (
    <View style={styles.segments}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <TouchableOpacity key={o.key} style={[styles.segment, on && styles.segmentOn]} activeOpacity={0.8} onPress={() => onSelect(o.key)}>
            <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// Checkbox list with a search box (the seller may have hundreds of products).
function PickList({ items, isOn, onToggle, empty, render }) {
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? items.filter((i) => String(i.name).toLowerCase().includes(s)) : items;
  }, [items, q]);
  if (!items.length) return <Text style={styles.hint}>{empty}</Text>;
  return (
    <View style={styles.pickBox}>
      {items.length > 8 ? (
        <View style={styles.searchRow}>
          <Icon name="search" size={15} color="#8A8A8A" />
          <TextInput style={styles.searchInput} placeholder="Search" placeholderTextColor="#B0B0B0" value={q} onChangeText={setQ} />
        </View>
      ) : null}
      {shown.slice(0, 200).map((i) => {
        const on = isOn(i);
        return (
          <TouchableOpacity key={`${i.kind || ''}${i.id}`} style={styles.pickRow} activeOpacity={0.7} onPress={() => onToggle(i)}>
            <Icon name={on ? 'checkbox' : 'square-outline'} size={20} color={on ? VENDOR_GREEN : '#B0B0B0'} />
            <Text style={styles.pickText} numberOfLines={1}>{render ? render(i) : i.name}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default function VendorCouponFormScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const existing = route?.params?.coupon || null;
  const isEdit = !!existing;

  const [code, setCode] = useState(existing?.code || '');
  const [title, setTitle] = useState(existing?.title || '');
  const [description, setDescription] = useState(existing?.description || '');
  const [type, setType] = useState(existing?.discount_type === 1 ? 'fixed' : 'percentage');
  const [value, setValue] = useState(str(existing?.discount_value));
  const [minOrder, setMinOrder] = useState(str(existing?.min_order_amount));
  const [maxDiscount, setMaxDiscount] = useState(str(existing?.max_discount_amount));
  const [appliesTo, setAppliesTo] = useState(existing?.applies_to || 1);
  const [productIds, setProductIds] = useState(existing?.product_ids || []);
  const [categoryIds, setCategoryIds] = useState(existing?.category_ids || []);
  const [subcategoryIds, setSubcategoryIds] = useState(existing?.subcategory_ids || []);
  const [validFrom, setValidFrom] = useState(toDate(existing?.valid_from));
  const [validTo, setValidTo] = useState(toDate(existing?.valid_to));
  const [usageLimit, setUsageLimit] = useState(str(existing?.usage_limit));
  const [perUser, setPerUser] = useState(str(existing?.per_user_limit));
  const [active, setActive] = useState(existing ? !!existing.is_active : true);
  const [options, setOptions] = useState(null);
  const [picker, setPicker] = useState(null); // 'from' | 'to'
  const [saving, setSaving] = useState(false);
  const [errorField, setErrorField] = useState(null);

  useEffect(() => {
    vendorPortalApi
      .couponOptions()
      .then((res) => setOptions(res.data))
      .catch((e) => {
        setOptions({ products: [], categories: [], subcategories: [] });
        showToast(e.message);
      });
  }, []);

  const used = isEdit && existing.used_count > 0;
  const toggleIn = (list, setList) => (item) =>
    setList(list.includes(item.id) ? list.filter((x) => x !== item.id) : [...list, item.id]);

  const categoryItems = useMemo(() => {
    if (!options) return [];
    // Each category followed by its subcategories (indented), so a seller can pick either level.
    const out = [];
    options.categories.forEach((c) => {
      out.push({ ...c, kind: 'c' });
      options.subcategories.filter((s) => s.category_id === c.id).forEach((s) => out.push({ ...s, kind: 's' }));
    });
    return out;
  }, [options]);

  const save = async () => {
    if (saving) return;
    setErrorField(null);
    const body = {
      code: code.trim().toUpperCase(),
      title: title.trim(),
      description: description.trim() || null,
      discount_type: type,
      discount_value: value,
      min_order_amount: minOrder,
      max_discount_amount: type === 'percentage' ? maxDiscount : null,
      applies_to: appliesTo,
      product_ids: appliesTo === 2 ? productIds : [],
      category_ids: appliesTo === 3 ? categoryIds : [],
      subcategory_ids: appliesTo === 3 ? subcategoryIds : [],
      valid_from: dayStr(validFrom),
      valid_to: dayStr(validTo),
      usage_limit: usageLimit,
      per_user_limit: perUser,
      is_active: active,
    };
    setSaving(true);
    try {
      if (isEdit) await vendorPortalApi.updateCoupon(existing.id, body);
      else await vendorPortalApi.createCoupon(body);
      showToast(isEdit ? 'Coupon updated' : 'Coupon created');
      navigation.goBack();
    } catch (e) {
      setErrorField(e.payload?.field || null);
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  const err = (f) => (errorField === f ? <Text style={styles.error}>Please check this field</Text> : null);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <VendorHeader navigation={navigation} title={isEdit ? 'Edit Coupon' : 'Create Coupon'} />

      <FormScreen style={styles.body} keyboardVerticalOffset={0}>
        <View style={styles.note}>
          <Icon name="information-circle-outline" size={16} color={VENDOR_GREEN} />
          <Text style={styles.noteText}>
            This coupon only discounts your products. In a cart with other sellers' items, the
            discount is worked out on your eligible items alone.
          </Text>
        </View>

        <TextField
          label="Coupon code"
          required
          value={code}
          onChangeText={(t) => setCode(t.replace(/[^a-zA-Z0-9]/g, '').toUpperCase())}
          placeholder="e.g. SAVE10"
          autoCapitalize="characters"
          maxLength={20}
          editable={!used}
          hint={used ? 'Already used by customers, so the code can\'t change' : '3-20 letters or numbers'}
        />
        {err('code')}
        <TextField label="Coupon name" required value={title} onChangeText={setTitle} placeholder="e.g. Weekend Dairy Offer" maxLength={100} />
        {err('title')}
        <TextField
          label="Description"
          value={description}
          onChangeText={setDescription}
          placeholder="Shown to customers (optional)"
          maxLength={150}
        />

        <FieldLabel required>Discount type</FieldLabel>
        <Segments options={TYPES} value={type} onSelect={setType} />
        <View style={styles.row}>
          <TextField
            style={styles.col}
            label={type === 'percentage' ? 'Discount (%)' : 'Discount amount'}
            required
            prefix={type === 'fixed' ? '₹' : undefined}
            value={value}
            onChangeText={setValue}
            keyboardType="decimal-pad"
            placeholder={type === 'percentage' ? 'e.g. 5' : 'e.g. 50'}
          />
          {type === 'percentage' ? (
            <TextField
              style={styles.col}
              label="Max discount"
              prefix="₹"
              value={maxDiscount}
              onChangeText={setMaxDiscount}
              keyboardType="decimal-pad"
              placeholder="No limit"
            />
          ) : null}
        </View>
        {err('discount_value')}
        {err('max_discount_amount')}
        <TextField
          label="Minimum eligible order amount"
          prefix="₹"
          value={minOrder}
          onChangeText={setMinOrder}
          keyboardType="decimal-pad"
          placeholder="No minimum"
          hint="Checked against your eligible items in the cart"
        />
        {err('min_order_amount')}

        <FieldLabel required>Applies to</FieldLabel>
        <Segments options={APPLIES} value={appliesTo} onSelect={setAppliesTo} />
        {appliesTo !== 1 && !options ? <ActivityIndicator color={VENDOR_GREEN} style={{ marginVertical: 12 }} /> : null}
        {appliesTo === 2 && options ? (
          <PickList
            items={options.products}
            isOn={(p) => productIds.includes(p.id)}
            onToggle={toggleIn(productIds, setProductIds)}
            empty="You have no products yet."
            render={(p) => `${p.name}${p.weight_label ? ` (${p.weight_label})` : ''}  ·  ₹${p.price}`}
          />
        ) : null}
        {appliesTo === 3 && options ? (
          <PickList
            items={categoryItems}
            isOn={(i) => (i.kind === 's' ? subcategoryIds : categoryIds).includes(i.id)}
            onToggle={(i) =>
              i.kind === 's' ? toggleIn(subcategoryIds, setSubcategoryIds)(i) : toggleIn(categoryIds, setCategoryIds)(i)
            }
            empty="Your products aren't in any category yet."
            render={(i) => (i.kind === 's' ? `    ${i.name}` : i.name)}
          />
        ) : null}
        {err('product_ids')}
        {err('category_ids')}

        <View style={styles.row}>
          <SelectField
            style={styles.col}
            label="Start date"
            value={validFrom ? format(validFrom, 'dd MMM yyyy') : ''}
            placeholder="Starts now"
            onPress={() => setPicker('from')}
            onClear={() => setValidFrom(null)}
          />
          <SelectField
            style={styles.col}
            label="Expiry date"
            value={validTo ? format(validTo, 'dd MMM yyyy') : ''}
            placeholder="No expiry"
            onPress={() => setPicker('to')}
            onClear={() => setValidTo(null)}
          />
        </View>
        {err('valid_from')}
        {err('valid_to')}

        <View style={styles.row}>
          <TextField
            style={styles.col}
            label="Total usage limit"
            value={usageLimit}
            onChangeText={setUsageLimit}
            keyboardType="number-pad"
            placeholder="Unlimited"
          />
          <TextField
            style={styles.col}
            label="Per-customer limit"
            value={perUser}
            onChangeText={setPerUser}
            keyboardType="number-pad"
            placeholder="Unlimited"
          />
        </View>
        {err('usage_limit')}
        {err('per_user_limit')}
        {isEdit ? <Text style={styles.hint}>Used {existing.used_count} time{existing.used_count === 1 ? '' : 's'} so far.</Text> : null}

        <View style={styles.activeRow}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.activeLabel}>Active</Text>
            <Text style={styles.activeHint}>Inactive coupons aren't shown to customers.</Text>
          </View>
          <Switch value={active} onValueChange={setActive} trackColor={{ false: '#D9D9D9', true: VENDOR_GREEN }} thumbColor="#FFFFFF" />
        </View>
      </FormScreen>

      <FooterBar style={{ paddingBottom: Math.max(insets.bottom, 10) }}>
        <Button
          title={saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Coupon'}
          onPress={save}
          disabled={saving}
          style={styles.saveBtn}
        />
      </FooterBar>

      {picker ? (
        <VendorCalendarModal
          value={picker === 'from' ? validFrom || new Date() : validTo || validFrom || new Date()}
          title={picker === 'from' ? 'Start Date' : 'Expiry Date'}
          minimumDate={picker === 'to' ? validFrom || startOfToday() : isEdit ? undefined : startOfToday()}
          maximumDate={picker === 'from' ? validTo || undefined : undefined}
          onSelect={picker === 'from' ? setValidFrom : setValidTo}
          onClose={() => setPicker(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  body: { paddingHorizontal: 16 },
  note: {
    flexDirection: 'row', gap: 8, backgroundColor: '#F4FAF0', borderRadius: 10, padding: 12, marginTop: 12, marginBottom: 4,
  },
  noteText: { flex: 1, fontSize: 12, color: '#3F6B2A', lineHeight: 17 },
  row: { flexDirection: 'row', gap: 12 },
  col: { flex: 1, minWidth: 0 },
  segments: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  segment: { borderWidth: 1, borderColor: '#D9D9D9', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7 },
  segmentOn: { borderColor: VENDOR_GREEN, backgroundColor: '#EAF6E3' },
  segmentText: { fontSize: 13, color: '#555555', fontWeight: '600' },
  segmentTextOn: { color: VENDOR_GREEN },
  pickBox: { borderWidth: 1, borderColor: '#EAEAEA', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 12 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 1, borderBottomColor: '#F1F1F1' },
  searchInput: { flex: 1, paddingVertical: 8, fontSize: 13, color: '#1A1A1A' },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9 },
  pickText: { flex: 1, fontSize: 13, color: '#1A1A1A' },
  hint: { fontSize: 12, color: '#8A8A8A', marginBottom: 12 },
  error: { fontSize: 12, color: '#DC2626', marginTop: -6, marginBottom: 10 },
  activeRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: '#EAEAEA',
    borderRadius: 12, padding: 14, marginTop: 12, marginBottom: 20,
  },
  activeLabel: { fontSize: 14, fontWeight: '700', color: '#1A1A1A' },
  activeHint: { fontSize: 12, color: '#8A8A8A', marginTop: 2 },
  saveBtn: { backgroundColor: VENDOR_GREEN },
});
