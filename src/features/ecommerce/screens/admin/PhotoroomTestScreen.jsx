// Photoroom Test (2026-11-20): a SEPARATE test screen for Photoroom's Image Editing API, kept
// apart from the OpenAI screens (AI Product Test, Virtual Try-On) so the two can be compared.
// Add a product photo, then try: white background + shadow, AI background scene, AI fashion model,
// ghost mannequin, or virtual try-on with a photo of a person. The Photoroom key is only on the
// backend (PHOTOROOM_API_KEY); a sandbox key is free but watermarks every image. Nothing is saved
// to the store.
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
  Platform,
  Alert,
  PermissionsAndroid,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import { showToast } from '../../toast';
import AiImageActions, { saveAiImage } from '../../components/AiImageActions';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import ProductStructureFields, { useProductStructure } from '../../components/ProductStructureFields';

const COLORS = {
  brand: '#5B3DF5',
  brandSoft: '#EFEBFF',
  dark: '#1A1A1A',
  light: '#666666',
  border: '#DADADA',
  background: '#FFFFFF',
};

const PICK_OPTS = { mediaType: 'photo', includeBase64: true, maxWidth: 1600, maxHeight: 1600, quality: 0.85 };
const MODEL_PRESETS = ['avery', 'sam', 'ava', 'zoe']; // must match MODEL_PRESETS on the backend

// Catalog set: keys match MODEL_VIEWS in the backend photoroomCtrl.js (same shots as the OpenAI test).
const CATALOG_VIEWS = [
  { key: 'front', label: 'Front View' },
  { key: 'side', label: 'Side View' },
  { key: 'back', label: 'Back View' },
  { key: 'everyday', label: 'Everyday Casual' },
  { key: 'smart', label: 'Smart Casual' },
  { key: 'festive', label: 'Festive Look' },
];
const CATALOG_PARALLEL = 2;

const TOOLS = {
  white: { title: 'White background + shadow', icon: 'image-outline', wait: 'a few seconds' },
  scene: { title: 'AI background scene', icon: 'color-wand-outline', wait: 'a few seconds' },
  model: { title: 'AI fashion model', icon: 'person-outline', wait: '10-30 seconds' },
  ghost: { title: 'Ghost mannequin', icon: 'shirt-outline', wait: '10-30 seconds' },
  tryon: { title: 'Virtual try-on', icon: 'sparkles', wait: '10-60 seconds' },
};

function usePhotoPicker(title, hint, cameraType) {
  const [photo, setPhoto] = useState(null); // { base64, mime, uri }
  const onAsset = (r) => {
    const a = r?.assets?.[0];
    if (!a?.base64) return;
    const mime = a.type || 'image/jpeg';
    setPhoto({ base64: a.base64, mime, uri: `data:${mime};base64,${a.base64}` });
  };
  const pick = () =>
    Alert.alert(title, hint, [
      {
        text: 'Take Photo',
        onPress: async () => {
          if (Platform.OS === 'android') {
            const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
            if (ok !== PermissionsAndroid.RESULTS.GRANTED) return showToast('Camera permission is needed');
          }
          onAsset(await launchCamera({ ...PICK_OPTS, saveToPhotos: false, cameraType }));
        },
      },
      { text: 'Choose from Gallery', onPress: async () => onAsset(await launchImageLibrary(PICK_OPTS)) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  return [photo, pick];
}

export default function PhotoroomTestScreen() {
  const navigation = useNavigation();
  const structure = useProductStructure(null);
  const nameOf = (list, id) => list.find((x) => x.id === id)?.name || null;
  // What the product is (most specific level picked), sent to Photoroom as a hint.
  const item =
    nameOf(structure.subcategories, structure.subcategoryId) ||
    nameOf(structure.categories, structure.categoryId) ||
    nameOf(structure.departments, structure.departmentId);
  // Filled Catalog Details, e.g. "Colour: Red, Fabric: Cotton", also sent as a hint.
  const details = structure.shownDefs
    .map((d) => {
      const v = structure.attributes[d.attr_key];
      const text = Array.isArray(v) ? v.join(' / ') : String(v ?? '').trim();
      return text ? `${d.label}: ${text}` : null;
    })
    .filter(Boolean)
    .join(', ');
  const [product, pickProduct] = usePhotoPicker('Product photo', 'One clear photo of the product.', 'back');
  const [person, pickPerson] = usePhotoPicker(
    'Person photo',
    'Front-facing, standing, good light, face large and clear (no sunglasses or shadows). The face may still change slightly.',
    'front',
  );
  const [prompt, setPrompt] = useState('');
  const [preset, setPreset] = useState('avery');
  const [busy, setBusy] = useState(null); // tool key while running
  const [results, setResults] = useState([]); // newest first: { id, tool, image, ms, note }
  const [catalog, setCatalog] = useState({}); // view key -> { status: 'busy'|'done'|'error', image?, error? }
  const catalogBusy = Object.values(catalog).some((t) => t.status === 'busy');
  const catalogDone = CATALOG_VIEWS.filter((v) => catalog[v.key]?.status === 'done');
  const [savingAll, setSavingAll] = useState(false);
  // Auto-fill from the product photo (OpenAI, not Photoroom -- Photoroom only edits images):
  // 1) pick Department > Category > Subcategory from our own list, 2) fill that department's
  // Catalog Details plus a name and description.
  const [filling, setFilling] = useState(null); // 'category' | 'details' | null
  const [info, setInfo] = useState(null); // { path, confidence, name, brand, description }
  const fillRun = useRef(0);

  const autoFill = async (photo) => {
    if (!photo) return;
    const run = ++fillRun.current;
    const stale = () => run !== fillRun.current;
    setInfo(null);
    setFilling('category');
    try {
      const det = (await ecommerceApi.detectCategory({ image: photo.base64, mime: photo.mime })).data;
      if (stale()) return;
      if (!det.department_id) {
        setInfo({ path: null, confidence: det.confidence });
        showToast(det.is_product ? 'No matching category, pick one yourself' : "This doesn't look like a product photo");
        return;
      }
      structure.setDepartmentId(det.department_id);
      structure.setCategoryId(det.category_id);
      if (det.subcategory_id) structure.setSubcategoryId(det.subcategory_id);
      setInfo({ path: det.path, confidence: det.confidence });

      setFilling('details');
      const defs = (await ecommerceApi.listDepartmentAttributes(det.department_id)).data.attributes || [];
      const parts = det.path.split(' > ');
      const fill = (
        await ecommerceApi.productAutofill({
          image: photo.base64,
          mime: photo.mime,
          department: parts[0] || null,
          category: parts[1] || null,
          subcategory: parts[2] || null,
          fields: defs.map((d) => {
            const options = Array.isArray(d.options) ? d.options.map(String) : [];
            const type =
              (d.data_type === 'select' || d.data_type === 'multiselect') && !options.length ? 'text' : d.data_type;
            return { key: d.attr_key, label: d.label, type, options };
          }),
        })
      ).data;
      if (stale()) return;
      let filled = 0;
      defs.forEach((d) => {
        const v = fill.attributes?.[d.attr_key];
        if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return;
        structure.setAttribute(d.attr_key, d.data_type === 'number' ? String(v) : v);
        filled += 1;
      });
      setInfo({
        path: det.path,
        confidence: det.confidence,
        name: fill.name,
        brand: fill.brand,
        description: fill.description,
        filled,
        total: defs.length,
      });
    } catch (e) {
      if (!stale()) Alert.alert('Auto-fill failed', e.response?.data?.message || e.message);
    } finally {
      if (!stale()) setFilling(null);
    }
  };

  useEffect(() => {
    setCatalog({}); // a new product photo starts a fresh set
    autoFill(product);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product]);

  // Catalog set: the same 6 shots as the OpenAI AI Product Test, one Photoroom call (1 credit) each,
  // all with the AI model chosen in step 4 so every shot shows the same person.
  const makeView = async (key) => {
    setCatalog((c) => ({ ...c, [key]: { status: 'busy' } }));
    try {
      const res = await ecommerceApi.photoroomProductPhoto({
        image: product.base64,
        mime: product.mime,
        mode: 'model',
        view: key,
        preset,
        item,
        details,
      });
      if (!res?.data?.image) throw new Error('No image came back');
      setCatalog((c) => ({ ...c, [key]: { status: 'done', image: res.data.image } }));
    } catch (e) {
      setCatalog((c) => ({ ...c, [key]: { status: 'error', error: e.response?.data?.message || e.message } }));
    }
  };

  const makeCatalog = async () => {
    if (!product) return showToast('Add a product photo first');
    if (busy || catalogBusy) return;
    const queue = CATALOG_VIEWS.map((v) => v.key).filter((k) => catalog[k]?.status !== 'done');
    const worker = async () => {
      while (queue.length) await makeView(queue.shift());
    };
    await Promise.all(Array.from({ length: CATALOG_PARALLEL }, worker));
  };

  const saveAllCatalog = async () => {
    if (savingAll || !catalogDone.length) return;
    setSavingAll(true);
    let ok = 0;
    for (const v of catalogDone) {
      try {
        await saveAiImage(catalog[v.key].image, `photoroom-${v.key}`);
        ok += 1;
      } catch (e) {
        // keep going, report the count at the end
      }
    }
    setSavingAll(false);
    showToast(ok === catalogDone.length ? `Saved ${ok} photos to Gallery › Kwikkart` : `Saved ${ok} of ${catalogDone.length} photos`);
  };

  const run = async (tool) => {
    if (!product) return showToast('Add a product photo first');
    if (busy || catalogBusy) return;
    if (tool === 'scene' && !prompt.trim()) return showToast('Describe the background first');
    if (tool === 'tryon' && !person) return showToast('Add a person photo first');
    setBusy(tool);
    const started = Date.now();
    try {
      let res;
      let note = null;
      if (tool === 'tryon') {
        res = await ecommerceApi.photoroomTryOn({
          person_image: person.base64,
          person_mime: person.mime,
          product_image: product.base64,
          product_mime: product.mime,
          item,
          details,
        });
      } else {
        const body = { image: product.base64, mime: product.mime, mode: tool, item, details };
        if (tool === 'scene') {
          body.prompt = prompt.trim();
          note = prompt.trim();
        }
        if (tool === 'model') {
          body.preset = preset;
          if (prompt.trim()) body.prompt = prompt.trim();
          note = `Model: ${preset}`;
        }
        res = await ecommerceApi.photoroomProductPhoto(body);
      }
      const image = res?.data?.image;
      if (!image) throw new Error('No image came back');
      const ms = res.data.ms || Date.now() - started;
      if (item) note = note ? `${item} · ${note}` : item;
      setResults((r) => [{ id: `${tool}-${started}`, tool, image, ms, note }, ...r]);
    } catch (e) {
      Alert.alert(`${TOOLS[tool].title} failed`, e.response?.data?.message || e.message);
    }
    setBusy(null);
  };

  const renderTool = (tool, primary = false) => {
    const t = TOOLS[tool];
    const off = !product || (busy && busy !== tool);
    return (
      <TouchableOpacity
        style={[primary ? styles.primaryBtn : styles.outlineBtn, styles.gap, off && styles.btnOff]}
        onPress={() => run(tool)}
        disabled={!!busy}
        activeOpacity={0.85}
      >
        {busy === tool ? (
          <ActivityIndicator color={primary ? '#FFFFFF' : COLORS.brand} />
        ) : (
          <Icon name={t.icon} size={18} color={primary ? '#FFFFFF' : COLORS.brand} />
        )}
        <Text style={primary ? styles.primaryBtnText : styles.outlineBtnText}>
          {busy === tool ? `Working… ${t.wait}` : t.title}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} hitSlop={10}>
          <Icon name="arrow-back" size={22} color={COLORS.dark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Photoroom Test</Text>
        <View style={styles.tag}>
          <Text style={styles.tagText}>TEST</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.note}>
          <Icon name="information-circle-outline" size={18} color={COLORS.brand} />
          <Text style={styles.noteText}>
            Testing only, nothing is saved to your store. The sandbox key adds a Photoroom watermark.
          </Text>
        </View>

        <Text style={styles.step}>1. Product photo</Text>
        <TouchableOpacity style={styles.photoBox} onPress={pickProduct} activeOpacity={0.85}>
          {product ? (
            <Image source={{ uri: product.uri }} style={styles.photo} resizeMode="contain" />
          ) : (
            <>
              <Icon name="camera-outline" size={36} color={COLORS.brand} />
              <Text style={styles.photoText}>Tap to add a product photo</Text>
            </>
          )}
        </TouchableOpacity>
        <Text style={styles.hint}>The category and details below fill in automatically from the photo.</Text>

        <Text style={styles.step}>2. Category & details</Text>
        {filling ? (
          <View style={[styles.note, styles.gap]}>
            <ActivityIndicator color={COLORS.brand} />
            <Text style={styles.noteText}>
              {filling === 'category' ? 'Finding the category…' : 'Filling the details…'}
            </Text>
          </View>
        ) : info ? (
          <View style={[styles.infoCard, styles.gap]}>
            <Text style={styles.infoPath}>
              {info.path ? `Detected: ${info.path}` : 'No matching category found, pick one below.'}
              {info.path && info.confidence !== 'high' ? `  (${info.confidence} confidence, please check)` : ''}
            </Text>
            {info.name ? <Text style={styles.infoName}>{info.name}</Text> : null}
            {info.brand ? <Text style={styles.hint}>Brand: {info.brand}</Text> : null}
            {info.description ? <Text style={styles.infoDesc}>{info.description}</Text> : null}
            {info.total ? (
              <Text style={styles.hint}>
                Filled {info.filled} of {info.total} Catalog Details. Check and correct them below.
              </Text>
            ) : null}
            <TouchableOpacity onPress={() => autoFill(product)} hitSlop={8} style={styles.gap}>
              <Text style={styles.link}>Fill again from photo</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        <ProductStructureFields
          structure={structure}
          showErrors={false}
          theme={{
            accent: COLORS.brand,
            inputStyle: styles.input,
            dropdownStyle: [styles.input, styles.dropdown],
            labelStyle: styles.label,
          }}
        />
        <Text style={styles.hint}>
          The product type and Catalog Details are sent to Photoroom as a hint for the AI model and try-on.
        </Text>

        <Text style={styles.step}>3. Clean product photo</Text>
        {renderTool('white', true)}
        <TextInput
          style={[styles.input, styles.gap]}
          value={prompt}
          onChangeText={setPrompt}
          placeholder="Background idea, e.g. on a wooden kitchen table, soft daylight"
          placeholderTextColor={COLORS.light}
          maxLength={300}
        />
        {renderTool('scene')}

        <Text style={styles.step}>4. Clothing</Text>
        <Text style={styles.label}>AI model</Text>
        <View style={styles.chipRow}>
          {MODEL_PRESETS.map((p) => (
            <TouchableOpacity
              key={p}
              style={[styles.chip, preset === p && styles.chipOn]}
              onPress={() => setPreset(p)}
              activeOpacity={0.85}
            >
              <Text style={[styles.chipText, preset === p && styles.chipTextOn]}>{p}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {renderTool('model')}
        <Text style={styles.hint}>The background idea above, if filled, is sent as extra direction.</Text>
        {renderTool('ghost')}
        <Text style={styles.hint}>Removes the person or mannequin and keeps the garment's shape.</Text>

        <Text style={styles.step}>5. Catalog set (6 AI shots)</Text>
        <Text style={styles.hint}>
          Same 6 shots as the OpenAI test, all with the AI model chosen above. Uses 6 Photoroom credits.
        </Text>
        <TouchableOpacity
          style={[styles.primaryBtn, styles.gap, (!product || busy || catalogBusy) && styles.btnOff]}
          onPress={makeCatalog}
          disabled={!!busy || catalogBusy}
          activeOpacity={0.85}
        >
          {catalogBusy ? <ActivityIndicator color="#FFFFFF" /> : <Icon name="images-outline" size={18} color="#FFFFFF" />}
          <Text style={styles.primaryBtnText}>
            {catalogBusy
              ? `Creating ${catalogDone.length}/${CATALOG_VIEWS.length}…`
              : Object.keys(catalog).length
                ? 'Retry missing shots'
                : 'Generate catalog set'}
          </Text>
        </TouchableOpacity>
        {Object.keys(catalog).length ? (
          <View style={styles.catalog}>
            {item ? <Text style={styles.catalogTitle}>{item}</Text> : null}
            {catalogDone.length ? (
              <TouchableOpacity
                style={[styles.outlineBtn, styles.saveAllBtn, savingAll && styles.btnOff]}
                onPress={saveAllCatalog}
                activeOpacity={0.85}
              >
                {savingAll ? (
                  <ActivityIndicator color={COLORS.brand} />
                ) : (
                  <>
                    <Icon name="download-outline" size={18} color={COLORS.brand} />
                    <Text style={styles.outlineBtnText}>
                      Download all ({catalogDone.length}/{CATALOG_VIEWS.length})
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            ) : null}
            <View style={styles.grid}>
              {CATALOG_VIEWS.map((v) => {
                const t = catalog[v.key];
                return (
                  <View key={v.key} style={styles.tile}>
                    <View style={styles.tileImgBox}>
                      {t?.status === 'done' ? (
                        <Image source={{ uri: `data:image/jpeg;base64,${t.image}` }} style={styles.tileImg} resizeMode="cover" />
                      ) : t?.status === 'busy' ? (
                        <ActivityIndicator color={COLORS.brand} />
                      ) : t?.status === 'error' ? (
                        <TouchableOpacity onPress={() => !catalogBusy && !busy && makeView(v.key)} style={styles.tileErr}>
                          <Icon name="refresh" size={20} color="#B00020" />
                          <Text style={styles.tileErrText} numberOfLines={3}>{t.error}</Text>
                        </TouchableOpacity>
                      ) : (
                        <Icon name="time-outline" size={20} color={COLORS.light} />
                      )}
                    </View>
                    <Text style={styles.tileLabel}>{v.label}</Text>
                    {t?.status === 'done' ? (
                      <AiImageActions base64={t.image} prefix={`photoroom-${v.key}`} color={COLORS.brand} compact />
                    ) : null}
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        <Text style={styles.step}>6. Virtual try-on</Text>
        <TouchableOpacity style={[styles.photoBox, styles.personBox]} onPress={pickPerson} activeOpacity={0.85}>
          {person ? (
            <Image source={{ uri: person.uri }} style={styles.photo} resizeMode="contain" />
          ) : (
            <>
              <Icon name="person-circle-outline" size={40} color={COLORS.brand} />
              <Text style={styles.photoText}>Tap to add a full-length photo of a person</Text>
            </>
          )}
        </TouchableOpacity>
        {renderTool('tryon', true)}

        {results.length ? <Text style={styles.step}>Results</Text> : null}
        {results.map((r) => (
          <View key={r.id} style={styles.result}>
            <Text style={styles.resultTitle}>
              {TOOLS[r.tool].title}
              <Text style={styles.resultMeta}>  ·  {Math.round(r.ms / 1000)} s</Text>
            </Text>
            {r.note ? <Text style={styles.hint}>{r.note}</Text> : null}
            <Image
              source={{ uri: `data:image/jpeg;base64,${r.image}` }}
              style={[styles.resultImage, { aspectRatio: r.tool === 'white' || r.tool === 'scene' ? 1 : 2 / 3 }]}
              resizeMode="contain"
            />
            <AiImageActions base64={r.image} prefix={`photoroom-${r.tool}`} color={COLORS.brand} />
          </View>
        ))}
        {results.length ? (
          <Text style={styles.hint}>AI-made images. Check colour, print and details match the real product.</Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#EEEEEE',
  },
  backButton: { marginRight: 12 },
  headerTitle: { fontSize: 16, fontWeight: '700', color: COLORS.dark, flex: 1 },
  tag: { backgroundColor: COLORS.brandSoft, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  tagText: { fontSize: 11, fontWeight: '800', color: COLORS.brand },
  scroll: { padding: 16, paddingBottom: 40 },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.brandSoft,
    borderRadius: 10,
    padding: 10,
  },
  noteText: { marginLeft: 8, color: COLORS.dark, fontSize: 13, flex: 1 },
  step: { fontSize: 15, fontWeight: '700', color: COLORS.dark, marginTop: 20, marginBottom: 4 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.dark, marginTop: 8, marginBottom: 8 },
  gap: { marginTop: 10 },
  dropdown: { height: 46, justifyContent: 'center' },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    fontSize: 14,
    color: COLORS.dark,
  },
  photoBox: {
    marginTop: 6,
    height: 220,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.brand,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: '#FAFAFF',
  },
  personBox: { height: 260 },
  photo: { width: '100%', height: '100%' },
  photoText: { marginTop: 8, color: COLORS.light, fontSize: 13, textAlign: 'center', paddingHorizontal: 16 },
  infoCard: { borderWidth: 1, borderColor: COLORS.brand, borderRadius: 10, padding: 12, backgroundColor: '#FAFAFF' },
  infoPath: { fontSize: 13, fontWeight: '700', color: COLORS.brand },
  infoName: { fontSize: 15, fontWeight: '700', color: COLORS.dark, marginTop: 8 },
  infoDesc: { fontSize: 13, color: COLORS.dark, marginTop: 6, lineHeight: 19 },
  link: { color: COLORS.brand, fontWeight: '700', fontSize: 13 },
  catalog: { marginTop: 14, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 10 },
  catalogTitle: { fontSize: 16, fontWeight: '700', color: COLORS.dark, marginBottom: 10 },
  saveAllBtn: { marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  tile: { width: '32%', marginBottom: 10 },
  tileImgBox: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: 8,
    backgroundColor: '#F4F4F4',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tileImg: { width: '100%', height: '100%' },
  tileErr: { alignItems: 'center', padding: 6 },
  tileErrText: { color: '#B00020', fontSize: 10, textAlign: 'center', marginTop: 4 },
  tileLabel: { fontSize: 11, fontWeight: '700', color: COLORS.dark, textAlign: 'center', marginTop: 4 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.brand,
    borderRadius: 10,
    paddingVertical: 13,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15, marginLeft: 8 },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.brand,
    borderRadius: 10,
    paddingVertical: 12,
  },
  outlineBtnText: { color: COLORS.brand, fontWeight: '700', fontSize: 15, marginLeft: 8 },
  btnOff: { opacity: 0.5 },
  hint: { color: COLORS.light, fontSize: 12, marginTop: 6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  chipOn: { borderColor: COLORS.brand, backgroundColor: COLORS.brandSoft },
  chipText: { fontSize: 13, color: COLORS.dark, textTransform: 'capitalize' },
  chipTextOn: { color: COLORS.brand, fontWeight: '700' },
  result: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
  },
  resultTitle: { alignSelf: 'flex-start', fontSize: 14, fontWeight: '700', color: COLORS.dark },
  resultMeta: { fontWeight: '400', color: COLORS.light },
  resultImage: { width: '100%', marginTop: 8, borderRadius: 8, backgroundColor: '#F4F4F4' },
});
