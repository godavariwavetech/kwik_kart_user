import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, Switch, Platform, StyleSheet, ActivityIndicator, Image } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import DateTimePicker from '@react-native-community/datetimepicker';
import Icon from 'react-native-vector-icons/Ionicons';
import { format } from 'date-fns';
import FormScreen from '../../../../components/ui/FormScreen';
import * as contestApi from '../../../../api/endpoints/fashionContest';
import { CONTEST_STATUS } from '../../fashionContest';
import { showToast } from '../../toast';
import { ECOM } from '../../palette';
import { GreenHeader } from './deliveryBoyUi';
import { Field, handleContestError, toSql, styles as ui } from './fashionContestUi';

// Create / edit a Fashion Contest -> POST /fashion-contest/contests (+ /update). The status of an
// existing contest is changed from its details screen (POST /contests/status), not here.
const START_STATUSES = ['draft', 'upcoming', 'active'];
const parse = (v, fallback) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : fallback;
};

export default function FashionContestFormScreen() {
  const navigation = useNavigation();
  const { orgId, contest } = useRoute().params || {};
  const editing = !!contest;
  const insets = useSafeAreaInsets();

  const [title, setTitle] = useState(contest?.title || '');
  const [description, setDescription] = useState(contest?.description || '');
  const [hashtag, setHashtag] = useState(contest?.hashtag || '');
  const [rules, setRules] = useState(contest?.rules || '');
  const [banner, setBanner] = useState(contest?.banner_image || '');
  const [start, setStart] = useState(parse(contest?.start_date, new Date()));
  const [end, setEnd] = useState(parse(contest?.end_date, new Date(Date.now() + 7 * 86400000)));
  const [status, setStatus] = useState('draft');
  const [isActive, setIsActive] = useState(contest ? !!contest.is_active : true);
  const [entryApprovalMode, setEntryApprovalMode] = useState(contest?.entry_approval_mode || 'manual');
  const [picker, setPicker] = useState(null); // 'start' | 'end' | null
  const [saving, setSaving] = useState(false);
  // Prizes entered with a NEW contest (saved in the same call). An existing contest's prizes are
  // edited from its details screen.
  const [prizes, setPrizes] = useState([]);
  const addPrizeRow = () => setPrizes((list) => [...list, { rank: String(list.length + 1), title: '', description: '', value: '' }]);
  const setPrizeField = (i, k, v) => setPrizes((list) => list.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
  const removePrizeRow = (i) => setPrizes((list) => list.filter((_, j) => j !== i));

  // Applies To (scope_type) -- same three-way scope kkdashboard's Add/Edit Contest modal offers
  // Super Admin: every product at this store (default), a department/category restriction, or an
  // explicit product pick list. Unlike kkdashboard there's no Stores picker here -- the server
  // always fixes vendor_ids to this org's own vendors (fashionContestAdminCtrl.addContest), so
  // departments/categories/products are all scoped to this store from the start, no "pick a
  // store first" step needed.
  const [scopeType, setScopeType] = useState(contest?.scope_type || 'all');
  const [departments, setDepartments] = useState([]);
  const [allCategories, setAllCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [deptIds, setDeptIds] = useState(Array.from(new Set((contest?.scope || []).map((s) => s.department_id))));
  const [catIds, setCatIds] = useState((contest?.scope || []).filter((s) => s.category_id).map((s) => s.category_id));
  const [productIds, setProductIds] = useState((contest?.scope_products || []).map((p) => p.product_id));

  useEffect(() => {
    contestApi.listDepartments(orgId).then((r) => setDepartments(r.data || [])).catch(() => {});
    contestApi.listCategories(orgId).then((r) => setAllCategories(r.data || [])).catch(() => {});
    contestApi.listProducts(orgId).then((r) => setProducts(r.data || [])).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  const categoriesForDepts = allCategories.filter((c) => deptIds.indexOf(c.department_id) !== -1);

  const toggleDept = (id) => setDeptIds((cur) => {
    const next = cur.indexOf(id) !== -1 ? cur.filter((x) => x !== id) : [...cur, id];
    // Drop any picked category that no longer belongs to a selected department.
    setCatIds((cats) => cats.filter((cid) => {
      const cat = allCategories.find((c) => c.id === cid);
      return cat && next.indexOf(cat.department_id) !== -1;
    }));
    return next;
  });
  const toggleCat = (id) => setCatIds((cur) => (cur.indexOf(id) !== -1 ? cur.filter((x) => x !== id) : [...cur, id]));
  const toggleProduct = (id) => setProductIds((cur) => (cur.indexOf(id) !== -1 ? cur.filter((x) => x !== id) : [...cur, id]));

  // fashion_contest_scope_t rows: a department with no categories picked under it means "the
  // whole department" (category_id null), one with some picked narrows to just those -- same
  // shape kkdashboard's buildScopePayload builds.
  const buildScopePayload = () => {
    const catsByDept = {};
    allCategories.forEach((c) => {
      if (catIds.indexOf(c.id) !== -1) {
        catsByDept[c.department_id] = catsByDept[c.department_id] || [];
        catsByDept[c.department_id].push(c.id);
      }
    });
    const rows = [];
    deptIds.forEach((d) => {
      const cats = catsByDept[d];
      if (cats && cats.length) cats.forEach((catId) => rows.push({ department_id: d, category_id: catId }));
      else rows.push({ department_id: d, category_id: null });
    });
    return rows;
  };

  // Banner: picked from the gallery and sent as a base64 data URI in `banner_image`; the server's
  // media middleware stores it and saves the URL (same as the store banners). An existing contest's
  // banner stays a plain URL until a new image is picked.
  const pickBanner = async () => {
    const r = await launchImageLibrary({ mediaType: 'photo', includeBase64: true, maxWidth: 1600, maxHeight: 1600, quality: 0.8 });
    if (r.didCancel) return;
    if (r.errorCode) return showToast(r.errorMessage || 'Could not open the gallery');
    const asset = r.assets?.[0];
    if (asset?.base64) setBanner(`data:${asset.type || 'image/jpeg'};base64,${asset.base64}`);
  };

  const onPick = (_e, value) => {
    const which = picker;
    setPicker(null);
    if (!value) return;
    if (which === 'start') {
      const d = new Date(value);
      d.setHours(0, 0, 0, 0);
      setStart(d);
      if (d > end) setEnd(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59));
    } else {
      const d = new Date(value);
      d.setHours(23, 59, 59, 0);
      setEnd(d);
    }
  };

  const save = async () => {
    if (!title.trim()) return showToast('Enter a contest title');
    if (end < start) return showToast('End date must be after the start date');
    if (scopeType === 'dept_category' && !deptIds.length) return showToast('Select at least one department or category, or switch Applies To back to All');
    if (scopeType === 'products' && !productIds.length) return showToast('Select at least one product, or switch Applies To back to All');
    const body = {
      title: title.trim(),
      description: description.trim(),
      hashtag: hashtag.trim(),
      rules: rules.trim(),
      banner_image: banner,
      start_date: toSql(start),
      end_date: toSql(end),
      is_active: isActive,
      entry_approval_mode: entryApprovalMode,
      scope_type: scopeType,
      scope: scopeType === 'dept_category' ? buildScopePayload() : [],
      scope_product_ids: scopeType === 'products' ? productIds : [],
    };
    let prizeBody = [];
    if (!editing) {
      // A blank row is ignored; a started one needs a rank and a title, and each rank only once.
      const used = prizes.filter((p) => p.title.trim() || p.value.trim() || p.description.trim());
      const ranks = new Set();
      for (const p of used) {
        const rank = Number(p.rank);
        if (!Number.isInteger(rank) || rank < 1) return showToast('Each prize needs a rank (1, 2, 3 …)');
        if (!p.title.trim()) return showToast(`Enter a title for prize ${rank}`);
        if (ranks.has(rank)) return showToast(`Rank ${rank} is used twice`);
        if (p.value.trim() && Number.isNaN(Number(p.value))) return showToast(`Prize ${rank}: value must be a number`);
        ranks.add(rank);
      }
      prizeBody = used.map((p) => ({
        rank: Number(p.rank),
        title: p.title.trim(),
        description: p.description.trim(),
        value: p.value.trim() === '' ? null : Number(p.value),
      }));
    }
    setSaving(true);
    try {
      if (editing) await contestApi.updateContest(orgId, { ...body, id: contest.id });
      else await contestApi.addContest(orgId, { ...body, status, prizes: prizeBody });
      showToast(editing ? 'Saved and submitted for review' : 'Submitted for review');
      navigation.goBack();
    } catch (e) {
      handleContestError(e);
    } finally {
      setSaving(false);
    }
  };

  const dateRow = (label, value, which) => (
    <Field label={label} required>
      <TouchableOpacity style={[ui.input, styles.dateRow]} activeOpacity={0.8} onPress={() => setPicker(which)}>
        <Text style={styles.dateText}>{format(value, 'EEE, dd MMM yyyy')}</Text>
        <Icon name="calendar-outline" size={18} color="#6B7280" />
      </TouchableOpacity>
    </Field>
  );

  return (
    <View style={styles.container}>
      <GreenHeader title={editing ? 'Edit contest' : 'New contest'} subtitle="Fashion Contest" />
      {(
        <FormScreen keyboardVerticalOffset={0} style={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
          <Field label="Title" required>
            <TextInput style={ui.input} value={title} onChangeText={setTitle} maxLength={150} placeholder="e.g. Diwali Style Showdown" placeholderTextColor="#9AA0A6" />
          </Field>
          <Field label="Description">
            <TextInput style={[ui.input, styles.multi]} value={description} onChangeText={setDescription} multiline placeholder="What is this contest about?" placeholderTextColor="#9AA0A6" />
          </Field>
          <Field label="Hashtag">
            <TextInput style={ui.input} value={hashtag} onChangeText={setHashtag} maxLength={60} autoCapitalize="none" placeholder="#KwikkartStyle" placeholderTextColor="#9AA0A6" />
          </Field>
          {dateRow('Start date', start, 'start')}
          {dateRow('End date', end, 'end')}
          <Field label="Rules">
            <TextInput style={[ui.input, styles.multi]} value={rules} onChangeText={setRules} multiline placeholder="Eligibility, voting and judging rules" placeholderTextColor="#9AA0A6" />
          </Field>

          <Field label="Applies to">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
              {[
                { key: 'all', label: 'All products' },
                { key: 'dept_category', label: 'Departments / categories' },
                { key: 'products', label: 'Specific products' },
              ].map((o) => (
                <TouchableOpacity key={o.key} style={[styles.chip, scopeType === o.key && styles.chipOn]} activeOpacity={0.8} onPress={() => setScopeType(o.key)}>
                  <Text style={[styles.chipText, scopeType === o.key && styles.chipTextOn]}>{o.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </Field>

          {scopeType === 'dept_category' ? (
            <>
              <Field label="Departments">
                {departments.length === 0 ? (
                  <Text style={styles.scopeHint}>No fashion departments found.</Text>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
                    {departments.map((d) => (
                      <TouchableOpacity key={d.id} style={[styles.chip, deptIds.indexOf(d.id) !== -1 && styles.chipOn]} activeOpacity={0.8} onPress={() => toggleDept(d.id)}>
                        <Text style={[styles.chipText, deptIds.indexOf(d.id) !== -1 && styles.chipTextOn]}>{d.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}
              </Field>
              <Field label="Categories">
                {!deptIds.length ? (
                  <Text style={styles.scopeHint}>Pick a department first (optional -- narrows it).</Text>
                ) : categoriesForDepts.length === 0 ? (
                  <Text style={styles.scopeHint}>No categories under the picked department(s) -- the whole department applies.</Text>
                ) : (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
                    {categoriesForDepts.map((c) => (
                      <TouchableOpacity key={c.id} style={[styles.chip, catIds.indexOf(c.id) !== -1 && styles.chipOn]} activeOpacity={0.8} onPress={() => toggleCat(c.id)}>
                        <Text style={[styles.chipText, catIds.indexOf(c.id) !== -1 && styles.chipTextOn]}>{c.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}
              </Field>
            </>
          ) : null}

          {scopeType === 'products' ? (
            <Field label="Products">
              {products.length === 0 ? (
                <Text style={styles.scopeHint}>No available products found for this store.</Text>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
                  {products.map((p) => (
                    <TouchableOpacity key={p.id} style={[styles.chip, productIds.indexOf(p.id) !== -1 && styles.chipOn]} activeOpacity={0.8} onPress={() => toggleProduct(p.id)}>
                      <Text style={[styles.chipText, productIds.indexOf(p.id) !== -1 && styles.chipTextOn]}>{p.name}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
            </Field>
          ) : null}

          <Field label="Banner image">
            <TouchableOpacity style={styles.bannerBox} activeOpacity={0.85} onPress={pickBanner}>
              {banner ? (
                <Image source={{ uri: banner }} style={styles.bannerImg} resizeMode="cover" />
              ) : (
                <View style={styles.bannerEmpty}>
                  <Icon name="image-outline" size={30} color="#6B7280" />
                  <Text style={styles.bannerHint}>Tap to upload a banner</Text>
                </View>
              )}
            </TouchableOpacity>
            {banner ? (
              <View style={styles.bannerActions}>
                <TouchableOpacity onPress={pickBanner}><Text style={styles.addLink}>Change image</Text></TouchableOpacity>
                <TouchableOpacity onPress={() => setBanner('')}><Text style={[styles.addLink, { color: '#C62828' }]}>Remove</Text></TouchableOpacity>
              </View>
            ) : null}
          </Field>

          {!editing ? (
            <Field label="Start as">
              <View style={styles.chips}>
                {START_STATUSES.map((s) => (
                  <TouchableOpacity key={s} style={[styles.chip, status === s && styles.chipOn]} activeOpacity={0.8} onPress={() => setStatus(s)}>
                    <Text style={[styles.chipText, status === s && styles.chipTextOn]}>{CONTEST_STATUS[s].label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </Field>
          ) : null}

          {!editing ? (
            <View style={styles.prizeBlock}>
              <View style={styles.prizeHead}>
                <Text style={styles.switchTitle}>Prizes</Text>
                <TouchableOpacity onPress={addPrizeRow} hitSlop={8}>
                  <Text style={styles.addLink}>+ Add prize</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.switchHint}>Awarded to the top entries at your store. You can also add them later from the contest details.</Text>
              {prizes.map((p, i) => (
                <View key={i} style={styles.prizeRow}>
                  <View style={styles.prizeTop}>
                    <TextInput style={[ui.input, styles.rankInput]} value={p.rank} onChangeText={(v) => setPrizeField(i, 'rank', v.replace(/[^0-9]/g, ''))} keyboardType="number-pad" maxLength={2} placeholder="#" placeholderTextColor="#9AA0A6" />
                    <TextInput style={[ui.input, styles.flex1]} value={p.title} onChangeText={(v) => setPrizeField(i, 'title', v)} maxLength={150} placeholder="Prize, e.g. ₹2000 shopping voucher" placeholderTextColor="#9AA0A6" />
                    <TouchableOpacity onPress={() => removePrizeRow(i)} hitSlop={8}>
                      <Icon name="trash-outline" size={20} color="#C62828" />
                    </TouchableOpacity>
                  </View>
                  <View style={styles.prizeTop}>
                    <TextInput style={[ui.input, styles.flex1]} value={p.description} onChangeText={(v) => setPrizeField(i, 'description', v)} maxLength={300} placeholder="Description (optional)" placeholderTextColor="#9AA0A6" />
                    <TextInput style={[ui.input, styles.valueInput]} value={p.value} onChangeText={(v) => setPrizeField(i, 'value', v.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" placeholder="₹ Value" placeholderTextColor="#9AA0A6" />
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          <Field label="Entry approval">
            <View style={styles.chipsWrap}>
              {[
                { key: 'manual', label: 'Manual -- review before votable' },
                { key: 'auto', label: 'Auto-approve -- votable immediately' },
              ].map((o) => (
                <TouchableOpacity key={o.key} style={[styles.chip, entryApprovalMode === o.key && styles.chipOn]} activeOpacity={0.8} onPress={() => setEntryApprovalMode(o.key)}>
                  <Text style={[styles.chipText, entryApprovalMode === o.key && styles.chipTextOn]}>{o.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </Field>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchTitle}>Contest enabled</Text>
              <Text style={styles.switchHint}>Turn off to hide the contest without deleting it.</Text>
            </View>
            <Switch value={isActive} onValueChange={setIsActive} trackColor={{ true: ECOM.primary }} />
          </View>

          <TouchableOpacity style={[ui.primaryBtn, saving && { opacity: 0.6 }]} activeOpacity={0.85} onPress={save} disabled={saving}>
            {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={ui.primaryText}>{editing ? 'Save & resubmit for review' : 'Submit for review'}</Text>}
          </TouchableOpacity>
        </FormScreen>
      )}
      {picker ? (
        <DateTimePicker
          value={picker === 'start' ? start : end}
          mode="date"
          minimumDate={picker === 'end' ? start : undefined}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={onPick}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FA' },
  body: { padding: 16 },
  multi: { minHeight: 84, textAlignVertical: 'top' },
  dateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateText: { fontSize: 14, color: ECOM.ink },
  chips: { flexDirection: 'row', gap: 8 },
  chipsRow: { flexDirection: 'row', gap: 8, paddingRight: 8 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: '#DADDE2', paddingHorizontal: 14, paddingVertical: 7, backgroundColor: '#FFFFFF' },
  chipOn: { backgroundColor: ECOM.primary, borderColor: ECOM.primary },
  chipText: { fontSize: 12.5, color: '#4B5563', fontWeight: '600' },
  chipTextOn: { color: '#FFFFFF' },
  scopeHint: { fontSize: 12, color: '#6B7280', fontStyle: 'italic' },
  bannerBox: { height: 150, borderRadius: 12, borderWidth: 1, borderColor: '#DADDE2', borderStyle: 'dashed', backgroundColor: '#FFFFFF', overflow: 'hidden' },
  bannerImg: { width: '100%', height: '100%' },
  bannerEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  bannerHint: { fontSize: 12.5, color: '#6B7280' },
  bannerActions: { flexDirection: 'row', gap: 18, marginTop: 8 },
  prizeBlock: { backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#EEF0F3', padding: 12, marginBottom: 16 },
  prizeHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addLink: { color: ECOM.primary, fontWeight: '700', fontSize: 13 },
  prizeRow: { marginTop: 12, gap: 8 },
  prizeTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex1: { flex: 1 },
  rankInput: { width: 48, textAlign: 'center' },
  valueInput: { width: 96 },
  switchRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#EEF0F3', padding: 12, marginBottom: 16 },
  switchTitle: { fontSize: 14, fontWeight: '600', color: ECOM.ink },
  switchHint: { fontSize: 11.5, color: '#6B7280', marginTop: 2 },
});
