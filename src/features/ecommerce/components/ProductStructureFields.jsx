import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, Switch, TouchableOpacity, StyleSheet } from 'react-native';
import { Dropdown } from 'react-native-element-dropdown';
import * as ecommerceApi from '../../../api/endpoints/ecommerce';

// Product structure by store type (2026-11-04) -- the app side of the dashboard's staging work.
// A store's type (Kirana, Pharmacy, Fashion & Clothing Store, ...) belongs to a business vertical,
// and the Add/Edit Product forms cascade Department -> Category -> Subcategory within that vertical,
// then render the category's own extra "Catalog Details" fields (category_attribute_defs_t:
// composition / Rx required for Pharmacy, fabric / colours / sleeve for Fashion, voltage for
// Hardware, ...). Shared by VendorProductFormScreen and ProductFormAdmin.
//
// Fallback: a store type with no vertical or no departments yet (or an older product saved under a
// category that isn't filed under any department) keeps the flat "every category" picker the forms
// had before, so nothing that worked before stops working.

const isEmptyValue = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

// 2026-11-06: the Department picker lists EVERY department (not narrowed by store type or by the
// store's StoreCatalogSetup choice), then that department's categories, then that category's
// subcategories -- each level filtered only by its parent. storeTypeId / catalog are still
// accepted so callers don't change, but no longer narrow anything.
// initial: { department_id, category_id, subcategory_id, attributes } from the product being edited.
// eslint-disable-next-line no-unused-vars
export function useProductStructure(storeTypeId, initial, catalog) {
  const [departments, setDepartments] = useState([]);
  const [structured, setStructured] = useState(false); // true once departments exist for this store
  const [departmentId, setDepartmentIdRaw] = useState(initial?.department_id ?? null);
  const [categories, setCategories] = useState([]);
  const [categoryId, setCategoryIdRaw] = useState(initial?.category_id ?? null);
  const [subcategories, setSubcategories] = useState([]);
  const [subcategoryId, setSubcategoryId] = useState(initial?.subcategory_id ?? null);
  const [attributeDefs, setAttributeDefs] = useState([]);
  const [attributes, setAttributes] = useState(initial?.attributes || {});
  const [ready, setReady] = useState(false);
  // Catalog Details keys the form collects elsewhere (e.g. `colors`, which the colour cards
  // ask per colour) -- not rendered, validated or sent from here.
  const [hiddenKeys, setHiddenKeys] = useState([]);
  // The edit form receives the full record asynchronously -- seed once when it lands.
  const seeded = useRef(!!initial?.category_id);

  const seed = (p) => {
    if (!p || seeded.current) return;
    seeded.current = true;
    setDepartmentIdRaw(p.department_id ?? null);
    setCategoryIdRaw(p.category_id ?? null);
    setSubcategoryId(p.subcategory_id ?? null);
    setAttributes(p.attributes && typeof p.attributes === 'object' ? p.attributes : {});
  };

  // Every department (GET /ecommerce/departments with no store type).
  useEffect(() => {
    let cancelled = false;
    ecommerceApi
      .listDepartments()
      .then((r) => r.data.departments || [])
      .catch(() => [])
      .then((list) => {
        if (cancelled) return;
        setDepartments(list);
        setStructured(list.length > 0);
        setReady(true);
      });
    return () => { cancelled = true; };
  }, []);

  // An existing product whose category isn't filed under one of this store's departments (saved
  // before the new structure) stays editable in flat mode instead of showing a blank picker.
  const flat = !structured || (!!categoryId && !departmentId && seeded.current);

  // Categories: one department's when structured, every category otherwise.
  useEffect(() => {
    if (!ready) return;
    if (!flat && !departmentId) { setCategories([]); return; }
    let cancelled = false;
    ecommerceApi
      .listCategories(undefined, flat ? undefined : departmentId)
      .then((r) => { if (!cancelled) setCategories(r.data.categories || []); })
      .catch(() => { if (!cancelled) setCategories([]); });
    return () => { cancelled = true; };
  }, [ready, flat, departmentId]);

  useEffect(() => {
    if (!categoryId) { setSubcategories([]); return; }
    let cancelled = false;
    ecommerceApi
      .listSubcategories(categoryId)
      .then((r) => { if (!cancelled) setSubcategories(r.data.subcategories || []); })
      .catch(() => { if (!cancelled) setSubcategories([]); });
    return () => { cancelled = true; };
  }, [categoryId]);

  // Catalog Details: a vertical's fields are fixed, so -- like the dashboard -- they show as soon as
  // a Department is picked (by department), or by category in flat mode / for older products.
  const attrSource = !flat && departmentId ? `d${departmentId}` : categoryId ? `c${categoryId}` : null;
  useEffect(() => {
    if (!attrSource) { setAttributeDefs([]); return; }
    let cancelled = false;
    const id = Number(attrSource.slice(1));
    (attrSource[0] === 'd' ? ecommerceApi.listDepartmentAttributes(id) : ecommerceApi.listCategoryAttributes(id))
      .then((r) => { if (!cancelled) setAttributeDefs(r.data.attributes || []); })
      .catch(() => { if (!cancelled) setAttributeDefs([]); });
    return () => { cancelled = true; };
  }, [attrSource]);

  // User-driven changes clear everything below them.
  const setDepartmentId = (id) => {
    seeded.current = true;
    setDepartmentIdRaw(id);
    setCategoryIdRaw(null);
    setSubcategoryId(null);
    setAttributes({});
  };
  const setCategoryId = (id) => {
    seeded.current = true;
    setCategoryIdRaw(id);
    setSubcategoryId(null);
    // Department-level fields don't depend on the category -- keep what's been typed.
    if (flat) setAttributes({});
  };
  const setAttribute = (key, value) => setAttributes((cur) => ({ ...cur, [key]: value }));

  // No narrowing any more (see the comment on useProductStructure) -- every level shows in full.
  const shownDepartments = departments;
  const shownCategories = categories;
  const shownSubcategories = subcategories;

  // Only keys the current category defines go to the server (it drops unknown ones anyway).
  const shownDefs = attributeDefs.filter((d) => !hiddenKeys.includes(d.attr_key));
  const cleanAttributes = () => {
    const out = {};
    shownDefs.forEach((d) => {
      const v = attributes[d.attr_key];
      if (d.data_type === 'boolean') out[d.attr_key] = !!v;
      else if (!isEmptyValue(v)) out[d.attr_key] = v;
    });
    return out;
  };

  const errors = {
    department: !flat && !departmentId,
    category: !categoryId,
    subcategory: !!categoryId && shownSubcategories.length > 0 && !subcategoryId,
  };
  shownDefs.forEach((d) => {
    if (d.is_required && d.data_type !== 'boolean' && isEmptyValue(attributes[d.attr_key])) {
      errors[`attr:${d.attr_key}`] = true;
    }
  });

  // First problem as a toast-ready message, or null.
  const validationMessage = () => {
    if (errors.department) return 'Select a department';
    if (errors.category) return 'Select a category';
    if (errors.subcategory) return 'Select a subcategory';
    const missing = shownDefs.find((d) => errors[`attr:${d.attr_key}`]);
    return missing ? `Enter ${missing.label}` : null;
  };

  return {
    ready, flat, seed,
    departments: shownDepartments, departmentId, setDepartmentId,
    categories: shownCategories, categoryId, setCategoryId,
    subcategories: shownSubcategories, subcategoryId, setSubcategoryId,
    // attributeDefs: every field of the department/category (callers read it to decide layout);
    // shownDefs: the ones this component renders (minus hiddenKeys).
    attributeDefs, shownDefs, attributes, setAttribute, setHiddenKeys,
    cleanAttributes, errors, validationMessage,
  };
}

function Label({ children, required, style }) {
  return (
    <Text style={[styles.label, style]}>
      {children}
      {required ? <Text style={styles.star}> *</Text> : null}
    </Text>
  );
}

// Department / Category / Subcategory pickers + the category's Catalog Details fields.
// theme: { accent, inputStyle, dropdownStyle, labelStyle, fieldStyle } so each form keeps its look.
// part (2026-12-25): 'all' (default, as before) | 'hierarchy' (Department / Category / Subcategory
// only) | 'details' (Catalog Details only). The Add / Edit Product and Package forms render the
// hierarchy first, then Product Name / Brand / Manufacturer, then the details.
export default function ProductStructureFields({ structure: s, showErrors, theme = {}, part = 'all' }) {
  const showHierarchy = part !== 'details';
  const showDetails = part !== 'hierarchy';
  const accent = theme.accent || '#327C15';
  const err = (k) => showErrors && s.errors[k];
  const dd = (error) => ({
    style: [styles.dropdown, theme.dropdownStyle, error && styles.inputError],
    placeholderStyle: styles.placeholder,
    selectedTextStyle: styles.selectText,
    itemTextStyle: styles.optText,
    containerStyle: styles.dropdownList,
    activeColor: '#EAF7EB',
    labelField: 'label',
    valueField: 'value',
    maxHeight: 280,
    search: false,
  });
  const field = [styles.field, theme.fieldStyle];

  return (
    <View>
      {showHierarchy && !s.flat ? (
        <View style={field}>
          <Label required style={theme.labelStyle}>Department</Label>
          <Dropdown
            {...dd(err('department'))}
            data={s.departments.map((d) => ({ label: d.name, value: d.id }))}
            value={s.departmentId}
            placeholder="Select a department"
            onChange={(item) => s.setDepartmentId(item.value)}
          />
        </View>
      ) : null}

      {showHierarchy ? (
      <View style={field}>
        <Label required style={theme.labelStyle}>Category</Label>
        <Dropdown
          {...dd(err('category'))}
          data={s.categories.map((c) => ({ label: c.name, value: c.id }))}
          value={s.categoryId}
          placeholder={!s.flat && !s.departmentId ? 'Select a department first' : 'Select a category'}
          disable={!s.flat && !s.departmentId}
          onChange={(item) => s.setCategoryId(item.value)}
        />
      </View>
      ) : null}

      {showHierarchy && s.categoryId ? (
        <View style={field}>
          <Label required={s.subcategories.length > 0} style={theme.labelStyle}>Subcategory</Label>
          <Dropdown
            {...dd(err('subcategory'))}
            data={s.subcategories.map((c) => ({ label: c.name, value: c.id }))}
            value={s.subcategoryId}
            placeholder={s.subcategories.length ? 'Select a subcategory' : 'No subcategories for this category'}
            disable={!s.subcategories.length}
            onChange={(item) => s.setSubcategoryId(item.value)}
          />
        </View>
      ) : null}

      {showDetails && s.shownDefs.length ? (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: accent }]}>Catalog Details</Text>
          {s.shownDefs.map((d) => (
            <AttributeField
              key={d.attr_key}
              def={d}
              value={s.attributes[d.attr_key]}
              onChange={(v) => s.setAttribute(d.attr_key, v)}
              error={err(`attr:${d.attr_key}`)}
              accent={accent}
              theme={theme}
              dd={dd}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function AttributeField({ def, value, onChange, error, accent, theme, dd }) {
  const options = Array.isArray(def.options) ? def.options.map(String) : [];
  const field = [styles.field, theme.fieldStyle];

  if (def.data_type === 'boolean') {
    return (
      <View style={[styles.switchRow, theme.fieldStyle]}>
        <Text style={[styles.label, styles.switchLabel, theme.labelStyle]}>{def.label}</Text>
        <Switch
          value={!!value}
          onValueChange={onChange}
          trackColor={{ false: '#D9D9D9', true: accent }}
          thumbColor="#FFFFFF"
        />
      </View>
    );
  }

  if (def.data_type === 'select' && options.length) {
    return (
      <View style={field}>
        <Label required={def.is_required} style={theme.labelStyle}>{def.label}</Label>
        <Dropdown
          {...dd(error)}
          data={options.map((o) => ({ label: o, value: o }))}
          value={value ?? null}
          placeholder={def.placeholder || `Select ${def.label.toLowerCase()}`}
          onChange={(item) => onChange(item.value)}
        />
      </View>
    );
  }

  if (def.data_type === 'multiselect' && options.length) {
    const selected = Array.isArray(value) ? value : [];
    const toggle = (o) => onChange(selected.includes(o) ? selected.filter((x) => x !== o) : [...selected, o]);
    return (
      <View style={field}>
        <Label required={def.is_required} style={theme.labelStyle}>{def.label}</Label>
        <View style={[styles.chips, error && styles.chipsError]}>
          {options.map((o) => {
            const on = selected.includes(o);
            return (
              <TouchableOpacity
                key={o}
                activeOpacity={0.8}
                onPress={() => toggle(o)}
                style={[styles.chip, on && { backgroundColor: accent, borderColor: accent }]}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{o}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
  }

  const isNumber = def.data_type === 'number';
  const multiline = def.data_type === 'textarea';
  return (
    <View style={field}>
      <Label required={def.is_required} style={theme.labelStyle}>{def.label}</Label>
      <TextInput
        style={[styles.input, theme.inputStyle, multiline && styles.multiline, error && styles.inputError]}
        value={value === undefined || value === null ? '' : String(value)}
        onChangeText={(t) => onChange(isNumber ? t.replace(/[^0-9.]/g, '') : t)}
        placeholder={def.placeholder || ''}
        placeholderTextColor="#9A9A9A"
        keyboardType={isNumber ? 'decimal-pad' : 'default'}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        maxLength={multiline ? 2000 : 255}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '700', color: '#1A1A1A', marginBottom: 8 },
  star: { color: '#D32F2F' },
  dropdown: {
    height: 44,
    borderWidth: 1,
    borderColor: '#d6d6d6',
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
  },
  dropdownList: { borderRadius: 8, overflow: 'hidden' },
  placeholder: { fontSize: 14, color: '#9A9A9A' },
  selectText: { fontSize: 14, color: '#1A1A1A' },
  optText: { fontSize: 14, color: '#1A1A1A' },
  input: {
    borderWidth: 1,
    borderColor: '#d6d6d6',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#1A1A1A',
    backgroundColor: '#FFFFFF',
  },
  multiline: { minHeight: 80 },
  inputError: { borderColor: '#D32F2F' },
  section: {
    borderWidth: 1,
    borderColor: '#EAEAEA',
    borderRadius: 14,
    padding: 12,
    paddingBottom: 0,
    marginBottom: 16,
  },
  sectionTitle: { fontSize: 13, fontWeight: '700', marginBottom: 12, letterSpacing: 0.3 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  switchLabel: { flex: 1, marginBottom: 0, paddingRight: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chipsError: { borderWidth: 1, borderColor: '#D32F2F', borderRadius: 8, padding: 6 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#D9D9D9',
    backgroundColor: '#FFFFFF',
  },
  chipText: { fontSize: 12, fontWeight: '600', color: '#444444' },
  chipTextOn: { color: '#FFFFFF' },
});
