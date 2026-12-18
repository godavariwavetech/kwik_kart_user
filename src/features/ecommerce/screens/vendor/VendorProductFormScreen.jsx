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
import ProductColourCards, {
  COLOUR_ATTR_KEY,
  emptyColour,
  colourFromProduct,
  colourCardsError,
  colourPayload,
} from '../../components/ProductColourCards';
import FurnitureOptionRows from '../../components/FurnitureOptionRows';
import RentalPricingFields from '../../components/RentalPricingFields';
import * as rentalApi from '../../../../api/endpoints/rental';
import {
  isOptionRowsMode,
  hasRentField,
  RENT_ATTR_KEY,
  OPTION_ROWS_ATTR_KEY,
  optionFromVariant,
  optionsPayload,
  withRow1Attributes,
  row1FromAttributes,
  planFromServer,
  plansPayload,
} from '../../furnitureOptions';
import { productPlaceholders } from '../../productPlaceholders';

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
  // Colour cards (2026-11-13, components/ProductColourCards) -- used instead of the single
  // price / images / quantity options when the department's vertical has a `colors` field.
  const [colours, setColours] = useState([emptyColour()]);
  // Colour products this edit started with (the edited product + its style_group_id siblings),
  // so a card removed here is deleted on save.
  const [savedColourIds, setSavedColourIds] = useState([]);
  // Furniture option rows (2026-12-19, ../../furnitureOptions): rows 2+, and row 1's own colour /
  // dimensions (row 1's size / price / MRP / stock / photos are the product's own fields).
  const [options, setOptions] = useState([]);
  const [row1Extra, setRow1Extra] = useState({ color: '', dimensions: '' });
  // Rental Pricing grid (shown when "Available on Rent" is ticked).
  const [planRows, setPlanRows] = useState([]);
  const [plansLoading, setPlansLoading] = useState(isEdit);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);

  // Department > Category > Subcategory + Catalog Details (product structure by store type,
  // 2026-11-04) -- see components/ProductStructureFields. The store's type (the vendor's
  // catalog_store_type_id) decides which vertical's departments are offered: a Pharmacy store
  // gets Pharmacy departments and composition/Rx fields, a Fashion store gets fabric/colours.
  // Edit mode seeds the saved values once the full record below has loaded.
  const [storeTypeId, setStoreTypeId] = useState(undefined);
  // Store type name -- only picks the example text (placeholders) shown in the inputs below.
  const [storeTypeName, setStoreTypeName] = useState(null);
  // The categories/subcategories this store chose on StoreCatalogSetup (null = never chosen).
  const [catalog, setCatalog] = useState(null);
  const structure = useProductStructure(
    storeTypeId,
    isDraft && d.category_id ? { ...d, department_id: draft.labels?.department_id ?? null } : undefined,
    catalog,
  );
  // Fashion / Footwear style departments: the server's attribute defs for the picked department
  // carry the `colors` field (dashboard: vertical_attribute_defs_t), so the form switches to colour
  // cards like the dashboard's. Every other department keeps the form as it was. Quick Add drafts
  // are single products and keep the plain form.
  const colourMode = !isDraft && structure.attributeDefs.some((def) => def.attr_key === COLOUR_ATTR_KEY);
  // Furniture (Catalog Details include `dimensions`): the dashboard's option rows -- Colour | Photo |
  // Size | Dimensions | Price | MRP | Stock -- and Dimensions moves out of Catalog Details into them.
  const optionMode = !isDraft && !colourMode && isOptionRowsMode(structure.attributeDefs);
  // "Available on Rent" ticked -> the Rental Pricing grid.
  const rentMode = !isDraft && hasRentField(structure.attributeDefs) && !!structure.attributes[RENT_ATTR_KEY];
  const { setHiddenKeys } = structure;
  // Store-type example text for the inputs (Furniture gets furniture examples; others unchanged).
  const ph = productPlaceholders(storeTypeName, optionMode || hasRentField(structure.attributeDefs));
  useEffect(() => {
    setHiddenKeys(colourMode ? [COLOUR_ATTR_KEY] : optionMode ? [OPTION_ROWS_ATTR_KEY] : []);
  }, [colourMode, optionMode, setHiddenKeys]);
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
        setStoreTypeName(v.store_type_name || v.category || null);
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
      .then(async (res) => {
        const p = res.data.product;
        // Its colours (style_group_id siblings in this store, oldest first) as cards -- used only
        // if the department turns out to be a colour one. A sibling that fails to load is left out
        // of the cards AND of savedColourIds, so saving never deletes it.
        const ids = Array.isArray(p.colour_product_ids) && p.colour_product_ids.length ? p.colour_product_ids : [p.id];
        const records = await Promise.all(
          ids.map((cid) =>
            cid === p.id
              ? p
              : vendorPortalApi.getProduct(cid).then((r) => r.data.product).catch(() => null),
          ),
        );
        const loaded = records.filter(Boolean);
        setColours(loaded.map(colourFromProduct));
        setSavedColourIds(loaded.map((r) => r.id));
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
        setOptions((p.variants || []).map(optionFromVariant));
        setRow1Extra(row1FromAttributes(p.attributes));
        rentalApi
          .getPlans(p.id)
          .then((r) => setPlanRows((r.data.plans || []).map(planFromServer)))
          .catch(() => {})
          .finally(() => setPlansLoading(false));
      })
      .catch((e) => {
        showToast(e.message);
        setPlansLoading(false);
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const PICK_OPTIONS = { mediaType: 'photo', includeBase64: true, maxWidth: 1200, maxHeight: 1200, quality: 0.8 };

  // onUri(dataUri) receives the picked photo -- the main gallery or one colour card's.
  const addAsset = (r, onUri) => {
    if (r?.didCancel) return;
    if (r?.errorCode) return showToast(r.errorMessage || 'Could not get the photo');
    const asset = r?.assets?.[0];
    if (asset?.base64) onUri(`data:${asset.type || 'image/jpeg'};base64,${asset.base64}`);
  };

  // launchCamera failed silently before (2026-10-02): the manifest declares CAMERA, and once an
  // app declares it Android refuses the camera intent until the permission is granted at
  // runtime -- so ask for it first.
  const takePhoto = async (onUri) => {
    if (Platform.OS === 'android') {
      const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (res !== PermissionsAndroid.RESULTS.GRANTED) {
        return showToast('Camera permission is needed to take a photo');
      }
    }
    addAsset(await launchCamera({ ...PICK_OPTIONS, saveToPhotos: false }), onUri);
  };

  const pickFromGallery = async (onUri) => addAsset(await launchImageLibrary(PICK_OPTIONS), onUri);

  const askForImage = (onUri) =>
    Alert.alert('Add Product Image', undefined, [
      { text: 'Take Photo', onPress: () => takePhoto(onUri) },
      { text: 'Choose from Gallery', onPress: () => pickFromGallery(onUri) },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const addImage = () => {
    if (images.length >= MAX_IMAGES) return showToast(`Up to ${MAX_IMAGES} images`);
    askForImage((uri) => setImages((cur) => [...cur, uri]));
  };

  const addColourImage = (ci) =>
    askForImage((uri) =>
      setColours((cur) => cur.map((c, i) => (i === ci ? { ...c, images: [...c.images, uri].slice(0, MAX_IMAGES) } : c))),
    );

  // A colour that's already saved is deleted on Save -- ask first.
  const removeColour = (ci) => {
    const c = colours[ci];
    const drop = () => setColours((cur) => cur.filter((_, i) => i !== ci));
    if (!c?.id) return drop();
    Alert.alert(
      'Remove colour?',
      `${c.name.trim() || `Colour ${ci + 1}`} will be deleted from your store when you save.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: drop },
      ],
    );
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

  // Colour cards: one product per colour, linked by style_group_id (duplicate_from_product_id,
  // the dashboard's own field). Shared fields go to every colour; each colour adds its own
  // name (attributes.colors), images, DEFAULT row and extra sizes. Existing colours are
  // updated, new ones created into the group, removed ones deleted. Each created id is kept on
  // its card straight away, so a retry after a failure never creates a colour twice.
  const saveColours = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) return showToast('Enter the product name');
    setTried(true);
    const structureError = structure.validationMessage();
    if (structureError) return showToast(structureError);
    const cardsError = colourCardsError(colours);
    if (cardsError) return showToast(cardsError);
    if (otherMin.trim() && otherMax.trim() && Number(otherMin) > Number(otherMax)) {
      return showToast('Other apps price: "From" must not be more than "To"');
    }
    const shared = {
      name: trimmedName, brand: brand.trim(), manufacturer: manufacturer.trim(), description: description.trim(),
      is_available: active, other_price_min: otherMin.trim(), other_price_max: otherMax.trim(),
      category_id: structure.categoryId, subcategory_id: structure.subcategoryId,
    };
    const baseAttributes = structure.cleanAttributes();
    const cards = colours.map((c) => ({ ...c }));
    setSaving(true);
    try {
      let groupId = cards.find((c) => c.id)?.id ?? null;
      for (const c of cards) {
        const body = { ...shared, attributes: { ...baseAttributes, [COLOUR_ATTR_KEY]: c.name.trim() }, ...colourPayload(c) };
        if (c.id) {
          await vendorPortalApi.updateProduct(c.id, body);
        } else {
          const res = await vendorPortalApi.createProduct(
            groupId ? { ...body, duplicate_from_product_id: groupId } : body,
          );
          c.id = res.data.id;
          groupId = groupId ?? c.id;
        }
      }
      const keep = new Set(cards.map((c) => c.id));
      for (const id of savedColourIds.filter((cid) => !keep.has(cid))) {
        await vendorPortalApi.deleteProduct(id);
      }
      setSavedColourIds([...keep]);
      if (!isEdit) showToast(cards.length > 1 ? `${cards.length} colours added — waiting for approval` : 'Product added — waiting for approval');
      navigation.goBack();
    } catch (e) {
      setColours(cards);
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    if (isDraft) return saveDraft();
    if (colourMode) return saveColours();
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
    // Furniture: rows 2+ carry colour / photo / dimensions; row 1's go into the Catalog Details.
    const furniture = optionMode ? optionsPayload(options) : null;
    if (furniture?.error) return showToast(furniture.error);
    const rental = rentMode ? plansPayload(planRows) : null;
    if (rental?.error) return showToast(rental.error);
    const cleanVariants = [];
    for (const [index, variant] of (optionMode ? [] : variants).entries()) {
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
      variants: optionMode ? furniture.variants : cleanVariants,
      category_id: structure.categoryId,
      subcategory_id: structure.subcategoryId,
      attributes: optionMode ? withRow1Attributes(structure.cleanAttributes(), row1Extra) : structure.cleanAttributes(),
    };
    try {
      let productId = product?.id;
      if (isEdit) {
        await vendorPortalApi.updateProduct(product.id, payload);
      } else {
        const res = await vendorPortalApi.createProduct(payload);
        productId = res.data?.id;
        showToast('Product added — waiting for approval');
      }
      // Rental Pricing is saved after the product (the server checks "Available on Rent" first).
      if (rental && productId) {
        try {
          await rentalApi.savePlans(productId, rental.plans);
        } catch (e) {
          showToast(`Product saved, but rental pricing was not: ${e.message}`);
        }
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
        {/* Master data order: Department > Category > Subcategory > Product Name > Brand > Manufacturer */}
        <ProductStructureFields
          part="hierarchy"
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

        <TextField
          label="Product name"
          required
          hint={hint('name')}
          value={name}
          onChangeText={setName}
          placeholder={ph.name}
          maxLength={100}
        />
        <TextField
          label="Brand"
          value={brand}
          onChangeText={setBrand}
          placeholder={ph.brand}
          maxLength={100}
        />
        <TextField
          label="Manufacturer"
          value={manufacturer}
          onChangeText={setManufacturer}
          placeholder={ph.manufacturer}
          maxLength={150}
        />
        <TextField
          label="Description"
          value={description}
          onChangeText={setDescription}
          placeholder={ph.description}
          multiline
          maxLength={2000}
        />

        <ProductStructureFields
          part="details"
          structure={structure}
          showErrors={tried}
          theme={{ accent: VENDOR_GREEN, dropdownStyle: styles.dropdown }}
        />

        {!colourMode && !optionMode ? (
        <>
        <View style={styles.row2}>
          <TextField
            style={styles.col}
            label="Pack / Quantity"
            hint={hint('weight_label')}
            value={weightLabel}
            onChangeText={setWeightLabel}
            placeholder={ph.weightLabel}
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
        </>
        ) : null}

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

        {colourMode ? (
          <ProductColourCards
            colours={colours}
            onChange={setColours}
            onAddImage={addColourImage}
            onRemoveColour={removeColour}
            accent={VENDOR_GREEN}
          />
        ) : (
        <>
        <Text style={styles.sectionLabel}>{optionMode ? 'Product Photos (Option 1)' : 'Product Images'}</Text>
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

        {optionMode ? (
          <FurnitureOptionRows
            row1={{ ...row1Extra, name: weightLabel, price, mrp, stock_qty: stockQty }}
            onRow1={(patch) => {
              if ('color' in patch || 'dimensions' in patch) setRow1Extra((cur) => ({ ...cur, ...patch }));
              if ('name' in patch) setWeightLabel(patch.name);
              if ('price' in patch) setPrice(patch.price);
              if ('mrp' in patch) setMrp(patch.mrp);
              if ('stock_qty' in patch) setStockQty(patch.stock_qty);
            }}
            row1Photo={images[0] || null}
            onRow1Photo={addImage}
            options={options}
            onChange={setOptions}
            onPickPhoto={(i, setUri) => askForImage(setUri)}
            accent={VENDOR_GREEN}
            showErrors={tried}
          />
        ) : (
        <>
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
                placeholder={ph.variantName}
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
        </>
        )}
        </>
        )}

        {rentMode ? (
          <RentalPricingFields rows={planRows} onChange={setPlanRows} accent={VENDOR_GREEN} loading={plansLoading} />
        ) : null}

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
