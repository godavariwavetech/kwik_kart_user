// "Add Product with AI" (2026-11-25, flow reworked 2026-11-26) -- a SEPARATE screen from the normal
// Add Product form (VendorProductFormScreen, untouched).
//
// Flow: the seller uploads a FRONT and a BACK photo and taps ONE button, "Generate Product Catalogue with AI".
// After a single confirmation ("uses X credits") the screen makes everything together:
//   - product details  (name, brand, description, department > category > subcategory, catalog fields)
//   - product detailing image (poster: product on a model + close-up details)
//   - catalog images   (front clean + back clean on white; each downloadable / shareable,
//                        plus Download all; tapping any image opens it full screen)
// Each part is shown in its own section with its own edit / regenerate (always asks first, always
// shows the cost). Nothing runs automatically; nothing is charged before a confirmation.
//
// Credits: the costs below are NOT hardcoded -- they are summed from GET /my/vendor/ai/studio
// (fill_cost + each action's credits, set by the server / Super Admin). Free credits are used first,
// then the plan credits (VendorAiCredits screen). The server charges a call only after its result
// exists, so a failed part is never charged and the successful parts are kept.
//
// Draft: everything is autosaved on the phone (aiProductDraft.js) and restored when the seller comes
// back; it is cleared once the product is created. Saving uses the very same API calls as the
// normal form. Clothing stores only (the server decides: studio.enabled).
import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  Modal,
  KeyboardAvoidingView,
  Dimensions,
  Platform,
  AppState,
  PermissionsAndroid,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import Icon from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import VendorHeader from './components/VendorHeader';
import Button from '../../../../components/ui/Button';
import FormScreen from '../../../../components/ui/FormScreen';
import { FooterBar } from '../../../onboarding/components/createEventUi';
import { TextField, NoteCard } from '../../../../components/ui/adminForm';
import { VENDOR_GREEN } from './vendorMock';
import * as vendorPortalApi from '../../../../api/endpoints/vendorPortal';
import * as aiSellerApi from '../../../../api/endpoints/aiSeller';
import { showToast } from '../../toast';
import ProductStructureFields, { useProductStructure } from '../../components/ProductStructureFields';
import ProductColourCards, {
  COLOUR_ATTR_KEY,
  emptyColour,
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
  optionsPayload,
  withRow1Attributes,
  plansPayload,
} from '../../furnitureOptions';
import AiCreditPopup from '../../components/aiStudio/AiCreditPopup';
import AiConfirmSheet from '../../components/aiStudio/AiConfirmSheet';
import { downloadImage, downloadAll, shareImage } from '../../components/AiImageActions';
import { saveDraft, loadDraft, clearDraft } from '../../aiProductDraft';
import { AI_PURPLE, AI_PURPLE_SOFT, AI_GREEN, AI_RED, AI_DARK, AI_LIGHT, newAiRequestKey } from '../../components/aiStudio/aiStudioTheme';

const MAX_IMAGES = 8;
const PICK_OPTIONS = { mediaType: 'photo', includeBase64: true, maxWidth: 1200, maxHeight: 1200, quality: 0.8 };
const GAP = 10;
// screen padding 16+16 and card padding 14+14 + the gap between two tiles
const GRID_W = (Dimensions.get('window').width - 32 - 28 - GAP) / 2;
const UPLOAD_W = (Dimensions.get('window').width - 32 - 28 - GAP * 2) / 3; // front / back / side photo tiles
const SCREEN_W = Dimensions.get('window').width;
const cr = (n) => `${n} credit${n === 1 ? '' : 's'}`;
const isEmpty = (v) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);
const uniq = (arr) => Array.from(new Set(arr));

// The catalog image set = three images of the product WORN by a model: front, back and side view. Each is made
// from the matching uploaded photo; with no back / side photo that piece is skipped.
const CATALOG_PARTS = [
  { key: 'front_model', action: 'model_view', view: 'front', src: 'front', label: 'Front view' },
  { key: 'back_model', action: 'model_view', view: 'back', src: 'back', label: 'Back view' },
  { key: 'side_model', action: 'model_view', view: 'side', src: 'side', label: 'Side view' },
];

export default function VendorAiProductScreen({ navigation }) {
  const insets = useSafeAreaInsets();

  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [description, setDescription] = useState('');
  const [weightLabel, setWeightLabel] = useState('');
  const [price, setPrice] = useState('');
  const [mrp, setMrp] = useState('');
  const [stockQty, setStockQty] = useState('');
  const [otherMin, setOtherMin] = useState('');
  const [otherMax, setOtherMax] = useState('');
  const [active, setActive] = useState(true);
  const [images, setImages] = useState([]); // product photos, plain (non-colour) departments
  const [colours, setColours] = useState([emptyColour()]); // colour departments (clothing)
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);

  // Same store-type / catalog lookup as the normal form, so the pickers offer this store's own list.
  const [storeTypeId, setStoreTypeId] = useState(undefined);
  const [catalog, setCatalog] = useState(null);
  const structure = useProductStructure(storeTypeId, undefined, catalog);
  const colourMode = structure.attributeDefs.some((def) => def.attr_key === COLOUR_ATTR_KEY);
  // Furniture (Catalog Details include `dimensions`): the normal form's option rows + Rental Pricing,
  // same helpers as VendorProductFormScreen. Other departments are unchanged.
  const optionMode = !colourMode && isOptionRowsMode(structure.attributeDefs);
  const rentMode = hasRentField(structure.attributeDefs) && !!structure.attributes[RENT_ATTR_KEY];
  const [options, setOptions] = useState([]);
  const [row1Extra, setRow1Extra] = useState({ color: '', dimensions: '' });
  const [planRows, setPlanRows] = useState([]);
  const { setHiddenKeys } = structure;
  useEffect(() => {
    setHiddenKeys(colourMode ? [COLOUR_ATTR_KEY] : optionMode ? [OPTION_ROWS_ATTR_KEY] : []);
  }, [colourMode, optionMode, setHiddenKeys]);

  useEffect(() => {
    vendorPortalApi
      .myVendor()
      .then((res) => {
        const v = res.data.vendor || {};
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

  // ---- the AI flow's own state ----
  const [front, setFront] = useState(null); // data: URI
  const [back, setBack] = useState(null); // data: URI
  const [side, setSide] = useState(null); // data: URI
  const [models, setModels] = useState([]); // model image URLs (AI) or data: URIs (added by hand)
  const [catalogImgs, setCatalogImgs] = useState([]); // [{ key, label, url }]
  // idle | working | done | failed | partial, per part
  const [gen, setGen] = useState({ details: 'idle', model: 'idle', catalog: 'idle' });
  const [genErr, setGenErr] = useState({});
  const [editing, setEditing] = useState(false); // product details: summary <-> editable form
  const [manual, setManual] = useState(false); // continue without AI
  const [manualModels, setManualModels] = useState(false); // model images: add / remove by hand
  // Full-screen viewer for model / catalog images: { list: [{ uri, label }], index } or null.
  const [viewer, setViewer] = useState(null);
  const [viewerIdx, setViewerIdx] = useState(0);
  const openViewer = (list, index) => {
    setViewerIdx(index);
    setViewer({ list, index });
  };
  const [restored, setRestored] = useState(false);
  const [draftBanner, setDraftBanner] = useState(false);
  const pendingRestore = useRef(null);
  const finished = useRef(false); // product created -> no more autosave
  // Usage tracking: draftRef ties every AI call of this draft together (saved with the draft so it
  // survives leaving the screen); batchRef groups the calls of one Generate / Regenerate click.
  const draftRef = useRef(newAiRequestKey());
  const batchRef = useRef(null);
  const latestDraft = useRef(null); // newest draft snapshot, saved immediately on leave / background
  const usageCtx = (regenerate, part) => ({ regenerate, part, draftRef: draftRef.current, batchId: batchRef.current });

  // ---- product photos shown on the product = front, back, then the model images ----
  const setGallery = (fn) => {
    if (colourMode) setColours((cur) => cur.map((c, i) => (i === 0 ? { ...c, images: fn(c.images) } : c)));
    else setImages(fn);
  };
  const prevColourMode = useRef(false);
  useEffect(() => {
    if (colourMode === prevColourMode.current) return;
    prevColourMode.current = colourMode;
    // The AI just (or the seller just) picked a colour / plain department: move the photos across.
    if (colourMode) {
      setColours((cur) => cur.map((c, i) => (i === 0 ? { ...c, images: uniq([...images, ...c.images]).slice(0, MAX_IMAGES) } : c)));
      setImages([]);
    } else {
      setImages(uniq([...(colours[0]?.images || []), ...images]).slice(0, MAX_IMAGES));
      setColours((cur) => cur.map((c, i) => (i === 0 ? { ...c, images: [] } : c)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [colourMode]);
  useEffect(() => {
    const imgs = uniq([front, back, side, ...models].filter(Boolean)).slice(0, MAX_IMAGES);
    if (!imgs.length) return;
    setGallery(() => imgs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [front, back, side, models, colourMode]);

  const addAsset = (r, onUri) => {
    if (r?.didCancel) return;
    if (r?.errorCode) return showToast(r.errorMessage || 'Could not get the photo');
    const asset = r?.assets?.[0];
    if (asset?.base64) onUri(`data:${asset.type || 'image/jpeg'};base64,${asset.base64}`);
  };
  const takePhoto = async (onUri) => {
    if (Platform.OS === 'android') {
      const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (res !== PermissionsAndroid.RESULTS.GRANTED) return showToast('Camera permission is needed to take a photo');
    }
    addAsset(await launchCamera({ ...PICK_OPTIONS, saveToPhotos: false }), onUri);
  };
  const pickFromGallery = async (onUri) => addAsset(await launchImageLibrary(PICK_OPTIONS), onUri);
  const askForImage = (title, onUri) =>
    Alert.alert(title, undefined, [
      { text: 'Take Photo', onPress: () => takePhoto(onUri) },
      { text: 'Choose from Gallery', onPress: () => pickFromGallery(onUri) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  const addColourImage = (ci) =>
    askForImage('Add Product Image', (uri) =>
      setColours((cur) => cur.map((c, i) => (i === ci ? { ...c, images: [...c.images, uri].slice(0, MAX_IMAGES) } : c))),
    );
  const removeColour = (ci) => setColours((cur) => cur.filter((_, i) => i !== ci));

  // ---- AI credits / plans ----
  const [studio, setStudio] = useState(null); // GET /my/vendor/ai/studio
  const [confirm, setConfirm] = useState(null); // 'all' | 'model' | 'catalog' | 'details' | 'short'
  const [shortCost, setShortCost] = useState(0);
  const refreshStudio = useCallback(() => {
    aiSellerApi
      .getStudio()
      .then((r) => setStudio(r.data))
      .catch(() => {});
  }, []);
  useFocusEffect(
    useCallback(() => {
      refreshStudio(); // also after coming back from buying a plan
    }, [refreshStudio]),
  );
  const balance = studio?.balance?.total ?? 0;
  const freeLeft = studio?.balance?.free ?? 0;
  // One complete generation (details + model + clean images) = ONE credit, whatever the provider
  // calls cost us (server: generation_cost, charged once per batch). Every click on this screen --
  // Generate, or a single-part Regenerate -- is its own complete action at that same price.
  const genCost = studio?.generation_cost ?? null;
  const fillCost = genCost;
  const modelCost = genCost;
  const srcPhoto = { front, back, side };
  const parts = CATALOG_PARTS.filter((p) => srcPhoto[p.src]); // no back / side photo -> no back / side pieces
  const catalogCostOf = (list) => (list.length ? genCost ?? 0 : 0);
  const catalogCost = catalogCostOf(parts);
  const costKnown = genCost != null;
  const furnitureAi = !!studio?.furniture; // Furniture store: AI writes the details only
  const totalCost = costKnown ? genCost : 0;
  const minPlanPrice = studio?.plans?.some((p) => !p.is_trial)
    ? Math.min(...studio.plans.filter((p) => !p.is_trial).map((p) => p.price))
    : null;
  const buyPlan = () => {
    setConfirm(null);
    navigation.navigate('VendorAiCredits');
  };

  // Attributes / colour name from the AI are applied once the picked department's fields have loaded.
  const [pendingFill, setPendingFill] = useState(null);
  useEffect(() => {
    if (!pendingFill) return;
    if (pendingFill.department_id && (structure.departmentId !== pendingFill.department_id || !structure.attributeDefs.length)) return;
    structure.attributeDefs.forEach((def) => {
      const v = pendingFill.attributes?.[def.attr_key];
      if (def.attr_key === COLOUR_ATTR_KEY || isEmpty(v)) return;
      structure.setAttribute(def.attr_key, def.data_type === 'number' ? String(v) : v);
    });
    if (pendingFill.color && optionMode) {
      setRow1Extra((cur) => (cur.color ? cur : { ...cur, color: pendingFill.color }));
    }
    if (pendingFill.color) {
      setColours((cur) => cur.map((c, i) => (i === 0 && !c.name.trim() ? { ...c, name: pendingFill.color } : c)));
    }
    setPendingFill(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingFill, structure.attributeDefs, structure.departmentId]);

  const applyFill = (f) => {
    if (f.name) setName(f.name);
    if (f.brand) setBrand(f.brand);
    if (f.description) setDescription(f.description);
    if (f.department_id) {
      structure.setDepartmentId(f.department_id);
      structure.setCategoryId(f.category_id);
      if (f.subcategory_id) structure.setSubcategoryId(f.subcategory_id);
    }
    setPendingFill({ department_id: f.department_id || null, attributes: f.attributes || {}, color: f.primary_color || null });
  };

  // ---- the three generators (each is its own server call + charge; keys are per user action) ----
  const setPart = (part, status, err) => {
    setGen((g) => ({ ...g, [part]: status }));
    setGenErr((e) => ({ ...e, [part]: err || null }));
  };
  const failText = (e) =>
    e?.status === 402 ? 'Not enough AI credits for this part.' : `${e?.message || 'Something went wrong'} You were not charged.`;

  const doDetails = async (regenerate = false) => {
    setPart('details', 'working');
    try {
      const out = await aiSellerApi.runProductFill({ photoUri: front, requestKey: newAiRequestKey(), ...usageCtx(regenerate) });
      applyFill(out.fields);
      setPart('details', 'done');
      return out.fields;
    } catch (e) {
      setPart('details', 'failed', failText(e));
      return null;
    }
  };
  // The detailing poster is titled and badged from the product facts, so it uses what the AI just
  // read (fields) or, when regenerated later, what is in the form now (which the seller may have edited).
  const doModels = async (regenerate = false, fields = null) => {
    setPart('model', 'working');
    try {
      const context = {
        name: fields?.name || name,
        worn_as: (fields?.path || categoryPath || '').split('>').pop().trim(),
        color: fields?.primary_color || colours[0]?.name || '',
        details: fields?.description || description,
      };
      const out = await aiSellerApi.runPhotoStudio({
        photoUri: front, action: 'detailing', context, requestKey: newAiRequestKey(), ...usageCtx(regenerate),
      });
      setModels(out.urls || []);
      setManualModels(false);
      if (out.partial) setPart('model', 'partial', 'The detailing image could not be fully created. You can regenerate it.');
      else setPart('model', 'done');
    } catch (e) {
      setPart('model', 'failed', failText(e));
    }
  };
  // list = the catalog pieces to (re)make; pieces made earlier and not in the list are kept.
  const doCatalog = async (list, replaceAll, regenerate = false) => {
    setPart('catalog', 'working');
    const results = await Promise.allSettled(
      list.map((p) =>
        aiSellerApi.runPhotoStudio({
          photoUri: srcPhoto[p.src] || front,
          action: p.action,
          context: p.view ? { view: p.view } : undefined,
          requestKey: newAiRequestKey(),
          ...usageCtx(regenerate, p.key),
        }),
      ),
    );
    const made = [];
    let firstErr = null;
    results.forEach((r, i) => {
      const url = r.status === 'fulfilled' ? r.value?.urls?.[0] : null;
      if (url) made.push({ key: list[i].key, label: list[i].label, url });
      else if (!firstErr) firstErr = r.reason;
    });
    setCatalogImgs((cur) => {
      const kept = replaceAll ? [] : cur.filter((c) => !made.some((m) => m.key === c.key));
      const merged = [...kept, ...made];
      return CATALOG_PARTS.map((p) => merged.find((m) => m.key === p.key)).filter(Boolean);
    });
    if (made.length === list.length) setPart('catalog', 'done');
    else if (made.length) setPart('catalog', 'partial', `${list.length - made.length} of ${list.length} images failed. You were not charged for them.`);
    else setPart('catalog', 'failed', failText(firstErr));
  };

  const generating = gen.details === 'working' || gen.model === 'working' || gen.catalog === 'working';
  const missingParts = CATALOG_PARTS.filter((p) => srcPhoto[p.src] && !catalogImgs.some((c) => c.key === p.key));

  // Asks first: not enough credits -> the buy-a-plan popup, otherwise the cost sheet.
  const ask = (kind, cost) => {
    if (generating) return;
    if (!front) return showToast('Upload the front photo first');
    if (!studio) return showToast('Loading your AI credits, try again in a moment');
    if (!costKnown) return showToast('AI prices are not available right now. Please try again.');
    if (balance < cost) {
      setShortCost(cost);
      return setConfirm('short');
    }
    setConfirm(kind);
  };
  const onGenerateAll = () => ask('all', totalCost);

  const runConfirmed = async () => {
    const kind = confirm;
    setConfirm(null);
    // One click = one complete action = one batch (charged once by the server). Retrying the parts
    // that failed stays in the batch it belongs to, so the retry is not charged again.
    if (kind !== 'catalogRetry' || !batchRef.current) batchRef.current = newAiRequestKey();
    if (kind === 'all') {
      setManual(false);
      // Details first for the poster (it needs the name / category the AI reads); catalog images don't wait.
      if (furnitureAi) await doDetails(); // furniture: details only (the seller's own photos are the images)
      else await Promise.allSettled([doDetails().then((fields) => doModels(false, fields)), doCatalog(parts, true)]);
    } else if (kind === 'model') await doModels(models.length > 0);
    else if (kind === 'catalog') await doCatalog(parts, true, catalogImgs.length > 0);
    else if (kind === 'catalogRetry') await doCatalog(missingParts, false);
    else if (kind === 'details') await doDetails(gen.details === 'done');
    refreshStudio();
  };

  // ---- draft: restore on open, autosave on every change, clear once the product is created ----
  useEffect(() => {
    let live = true;
    loadDraft().then((d) => {
      if (!live) return;
      if (d) {
        if (d.draftRef) draftRef.current = d.draftRef; // later AI calls stay part of the same draft
        setFront(d.front || null);
        setBack(d.back || null);
        setSide(d.side || null);
        setModels(d.models || []);
        setCatalogImgs(d.catalog || []);
        const f = d.form || {};
        setName(f.name || '');
        setBrand(f.brand || '');
        setManufacturer(f.manufacturer || '');
        setDescription(f.description || '');
        setWeightLabel(f.weightLabel || '');
        setPrice(f.price || '');
        setMrp(f.mrp || '');
        setStockQty(f.stockQty || '');
        setOtherMin(f.otherMin || '');
        setOtherMax(f.otherMax || '');
        setActive(f.active !== false);
        if (d.furniture) {
          setOptions(d.furniture.options || []);
          setRow1Extra(d.furniture.row1Extra || { color: '', dimensions: '' });
          setPlanRows(d.furniture.planRows || []);
        }
        if (d.colours?.length) setColours(d.colours);
        else if (d.colourNames?.length) setColours(d.colourNames.map((n) => ({ ...emptyColour(), name: n }))); // older drafts
        setGen({
          details: d.gen?.details === 'done' ? 'done' : 'idle',
          model: d.gen?.model === 'done' || (d.models || []).length ? 'done' : 'idle',
          catalog: d.gen?.catalog === 'done' ? 'done' : (d.catalog || []).length ? 'partial' : 'idle',
        });
        setManual(!!d.manual);
        if (d.structure?.departmentId) pendingRestore.current = d.structure;
        setDraftBanner(true);
      }
      setRestored(true);
    });
    return () => {
      live = false;
    };
  }, []);

  // The department / category / attribute values can only be set once this store's lists have loaded.
  useEffect(() => {
    const s = pendingRestore.current;
    if (!s || storeTypeId === undefined || !structure.departments.length) return;
    pendingRestore.current = null;
    structure.setDepartmentId(s.departmentId);
    if (s.categoryId) structure.setCategoryId(s.categoryId);
    if (s.subcategoryId) structure.setSubcategoryId(s.subcategoryId);
    setPendingFill({ department_id: s.departmentId, attributes: s.attributes || {}, color: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeTypeId, structure.departments.length]);

  useEffect(() => {
    if (!restored || finished.current) return undefined;
    const has = front || back || side || models.length || catalogImgs.length || name.trim() || manual;
    if (!has) return undefined;
    const payload = {
      draftRef: draftRef.current,
      front,
      back,
      side,
      models,
      catalog: catalogImgs,
      manual,
      gen: { details: gen.details, model: gen.model, catalog: gen.catalog },
      form: { name, brand, manufacturer, description, weightLabel, price, mrp, stockQty, otherMin, otherMax, active },
      structure: {
        departmentId: structure.departmentId,
        categoryId: structure.categoryId,
        subcategoryId: structure.subcategoryId,
        attributes: structure.attributes,
      },
      // Whole colour cards: sizes, price, MRP, stock and the colour's photos (not just the names).
      colours,
      furniture: { options, row1Extra, planRows },
    };
    latestDraft.current = payload; // so leaving the screen / backgrounding the app can save it right now
    const t = setTimeout(() => {
      if (finished.current) return;
      saveDraft(payload).catch(() => {});
    }, 800);
    return () => clearTimeout(t);
  }, [
    restored, front, back, side, models, catalogImgs, manual, gen, name, brand, manufacturer, description, weightLabel, price, mrp,
    stockQty, otherMin, otherMax, active, colours, structure.departmentId, structure.categoryId, structure.subcategoryId,
    structure.attributes, options, row1Extra, planRows,
  ]);

  // The 800ms debounce above is cancelled when the screen closes, which dropped whatever was typed in
  // the last moment. So also save straight away when the seller goes back or the app is backgrounded.
  useEffect(() => {
    const flush = () => {
      if (!finished.current && latestDraft.current) saveDraft(latestDraft.current).catch(() => {});
    };
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') flush();
    });
    return () => {
      sub.remove();
      flush();
    };
  }, []);

  const startOver = () =>
    Alert.alert('Start over?', 'This clears your photos, AI results and details from this draft. Credits already used are not refunded.', [
      { text: 'Keep draft', style: 'cancel' },
      {
        text: 'Start over',
        style: 'destructive',
        onPress: async () => {
          finished.current = true;
          await clearDraft();
          navigation.replace('VendorAiProduct');
        },
      },
    ]);

  // ---- model images (manual add / remove, preview) ----
  const addManualModel = () => {
    if (models.length >= MAX_IMAGES - 2) return showToast('That is the most photos this product can hold');
    askForImage('Add a photo', (uri) => setModels((cur) => [...cur, uri]));
  };
  const removeModel = (i) => setModels((cur) => cur.filter((_, idx) => idx !== i));

  const modelViewerList = () => models.map((uri) => ({ uri, label: 'Product detailing image' }));
  const catalogViewerList = () => catalogImgs.map((c) => ({ uri: c.url, label: c.label }));

  // ---- save: the same calls as the normal Add Product form ----
  // Tags this draft's AI operations with the saved product (usage reports). Best effort: a failure
  // here must never block or undo saving the product.
  const linkUsage = (productId) => {
    if (productId) aiSellerApi.linkAiUsage(draftRef.current, productId).catch(() => {});
  };
  const done = () => {
    finished.current = true;
    clearDraft();
    navigation.goBack();
  };
  const invalid = (msg) => {
    setEditing(true); // show the form so the seller can fix the field
    showToast(msg);
  };

  const saveColours = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) return invalid('Enter the product name');
    setTried(true);
    const structureError = structure.validationMessage();
    if (structureError) return invalid(structureError);
    const cardsError = colourCardsError(colours);
    if (cardsError) return invalid(cardsError);
    if (otherMin.trim() && otherMax.trim() && Number(otherMin) > Number(otherMax)) {
      return invalid('Other apps price: "From" must not be more than "To"');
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
          const res = await vendorPortalApi.createProduct(groupId ? { ...body, duplicate_from_product_id: groupId } : body);
          c.id = res.data.id; // kept so a retry after a failure never creates a colour twice
          groupId = groupId ?? c.id;
        }
      }
      linkUsage(groupId);
      showToast(cards.length > 1 ? `${cards.length} colours added — waiting for approval` : 'Product added — waiting for approval');
      done();
    } catch (e) {
      setColours(cards);
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    if (generating) return showToast('Please wait for the AI to finish');
    if (colourMode) return saveColours();
    const trimmedName = name.trim();
    const priceNum = Number(price);
    const mrpNum = mrp.trim() ? Number(mrp) : priceNum;
    const stockNum = stockQty.trim() ? Number(stockQty) : 0;
    if (!trimmedName || !price.trim() || Number.isNaN(priceNum) || priceNum <= 0) {
      return invalid('Enter a product name and a valid price');
    }
    setTried(true);
    const structureError = structure.validationMessage();
    if (structureError) return invalid(structureError);
    if (Number.isNaN(mrpNum) || mrpNum < priceNum) return invalid('MRP must be at least the price');
    if (Number.isNaN(stockNum) || stockNum < 0) return invalid('Available quantity must be 0 or more');
    if (otherMin.trim() && otherMax.trim() && Number(otherMin) > Number(otherMax)) {
      return invalid('Other apps price: "From" must not be more than "To"');
    }
    // Furniture: rows 2+ carry colour / photo / dimensions; row 1's go into the Catalog Details.
    const furniture = optionMode ? optionsPayload(options) : null;
    if (furniture?.error) return invalid(furniture.error);
    const rental = rentMode ? plansPayload(planRows) : null;
    if (rental?.error) return invalid(rental.error);
    setSaving(true);
    const payload = {
      name: trimmedName, brand: brand.trim(), manufacturer: manufacturer.trim(), price: priceNum, mrp: mrpNum, is_available: active,
      description: description.trim(), weight_label: weightLabel.trim(), stock_qty: stockNum,
      other_price_min: otherMin.trim(), other_price_max: otherMax.trim(),
      images: images.map((uri) => ({ image_url: uri })),
      variants: optionMode ? furniture.variants : [],
      category_id: structure.categoryId,
      subcategory_id: structure.subcategoryId,
      attributes: optionMode ? withRow1Attributes(structure.cleanAttributes(), row1Extra) : structure.cleanAttributes(),
    };
    try {
      const created = await vendorPortalApi.createProduct(payload);
      linkUsage(created?.data?.id);
      // Rental Pricing is saved after the product (the server checks "Available on Rent" first).
      if (rental && created?.data?.id) {
        try {
          await rentalApi.savePlans(created.data.id, rental.plans);
        } catch (e) {
          showToast(`Product saved, but rental pricing was not: ${e.message}`);
        }
      }
      showToast('Product added — waiting for approval');
      done();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  // Not a clothing store (or AI not set up): nothing here is offered.
  if (studio && studio.enabled === false) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <VendorHeader navigation={navigation} title="Add Product with AI" />
        <View style={styles.blocked}>
          <Icon name="sparkles-outline" size={40} color={AI_PURPLE} />
          <Text style={styles.blockedTitle}>AI is not available for your store</Text>
          <Text style={styles.blockedSub}>Add Product with AI is available for clothing and furniture stores. You can add products the normal way.</Text>
          <Button title="Go back" onPress={() => navigation.goBack()} style={styles.saveBtn} />
        </View>
      </View>
    );
  }

  const showResults = manual || gen.details !== 'idle' || gen.model !== 'idle' || gen.catalog !== 'idle' || models.length > 0 || catalogImgs.length > 0 || !!name.trim();
  const nameOf = (list, id) => list?.find((x) => x.id === id)?.name;
  const categoryPath = [nameOf(structure.departments, structure.departmentId), nameOf(structure.categories, structure.categoryId), nameOf(structure.subcategories, structure.subcategoryId)]
    .filter(Boolean)
    .join(' › ');
  const summaryRows = [
    ['Name', name],
    ['Brand', brand],
    ['Category', categoryPath],
    colourMode ? ['Colour', colours.map((c) => c.name).filter(Boolean).join(', ')] : null,
    ['Description', description],
    !colourMode ? ['Price', price ? `₹${price}${mrp ? `  (MRP ₹${mrp})` : ''}` : ''] : null,
    !colourMode ? ['Quantity', stockQty] : null,
  ].filter(Boolean);

  const confirmTitle = {
    all: 'Generate Product Catalogue with AI?',
    model: 'Regenerate product detailing image?',
    catalog: 'Regenerate catalog images?',
    catalogRetry: 'Retry the missing catalog images?',
    details: 'Generate product details again?',
  }[confirm];
  const confirmCost = {
    all: totalCost,
    model: modelCost || 0,
    catalog: catalogCost,
    catalogRetry: catalogCostOf(missingParts),
    details: fillCost || 0,
  }[confirm] || 0;
  const confirmSub = {
    all: 'This is a paid AI feature. One confirmation covers the complete generation.',
    model: 'This makes a new product detailing image from your front photo and the details above. The current one is replaced.',
    catalog: 'This makes new front, back and side catalog images from your photos. The current ones are replaced.',
    catalogRetry: 'Only the images that failed are made again.',
    details: 'AI reads your front photo again. It overwrites the name, category and description with the new result.',
  }[confirm];
  const confirmItems =
    confirm === 'all' && furnitureAi
      ? ['Product details (name, description, category, features)']
      : confirm === 'all'
      ? ['Product details', 'Product detailing image (1)', `Catalog images (${parts.length}: ${parts.map((p) => p.label.toLowerCase()).join(', ')})`]
      : null;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <VendorHeader navigation={navigation} title="Add Product with AI" />

      <FormScreen style={styles.body} keyboardVerticalOffset={0}>
        {draftBanner ? (
          <View style={styles.banner}>
            <Icon name="save-outline" size={18} color={AI_PURPLE} />
            <Text style={styles.bannerText}>Your saved draft was restored.</Text>
            <TouchableOpacity onPress={startOver} hitSlop={8}>
              <Text style={styles.bannerLink}>Start over</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* intro */}
        <LinearGradient colors={[AI_PURPLE, '#9B5CFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <View style={styles.heroIcon}>
            <Icon name="sparkles" size={22} color={AI_PURPLE} />
          </View>
          <View style={styles.flex1}>
            <Text style={styles.heroTitle}>List a product in minutes</Text>
            <Text style={styles.heroSub}>
              {furnitureAi
                ? 'Add your photos. AI writes the product details and picks the category. You add the price, sizes and rent.'
                : 'Add your photos. AI writes the details and creates a product detailing image and clean catalog images.'}
            </Text>
          </View>
        </LinearGradient>

        {/* 1 -- front & back photos */}
        <View style={styles.card}>
          <SectionHead title="1. Upload product photos" />
          <View style={styles.uploadRow}>
            <Tile
              label="Front view"
              hint="Tap to add"
              badge="Required"
              uri={front}
              onPick={() => askForImage('Front view photo', setFront)}
              onRemove={() => setFront(null)}
            />
            <Tile
              label="Back view"
              hint="Tap to add"
              badge="Optional"
              uri={back}
              onPick={() => askForImage('Back view photo', setBack)}
              onRemove={() => setBack(null)}
            />
            <Tile
              label="Side view"
              hint="Tap to add"
              badge="Optional"
              uri={side}
              onPick={() => askForImage('Side view photo', setSide)}
              onRemove={() => setSide(null)}
            />
          </View>
          <View style={styles.tipRow}>
            <Icon name="bulb-outline" size={15} color="#B7791F" />
            <Text style={styles.tipText}>A clear, straight photo on a plain background gives the best AI results.</Text>
          </View>
        </View>

        {/* 2 -- one button makes everything */}
        <TouchableOpacity activeOpacity={0.9} onPress={onGenerateAll} disabled={generating} style={[styles.generateWrap, (generating || !front) && styles.btnOff]}>
          <LinearGradient colors={[AI_PURPLE, '#8A4DFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.generateBtn}>
            {generating ? <ActivityIndicator color="#FFFFFF" /> : <Icon name="sparkles" size={19} color="#FFFFFF" />}
            <Text style={styles.generateText}>{generating ? 'Generating…' : 'Generate Product Catalogue with AI'}</Text>
          </LinearGradient>
        </TouchableOpacity>
        {studio ? (
          <View style={styles.costPill}>
            <Icon name="flash-outline" size={14} color={AI_PURPLE} />
            <Text style={styles.costNote}>
              {costKnown ? `Uses ${cr(totalCost)}  ·  ` : ''}You have {cr(balance)}
              {freeLeft > 0 ? ` (${freeLeft} free)` : ''}
            </Text>
          </View>
        ) : null}
        {/* Hidden for now (client request): "Or add the product details yourself, without AI"
        {!showResults ? (
          <TouchableOpacity onPress={() => { setManual(true); setEditing(true); }} style={styles.manualLink}>
            <Text style={styles.manualLinkText}>Or add the product details yourself, without AI</Text>
          </TouchableOpacity>
        ) : null}
        */}

        {(generating || gen.details === 'failed' || gen.model === 'failed' || gen.model === 'partial' || gen.catalog === 'failed' || gen.catalog === 'partial') ? (
          <View style={styles.progressCard}>
            <Text style={styles.progressTitle}>{generating ? 'Creating your product — this can take a couple of minutes' : 'Some parts need another try'}</Text>
            <StatusRow label="Product details" status={gen.details} />
            {furnitureAi ? null : <StatusRow label="Detailing image" status={gen.model} />}
            {furnitureAi ? null : <StatusRow label="Catalog image set" status={gen.catalog} />}
            {['details', 'model', 'catalog'].map((k) =>
              genErr[k] ? (
                <Text key={k} style={styles.errText}>
                  {k === 'details' ? 'Details' : k === 'model' ? 'Detailing image' : 'Catalog'}: {genErr[k]}
                </Text>
              ) : null,
            )}
            <Text style={styles.progressNote}>What was made is kept. Retry a part from its section below.</Text>
          </View>
        ) : null}

        {showResults ? (
          <>
            {/* 3 -- product details */}
            <View style={styles.card}>
            <SectionHead
              title="2. Product details"
              right={
                <TouchableOpacity style={styles.smallBtn} onPress={() => setEditing(true)} activeOpacity={0.85}>
                  <Icon name="create-outline" size={15} color={VENDOR_GREEN} />
                  <Text style={styles.smallBtnText}>Edit</Text>
                </TouchableOpacity>
              }
            />
            {gen.details === 'failed' ? (
              <TouchableOpacity style={styles.retryBtn} onPress={() => ask('details', fillCost || 0)} activeOpacity={0.85}>
                <Icon name="refresh" size={16} color={AI_PURPLE} />
                <Text style={styles.retryText}>Try AI details again{fillCost != null ? ` · ${cr(fillCost)}` : ''}</Text>
              </TouchableOpacity>
            ) : null}

            <View style={styles.summaryCard}>
              {summaryRows.map(([label, value], i) => (
                <View key={label} style={[styles.summaryRow, i === summaryRows.length - 1 && styles.summaryRowLast]}>
                  <Text style={styles.summaryLabel}>{label}</Text>
                  <Text style={[styles.summaryValue, !value && styles.summaryEmpty]} numberOfLines={label === 'Description' ? 4 : 2}>
                    {value || 'Not added'}
                  </Text>
                </View>
              ))}
              <Text style={styles.summaryHint}>Check everything, add your price and quantity, then tap Edit to change anything.</Text>
            </View>

            {/* Edit opens this window with every detail ready to change */}
            <Modal visible={editing} animationType="slide" onRequestClose={() => setEditing(false)}>
              <KeyboardAvoidingView style={styles.editWrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                <View style={[styles.editHeader, { paddingTop: insets.top + 10 }]}>
                  <Text style={styles.editTitle}>Edit product details</Text>
                  <TouchableOpacity onPress={() => setEditing(false)} hitSlop={10} activeOpacity={0.8}>
                    <Icon name="close" size={26} color={AI_DARK} />
                  </TouchableOpacity>
                </View>
                <ScrollView contentContainerStyle={styles.editBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <>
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

                <TextField label="Product name" required value={name} onChangeText={setName} placeholder="e.g. Cotton Round-Neck T-Shirt" maxLength={100} />
                <TextField label="Brand" value={brand} onChangeText={setBrand} placeholder="e.g. Raymond, Peter England" maxLength={100} />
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
                  part="details"
                  structure={structure}
                  showErrors={tried}
                  theme={{ accent: VENDOR_GREEN, dropdownStyle: styles.dropdown }}
                />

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
                    onRow1Photo={() =>
                      askForImage('Add Product Image', (uri) => setImages((cur) => [...cur, uri].slice(0, MAX_IMAGES)))
                    }
                    options={options}
                    onChange={setOptions}
                    onPickPhoto={(i, setUri) => askForImage('Add photo', setUri)}
                    accent={VENDOR_GREEN}
                    showErrors={tried}
                  />
                ) : null}

                {!colourMode && !optionMode ? (
                  <>
                    <View style={styles.row2}>
                      <TextField
                        style={styles.col}
                        label="Pack / Quantity"
                        value={weightLabel}
                        onChangeText={setWeightLabel}
                        placeholder="e.g. 1 pc, M"
                        maxLength={40}
                      />
                      <TextField
                        style={styles.col}
                        label="Available Quantity"
                        value={stockQty}
                        onChangeText={(v) => setStockQty(v.replace(/[^0-9]/g, ''))}
                        placeholder="0"
                        keyboardType="number-pad"
                      />
                    </View>
                    <View style={styles.row2}>
                      <TextField
                        style={styles.col}
                        label="Selling Price"
                        required
                        prefix="₹"
                        value={price}
                        onChangeText={(v) => setPrice(v.replace(/[^0-9.]/g, ''))}
                        placeholder="0"
                        keyboardType="decimal-pad"
                      />
                      <TextField
                        style={styles.col}
                        label="MRP"
                        prefix="₹"
                        value={mrp}
                        onChangeText={(v) => setMrp(v.replace(/[^0-9.]/g, ''))}
                        placeholder={price || '0'}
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
                <Text style={styles.hintText}>What this product costs on other apps, e.g. ₹100 – ₹150. Customers see it next to your price.</Text>

                {rentMode ? (
                  <RentalPricingFields rows={planRows} onChange={setPlanRows} accent={VENDOR_GREEN} />
                ) : null}

                {colourMode ? (
                  <ProductColourCards
                    colours={colours}
                    onChange={setColours}
                    onAddImage={addColourImage}
                    onRemoveColour={removeColour}
                    accent={VENDOR_GREEN}
                  />
                ) : null}

                <View style={styles.activeRow}>
                  <View style={styles.flex1}>
                    <Text style={styles.activeLabel}>Available for sale</Text>
                    <Text style={styles.activeHint}>Customers can see and buy this product.</Text>
                  </View>
                  <Switch value={active} onValueChange={setActive} trackColor={{ true: VENDOR_GREEN }} />
                </View>
              </>
                </ScrollView>
                <View style={[styles.editFooter, { paddingBottom: Math.max(insets.bottom, 12) }]}>
                  <Button title="Done" onPress={() => setEditing(false)} style={styles.saveBtn} />
                </View>
              </KeyboardAvoidingView>
            </Modal>

            </View>

            {/* 4 -- model images (clothing only) */}
            {furnitureAi ? null : (
            <View style={styles.card}>
            <SectionHead
              title="3. Product detailing image"
              right={
                <TouchableOpacity
                  style={[styles.smallBtn, styles.smallBtnPurple, generating && styles.btnOff]}
                  onPress={() => ask('model', modelCost || 0)}
                  disabled={generating}
                  activeOpacity={0.85}
                >
                  <Icon name="refresh" size={15} color={AI_PURPLE} />
                  <Text style={[styles.smallBtnText, { color: AI_PURPLE }]}>Regenerate</Text>
                </TouchableOpacity>
              }
            />
            {gen.model === 'working' ? (
              <View style={styles.workingBox}>
                <ActivityIndicator color={AI_PURPLE} />
                <Text style={styles.workingText}>Creating the detailing image…</Text>
              </View>
            ) : models.length ? (
              <View style={styles.grid}>
                {models.map((uri, i) => (
                  <TouchableOpacity key={`${uri.slice(-30)}-${i}`} activeOpacity={0.9} style={styles.gridItem} onPress={() => openViewer(modelViewerList(), i)}>
                    <Image source={{ uri }} style={styles.gridImg} resizeMode="cover" />
                    <View style={styles.aiBadge}>
                      <Icon name={uri.startsWith('data:') ? 'person-outline' : 'sparkles'} size={11} color="#fff" />
                      <Text style={styles.aiBadgeText}>{uri.startsWith('data:') ? 'You' : 'AI'}</Text>
                    </View>
                    <TouchableOpacity style={styles.dlBtn} onPress={() => downloadImage(uri, 'kwikkart-model')} hitSlop={6} activeOpacity={0.85}>
                      <Icon name="download-outline" size={16} color="#FFFFFF" />
                    </TouchableOpacity>
                    {manualModels ? (
                      <TouchableOpacity style={styles.gridRemove} onPress={() => removeModel(i)} hitSlop={6}>
                        <Icon name="close" size={13} color="#FFFFFF" />
                      </TouchableOpacity>
                    ) : null}
                  </TouchableOpacity>
                ))}
                {manualModels ? (
                  <TouchableOpacity style={[styles.gridItem, styles.gridAdd]} activeOpacity={0.85} onPress={addManualModel}>
                    <Icon name="add" size={28} color={VENDOR_GREEN} />
                    <Text style={styles.uploadHint}>Add photo</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : (
              <View style={styles.emptyBox}>
                <Icon name="body-outline" size={30} color="#C9B6F5" />
                <Text style={styles.emptyText}>
                  {gen.model === 'failed' ? genErr.model : 'The product detailing image will appear here after you generate.'}
                </Text>
                {manualModels ? (
                  <TouchableOpacity style={styles.retryBtn} onPress={addManualModel} activeOpacity={0.85}>
                    <Icon name="add" size={16} color={VENDOR_GREEN} />
                    <Text style={[styles.retryText, { color: VENDOR_GREEN }]}>Add photo</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            )}

            </View>
            )}

            {/* 5 -- catalog image set (clothing only) */}
            {furnitureAi ? null : (
            <View style={styles.card}>
            <SectionHead
              title="4. Catalog images"
              right={
                <TouchableOpacity
                  style={[styles.smallBtn, styles.smallBtnPurple, generating && styles.btnOff]}
                  onPress={() => ask('catalog', catalogCost)}
                  disabled={generating}
                  activeOpacity={0.85}
                >
                  <Icon name="refresh" size={15} color={AI_PURPLE} />
                  <Text style={[styles.smallBtnText, { color: AI_PURPLE }]}>Regenerate Catalog</Text>
                </TouchableOpacity>
              }
            />
            {gen.catalog === 'working' ? (
              <View style={styles.workingBox}>
                <ActivityIndicator color={AI_PURPLE} />
                <Text style={styles.workingText}>Creating catalog images…</Text>
              </View>
            ) : catalogImgs.length ? (
              <>
                {catalogImgs.length > 1 ? (
                  <TouchableOpacity
                    style={styles.dlAllBtn}
                    onPress={() => downloadAll(catalogImgs.map((c) => c.url), 'kwikkart-catalog')}
                    activeOpacity={0.85}
                  >
                    <Icon name="download-outline" size={16} color={VENDOR_GREEN} />
                    <Text style={styles.shareText}>Download all ({catalogImgs.length})</Text>
                  </TouchableOpacity>
                ) : null}
                <View style={styles.grid}>
                  {catalogImgs.map((c, i) => (
                    <View key={c.key} style={styles.gridItem}>
                      <TouchableOpacity activeOpacity={0.9} onPress={() => openViewer(catalogViewerList(), i)}>
                        <Image source={{ uri: c.url }} style={styles.gridImg} resizeMode="cover" />
                        <View style={styles.aiBadge}>
                          <Icon name="sparkles" size={11} color="#fff" />
                          <Text style={styles.aiBadgeText}>AI</Text>
                        </View>
                      </TouchableOpacity>
                      <Text style={styles.catLabel} numberOfLines={1}>{c.label}</Text>
                      <View style={styles.catActions}>
                        <TouchableOpacity style={[styles.shareBtn, styles.catActionBtn]} onPress={() => downloadImage(c.url, `kwikkart-${c.key}`)} activeOpacity={0.85}>
                          <Icon name="download-outline" size={15} color={VENDOR_GREEN} />
                          <Text style={styles.shareText}>Download</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.shareBtn, styles.catShareIcon]} onPress={() => shareImage(c.url, `kwikkart-${c.key}`)} activeOpacity={0.85}>
                          <Icon name="share-social-outline" size={15} color={VENDOR_GREEN} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
                {missingParts.length && gen.catalog !== 'idle' ? (
                  <TouchableOpacity style={styles.retryBtn} onPress={() => ask('catalogRetry', catalogCostOf(missingParts))} activeOpacity={0.85}>
                    <Icon name="refresh" size={16} color={AI_PURPLE} />
                    <Text style={styles.retryText}>Retry {missingParts.length} missing · {cr(catalogCostOf(missingParts))}</Text>
                  </TouchableOpacity>
                ) : null}
              </>
            ) : (
              <View style={styles.emptyBox}>
                <Icon name="images-outline" size={30} color="#C9B6F5" />
                <Text style={styles.emptyText}>
                  {gen.catalog === 'failed' ? genErr.catalog : 'Catalog images will appear here after you generate.'}
                </Text>
              </View>
            )}
            </View>
            )}
          </>
        ) : null}
      </FormScreen>

      {/* 6 -- final action */}
      <FooterBar style={{ paddingBottom: Math.max(insets.bottom, 10) }}>
        <Button title={saving ? 'Saving...' : 'Add Product'} onPress={save} disabled={saving || generating} style={styles.saveBtn} />
      </FooterBar>

      {/* credit confirmations: every paid AI action asks first */}
      <AiConfirmSheet
        visible={['all', 'model', 'catalog', 'catalogRetry', 'details'].includes(confirm)}
        title={confirmTitle}
        sub={confirmSub}
        items={confirmItems}
        cost={confirmCost}
        balance={balance}
        freeLeft={freeLeft}
        primaryLabel={confirm === 'all' ? 'Confirm & Generate' : 'Regenerate using AI'}
        onPrimary={runConfirmed}
        secondaryLabel={confirm === 'model' ? 'Edit / Add manually' : undefined}
        onSecondary={() => {
          setConfirm(null);
          setManualModels(true);
          showToast('Add or remove the detailing image yourself — no credits used');
        }}
        onClose={() => setConfirm(null)}
      />
      <AiCreditPopup
        visible={confirm === 'short'}
        kind="short"
        actionName="This AI action"
        cost={shortCost}
        balance={balance}
        freeLeft={freeLeft}
        minPrice={minPlanPrice}
        onConfirm={() => {}}
        onBuy={buyPlan}
        onClose={() => setConfirm(null)}
      />

      {/* full-screen viewer for model / catalog images: swipe, Download, Share */}
      <Modal visible={!!viewer} animationType="fade" onRequestClose={() => setViewer(null)}>
        <View style={styles.previewWrap}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            contentOffset={{ x: (viewer?.index || 0) * SCREEN_W, y: 0 }}
            onMomentumScrollEnd={(e) => setViewerIdx(Math.round(e.nativeEvent.contentOffset.x / SCREEN_W))}
          >
            {(viewer?.list || []).map((it, i) => (
              <View key={`${i}-${it.uri.slice(-20)}`} style={styles.previewPage}>
                <Image source={{ uri: it.uri }} style={styles.previewImg} resizeMode="contain" />
              </View>
            ))}
          </ScrollView>
          <TouchableOpacity style={[styles.previewClose, { top: insets.top + 10 }]} onPress={() => setViewer(null)} hitSlop={10}>
            <Icon name="close" size={26} color="#FFFFFF" />
          </TouchableOpacity>
          {viewer ? (
            <View style={[styles.viewerBar, { paddingBottom: Math.max(insets.bottom, 14) }]}>
              <Text style={styles.viewerLabel}>
                {viewer.list[viewerIdx]?.label || ''}
                {viewer.list.length > 1 ? `  ·  ${viewerIdx + 1}/${viewer.list.length}` : ''}
              </Text>
              <View style={styles.viewerBtns}>
                <TouchableOpacity style={styles.viewerBtn} activeOpacity={0.85} onPress={() => downloadImage(viewer.list[viewerIdx]?.uri, 'kwikkart-ai')}>
                  <Icon name="download-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.viewerBtnText}>Download</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.viewerBtn} activeOpacity={0.85} onPress={() => shareImage(viewer.list[viewerIdx]?.uri, 'kwikkart-ai')}>
                  <Icon name="share-social-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.viewerBtnText}>Share</Text>
                </TouchableOpacity>
                {viewer.list.length > 1 ? (
                  <TouchableOpacity style={styles.viewerBtn} activeOpacity={0.85} onPress={() => downloadAll(viewer.list.map((x) => x.uri), 'kwikkart-ai')}>
                    <Icon name="albums-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.viewerBtnText}>All</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

// Small presentational pieces live outside the screen so they are not re-created on every render.
function SectionHead({ title, right }) {
  // "2. Product details" -> a numbered badge + the title
  const m = /^(\d+)\.\s*(.*)$/.exec(title || '');
  return (
    <View style={styles.sectionHead}>
      <View style={styles.sectionLeft}>
        {m ? (
          <View style={styles.stepBadge}>
            <Text style={styles.stepBadgeText}>{m[1]}</Text>
          </View>
        ) : null}
        <Text style={styles.sectionLabel}>{m ? m[2] : title}</Text>
      </View>
      {right}
    </View>
  );
}

function StatusRow({ label, status }) {
  const bad = status === 'failed' || status === 'partial';
  return (
    <View style={styles.statusRow}>
      {status === 'working' ? (
        <ActivityIndicator size="small" color={AI_PURPLE} />
      ) : (
        <Icon
          name={status === 'done' ? 'checkmark-circle' : bad ? 'alert-circle' : 'ellipse-outline'}
          size={20}
          color={status === 'done' ? AI_GREEN : bad ? AI_RED : '#BBBBBB'}
        />
      )}
      <Text style={styles.statusText}>{label}</Text>
    </View>
  );
}

function Tile({ label, uri, onPick, onRemove, hint, badge }) {
  return (
    <View style={styles.uploadCol}>
      <TouchableOpacity style={[styles.uploadBox, uri && styles.uploadBoxFilled]} activeOpacity={0.85} onPress={onPick}>
        {uri ? (
          <Image source={{ uri }} style={styles.uploadImg} resizeMode="cover" />
        ) : (
          <>
            <View style={styles.uploadIconWrap}>
              <Icon name="camera-outline" size={26} color={AI_PURPLE} />
            </View>
            <Text style={styles.uploadTitle}>{label}</Text>
            <Text style={styles.uploadHint}>{hint}</Text>
            {badge ? (
              <View style={[styles.reqBadge, badge === 'Required' && styles.reqBadgeOn]}>
                <Text style={[styles.reqBadgeText, badge === 'Required' && styles.reqBadgeTextOn]}>{badge}</Text>
              </View>
            ) : null}
          </>
        )}
      </TouchableOpacity>
      {uri ? (
        <TouchableOpacity style={styles.uploadRemove} onPress={onRemove} hitSlop={6}>
          <Icon name="close" size={13} color="#FFFFFF" />
        </TouchableOpacity>
      ) : null}
      {uri ? <Text style={styles.uploadLabel}>{label}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  container: { flex: 1, backgroundColor: '#F6F4FB' },
  body: { padding: 16, paddingBottom: 32 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderRadius: 16, marginBottom: 12 },
  heroIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 11, color: 'rgba(255,255,255,0.88)', marginTop: 2, lineHeight: 15 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#EEE9FA', shadowColor: '#6D3AE8', shadowOpacity: 0.07, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  tipRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, padding: 8, borderRadius: 10, backgroundColor: '#FFF8E6' },
  tipText: { flex: 1, fontSize: 10.5, color: '#7A5A12', lineHeight: 15 },
  sectionLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  stepBadge: { width: 20, height: 20, borderRadius: 10, backgroundColor: AI_PURPLE, alignItems: 'center', justifyContent: 'center' },
  stepBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  row2: { flexDirection: 'row', gap: 12 },
  col: { flex: 1 },
  btnOff: { opacity: 0.65 },
  saveBtn: { backgroundColor: VENDOR_GREEN },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionLabel: { fontSize: 14, fontWeight: '800', color: AI_DARK },
  hintText: { fontSize: 11, color: '#8A8A8A', marginBottom: 10 },
  blocked: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 },
  blockedTitle: { fontSize: 18, fontWeight: '800', color: AI_DARK, textAlign: 'center' },
  blockedSub: { fontSize: 14, color: AI_LIGHT, textAlign: 'center', lineHeight: 20, marginBottom: 8 },

  dropdown: { height: 41, borderWidth: 1, borderColor: '#d6d6d6', borderRadius: 8, paddingHorizontal: 12, backgroundColor: '#FFFFFF' },

  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14, backgroundColor: AI_PURPLE_SOFT, marginBottom: 12 },
  bannerText: { flex: 1, fontSize: 12, color: AI_DARK },
  bannerLink: { fontSize: 12, fontWeight: '800', color: AI_PURPLE },

  uploadRow: { flexDirection: 'row', gap: GAP },
  uploadCol: { width: UPLOAD_W },
  uploadBox: {
    height: 140,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#C9B6F5',
    backgroundColor: '#FAF7FF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: 8,
  },
  uploadBoxFilled: { borderStyle: 'solid', borderColor: '#E7DDFB' },
  uploadIconWrap: { width: 40, height: 40, borderRadius: 20, backgroundColor: AI_PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  reqBadge: { marginTop: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 9, backgroundColor: '#F0F0F0' },
  reqBadgeOn: { backgroundColor: '#FDECEC' },
  reqBadgeText: { fontSize: 9.5, fontWeight: '800', color: '#777777' },
  reqBadgeTextOn: { color: '#C62828' },
  uploadImg: { width: '100%', height: '100%' },
  uploadTitle: { fontSize: 12.5, fontWeight: '800', color: AI_DARK, marginTop: 6 },
  uploadHint: { fontSize: 10.5, color: AI_LIGHT, marginTop: 1, textAlign: 'center' },
  uploadLabel: { fontSize: 11, fontWeight: '700', color: AI_DARK, textAlign: 'center', marginTop: 6 },
  uploadRemove: { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center' },

  generateWrap: { borderRadius: 14, shadowColor: AI_PURPLE, shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 5 },
  generateBtn: { borderRadius: 14, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  generateText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  costPill: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10, marginBottom: 12, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, backgroundColor: AI_PURPLE_SOFT },
  costNote: { fontSize: 11, fontWeight: '700', color: AI_PURPLE },
  manualLink: { alignItems: 'center', paddingVertical: 12 },
  manualLinkText: { fontSize: 13, fontWeight: '700', color: VENDOR_GREEN },

  progressCard: { marginBottom: 14, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: '#DCCFFA', backgroundColor: '#FAF7FF', gap: 9 },
  progressTitle: { fontSize: 12.5, fontWeight: '800', color: AI_DARK },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  statusText: { fontSize: 12.5, color: AI_DARK },
  errText: { fontSize: 12.5, color: AI_RED, lineHeight: 18 },
  progressNote: { fontSize: 12, color: AI_LIGHT },

  smallBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: VENDOR_GREEN, borderRadius: 16, paddingHorizontal: 11, paddingVertical: 6, backgroundColor: '#FFFFFF' },
  smallBtnPurple: { borderColor: AI_PURPLE },
  smallBtnText: { fontSize: 12, fontWeight: '800', color: VENDOR_GREEN },
  retryBtn: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 12, backgroundColor: AI_PURPLE_SOFT },
  retryText: { fontSize: 12, fontWeight: '800', color: AI_PURPLE },

  summaryCard: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: '#FAF9FD' },
  summaryRow: { flexDirection: 'row', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#EFEBF8' },
  summaryRowLast: { borderBottomWidth: 0 },
  summaryLabel: { width: 84, fontSize: 11.5, color: AI_LIGHT },
  summaryValue: { flex: 1, fontSize: 12.5, fontWeight: '600', color: AI_DARK, lineHeight: 17 },
  summaryEmpty: { color: '#B0B0B0', fontWeight: '400' },
  summaryHint: { fontSize: 11, color: '#8A8A8A', marginTop: 6, marginBottom: 4 },
  editWrap: { flex: 1, backgroundColor: '#FFFFFF' },
  editHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E3E3E3' },
  editTitle: { fontSize: 16, fontWeight: '800', color: AI_DARK },
  editBody: { padding: 18, paddingBottom: 30 },
  editFooter: { paddingHorizontal: 18, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E3E3E3', backgroundColor: '#FFFFFF' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  gridItem: { width: GRID_W, borderRadius: 12 },
  gridImg: { width: GRID_W, height: GRID_W * 1.3, borderRadius: 16, backgroundColor: '#F1EBFF' },
  gridAdd: { height: GRID_W * 1.3, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#C9B6F5', borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  gridRemove: { position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: '#DC2626', alignItems: 'center', justifyContent: 'center' },
  aiBadge: { position: 'absolute', left: 6, top: 6, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: AI_PURPLE, borderRadius: 9, paddingHorizontal: 6, paddingVertical: 2 },
  aiBadgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  catLabel: { fontSize: 11, color: AI_LIGHT, marginTop: 4 },
  shareBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 6, paddingVertical: 7, borderRadius: 10, borderWidth: 1, borderColor: VENDOR_GREEN },
  shareText: { fontSize: 12, fontWeight: '800', color: VENDOR_GREEN },
  dlBtn: { position: 'absolute', right: 6, bottom: 6, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  dlAllBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: VENDOR_GREEN, backgroundColor: '#F3FBF5' },
  catActions: { flexDirection: 'row', gap: 6 },
  catActionBtn: { flex: 1 },
  catShareIcon: { width: 38, paddingHorizontal: 0 },
  viewerBar: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 12, paddingHorizontal: 16, backgroundColor: 'rgba(0,0,0,0.65)' },
  viewerLabel: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', textAlign: 'center', marginBottom: 10 },
  viewerBtns: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  viewerBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.18)' },
  viewerBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },

  workingBox: { height: 120, borderRadius: 14, borderWidth: 1, borderColor: '#E7DDFB', backgroundColor: '#FBF9FF', alignItems: 'center', justifyContent: 'center', gap: 8 },
  workingText: { fontSize: 13, color: AI_LIGHT },
  emptyBox: { padding: 20, borderRadius: 14, borderWidth: 1, borderColor: '#E7DDFB', backgroundColor: '#FBF9FF', alignItems: 'center', gap: 8 },
  emptyText: { fontSize: 12, color: AI_LIGHT, textAlign: 'center', lineHeight: 17 },

  activeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: '#EAEAEA', borderRadius: 12, padding: 14, marginTop: 12, marginBottom: 20 },
  activeLabel: { fontSize: 14, fontWeight: '700', color: '#1A1A1A' },
  activeHint: { fontSize: 12, color: '#8A8A8A', marginTop: 2 },

  previewWrap: { flex: 1, backgroundColor: '#000000' },
  previewPage: { width: SCREEN_W, flex: 1, alignItems: 'center', justifyContent: 'center' },
  previewImg: { width: SCREEN_W, height: '85%' },
  previewClose: { position: 'absolute', right: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
});
