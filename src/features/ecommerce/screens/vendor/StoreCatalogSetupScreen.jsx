import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
  TextInput,
  ActivityIndicator,
  BackHandler,
  StatusBar,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as vendorsApi from '../../../../api/endpoints/vendors';
import { showToast } from '../../toast';

// "Choose what you sell" (2026-11-06). Right after Create Store (onboarding: true) -- and again
// later from the seller's Products screen -- the seller picks which of their store type's master
// data Departments > Categories > Subcategories > Products they carry (the dashboard's structure). GET/PUT /vendors/:id/catalog-setup
// (uapi vendorsCtrl.catalogSetup): the catalogue comes from the store type's vertical, chosen
// products are copied into the store, and the chosen categories/subcategories narrow the Add
// Product form's pickers from then on.
//
// First setup pre-ticks the store type's curated defaults (the set Create Store used to copy in
// automatically). Products already in the store show as "In store" -- deselecting never removes them.
//
// params: { vendorId, onboarding?, successParams? (SuccessFullyJoined's, when onboarding) }

const COLORS = {
  primary: '#005D28',
  bright: '#23C148',
  text: '#12301D',
  textSecondary: '#5A6E60',
  muted: '#8A9A90',
  border: '#E5F3EB',
  cardBg: '#FFFFFF',
  pageBg: '#F6FAF7',
  tint: '#F3FAF5',
  danger: '#C0392B',
};

const SEARCH_LIMIT = 100;

const allProductsOf = (cat) => [...cat.products, ...cat.subcategories.flatMap((s) => s.products)];

// Older backends send only the flat categories list -- show them under one unnamed group.
const departmentsFrom = (data) =>
  data?.departments?.length ? data.departments : (data?.categories || []).length ? [{ id: 0, name: null, categories: data.categories }] : [];

function initialSelection(categories, saved) {
  const cats = new Set();
  const subs = new Set();
  const prods = new Set();
  if (saved) {
    saved.category_ids.forEach((id) => cats.add(id));
    saved.subcategory_ids.forEach((id) => subs.add(id));
    return { cats, subs, prods };
  }
  // First setup: tick the store type's defaults and the categories/subcategories they sit in.
  categories.forEach((c) => {
    c.products.forEach((p) => {
      if (p.is_default && !p.already_added) { prods.add(p.id); cats.add(c.id); }
    });
    c.subcategories.forEach((s) => {
      s.products.forEach((p) => {
        if (p.is_default && !p.already_added) { prods.add(p.id); subs.add(s.id); cats.add(c.id); }
      });
    });
  });
  return { cats, subs, prods };
}

function Check({ on, onPress, disabled }) {
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} hitSlop={8} style={styles.checkHit}>
      <Icon
        name={on ? 'checkbox' : 'square-outline'}
        size={22}
        color={disabled ? COLORS.muted : on ? COLORS.bright : COLORS.textSecondary}
      />
    </TouchableOpacity>
  );
}

function Thumb({ uri, size = 40 }) {
  return uri ? (
    <Image source={{ uri }} style={[styles.thumb, { width: size, height: size }]} />
  ) : (
    <View style={[styles.thumb, styles.thumbEmpty, { width: size, height: size }]}>
      <Icon name="image-outline" size={size * 0.45} color={COLORS.muted} />
    </View>
  );
}

export default function StoreCatalogSetupScreen({ navigation, route }) {
  const { vendorId, onboarding = false, successParams } = route.params || {};
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [storeType, setStoreType] = useState(null);
  const [departments, setDepartments] = useState([]);
  const categories = useMemo(() => departments.flatMap((d) => d.categories), [departments]);
  const [cats, setCats] = useState(new Set());
  const [subs, setSubs] = useState(new Set());
  const [prods, setProds] = useState(new Set());
  const [expanded, setExpanded] = useState({}); // 'd:<id>' (open unless false) / 'c:<id>' / 's:<id>' -> bool
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    vendorsApi
      .getCatalogSetup(vendorId)
      .then((res) => {
        const depts = departmentsFrom(res.data);
        const list = depts.flatMap((d) => d.categories);
        setStoreType(res.data?.store_type || null);
        setDepartments(depts);
        const sel = initialSelection(list, res.data?.selection);
        setCats(sel.cats);
        setSubs(sel.subs);
        setProds(sel.prods);
      })
      .catch((e) => setError(e.message || 'Could not load your store type’s catalogue'))
      .finally(() => setLoading(false));
  }, [vendorId]);

  useEffect(() => { load(); }, [load]);

  const finish = useCallback(() => {
    if (onboarding) navigation.replace('SuccessFullyJoined', successParams);
    else navigation.goBack();
  }, [navigation, onboarding, successParams]);

  // Onboarding: the store already exists, so hardware back means "skip for now", not "undo".
  useFocusEffect(
    useCallback(() => {
      if (!onboarding) return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (!saving) finish();
        return true;
      });
      // iOS has no hardware back: its swipe-back gesture would skip finish(), so turn it off here.
      navigation.setOptions({ gestureEnabled: false });
      return () => {
        sub.remove();
        navigation.setOptions({ gestureEnabled: true });
      };
    }, [onboarding, saving, finish, navigation]),
  );

  // ---- selection rules ----
  // Ticking a category/subcategory ticks everything under it (products included -- the seller
  // then unticks what they don't sell); ticking a product ticks its parents; unticking a parent
  // clears everything below it. (Ticking a category used to add only its subcategories, so
  // untick-then-retick silently left a store with categories but no products.)
  const toggleCategory = (c) => {
    const nextCats = new Set(cats);
    const nextSubs = new Set(subs);
    const nextProds = new Set(prods);
    if (cats.has(c.id)) {
      nextCats.delete(c.id);
      c.subcategories.forEach((s) => nextSubs.delete(s.id));
      allProductsOf(c).forEach((p) => nextProds.delete(p.id));
    } else {
      nextCats.add(c.id);
      c.subcategories.forEach((s) => nextSubs.add(s.id));
      allProductsOf(c).forEach((p) => { if (!p.already_added) nextProds.add(p.id); });
      setExpanded((e) => ({ ...e, [`c:${c.id}`]: true }));
    }
    setCats(nextCats);
    setSubs(nextSubs);
    setProds(nextProds);
  };

  // A department is ticked when all its categories are; ticking it ticks every category under it.
  const toggleDepartment = (d) => {
    const nextCats = new Set(cats);
    const nextSubs = new Set(subs);
    const nextProds = new Set(prods);
    const turnOn = !d.categories.every((c) => cats.has(c.id));
    d.categories.forEach((c) => {
      if (turnOn) {
        nextCats.add(c.id);
        c.subcategories.forEach((s) => nextSubs.add(s.id));
        allProductsOf(c).forEach((p) => { if (!p.already_added) nextProds.add(p.id); });
      } else {
        nextCats.delete(c.id);
        c.subcategories.forEach((s) => nextSubs.delete(s.id));
        allProductsOf(c).forEach((p) => nextProds.delete(p.id));
      }
    });
    if (turnOn) setExpanded((e) => ({ ...e, [`d:${d.id}`]: true }));
    setCats(nextCats);
    setSubs(nextSubs);
    setProds(nextProds);
  };

  const toggleSub = (c, s) => {
    const nextSubs = new Set(subs);
    const nextProds = new Set(prods);
    if (subs.has(s.id)) {
      nextSubs.delete(s.id);
      s.products.forEach((p) => nextProds.delete(p.id));
    } else {
      nextSubs.add(s.id);
      s.products.forEach((p) => { if (!p.already_added) nextProds.add(p.id); });
      if (!cats.has(c.id)) setCats(new Set(cats).add(c.id));
    }
    setSubs(nextSubs);
    setProds(nextProds);
  };

  const toggleProduct = (c, s, p) => {
    const next = new Set(prods);
    if (next.has(p.id)) next.delete(p.id);
    else {
      next.add(p.id);
      if (!cats.has(c.id)) setCats(new Set(cats).add(c.id));
      if (s && !subs.has(s.id)) setSubs(new Set(subs).add(s.id));
    }
    setProds(next);
  };

  // Select all / clear for one group's products (a subcategory, or a category's own products).
  const setGroup = (c, s, list, on) => {
    const next = new Set(prods);
    list.forEach((p) => { if (!p.already_added) { if (on) next.add(p.id); else next.delete(p.id); } });
    setProds(next);
    if (on) {
      if (!cats.has(c.id)) setCats(new Set(cats).add(c.id));
      if (s && !subs.has(s.id)) setSubs(new Set(subs).add(s.id));
    }
  };

  const toggleExpand = (key) => setExpanded((e) => ({ ...e, [key]: !e[key] }));

  // ---- search: a flat list of matching products with their Category > Subcategory path ----
  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    const out = [];
    for (const d of departments) {
      for (const c of d.categories) {
        for (const p of c.products) if (p.name.toLowerCase().includes(q)) out.push({ d, c, s: null, p });
        for (const s of c.subcategories) {
          for (const p of s.products) if (p.name.toLowerCase().includes(q)) out.push({ d, c, s, p });
        }
      }
      if (out.length >= SEARCH_LIMIT) break;
    }
    return out.slice(0, SEARCH_LIMIT);
  }, [query, departments]);

  const newProductCount = prods.size;

  const save = () => {
    if (!cats.size) return showToast('Choose at least one category you sell');
    const alreadyInStore = categories.some((c) => allProductsOf(c).some((p) => p.already_added));
    if (!prods.size && !alreadyInStore) {
      return Alert.alert(
        'No products selected',
        'Your store will have these categories but no products yet. Tick the products you sell, or save anyway and add them later.',
        [{ text: 'Pick products', style: 'cancel' }, { text: 'Save anyway', onPress: doSave }],
      );
    }
    return doSave();
  };

  const doSave = async () => {
    setSaving(true);
    try {
      const res = await vendorsApi.saveCatalogSetup(vendorId, {
        category_ids: [...cats],
        subcategory_ids: [...subs],
        master_product_ids: [...prods],
      });
      const added = res.data?.added || 0;
      showToast(added ? `Added ${added} product${added === 1 ? '' : 's'} to your store` : 'Store catalogue saved');
      finish();
    } catch (e) {
      showToast(e.message || 'Could not save, please try again');
    } finally {
      setSaving(false);
    }
  };

  // ---- rendering ----
  const renderProductRow = (c, s, p, showPath, d) => {
    const on = p.already_added || prods.has(p.id);
    return (
      <TouchableOpacity
        key={p.id}
        style={styles.productRow}
        activeOpacity={0.7}
        disabled={p.already_added || saving}
        onPress={() => toggleProduct(c, s, p)}
      >
        <Check on={on} disabled={p.already_added || saving} onPress={() => toggleProduct(c, s, p)} />
        <Thumb uri={p.image_url} />
        <View style={styles.flex}>
          <Text style={styles.productName} numberOfLines={2}>{p.name}</Text>
          <Text style={styles.productMeta} numberOfLines={1}>
            {[p.weight_label, p.price != null ? `₹${p.price}` : null].filter(Boolean).join(' · ')}
            {p.mrp && p.price != null && Number(p.mrp) > Number(p.price) ? (
              <Text style={styles.mrp}>{`  ₹${p.mrp}`}</Text>
            ) : null}
          </Text>
          {showPath ? (
            <Text style={styles.path} numberOfLines={1}>{[d?.name, c.name, s?.name].filter(Boolean).join(' › ')}</Text>
          ) : null}
        </View>
        {/* (A "Popular" badge for is_default products used to sit here -- since 2026-11-06 the
            catalogue only holds products tagged for this store type, so every one would carry it.) */}
        {p.already_added ? (
          <View style={styles.badge}><Text style={styles.badgeText}>In store</Text></View>
        ) : null}
      </TouchableOpacity>
    );
  };

  const renderGroupActions = (c, s, list) => {
    const pickable = list.filter((p) => !p.already_added);
    if (!pickable.length) return null;
    const allOn = pickable.every((p) => prods.has(p.id));
    return (
      <TouchableOpacity style={styles.groupAction} disabled={saving} onPress={() => setGroup(c, s, pickable, !allOn)}>
        <Text style={styles.groupActionText}>{allOn ? 'Clear all' : `Select all ${pickable.length}`}</Text>
      </TouchableOpacity>
    );
  };

  const countPicked = (list) => list.filter((p) => p.already_added || prods.has(p.id)).length;

  const renderCategory = (c) => {
    const open = !!expanded[`c:${c.id}`];
    const all = allProductsOf(c);
    const on = cats.has(c.id);
    return (
      <View key={c.id} style={[styles.card, on && styles.cardOn]}>
        <TouchableOpacity style={styles.catHeader} activeOpacity={0.7} onPress={() => toggleExpand(`c:${c.id}`)}>
          <Check on={on} disabled={saving} onPress={() => toggleCategory(c)} />
          <Thumb uri={c.image_url} size={44} />
          <View style={styles.flex}>
            <Text style={styles.catName}>{c.name}</Text>
            <Text style={styles.catMeta}>
              {c.subcategories.length} subcategor{c.subcategories.length === 1 ? 'y' : 'ies'} · {countPicked(all)}/{all.length} products
            </Text>
          </View>
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={COLORS.textSecondary} />
        </TouchableOpacity>

        {open ? (
          <View style={styles.catBody}>
            {c.subcategories.map((s) => {
              const sOpen = !!expanded[`s:${s.id}`];
              return (
                <View key={s.id} style={styles.subBlock}>
                  <TouchableOpacity style={styles.subHeader} activeOpacity={0.7} onPress={() => toggleExpand(`s:${s.id}`)}>
                    <Check on={subs.has(s.id)} disabled={saving} onPress={() => toggleSub(c, s)} />
                    <Text style={[styles.subName, styles.flex]}>{s.name}</Text>
                    <Text style={styles.subCount}>{countPicked(s.products)}/{s.products.length}</Text>
                    {s.products.length ? (
                      <Icon name={sOpen ? 'chevron-up' : 'chevron-down'} size={18} color={COLORS.textSecondary} />
                    ) : null}
                  </TouchableOpacity>
                  {sOpen && s.products.length ? (
                    <View>
                      {renderGroupActions(c, s, s.products)}
                      {s.products.map((p) => renderProductRow(c, s, p, false))}
                    </View>
                  ) : null}
                </View>
              );
            })}
            {c.products.length ? (
              <View style={styles.subBlock}>
                <TouchableOpacity style={styles.subHeader} activeOpacity={0.7} onPress={() => toggleExpand(`o:${c.id}`)}>
                  <View style={styles.checkHit} />
                  <Text style={[styles.subName, styles.flex]}>Other {c.name}</Text>
                  <Text style={styles.subCount}>{countPicked(c.products)}/{c.products.length}</Text>
                  <Icon name={expanded[`o:${c.id}`] ? 'chevron-up' : 'chevron-down'} size={18} color={COLORS.textSecondary} />
                </TouchableOpacity>
                {expanded[`o:${c.id}`] ? (
                  <View>
                    {renderGroupActions(c, null, c.products)}
                    {c.products.map((p) => renderProductRow(c, null, p, false))}
                  </View>
                ) : null}
              </View>
            ) : null}
            {!c.subcategories.length && !c.products.length ? (
              <Text style={styles.emptyGroup}>No master products here yet — you can add your own.</Text>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  };

  const renderDepartment = ({ item: d }) => {
    if (!d.name) return <View>{d.categories.map(renderCategory)}</View>;
    const open = expanded[`d:${d.id}`] !== false;
    const picked = d.categories.filter((c) => cats.has(c.id)).length;
    const all = picked === d.categories.length;
    return (
      <View style={styles.deptBlock}>
        <TouchableOpacity style={styles.deptHeader} activeOpacity={0.7} onPress={() => toggleExpand(`d:${d.id}`)}>
          <TouchableOpacity onPress={() => toggleDepartment(d)} disabled={saving} hitSlop={8} style={styles.checkHit}>
            <Icon
              name={all ? 'checkbox' : picked ? 'remove-circle' : 'square-outline'}
              size={22}
              color={saving ? COLORS.muted : picked ? COLORS.bright : COLORS.textSecondary}
            />
          </TouchableOpacity>
          <View style={styles.flex}>
            <Text style={styles.deptName}>{d.name}</Text>
            <Text style={styles.catMeta}>
              Department · {picked}/{d.categories.length} categor{d.categories.length === 1 ? 'y' : 'ies'} chosen
            </Text>
          </View>
          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={COLORS.textSecondary} />
        </TouchableOpacity>
        {open ? d.categories.map(renderCategory) : null}
      </View>
    );
  };

  const header = (
    <View style={styles.header}>
      {!onboarding ? (
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={10} style={styles.backBtn}>
          <Icon name="arrow-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
      ) : null}
      <View style={styles.flex}>
        <Text style={styles.title}>Choose what you sell</Text>
        <Text style={styles.subtitle}>
          {storeType?.name ? `${storeType.name} · ` : ''}pick departments, categories and products
        </Text>
      </View>
    </View>
  );

  let body;
  if (loading) {
    body = (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.bright} />
        <Text style={styles.centerText}>Loading your store type’s catalogue…</Text>
      </View>
    );
  } else if (error) {
    body = (
      <View style={styles.center}>
        <Icon name="cloud-offline-outline" size={48} color={COLORS.muted} />
        <Text style={styles.centerText}>{error}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={load}>
          <Text style={styles.retryText}>Try again</Text>
        </TouchableOpacity>
      </View>
    );
  } else if (!categories.length) {
    body = (
      <View style={styles.center}>
        <Icon name="file-tray-outline" size={48} color={COLORS.muted} />
        <Text style={styles.centerTitle}>No catalogue for this store type yet</Text>
        <Text style={styles.centerText}>
          You can add your own products from the Products screen. More master data will appear here once it’s set up.
        </Text>
      </View>
    );
  } else {
    body = (
      <>
        <View style={styles.searchBox}>
          <Icon name="search" size={18} color={COLORS.muted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search products"
            placeholderTextColor={COLORS.muted}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
          />
          {query ? (
            <TouchableOpacity onPress={() => setQuery('')} hitSlop={8}>
              <Icon name="close-circle" size={18} color={COLORS.muted} />
            </TouchableOpacity>
          ) : null}
        </View>
        {searchResults ? (
          <FlatList
            data={searchResults}
            keyExtractor={(r) => String(r.p.id)}
            renderItem={({ item: r }) => <View style={styles.searchRow}>{renderProductRow(r.c, r.s, r.p, true, r.d)}</View>}
            extraData={[prods, saving]}
            ListEmptyComponent={<Text style={styles.emptyGroup}>No products match “{query.trim()}”.</Text>}
            contentContainerStyle={styles.listPad}
            keyboardShouldPersistTaps="handled"
          />
        ) : (
          <FlatList
            data={departments}
            keyExtractor={(d) => String(d.id)}
            renderItem={renderDepartment}
            extraData={[cats, subs, prods, expanded, saving]}
            contentContainerStyle={styles.listPad}
          />
        )}
      </>
    );
  }

  const canSave = !loading && !error && categories.length > 0;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.pageBg} />
      {header}
      <View style={styles.flex}>{body}</View>
      <View style={styles.footer}>
        {saving && newProductCount > 50 ? (
          <Text style={styles.summary}>Adding {newProductCount} products to your store — this can take a minute…</Text>
        ) : canSave ? (
          <Text style={styles.summary}>
            {cats.size} categor{cats.size === 1 ? 'y' : 'ies'} · {subs.size} subcategor{subs.size === 1 ? 'y' : 'ies'} ·{' '}
            {newProductCount} new product{newProductCount === 1 ? '' : 's'}
          </Text>
        ) : null}
        <View style={styles.footerRow}>
          {onboarding ? (
            <TouchableOpacity style={[styles.btn, styles.btnGhost]} disabled={saving} onPress={finish}>
              <Text style={styles.btnGhostText}>{canSave ? 'Skip for now' : 'Continue'}</Text>
            </TouchableOpacity>
          ) : null}
          {canSave ? (
            <TouchableOpacity style={[styles.btn, styles.btnPrimary, saving && styles.btnDisabled]} disabled={saving} onPress={save}>
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.btnPrimaryText}>{onboarding ? 'Save & Continue' : 'Save'}</Text>
              )}
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.pageBg },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
  backBtn: { marginRight: 12 },
  title: { fontSize: 20, fontWeight: '700', color: COLORS.text },
  subtitle: { fontSize: 13, color: COLORS.textSecondary, marginTop: 2 },
  searchBox: {
    flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, marginBottom: 10, paddingHorizontal: 12,
    backgroundColor: COLORS.cardBg, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, height: 44,
  },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 15, color: COLORS.text, paddingVertical: 0 },
  listPad: { paddingHorizontal: 16, paddingBottom: 16 },
  card: { backgroundColor: COLORS.cardBg, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, marginBottom: 10, overflow: 'hidden' },
  cardOn: { borderColor: COLORS.bright },
  deptBlock: { marginBottom: 6 },
  deptHeader: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, gap: 10 },
  deptName: { fontSize: 17, fontWeight: '700', color: COLORS.primary },
  catHeader: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 10 },
  catName: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  catMeta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  catBody: { borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.tint },
  subBlock: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  subHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  subName: { fontSize: 14, fontWeight: '500', color: COLORS.text },
  subCount: { fontSize: 12, color: COLORS.textSecondary, marginRight: 4 },
  groupAction: { alignSelf: 'flex-end', paddingHorizontal: 14, paddingBottom: 6 },
  groupActionText: { fontSize: 13, fontWeight: '600', color: COLORS.primary },
  productRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, gap: 10, backgroundColor: COLORS.cardBg },
  productName: { fontSize: 14, color: COLORS.text },
  productMeta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  mrp: { textDecorationLine: 'line-through', color: COLORS.muted },
  path: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  searchRow: { borderRadius: 12, overflow: 'hidden', marginBottom: 6, borderWidth: 1, borderColor: COLORS.border },
  checkHit: { width: 24, alignItems: 'center' },
  thumb: { borderRadius: 8, backgroundColor: COLORS.tint },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  badge: { backgroundColor: COLORS.primary, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '600' },
  badgeSoft: { backgroundColor: COLORS.tint, borderWidth: 1, borderColor: COLORS.border },
  badgeSoftText: { color: COLORS.primary, fontSize: 11, fontWeight: '600' },
  emptyGroup: { fontSize: 13, color: COLORS.textSecondary, padding: 14, textAlign: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 10 },
  centerTitle: { fontSize: 16, fontWeight: '600', color: COLORS.text, textAlign: 'center' },
  centerText: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center' },
  retryBtn: { marginTop: 6, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10, backgroundColor: COLORS.primary },
  retryText: { color: '#fff', fontWeight: '600' },
  footer: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8, borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.cardBg },
  summary: { fontSize: 12, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 8 },
  footerRow: { flexDirection: 'row', gap: 10 },
  btn: { flex: 1, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  btnPrimary: { backgroundColor: COLORS.bright },
  btnPrimaryText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  btnGhost: { borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.cardBg },
  btnGhostText: { color: COLORS.primary, fontSize: 16, fontWeight: '600' },
  btnDisabled: { opacity: 0.7 },
});
