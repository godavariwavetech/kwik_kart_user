import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  ActivityIndicator,
  StatusBar,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Alert,
  PermissionsAndroid,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { Dropdown } from 'react-native-element-dropdown';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import { showToast } from '../../toast';
import * as productsApi from '../../../../api/endpoints/products';
import * as vendorsApi from '../../../../api/endpoints/vendors';
import * as vendorPortalApi from '../../../../api/endpoints/vendorPortal';
import SellerWebBanner from '../../components/SellerWebBanner';
import ProductStructureFields, { useProductStructure } from '../../components/ProductStructureFields';
import { storeDrafts } from '../../../../api/endpoints/productDrafts';
import { DraftReviewBanner, issueOf } from '../../draftReview';
import ProductColourCards, {
  COLOUR_ATTR_KEY,
  MAX_COLOUR_IMAGES,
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

const COLORS = {
  green: '#327C15',
  greenSoft: '#EAF7EB',
  dark: '#1A1A1A',
  light: '#666666',
  border: '#DADADA',
  background: '#FFFFFF',
  error: '#D32F2F',
};

const dropdownProps = (error) => ({
  style: [styles.input, styles.dropdown, error && styles.inputError],
  placeholderStyle: styles.placeholder,
  selectedTextStyle: styles.selectText,
  itemTextStyle: styles.optText,
  containerStyle: styles.dropdownList,
  activeColor: COLORS.greenSoft,
  labelField: 'label',
  valueField: 'value',
  maxHeight: 260,
});

// Edit an existing product (Manage Products > product > Edit), or — with no `product` in
// route params — create a new one directly under one of the org's vendors (ManageProducts.jsx
// "+ Add Product", 2026-09-23). Create mode adds a Vendor picker on top of the edit fields;
// everything else (category/subcategory/images/price) is shared between both modes.
export default function ProductFormAdminScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  // draft: a Quick Add draft (QuickAddProductsScreen, 2026-11-09; api/endpoints/productDrafts).
  // The form then edits that draft -- SAVE TO LIST writes it back to the review list; nothing is
  // added to inventory from here. draft.data is this form's own payload.
  const { product: initial, draft, orgId } = route.params || {};
  const isEdit = !!initial;
  const isDraft = !isEdit && !!draft;
  const draftsApi = useRef(isDraft ? storeDrafts(orgId) : null).current;
  const seedRec = initial || (isDraft ? draft.data : null) || null;
  const numStr = (v) => (v == null || v === '' ? '' : String(Number(v)));
  // A Quick Add value that's missing or uncertain gets a red / amber border.
  const flagStyle = (key) => {
    const i = isDraft ? issueOf(draft, key) : null;
    if (i === 'missing' || i === 'problem') return styles.inputError;
    if (i === 'uncertain') return styles.inputCheck;
    return null;
  };
  const insets = useSafeAreaInsets();
  const scrollRef = useRef(null);
  const scrollY = useRef(0);
  const footerHeight = useRef(0);

  // Same keyboard fix as components/ui/FormScreen.jsx: edge-to-edge (RN 0.83) ignores the
  // manifest's adjustResize, so KAV pads on both platforms and the focused field is scrolled
  // into view in window coordinates. The overlap also counts the footer, since the CTA sits
  // directly above the keyboard once KAV has padded.
  // While the keyboard is up it covers the system navigation bar, so the footer must not keep its
  // bottom safe-area padding -- that showed as a blank strip between the CTA and the keyboard.
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const up = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const down = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => { up.remove(); down.remove(); };
  }, []);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => {
      const focused = TextInput.State.currentlyFocusedInput?.();
      if (focused == null) return;
      const visibleBottom = e.endCoordinates.screenY - footerHeight.current;
      requestAnimationFrame(() => {
        focused.measureInWindow?.((x, y, width, height) => {
          const overlap = y + height + 24 - visibleBottom;
          if (overlap > 0) {
            scrollRef.current?.scrollTo({ y: scrollY.current + overlap, animated: true });
          }
        });
      });
    });
    return () => show.remove();
  }, []);

  // Edit mode always loads the full record -- the row snapshot doesn't carry manufacturer,
  // department or the category's Catalog Details (attributes).
  const [loading, setLoading] = useState(isEdit);
  const [vendors, setVendors] = useState([]);
  // vendor id -> catalog_store_type_id, so the Department picker follows the chosen seller's store type.
  const [vendorStoreTypes, setVendorStoreTypes] = useState({});
  // Department > Category > Subcategory + Catalog Details (product structure by store type,
  // 2026-11-04) -- see components/ProductStructureFields. undefined = not known yet.
  const [storeTypeId, setStoreTypeId] = useState(undefined);
  const structure = useProductStructure(
    storeTypeId,
    isDraft ? { ...draft.data, department_id: draft.labels?.department_id ?? null } : undefined,
  );
  // Fashion / Footwear style departments (attribute defs carry `colors`): colour cards, same as
  // the seller's VendorProductFormScreen -- one product per colour, linked by style_group_id.
  // Quick Add drafts are single products and keep the plain form.
  const colourMode = !isDraft && structure.attributeDefs.some((def) => def.attr_key === COLOUR_ATTR_KEY);
  // Furniture (Catalog Details include `dimensions`): the dashboard's option rows -- Colour | Photo |
  // Size | Dimensions | Price | MRP | Stock -- and Dimensions moves out of Catalog Details into them.
  const optionMode = !isDraft && !colourMode && isOptionRowsMode(structure.attributeDefs);
  // "Available on Rent" ticked -> the Rental Pricing grid.
  const rentMode = !isDraft && hasRentField(structure.attributeDefs) && !!structure.attributes[RENT_ATTR_KEY];
  const { setHiddenKeys } = structure;
  useEffect(() => {
    setHiddenKeys(colourMode ? [COLOUR_ATTR_KEY] : optionMode ? [OPTION_ROWS_ATTR_KEY] : []);
  }, [colourMode, optionMode, setHiddenKeys]);
  const [colours, setColours] = useState([emptyColour()]);
  // Colour products this edit started with, so a card removed here is deleted on save.
  const [savedColourIds, setSavedColourIds] = useState([]);
  // Edit mode: the store the product belongs to, when route params don't carry orgId.
  const [productOrgId, setProductOrgId] = useState(orgId || null);
  // route.params.vendorId (2026-12-11, optional): a new product for this seller, pre-chosen --
  // Create Package's "+ New Product" sends the package's seller. Without it, unchanged.
  const [vendorId, setVendorId] = useState(isDraft ? draft.vendor_id || null : route.params?.vendorId || null);
  // This admin's own seller record in this store (the store creator always has one) -- what
  // the "use the web version" banner opens. The web handoff only works for a vendor this login
  // owns, so it's this one, not whichever seller the picker below has selected.
  const [ownVendorId, setOwnVendorId] = useState(null);

  const [name, setName] = useState(seedRec?.name || '');
  const [brand, setBrand] = useState(seedRec?.brand || '');
  const [manufacturer, setManufacturer] = useState(seedRec?.manufacturer || '');
  const [description, setDescription] = useState(seedRec?.description || '');
  const [weightLabel, setWeightLabel] = useState(seedRec?.weight_label || '');
  const [price, setPrice] = useState(seedRec?.price != null ? String(seedRec.price) : '');
  const [mrp, setMrp] = useState(seedRec?.mrp != null ? String(seedRec.mrp) : '');
  // Other apps' price range (2026-10-15) -- optional, shown to customers to compare with ours.
  const [otherMin, setOtherMin] = useState(numStr(seedRec?.other_price_min));
  const [otherMax, setOtherMax] = useState(numStr(seedRec?.other_price_max));
  // A draft's unknown stock stays blank -- never shown (or saved) as 0.
  const [stockQty, setStockQty] = useState(seedRec?.stock_qty != null ? String(seedRec.stock_qty) : isDraft ? '' : '0');
  const [images, setImages] = useState(
    seedRec?.images?.map((im) => (typeof im === 'string' ? im : im.image_url)) || [],
  );
  // Quantity-based Pricing (2026-10-02) -- same ecommerce_product_variants_t field
  // VendorProductFormScreen's own "Add Product" form already has; this form was missing it
  // entirely, so the two "add a product" forms didn't collect the same fields.
  const [variants, setVariants] = useState(
    (seedRec?.variants || []).map((v) => ({
      name: v.name || '',
      price: v.price != null ? String(v.price) : '',
      mrp: v.mrp != null ? String(v.mrp) : '',
      stock_qty: v.stock_qty != null ? String(v.stock_qty) : isDraft ? '' : '0',
    })),
  );
  // Furniture option rows (2026-12-19, ../../furnitureOptions): rows 2+, and row 1's own colour /
  // dimensions (row 1's size / price / MRP / stock / photos are the product's own fields).
  const [options, setOptions] = useState([]);
  const [row1Extra, setRow1Extra] = useState({ color: '', dimensions: '' });
  // Rental Pricing grid. The server saves it only for the login's own seller record, so here it is
  // editable when the product belongs to this admin's own seller (the store creator always has one).
  const [planRows, setPlanRows] = useState([]);
  const [plansLoading, setPlansLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);

  // Row snapshots from ManageProducts.jsx don't carry images/description/variants — fetch the
  // full detail once so the form doesn't silently wipe them out on save.
  useEffect(() => {
    if (!isEdit) return;
    productsApi
      .get(initial.id)
      .then(async (r) => {
        const p = r.data.product;
        // Its colours (same-seller style_group_id siblings, root first) as cards -- used only if
        // the department is a colour one. A sibling that fails to load is left out of the cards
        // AND of savedColourIds, so saving never deletes it.
        const ids = Array.isArray(p.colour_product_ids) && p.colour_product_ids.length ? p.colour_product_ids : [p.id];
        const records = await Promise.all(
          ids.map((cid) => (cid === p.id ? p : productsApi.get(cid).then((res) => res.data.product).catch(() => null))),
        );
        const loaded = records.filter(Boolean);
        setColours(loaded.map(colourFromProduct));
        setSavedColourIds(loaded.map((rec) => rec.id));
        setVendorId(p.vendor_id ?? null);
        if (!orgId && p.org_id) setProductOrgId(p.org_id);
        setBrand(p.brand || '');
        setManufacturer(p.manufacturer || '');
        setDescription(p.description || '');
        structure.seed(p);
        setStoreTypeId(p.catalog_store_type_id ?? null);
        setImages((p.images || []).map((im) => im.image_url));
        setVariants((p.variants || []).map((v) => ({
          name: v.name,
          price: String(v.price),
          mrp: v.mrp != null ? String(v.mrp) : '',
          stock_qty: v.stock_qty != null ? String(v.stock_qty) : '0',
        })));
        setOptions((p.variants || []).map(optionFromVariant));
        setRow1Extra(row1FromAttributes(p.attributes));
      })
      .catch((e) => { showToast(e.message); setStoreTypeId(null); })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, initial]);

  // Create mode only — who this new product gets assigned to. Restricted to vendors this org
  // admin can actually see products for (approved and active), same set ManageProducts.jsx's
  // list implicitly reflects.
  useEffect(() => {
    if (isEdit) return;
    if (!orgId) { setStoreTypeId(null); return; }
    vendorsApi
      .list(orgId)
      .then((res) => {
        const approved = (res.data.vendors || []).filter((v) => v.approval_status === 2 && v.status === 1);
        setVendors(approved.map((v) => ({ label: v.business_name, value: v.id })));
        const types = {};
        approved.forEach((v) => { types[v.id] = v.catalog_store_type_id ?? v.store_type_id ?? null; });
        setVendorStoreTypes(types);
        // Every seller in a store shares its store type, so the pickers can load before one is chosen.
        const first = approved.find((v) => (v.catalog_store_type_id ?? v.store_type_id) != null);
        setStoreTypeId(first ? (first.catalog_store_type_id ?? first.store_type_id) : null);
      })
      .catch(() => { setVendors([]); setStoreTypeId(null); });
    vendorPortalApi
      .myVendor(orgId)
      .then((res) => setOwnVendorId(res.data.vendor?.id || null))
      .catch(() => {});
  }, [isEdit, orgId]);

  // Edit mode: this admin's own seller record too (create mode loads it above), for Rental Pricing.
  useEffect(() => {
    if (!isEdit || !productOrgId) return;
    vendorPortalApi
      .myVendor(productOrgId)
      .then((res) => setOwnVendorId(res.data.vendor?.id || null))
      .catch(() => {});
  }, [isEdit, productOrgId]);
  const ownProduct = !!ownVendorId && vendorId === ownVendorId;
  // The saved plans of an existing product of this admin's own seller.
  useEffect(() => {
    if (!isEdit || !ownProduct) {
      setPlansLoading(false);
      return;
    }
    setPlansLoading(true);
    rentalApi
      .getPlans(initial.id, ownVendorId)
      .then((r) => setPlanRows((r.data.plans || []).map(planFromServer)))
      .catch(() => {})
      .finally(() => setPlansLoading(false));
  }, [isEdit, ownProduct, ownVendorId, initial?.id]);

  // A draft only needs a name to be saved back to the list -- seller, price and category may come
  // later (or from the Quick Add screen's defaults); approval checks them.
  const errors = {
    name: !name.trim(),
    // Colour mode prices live on each colour card (checked by colourCardsError on save).
    price: colourMode ? false : isDraft ? price !== '' && !(Number(price) >= 0) : !(Number(price) >= 0) || price === '',
    vendor: !isEdit && !isDraft && !vendorId,
  };
  // Department / category / subcategory (required whenever the category has any) and the
  // category's required Catalog Details fields. A draft with no category yet skips this.
  const structureError = isDraft && !structure.categoryId ? null : structure.validationMessage();
  const invalid = Object.values(errors).some(Boolean) || !!structureError;
  const show = (k) => tried && errors[k];

  // onUris defaults to the main gallery; colour cards pass their own.
  const addAssets = (r, onUris = (uris) => setImages((cur) => [...cur, ...uris])) => {
    if (r?.didCancel) return;
    if (r?.errorCode) return showToast(r.errorMessage || 'Could not get the photo');
    const assets = r?.assets || [];
    const uris = assets.filter((a) => a.base64).map((a) => `data:${a.type || 'image/jpeg'};base64,${a.base64}`);
    if (uris.length) onUris(uris);
  };

  const pickFromGallery = async (onUris) => {
    addAssets(
      await launchImageLibrary({
        mediaType: 'photo',
        includeBase64: true,
        maxWidth: 1200,
        maxHeight: 1200,
        quality: 0.8,
        selectionLimit: 0,
      }),
      onUris,
    );
  };

  // launchCamera failed silently before (2026-10-02): the manifest declares CAMERA, and once an
  // app declares it Android refuses the camera intent until the permission is granted at
  // runtime -- so ask for it first.
  const takePhoto = async (onUris) => {
    if (Platform.OS === 'android') {
      const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (res !== PermissionsAndroid.RESULTS.GRANTED) {
        return showToast('Camera permission is needed to take a photo');
      }
    }
    addAssets(
      await launchCamera({
        mediaType: 'photo',
        includeBase64: true,
        maxWidth: 1200,
        maxHeight: 1200,
        quality: 0.8,
        saveToPhotos: false,
      }),
      onUris,
    );
  };

  const pickImage = () =>
    Alert.alert('Add Product Image', undefined, [
      { text: 'Take Photo', onPress: () => takePhoto() },
      { text: 'Choose from Gallery', onPress: () => pickFromGallery() },
      { text: 'Cancel', style: 'cancel' },
    ]);

  // One colour card's photos -- same pickers, appended to that card (up to MAX_COLOUR_IMAGES).
  const addColourImage = (ci) => {
    const onUris = (uris) =>
      setColours((cur) =>
        cur.map((c, i) => (i === ci ? { ...c, images: [...c.images, ...uris].slice(0, MAX_COLOUR_IMAGES) } : c)),
      );
    Alert.alert('Add Product Image', undefined, [
      { text: 'Take Photo', onPress: () => takePhoto(onUris) },
      { text: 'Choose from Gallery', onPress: () => pickFromGallery(onUris) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  // A colour that's already saved is deleted on Save -- ask first.
  const removeColour = (ci) => {
    const c = colours[ci];
    const drop = () => setColours((cur) => cur.filter((_, i) => i !== ci));
    if (!c?.id) return drop();
    Alert.alert(
      'Remove colour?',
      `${c.name.trim() || `Colour ${ci + 1}`} will be deleted from the store when you save.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: drop },
      ],
    );
  };

  const removeImage = (idx) => setImages((cur) => cur.filter((_, i) => i !== idx));

  // Furniture option row 2+ photo: one picture, same pickers.
  const pickOptionPhoto = (setUri) => {
    const onUris = (uris) => uris[0] && setUri(uris[0]);
    Alert.alert('Option Photo', undefined, [
      { text: 'Take Photo', onPress: () => takePhoto(onUris) },
      { text: 'Choose from Gallery', onPress: () => pickFromGallery(onUris) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const addVariant = () => {
    if (variants.length >= 10) return showToast('You can add up to 10 quantity options');
    setVariants((cur) => [...cur, { name: '', price: '', mrp: '', stock_qty: '0' }]);
  };
  const updateVariant = (idx, patch) =>
    setVariants((cur) => cur.map((v, i) => (i === idx ? { ...v, ...patch } : v)));
  const removeVariant = (idx) => setVariants((cur) => cur.filter((_, i) => i !== idx));

  // Quick Add draft: saved back to the review list as it stands -- empty stays empty (never 0),
  // and the server's review (missing / problems) says what still blocks approval.
  const saveDraft = async () => {
    if (!name.trim()) {
      setTried(true);
      return showToast('Enter the product name');
    }
    setSaving(true);
    const body = {
      name: name.trim(),
      brand: brand.trim() || null,
      manufacturer: manufacturer.trim() || null,
      description: description.trim() || null,
      category_id: structure.categoryId || null,
      subcategory_id: structure.categoryId ? structure.subcategoryId || null : null,
      attributes: structure.categoryId ? structure.cleanAttributes() : {},
      weight_label: weightLabel.trim() || null,
      price: price.trim(),
      mrp: mrp.trim(),
      stock_qty: stockQty.trim(),
      other_price_min: otherMin.trim(),
      other_price_max: otherMax.trim(),
      // [{image_url}] so the server's media step stores picked photos (data URIs) on S3.
      images: images.map((uri) => ({ image_url: uri })),
      variants: variants
        .filter((v) => v.name.trim() || v.price !== '' || v.mrp !== '' || v.stock_qty !== '')
        .map((v) => ({ name: v.name.trim(), price: v.price, mrp: v.mrp, stock_qty: v.stock_qty })),
      vendor_id: vendorId,
    };
    try {
      if (draft.id) await draftsApi.update(draft.id, body);
      else await draftsApi.create({ ...body, vendor_id: vendorId });
      showToast('Saved to the review list');
      navigation.goBack();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  // Colour cards: one product per colour, linked by style_group_id (duplicate_from_product_id),
  // exactly like the seller form. Shared fields go to every colour; each colour adds its own name
  // (attributes.colors), images, DEFAULT row and extra sizes. Existing colours are updated, new
  // ones created into the group, removed ones deleted. A created id is kept on its card straight
  // away, so a retry after a failure never creates a colour twice.
  const saveColours = async () => {
    setTried(true);
    if (Object.values(errors).some(Boolean)) return showToast('Please fill all required fields');
    if (structureError) return showToast(structureError);
    const cardsError = colourCardsError(colours);
    if (cardsError) return showToast(cardsError);
    if (otherMin.trim() && otherMax.trim() && Number(otherMin) > Number(otherMax)) {
      return showToast('Other apps price: "From" must not be more than "To"');
    }
    const targetOrg = orgId || productOrgId;
    if (colours.some((c) => !c.id) && (!targetOrg || !vendorId)) {
      return showToast('Could not find the store/seller for this product');
    }
    const shared = {
      name: name.trim(),
      brand: brand.trim() || null,
      manufacturer: manufacturer.trim() || null,
      description: description.trim() || null,
      category_id: structure.categoryId,
      subcategory_id: structure.subcategoryId || null,
      other_price_min: otherMin.trim(),
      other_price_max: otherMax.trim(),
    };
    const baseAttributes = structure.cleanAttributes();
    const cards = colours.map((c) => ({ ...c }));
    setSaving(true);
    try {
      let groupId = cards.find((c) => c.id)?.id ?? null;
      for (const c of cards) {
        const body = { ...shared, attributes: { ...baseAttributes, [COLOUR_ATTR_KEY]: c.name.trim() }, ...colourPayload(c) };
        if (c.id) {
          await productsApi.update(c.id, body);
        } else {
          const res = await productsApi.create(targetOrg, {
            ...body,
            vendor_id: vendorId,
            ...(groupId ? { duplicate_from_product_id: groupId } : {}),
          });
          c.id = res.data.id;
          groupId = groupId ?? c.id;
        }
      }
      const keep = new Set(cards.map((c) => c.id));
      for (const id of savedColourIds.filter((cid) => !keep.has(cid))) {
        await productsApi.remove(id);
      }
      setSavedColourIds([...keep]);
      if (isEdit) showToast('Product updated');
      else showToast(cards.length > 1 ? `${cards.length} colours added — waiting for approval` : 'Product added — waiting for approval');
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
    setTried(true);
    if (invalid) {
      return showToast(Object.values(errors).some(Boolean) ? 'Please fill all required fields' : structureError);
    }
    // Furniture: rows 2+ carry colour / photo / dimensions; row 1's go into the Catalog Details.
    const furniture = optionMode ? optionsPayload(options) : null;
    if (furniture?.error) return showToast(furniture.error);
    const rental = rentMode && ownProduct ? plansPayload(planRows) : null;
    if (rental?.error) return showToast(rental.error);
    const cleanVariants = [];
    for (const v of optionMode ? [] : variants) {
      const hasValues = v.name.trim() || v.price !== '' || v.mrp !== '' || (v.stock_qty !== '' && Number(v.stock_qty) !== 0);
      if (!hasValues) continue;
      const optionPrice = Number(v.price);
      const optionMrp = v.mrp === '' ? null : Number(v.mrp);
      const optionStock = v.stock_qty === '' ? 0 : Number(v.stock_qty);
      if (!v.name.trim() || !Number.isFinite(optionPrice) || optionPrice <= 0) {
        return showToast('Each quantity option needs a name and a valid price');
      }
      if (optionMrp !== null && (!Number.isFinite(optionMrp) || optionMrp < optionPrice)) {
        return showToast('Variant MRP must be at least its selling price');
      }
      if (!Number.isInteger(optionStock) || optionStock < 0) {
        return showToast('Variant stock must be 0 or more');
      }
      cleanVariants.push({
        name: v.name.trim(),
        price: optionPrice,
        mrp: optionMrp,
        stock_qty: optionStock,
      });
    }
    if (cleanVariants.length > 10) return showToast('You can add up to 10 quantity options');
    if (otherMin.trim() && otherMax.trim() && Number(otherMin) > Number(otherMax)) {
      return showToast('Other apps price: "From" must not be more than "To"');
    }
    setSaving(true);
    const payload = {
      name: name.trim(),
      brand: brand.trim() || null,
      manufacturer: manufacturer.trim() || null,
      description: description.trim() || null,
      category_id: structure.categoryId,
      subcategory_id: structure.subcategoryId || null,
      attributes: optionMode ? withRow1Attributes(structure.cleanAttributes(), row1Extra) : structure.cleanAttributes(),
      weight_label: weightLabel.trim() || null,
      price: Number(price),
      mrp: mrp.trim() === '' ? null : Number(mrp),
      other_price_min: otherMin.trim(),
      other_price_max: otherMax.trim(),
      stock_qty: parseInt(stockQty, 10) || 0,
      images,
      variants: optionMode ? furniture.variants : cleanVariants,
    };
    try {
      let productId = initial?.id;
      if (isEdit) {
        await productsApi.update(initial.id, payload);
        showToast('Product updated');
      } else {
        const res = await productsApi.create(orgId, { ...payload, vendor_id: vendorId });
        productId = res.data?.id;
        showToast('Product added — waiting for approval');
      }
      // Rental Pricing is saved after the product (the server checks "Available on Rent" first).
      if (rental && productId) {
        try {
          await rentalApi.savePlans(productId, rental.plans, ownVendorId);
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

  const Label = ({ children, required }) => (
    <Text style={styles.label}>
      {children}
      {required ? <Text style={styles.star}> *</Text> : null}
    </Text>
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <ActivityIndicator style={styles.loader} color={COLORS.green} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Icon name="arrow-back" size={20} color={COLORS.dark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{isEdit ? 'Edit Product' : isDraft ? 'Edit Draft' : 'Add Product'}</Text>
        <View style={styles.backButton} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scroll}
          onScroll={(e) => { scrollY.current = e.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={16}
        >
          {!isEdit && !isDraft ? <SellerWebBanner vendorId={ownVendorId} /> : null}
          {isDraft && draft.id ? <DraftReviewBanner draft={draft} /> : null}

          {!isEdit ? (
            <View style={styles.field}>
              <Label required>Seller</Label>
              <Dropdown
                {...dropdownProps(show('vendor') || (isDraft && !vendorId && issueOf(draft, 'vendor_id') === 'missing'))}
                data={vendors}
                value={vendorId}
                placeholder={vendors.length ? 'Select Seller' : 'No approved sellers in this org yet'}
                onChange={(v) => {
                  setVendorId(v.value);
                  const st = vendorStoreTypes[v.value];
                  if (st != null && st !== storeTypeId) setStoreTypeId(st);
                }}
                disable={!vendors.length}
              />
            </View>
          ) : null}

          {/* Master data order: Department > Category > Subcategory > Product Name > Brand > Manufacturer */}
          <ProductStructureFields
            part="hierarchy"
            structure={structure}
            showErrors={tried}
            theme={{
              accent: COLORS.green,
              inputStyle: styles.input,
              dropdownStyle: [styles.input, styles.dropdown],
              labelStyle: styles.label,
            }}
          />

          <View style={styles.field}>
            <Label required>Product Name</Label>
            <TextInput
              style={[styles.input, flagStyle('name'), show('name') && styles.inputError]}
              value={name}
              onChangeText={setName}
              placeholder="Enter product name"
              placeholderTextColor="#9A9A9A"
              maxLength={255}
            />
          </View>

          <View style={styles.field}>
            <Label>Brand</Label>
            <TextInput
              style={[styles.input, flagStyle('brand')]}
              value={brand}
              onChangeText={setBrand}
              placeholder="e.g. Aashirvaad, Amul"
              placeholderTextColor="#9A9A9A"
              maxLength={100}
            />
          </View>

          <View style={styles.field}>
            <Label>Manufacturer</Label>
            <TextInput
              style={styles.input}
              value={manufacturer}
              onChangeText={setManufacturer}
              placeholder="e.g. Hindustan Unilever Limited"
              placeholderTextColor="#9A9A9A"
              maxLength={150}
            />
          </View>

          <View style={styles.field}>
            <Label>Description</Label>
            <TextInput
              style={[styles.input, styles.multiline]}
              value={description}
              onChangeText={setDescription}
              placeholder="Product description"
              placeholderTextColor="#9A9A9A"
              multiline
              textAlignVertical="top"
            />
          </View>

          <ProductStructureFields
            part="details"
            structure={structure}
            showErrors={tried}
            theme={{
              accent: COLORS.green,
              inputStyle: styles.input,
              dropdownStyle: [styles.input, styles.dropdown],
              labelStyle: styles.label,
            }}
          />

          {/* Images come after the Department / Category / Subcategory selections (not at the top). */}
          {!colourMode ? (
          <>
          <View style={styles.field}>
            <Label>{optionMode ? 'Product Photos (Option 1)' : 'Product Images'}</Label>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {images.map((uri, idx) => (
                <View key={idx} style={styles.thumbWrap}>
                  <Image source={{ uri }} style={styles.thumb} />
                  <TouchableOpacity style={styles.thumbRemove} onPress={() => removeImage(idx)}>
                    <Icon name="close" size={12} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              ))}
              <TouchableOpacity style={styles.addThumb} onPress={pickImage} activeOpacity={0.8}>
                <Icon name="add" size={22} color={COLORS.green} />
              </TouchableOpacity>
            </ScrollView>
          </View>

          {/* Furniture: Size / Price / MRP live in Option 1 of the option rows below. */}
          {!optionMode ? (
          <>
          <View style={styles.field}>
            <Label>Unit / Weight</Label>
            <TextInput
              style={[styles.input, flagStyle('weight_label')]}
              value={weightLabel}
              onChangeText={setWeightLabel}
              placeholder="e.g. 1 kg, 500 g"
              placeholderTextColor="#9A9A9A"
              maxLength={40}
            />
          </View>

          <View style={styles.row2}>
            <View style={[styles.field, styles.col]}>
              <Label required>Price</Label>
              <View style={[styles.input, styles.mobileRow, flagStyle('price'), show('price') && styles.inputError]}>
                <Text style={styles.prefix}>₹</Text>
                <TextInput
                  style={styles.mobileInput}
                  value={price}
                  onChangeText={(v) => setPrice(v.replace(/[^0-9.]/g, ''))}
                  placeholder="0"
                  placeholderTextColor="#9A9A9A"
                  keyboardType="decimal-pad"
                />
              </View>
            </View>
            <View style={[styles.field, styles.col]}>
              <Label required={isDraft}>MRP</Label>
              <View style={[styles.input, styles.mobileRow, flagStyle('mrp')]}>
                <Text style={styles.prefix}>₹</Text>
                <TextInput
                  style={styles.mobileInput}
                  value={mrp}
                  onChangeText={(v) => setMrp(v.replace(/[^0-9.]/g, ''))}
                  placeholder="0"
                  placeholderTextColor="#9A9A9A"
                  keyboardType="decimal-pad"
                />
              </View>
            </View>
          </View>
          </>
          ) : null}
          </>
          ) : null}

          <View style={styles.field}>
            <Label>Price on Other Apps (optional)</Label>
            <View style={styles.row2}>
              <View style={[styles.input, styles.mobileRow, styles.col]}>
                <Text style={styles.prefix}>₹</Text>
                <TextInput
                  style={styles.mobileInput}
                  value={otherMin}
                  onChangeText={(v) => setOtherMin(v.replace(/[^0-9.]/g, ''))}
                  placeholder="From"
                  placeholderTextColor="#9A9A9A"
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={[styles.input, styles.mobileRow, styles.col]}>
                <Text style={styles.prefix}>₹</Text>
                <TextInput
                  style={styles.mobileInput}
                  value={otherMax}
                  onChangeText={(v) => setOtherMax(v.replace(/[^0-9.]/g, ''))}
                  placeholder="To"
                  placeholderTextColor="#9A9A9A"
                  keyboardType="decimal-pad"
                />
              </View>
            </View>
            <Text style={styles.variantHint}>
              What this product costs on other apps, e.g. ₹100 – ₹150. Customers see it next to your price.
            </Text>
          </View>

          {colourMode ? (
            <ProductColourCards
              colours={colours}
              onChange={setColours}
              onAddImage={addColourImage}
              onRemoveColour={removeColour}
              accent={COLORS.green}
            />
          ) : optionMode ? (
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
              onRow1Photo={pickImage}
              options={options}
              onChange={setOptions}
              onPickPhoto={(i, setUri) => pickOptionPhoto(setUri)}
              accent={COLORS.green}
              showErrors={tried}
            />
          ) : (
          <>
          <View style={styles.field}>
            <Label required={isDraft}>Stock Quantity</Label>
            <TextInput
              style={[styles.input, flagStyle('stock_qty')]}
              value={stockQty}
              onChangeText={(v) => setStockQty(v.replace(/[^0-9]/g, ''))}
              placeholder={isDraft ? 'How many in stock?' : '0'}
              placeholderTextColor="#9A9A9A"
              keyboardType="number-pad"
            />
          </View>

          <View style={styles.field}>
            <View style={styles.variantsHeaderRow}>
              <Label>Quantity Variants</Label>
              <TouchableOpacity onPress={addVariant} activeOpacity={0.7}>
                <Text style={styles.addVariantText}>+ Add option</Text>
              </TouchableOpacity>
            </View>
            {variants.length === 0 ? (
              <Text style={styles.variantHint}>Optional — set the price, MRP, and stock for each quantity.</Text>
            ) : null}
            {variants.map((v, i) => (
              <View key={i} style={styles.variantCard}>
                <View style={styles.variantNameRow}>
                  <TextInput
                    style={[styles.input, styles.variantLabelCol, flagStyle(`variants.${i}.name`)]}
                    value={v.name}
                    onChangeText={(text) => updateVariant(i, { name: text })}
                    placeholder="e.g. 1 kg"
                    placeholderTextColor="#9A9A9A"
                    maxLength={40}
                  />
                  <TouchableOpacity style={styles.variantRemove} onPress={() => removeVariant(i)} hitSlop={8}>
                    <Icon name="trash-outline" size={16} color={COLORS.error} />
                  </TouchableOpacity>
                </View>
                <View style={styles.variantValuesRow}>
                  <View style={styles.variantValue}>
                    <Text style={styles.variantFieldLabel}>Price</Text>
                    <View style={[styles.input, styles.mobileRow, flagStyle(`variants.${i}.price`)]}>
                      <Text style={styles.prefix}>₹</Text>
                      <TextInput
                        style={styles.mobileInput}
                        value={v.price}
                        onChangeText={(text) => updateVariant(i, { price: text.replace(/[^0-9.]/g, '') })}
                        placeholder="0"
                        placeholderTextColor="#9A9A9A"
                        keyboardType="decimal-pad"
                      />
                    </View>
                  </View>
                  <View style={styles.variantValue}>
                    <Text style={styles.variantFieldLabel}>MRP</Text>
                    <View style={[styles.input, styles.mobileRow, flagStyle(`variants.${i}.mrp`)]}>
                      <Text style={styles.prefix}>₹</Text>
                      <TextInput
                        style={styles.mobileInput}
                        value={v.mrp}
                        onChangeText={(text) => updateVariant(i, { mrp: text.replace(/[^0-9.]/g, '') })}
                        placeholder="—"
                        placeholderTextColor="#9A9A9A"
                        keyboardType="decimal-pad"
                      />
                    </View>
                  </View>
                  <View style={styles.variantValue}>
                    <Text style={styles.variantFieldLabel}>Stock</Text>
                    <TextInput
                      style={[styles.input, styles.variantStockInput, flagStyle(`variants.${i}.stock_qty`)]}
                      value={v.stock_qty}
                      onChangeText={(text) => updateVariant(i, { stock_qty: text.replace(/[^0-9]/g, '') })}
                      placeholder={isDraft ? '?' : '0'}
                      placeholderTextColor="#9A9A9A"
                      keyboardType="number-pad"
                    />
                  </View>
                </View>
              </View>
            ))}
          </View>
          </>
          )}

          {rentMode ? (
            <RentalPricingFields
              rows={planRows}
              onChange={setPlanRows}
              accent={COLORS.green}
              loading={plansLoading}
              blockedText={
                !isEdit && !vendorId
                  ? 'Select the seller first.'
                  : !ownProduct
                    ? "Rental pricing for another seller's product is set by that seller in their Seller Dashboard, or from the Super Admin dashboard."
                    : null
              }
            />
          ) : null}
        </ScrollView>

        <View
          style={[styles.footer, { paddingBottom: keyboardOpen ? 8 : Math.max(insets.bottom, 16) }]}
          onLayout={(e) => { footerHeight.current = e.nativeEvent.layout.height; }}
        >
          <TouchableOpacity
            style={[styles.cta, saving && styles.ctaDim]}
            activeOpacity={0.85}
            onPress={save}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.ctaText}>{isEdit ? 'SAVE CHANGES' : isDraft ? 'SAVE TO LIST' : 'ADD PRODUCT'}</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1, backgroundColor: COLORS.background },
  loader: { marginTop: 60 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 16, fontWeight: '700', color: COLORS.dark },
  scroll: { paddingHorizontal: 16, paddingBottom: 24 },
  field: { marginBottom: 16 },
  row2: { flexDirection: 'row', gap: 12 },
  col: { flex: 1 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.dark, marginBottom: 8 },
  star: { color: COLORS.error },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: COLORS.dark,
    backgroundColor: '#FAFAFA',
  },
  inputError: { borderColor: COLORS.error },
  // Quick Add: a value the AI filled but wasn't sure of.
  inputCheck: { borderColor: '#E0A030', backgroundColor: '#FFF9EE' },
  multiline: { minHeight: 90 },
  selectText: { fontSize: 14, color: COLORS.dark },
  placeholder: { color: '#9A9A9A' },
  mobileRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 0 },
  prefix: { fontSize: 14, color: COLORS.dark, fontWeight: '600', marginHorizontal: 4 },
  mobileInput: { flex: 1, fontSize: 14, color: COLORS.dark, paddingVertical: 12 },
  footer: { paddingHorizontal: 16, paddingTop: 8, backgroundColor: COLORS.background },
  cta: {
    backgroundColor: COLORS.green,
    borderRadius: 24,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  ctaDim: { opacity: 0.6 },
  ctaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700', letterSpacing: 0.5 },
  dropdown: { paddingVertical: 0, height: 48 },
  dropdownList: { borderRadius: 10, overflow: 'hidden' },
  optText: { fontSize: 14, color: COLORS.dark },

  // Image thumbnails
  thumbWrap: { position: 'relative', marginRight: 10 },
  thumb: { width: 72, height: 72, borderRadius: 10, backgroundColor: '#F5F5F5' },
  thumbRemove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addThumb: {
    width: 72,
    height: 72,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Quantity-based Pricing (variants) -- same layout VendorProductFormScreen's own
  // "Add Product" form uses, redrawn with this file's plain TextInput styles instead of
  // adminForm's TextField.
  variantsHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  addVariantText: { fontSize: 12, fontWeight: '700', color: COLORS.green },
  variantHint: { fontSize: 11, color: '#8A8A8A', marginTop: 4, marginBottom: 4 },
  variantCard: { marginTop: 10, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: '#FFFFFF' },
  variantNameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  variantLabelCol: { flex: 1.2 },
  variantValuesRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  variantValue: { flex: 1, minWidth: 0 },
  variantFieldLabel: { fontSize: 11, color: COLORS.light, marginBottom: 4 },
  variantStockInput: { paddingHorizontal: 8, textAlign: 'center' },
  variantRemove: { paddingHorizontal: 4 },
});
