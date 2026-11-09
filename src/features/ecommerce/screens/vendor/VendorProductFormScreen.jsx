import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  Switch,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StatusBar,
  Alert,
  Platform,
  PermissionsAndroid,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import Icon from 'react-native-vector-icons/Ionicons';
import VendorHeader from './components/VendorHeader';
import Button from '../../../../components/ui/Button';
import FormScreen from '../../../../components/ui/FormScreen';
import { FooterBar } from '../../../onboarding/components/createEventUi';
import { TextField, NoteCard } from '../../../../components/ui/adminForm';
import { VENDOR_GREEN } from './vendorMock';
import * as vendorPortalApi from '../../../../api/endpoints/vendorPortal';
import { showToast } from '../../toast';
import SellerWebBanner from '../../components/SellerWebBanner';
import ProductStructureFields, { useProductStructure } from '../../components/ProductStructureFields';
import { sellerDrafts } from '../../../../api/endpoints/productDrafts';
import { DraftReviewBanner, issueHint } from '../../draftReview';

const MAX_IMAGES = 8;

// Add/Edit Product — POST/PUT /my/vendor/products (2026-09-21: +description, weight/pack
// label, available quantity, quantity-based pricing, images). `product` arrives via route
// params for edit (the VendorProductsScreen list-row shape — no description/images/variants
// on it), so edit mode re-fetches the full record first. VendorProductsScreen refetches via
// its own useFocusEffect once this pops back, so there's no save callback to thread through.
// Quick Add draft mode (2026-11-09): route.params.draft (api/endpoints/productDrafts) -- the form
// edits the seller's draft and SAVE TO LIST writes it back to the review list; nothing reaches
// inventory from here. draft.data is this form's own payload.
const str = (v) => (v === null || v === undefined ? '' : String(v));

export default function VendorProductFormScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { product, draft } = route.params || {};
  const isEdit = !!product;
  const isDraft = !isEdit && !!draft;
  const d = isDraft ? draft.data || {} : {};
  const hint = (key) => (isDraft ? issueHint(draft, key) : undefined);

  const [name, setName] = useState(product?.name || d.name || '');
  const [brand, setBrand] = useState(product?.brand || d.brand || '');
  const [manufacturer, setManufacturer] = useState(d.manufacturer || '');
  const [description, setDescription] = useState(d.description || '');
  const [weightLabel, setWeightLabel] = useState(d.weight_label || '');
  const [price, setPrice] = useState(product ? String(product.price) : str(d.price));
  const [mrp, setMrp] = useState(product ? String(product.mrp) : str(d.mrp));
  const [stockQty, setStockQty] = useState(str(d.stock_qty));
  // Other apps' price range (2026-10-15) -- optional, shown to customers to compare with ours.
  const [otherMin, setOtherMin] = useState(str(d.other_price_min));
  const [otherMax, setOtherMax] = useState(str(d.other_price_max));
  const [active, setActive] = useState(product ? !!product.is_available : true);
  // string[] — https URLs or freshly-picked data URIs
  const [images, setImages] = useState((d.images || []).map((im) => (typeof im === 'string' ? im : im.image_url)));
  // [{name, price, mrp, stock_qty}] — quantity options; a draft's unknown stock stays blank, never 0
  const [variants, setVariants] = useState(
    (d.variants || []).map((v) => ({ name: str(v.name), price: str(v.price), mrp: str(v.mrp), stock_qty: str(v.stock_qty) })),
  );
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);

  // Department > Category > Subcategory + Catalog Details (product structure by store type,
  // 2026-11-04) -- see components/ProductStructureFields. The store's type (the vendor's
  // catalog_store_type_id) decides which vertical's departments are offered: a Pharmacy store
  // gets Pharmacy departments and composition/Rx fields, a Fashion store gets fabric/colours.
  // Edit mode seeds the saved values once the full record below has loaded.
  const [storeTypeId, setStoreTypeId] = useState(undefined);
  // The categories/subcategories this store chose on StoreCatalogSetup (null = never chosen).
  const [catalog, setCatalog] = useState(null);
  const structure = useProductStructure(
    storeTypeId,
    isDraft && d.category_id ? { ...d, department_id: draft.labels?.department_id ?? null } : undefined,
    catalog,
  );
  // Convenience pre-fill for a new product (flat category mode only): if the vendor's own
  // registered category (vendors_t.category, free text) name-matches a platform category, pick
  // it. The dropdown stays fully editable -- this only saves a tap in the common case.
  const [vendorCategoryName, setVendorCategoryName] = useState(null);
// Same lookup also gives this login's vendor id, for the "use the web version" banner.
  const [ownVendorId, setOwnVendorId] = useState(null);
  useEffect(() => {
    vendorPortalApi
      .myVendor()
      .then((res) => {
        const v = res.data.vendor || {};
        setVendorCategoryName(v.category || null);
        setOwnVendorId(v.id || null);
        setStoreTypeId(v.catalog_store_type_id ?? v.store_type_id ?? null);
        const ids = (raw) => {
          try {
            const arr = typeof raw === 'string' ? JSON.parse(raw) : raw;
            return Array.isArray(arr) ? arr.map(Number) : null;
          } catch (e) {
            return null;
          }
        };
        const categoryIds = ids(v.catalog_category_ids);
        if (categoryIds) setCatalog({ category_ids: categoryIds, subcategory_ids: ids(v.catalog_subcategory_ids) || [] });
      })
      .catch(() => setStoreTypeId(null));
  }, []);

  useEffect(() => {
    if (isEdit || !structure.flat || structure.categoryId || !vendorCategoryName || !structure.categories.length) return;
    const match = structure.categories.find(
      (c) => String(c.name).trim().toLowerCase() === vendorCategoryName.trim().toLowerCase(),
    );
    if (match) structure.setCategoryId(match.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, structure.flat, structure.categoryId, vendorCategoryName, structure.categories]);

  // The list row (route param) is summary-only — description/weight/stock/images/variants
  // all need the full record.
  useEffect(() => {
    if (!isEdit) return;
    vendorPortalApi
      .getProduct(product.id)
      .then((res) => {
        const p = res.data.product;
        setBrand(p.brand || '');
        setManufacturer(p.manufacturer || '');
        structure.seed(p);
        setDescription(p.description || '');
        setWeightLabel(p.weight_label || '');
        setStockQty(p.stock_qty != null ? String(p.stock_qty) : '');
        setOtherMin(p.other_price_min != null ? String(Number(p.other_price_min)) : '');
        setOtherMax(p.other_price_max != null ? String(Number(p.other_price_max)) : '');
        setImages((p.images || []).map((im) => im.image_url));
        setVariants((p.variants || []).map((v) => ({
          name: v.name,
          price: String(v.price),
          mrp: v.mrp != null ? String(v.mrp) : '',
          stock_qty: v.stock_qty != null ? String(v.stock_qty) : '0',
        })));
      })
      .catch((e) => showToast(e.message))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const PICK_OPTIONS = { mediaType: 'photo', includeBase64: true, maxWidth: 1200, maxHeight: 1200, quality: 0.8 };

  const addAsset = (r) => {
    if (r?.didCancel) return;
    if (r?.errorCode) return showToast(r.errorMessage || 'Could not get the photo');
    const asset = r?.assets?.[0];
    if (asset?.base64) setImages((cur) => [...cur, `data:${asset.type || 'image/jpeg'};base64,${asset.base64}`]);
  };

  // launchCamera failed silently before (2026-10-02): the manifest declares CAMERA, and once an
  // app declares it Android refuses the camera intent until the permission is granted at
  // runtime -- so ask for it first.
  const takePhoto = async () => {
    if (Platform.OS === 'android') {
      const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (res !== PermissionsAndroid.RESULTS.GRANTED) {
        return showToast('Camera permission is needed to take a photo');
      }
    }
    addAsset(await launchCamera({ ...PICK_OPTIONS, saveToPhotos: false }));
  };

  const pickFromGallery = async () => addAsset(await launchImageLibrary(PICK_OPTIONS));

  const addImage = () => {
    if (images.length >= MAX_IMAGES) return showToast(`Up to ${MAX_IMAGES} images`);
    Alert.alert('Add Product Image', undefined, [
      { text: 'Take Photo', onPress: takePhoto },
      { text: 'Choose from Gallery', onPress: pickFromGallery },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };
  const removeImage = (index) => setImages((cur) => cur.filter((_, i) => i !== index));

  const addVariant = () => setVariants((cur) => [...cur, { name: '', price: '', mrp: '', stock_qty: '0' }]);
  const updateVariant = (index, patch) =>
    setVariants((cur) => cur.map((v, i) => (i === index ? { ...v, ...patch } : v)));
  const removeVariant = (index) => setVariants((cur) => cur.filter((_, i) => i !== index));

  // Draft: saved as it stands (empty stays empty); the server's review says what still blocks
  // approval on the Quick Add list.
  const saveDraft = async () => {
    if (!name.trim()) return showToast('Enter the product name');
    setSaving(true);
    const body = {
      name: name.trim(), brand: brand.trim(), manufacturer: manufacturer.trim(), description: description.trim(),
      category_id: structure.categoryId || null,
      subcategory_id: structure.categoryId ? structure.subcategoryId || null : null,
      attributes: structure.categoryId ? structure.cleanAttributes() : {},
      weight_label: weightLabel.trim(), price: price.trim(), mrp: mrp.trim(), stock_qty: stockQty.trim(),
      other_price_min: otherMin.trim(), other_price_max: otherMax.trim(),
      images: images.map((uri) => ({ image_url: uri })),
      variants: variants
        .filter((v) => v.name.trim() || v.price !== '' || v.mrp !== '' || v.stock_qty !== '')
        .map((v) => ({ name: v.name.trim(), price: v.price, mrp: v.mrp, stock_qty: v.stock_qty })),
    };
    try {
      const api = sellerDrafts();
      if (draft.id) await api.update(draft.id, body);
      else await api.create(body);
      showToast('Saved to the review list');
      navigation.goBack();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    if (isDraft) return saveDraft();
    const trimmedName = name.trim();
    const priceNum = Number(price);
    const mrpNum = mrp.trim() ? Number(mrp) : priceNum;
    const stockNum = stockQty.trim() ? Number(stockQty) : 0;
    if (!trimmedName || !price.trim() || Number.isNaN(priceNum) || priceNum <= 0) {
      return showToast('Enter a product name and a valid price');
    }
    setTried(true);
    // Department / category / subcategory (required whenever the category has any; one with none
    // set up still saves, see the NoteCard below) and the category's required Catalog Details.
    const structureError = structure.validationMessage();
    if (structureError) {
      return showToast(structureError);
    }
    if (Number.isNaN(mrpNum) || mrpNum < priceNum) {
      return showToast('MRP must be at least the price');
    }
    if (Number.isNaN(stockNum) || stockNum < 0) {
      return showToast('Available quantity must be 0 or more');
    }
    if (otherMin.trim() && otherMax.trim() && Number(otherMin) > Number(otherMax)) {
      return showToast('Other apps price: "From" must not be more than "To"');
    }
    const cleanVariants = [];
    for (const [index, variant] of variants.entries()) {
      const variantName = variant.name.trim();
      const hasVariantValues = variantName || variant.price || variant.mrp || variant.stock_qty !== '0';
      if (!hasVariantValues) continue;
      const variantPrice = Number(variant.price);
      const variantMrp = variant.mrp.trim() ? Number(variant.mrp) : null;
      const variantStock = variant.stock_qty.trim() ? Number(variant.stock_qty) : 0;
      if (!variantName || !variant.price.trim() || !Number.isFinite(variantPrice) || variantPrice <= 0) {
        return showToast(`Enter a quantity and valid price for option ${index + 1}`);
      }
      if (variantMrp !== null && (!Number.isFinite(variantMrp) || variantMrp < variantPrice)) {
        return showToast(`MRP must be at least the price for option ${index + 1}`);
      }
      if (!Number.isInteger(variantStock) || variantStock < 0) {
        return showToast(`Stock must be 0 or more for option ${index + 1}`);
      }
      cleanVariants.push({
        name: variantName,
        price: variantPrice,
        mrp: variantMrp,
        stock_qty: variantStock,
      });
    }
    if (cleanVariants.length > 10) {
      return showToast('You can add up to 10 quantity options');
    }
    setSaving(true);
    const payload = {
      name: trimmedName, brand: brand.trim(), manufacturer: manufacturer.trim(), price: priceNum, mrp: mrpNum, is_available: active,
      description: description.trim(), weight_label: weightLabel.trim(), stock_qty: stockNum,
      other_price_min: otherMin.trim(), other_price_max: otherMax.trim(),
      images: images.map((uri) => ({ image_url: uri })),
      variants: cleanVariants,
      category_id: structure.categoryId,
      subcategory_id: structure.subcategoryId,
      attributes: structure.cleanAttributes(),
    };
    try {
      if (isEdit) {
        await vendorPortalApi.updateProduct(product.id, payload);
      } else {
        await vendorPortalApi.createProduct(payload);
        showToast('Product added — waiting for approval');
      }
      navigation.goBack();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <VendorHeader navigation={navigation} title="Edit Product" />
        <View style={styles.loadingBody}>
          <ActivityIndicator color={VENDOR_GREEN} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <VendorHeader navigation={navigation} title={isEdit ? 'Edit Product' : isDraft ? 'Review Product' : 'Add Product'} />

      {/* VendorHeader already pads for the status bar, so no extra keyboard offset (it left a
          blank strip above the keyboard). */}
      <FormScreen style={styles.body} keyboardVerticalOffset={0}>
        {!isEdit && !isDraft ? <SellerWebBanner vendorId={ownVendorId} /> : null}
        {isDraft && draft.id ? <DraftReviewBanner draft={draft} /> : null}
        <TextField
          label="Product name"
          required
          hint={hint('name')}
          value={name}
          onChangeText={setName}
          placeholder="e.g. Chicken Mughlai Biryani"
          maxLength={100}
        />
        <TextField
          label="Brand"
          value={brand}
          onChangeText={setBrand}
          placeholder="e.g. Aashirvaad, Amul"
          maxLength={100}
        />
        <TextField
          label="Manufacturer"
          value={manufacturer}
          onChangeText={setManufacturer}
          placeholder="e.g. Hindustan Unilever Limited"
          maxLength={150}
        />
        <TextField
          label="Description"
          value={description}
          onChangeText={setDescription}
          placeholder="Tell customers about this product"
          multiline
          maxLength={2000}
        />

        <ProductStructureFields
          structure={structure}
          showErrors={tried}
          theme={{ accent: VENDOR_GREEN, dropdownStyle: styles.dropdown }}
        />
        {structure.categoryId && structure.subcategories.length === 0 ? (
          <NoteCard
            title="No subcategory available"
            body="This category doesn't have subcategories set up yet — the product will still save under the general department."
          />
        ) : null}

        <View style={styles.row2}>
          <TextField
            style={styles.col}
            label="Pack / Quantity"
            hint={hint('weight_label')}
            value={weightLabel}
            onChangeText={setWeightLabel}
            placeholder="e.g. 1 kg, 500 g"
            maxLength={40}
          />
          <TextField
            style={styles.col}
            label="Available Quantity"
            required={isDraft}
            hint={hint('stock_qty')}
            value={stockQty}
            onChangeText={(v) => setStockQty(v.replace(/[^0-9]/g, ''))}
            placeholder={isDraft ? 'How many?' : '0'}
            keyboardType="number-pad"
          />
        </View>

        <View style={styles.row2}>
          <TextField
            style={styles.col}
            label="Selling Price"
            required
            hint={hint('price')}
            prefix="₹"
            value={price}
            onChangeText={(v) => setPrice(v.replace(/[^0-9.]/g, ''))}
            placeholder="0"
            keyboardType="decimal-pad"
          />
          <TextField
            style={styles.col}
            label="MRP"
            required={isDraft}
            hint={hint('mrp')}
            prefix="₹"
            value={mrp}
            onChangeText={(v) => setMrp(v.replace(/[^0-9.]/g, ''))}
            placeholder={isDraft ? 'MRP' : price || '0'}
            keyboardType="decimal-pad"
          />
        </View>

        <View style={styles.row2}>
          <TextField
            style={styles.col}
            label="Other Apps Price (From)"
            prefix="₹"
            value={otherMin}
            onChangeText={(v) => setOtherMin(v.replace(/[^0-9.]/g, ''))}
            placeholder="Optional"
            keyboardType="decimal-pad"
          />
          <TextField
            style={styles.col}
            label="To"
            prefix="₹"
            value={otherMax}
            onChangeText={(v) => setOtherMax(v.replace(/[^0-9.]/g, ''))}
            placeholder="Optional"
            keyboardType="decimal-pad"
          />
        </View>
        <Text style={styles.variantHint}>
          What this product costs on other apps, e.g. ₹100 – ₹150. Customers see it next to your price.
        </Text>

        <Text style={styles.sectionLabel}>Product Images</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imagesRow}>
          {images.map((uri, i) => (
            <View key={uri + i} style={styles.imageTile}>
              <Image source={{ uri }} style={styles.imageThumb} />
              <TouchableOpacity style={styles.imageRemove} onPress={() => removeImage(i)} hitSlop={6}>
                <Icon name="close" size={12} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          ))}
          {images.length < MAX_IMAGES ? (
            <TouchableOpacity style={styles.imageAdd} activeOpacity={0.8} onPress={addImage}>
              <Icon name="camera-outline" size={22} color={VENDOR_GREEN} />
              <Text style={styles.imageAddText}>Add</Text>
            </TouchableOpacity>
          ) : null}
        </ScrollView>

        <View style={styles.variantsHeaderRow}>
          <Text style={styles.sectionLabel}>Quantity-based Pricing</Text>
          <TouchableOpacity onPress={addVariant} activeOpacity={0.7}>
            <Text style={styles.addVariantText}>+ Add option</Text>
          </TouchableOpacity>
        </View>
        {variants.length === 0 ? (
          <Text style={styles.variantHint}>Optional — add a separate price, MRP and stock for each pack size.</Text>
        ) : null}
        {variants.map((v, i) => (
          <View key={i} style={styles.variantCard}>
            <View style={styles.variantCardHeader}>
              <Text style={styles.variantCardTitle}>Option {i + 1}</Text>
              <TouchableOpacity onPress={() => removeVariant(i)} hitSlop={8}>
                <Icon name="trash-outline" size={18} color="#DC2626" />
              </TouchableOpacity>
            </View>
            <View style={styles.variantFieldsRow}>
              <TextField
                style={styles.variantFieldCol}
                label="Quantity"
                hint={hint(`variants.${i}.name`)}
                value={v.name}
                onChangeText={(text) => updateVariant(i, { name: text })}
                placeholder="e.g. 1 kg"
                maxLength={40}
              />
              <TextField
                style={styles.variantFieldCol}
                label="Selling Price"
                hint={hint(`variants.${i}.price`)}
                prefix="₹"
                value={v.price}
                onChangeText={(text) => updateVariant(i, { price: text.replace(/[^0-9.]/g, '') })}
                placeholder="0"
                keyboardType="decimal-pad"
              />
            </View>
            <View style={styles.variantFieldsRow}>
              <TextField
                style={styles.variantFieldCol}
                label="MRP"
                hint={hint(`variants.${i}.mrp`)}
                prefix="₹"
                value={v.mrp}
                onChangeText={(text) => updateVariant(i, { mrp: text.replace(/[^0-9.]/g, '') })}
                placeholder={v.price || 'Optional'}
                keyboardType="decimal-pad"
              />
              <TextField
                style={styles.variantFieldCol}
                label="Stock Quantity"
                hint={hint(`variants.${i}.stock_qty`)}
                value={v.stock_qty}
                onChangeText={(text) => updateVariant(i, { stock_qty: text.replace(/[^0-9]/g, '') })}
                placeholder={isDraft ? '?' : '0'}
                keyboardType="number-pad"
              />
            </View>
          </View>
        ))}

        <View style={styles.activeRow}>
          <View style={styles.activeTextCol}>
            <Text style={styles.activeLabel}>Active</Text>
            <Text style={styles.activeHint}>Shown to customers while on</Text>
          </View>
          <Switch
            value={active}
            onValueChange={setActive}
            trackColor={{ false: '#D9D9D9', true: VENDOR_GREEN }}
            thumbColor="#FFFFFF"
          />
        </View>
      </FormScreen>

      <FooterBar style={{ paddingBottom: Math.max(insets.bottom, 10) }}>
        <Button
          title={saving ? 'Saving...' : isEdit ? 'Save Changes' : isDraft ? 'Save to List' : 'Add Product'}
          onPress={save}
          disabled={saving}
          style={styles.saveBtn}
        />
      </FooterBar>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  loadingBody: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 16, paddingBottom: 32 },
  row2: { flexDirection: 'row', gap: 12 },
  col: { flex: 1 },

  sectionLabel: { fontSize: 13, fontWeight: '700', color: '#1A1A1A', marginBottom: 8, marginTop: 4 },

  // Same spacing/border/radius as adminForm.jsx's TextField (inputBox) -- the subcategory
  // Dropdown sits between two TextFields and needs to read as one consistent field set.
  fieldSpacing: { marginBottom: 16 },
  dropdown: {
    height: 41,
    borderWidth: 1,
    borderColor: '#d6d6d6',
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
  },
  dropdownPlaceholder: { fontSize: 14, color: '#7b7b7b' },
  dropdownSelectedText: { fontSize: 14, color: '#1f1f1f' },
  dropdownList: { borderRadius: 8, overflow: 'hidden' },

  imagesRow: { marginBottom: 16 },
  imageTile: { width: 72, height: 72, borderRadius: 10, marginRight: 10, overflow: 'visible' },
  imageThumb: { width: 72, height: 72, borderRadius: 10, backgroundColor: '#EAF7EC' },
  imageRemove: {
    position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: 10,
    backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center',
  },
  imageAdd: {
    width: 72, height: 72, borderRadius: 10, borderWidth: 1, borderColor: '#D9D9D9',
    borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 2,
  },
  imageAddText: { fontSize: 10, fontWeight: '600', color: VENDOR_GREEN },

  variantsHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addVariantText: { fontSize: 12, fontWeight: '700', color: VENDOR_GREEN, marginBottom: 8 },
  variantHint: { fontSize: 11, color: '#8A8A8A', marginBottom: 10 },
  variantCard: {
    borderWidth: 1,
    borderColor: '#EAEAEA',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
  },
  variantCardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  variantCardTitle: { fontSize: 12, fontWeight: '700', color: '#555555' },
  variantFieldsRow: { flexDirection: 'row', gap: 12 },
  variantFieldCol: { flex: 1, minWidth: 0 },

  activeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#EAEAEA',
    borderRadius: 12,
    padding: 14,
    marginTop: 12,
    marginBottom: 20,
  },
  activeTextCol: { flex: 1, paddingRight: 8 },
  activeLabel: { fontSize: 14, fontWeight: '700', color: '#1A1A1A' },
  activeHint: { fontSize: 12, color: '#8A8A8A', marginTop: 2 },
  saveBtn: { backgroundColor: VENDOR_GREEN },
});
