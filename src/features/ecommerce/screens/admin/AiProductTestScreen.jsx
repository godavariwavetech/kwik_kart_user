import React, { useState } from 'react';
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

// AI Product Test (2026-11-19): a SEPARATE test screen for "Auto-fill with AI" -- the real Add
// Product form (ProductFormAdmin) is deliberately untouched. Pick Department / Category /
// Subcategory, add one photo, and the backend (OpenAI, key only on the server) fills the name,
// description and that category's Catalog Details. Nothing here is saved to the store.

const COLORS = {
  green: '#327C15',
  greenSoft: '#EAF7EB',
  dark: '#1A1A1A',
  light: '#666666',
  border: '#DADADA',
  background: '#FFFFFF',
};

// Catalog set (test): one AI shot per view, all of the same product. Keys match MODEL_VIEWS on the backend.
const CATALOG_VIEWS = [
  { key: 'front', label: 'Front View' },
  { key: 'side', label: 'Side View' },
  { key: 'back', label: 'Back View' },
  { key: 'everyday', label: 'Everyday Casual' },
  { key: 'smart', label: 'Smart Casual' },
  { key: 'festive', label: 'Festive Look' },
];
const CATALOG_PARALLEL = 2; // keep OpenAI's per-minute image limit happy

const isEmpty = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

export default function AiProductTestScreen() {
  const navigation = useNavigation();
  const structure = useProductStructure(null);

  const [photo, setPhoto] = useState(null); // { base64, mime, uri }
  const [busy, setBusy] = useState(null); // 'fill' | 'model' | null
  const [result, setResult] = useState(null); // backend autofill data
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [description, setDescription] = useState('');
  const [modelImage, setModelImage] = useState(null);
  const [catalog, setCatalog] = useState({}); // view key -> { status: 'busy'|'done'|'error', image?, error? }
  const catalogBusy = Object.values(catalog).some((t) => t.status === 'busy');
  const [savingAll, setSavingAll] = useState(false);
  const catalogDone = CATALOG_VIEWS.filter((v) => catalog[v.key]?.status === 'done');

  // Download all (2026-11-19): every finished catalog shot into Gallery › Kwikkart in one tap.
  const saveAllCatalog = async () => {
    if (savingAll || !catalogDone.length) return;
    setSavingAll(true);
    let ok = 0;
    for (const v of catalogDone) {
      try {
        await saveAiImage(catalog[v.key].image, `kwikkart-${v.key}`);
        ok += 1;
      } catch (e) {
        // keep going, report the count at the end
      }
    }
    setSavingAll(false);
    showToast(ok === catalogDone.length
      ? `Saved ${ok} photos to Gallery › Kwikkart`
      : `Saved ${ok} of ${catalogDone.length} photos`);
  };

  const onAsset = (r) => {
    if (r?.didCancel) return;
    if (r?.errorCode) return showToast(r.errorMessage || 'Could not get the photo');
    const a = r?.assets?.[0];
    if (!a?.base64) return;
    const mime = a.type || 'image/jpeg';
    setPhoto({ base64: a.base64, mime, uri: `data:${mime};base64,${a.base64}` });
    setResult(null);
    setModelImage(null);
    setCatalog({});
  };

  const opts = { mediaType: 'photo', includeBase64: true, maxWidth: 1600, maxHeight: 1600, quality: 0.8 };
  const pickPhoto = () =>
    Alert.alert('Product photo', undefined, [
      {
        text: 'Take Photo',
        onPress: async () => {
          if (Platform.OS === 'android') {
            const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
            if (ok !== PermissionsAndroid.RESULTS.GRANTED) return showToast('Camera permission is needed');
          }
          onAsset(await launchCamera({ ...opts, saveToPhotos: false }));
        },
      },
      { text: 'Choose from Gallery', onPress: async () => onAsset(await launchImageLibrary(opts)) },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const nameOf = (list, id) => list.find((x) => x.id === id)?.name || null;

  const autofill = async () => {
    if (!photo) return showToast('Add a product photo first');
    if (busy) return;
    setBusy('fill');
    try {
      const fields = structure.shownDefs.map((d) => {
        const options = Array.isArray(d.options) ? d.options.map(String) : [];
        const type =
          (d.data_type === 'select' || d.data_type === 'multiselect') && !options.length ? 'text' : d.data_type;
        return { key: d.attr_key, label: d.label, type, options };
      });
      const res = await ecommerceApi.productAutofill({
        image: photo.base64,
        mime: photo.mime,
        department: nameOf(structure.departments, structure.departmentId),
        category: nameOf(structure.categories, structure.categoryId),
        subcategory: nameOf(structure.subcategories, structure.subcategoryId),
        fields,
      });
      const d = res.data;
      if (!d.is_product) showToast("This doesn't look like a product photo");
      setResult(d);
      setName(d.name || '');
      setBrand(d.brand || '');
      setDescription(d.description || '');
      structure.shownDefs.forEach((def) => {
        const v = d.attributes?.[def.attr_key];
        if (isEmpty(v)) return;
        structure.setAttribute(def.attr_key, def.data_type === 'number' ? String(v) : v);
      });
    } catch (e) {
      Alert.alert('Auto-fill failed', e.response?.data?.message || e.message);
    }
    setBusy(null);
  };

  const makeModelPhoto = async () => {
    if (!photo) return showToast('Add a product photo first');
    if (busy) return;
    setBusy('model');
    try {
      const res = await ecommerceApi.modelPhoto({
        image: photo.base64,
        mime: photo.mime,
        worn_as: nameOf(structure.subcategories, structure.subcategoryId) || name || null,
        color: result?.primary_color || null,
      });
      setModelImage(res.data.image);
    } catch (e) {
      Alert.alert('Model photo failed', e.response?.data?.message || e.message);
    }
    setBusy(null);
  };

  const makeView = async (key) => {
    setCatalog((c) => ({ ...c, [key]: { status: 'busy' } }));
    try {
      const res = await ecommerceApi.modelPhoto({
        image: photo.base64,
        mime: photo.mime,
        worn_as: nameOf(structure.subcategories, structure.subcategoryId) || name || null,
        color: result?.primary_color || null,
        view: key,
      });
      setCatalog((c) => ({ ...c, [key]: { status: 'done', image: res.data.image } }));
    } catch (e) {
      setCatalog((c) => ({ ...c, [key]: { status: 'error', error: e.response?.data?.message || e.message } }));
    }
  };

  const makeCatalog = async () => {
    if (!photo) return showToast('Add a product photo first');
    if (busy || catalogBusy) return;
    const queue = CATALOG_VIEWS.map((v) => v.key).filter((k) => catalog[k]?.status !== 'done');
    const worker = async () => {
      while (queue.length) await makeView(queue.shift());
    };
    await Promise.all(Array.from({ length: CATALOG_PARALLEL }, worker));
  };

  const filled = result
    ? structure.shownDefs.filter((d) => !isEmpty(result.attributes?.[d.attr_key])).length
    : 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} hitSlop={8}>
          <Icon name="arrow-back" size={20} color={COLORS.dark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>AI Product Test</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.note}>
          <Icon name="flask-outline" size={16} color={COLORS.green} />
          <Text style={styles.noteText}>Test screen: nothing here is saved to your store.</Text>
        </View>

        <Text style={styles.step}>1. Choose the category</Text>
        <ProductStructureFields
          structure={structure}
          showErrors={false}
          theme={{
            accent: COLORS.green,
            inputStyle: styles.input,
            dropdownStyle: [styles.input, styles.dropdown],
            labelStyle: styles.label,
          }}
        />

        <Text style={styles.step}>2. Add one product photo</Text>
        <TouchableOpacity style={styles.photoBox} onPress={pickPhoto} activeOpacity={0.85}>
          {photo ? (
            <Image source={{ uri: photo.uri }} style={styles.photo} resizeMode="contain" />
          ) : (
            <>
              <Icon name="camera-outline" size={32} color={COLORS.green} />
              <Text style={styles.photoText}>Tap to take or choose a photo</Text>
            </>
          )}
        </TouchableOpacity>

        <Text style={styles.step}>3. Let AI fill the details</Text>
        <TouchableOpacity
          style={[styles.aiBtn, (!photo || busy) && styles.btnOff]}
          onPress={autofill}
          activeOpacity={0.85}
        >
          {busy === 'fill' ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Icon name="sparkles" size={18} color="#FFFFFF" />
              <Text style={styles.aiBtnText}>Auto-fill with AI</Text>
            </>
          )}
        </TouchableOpacity>

        {result ? (
          <View style={styles.resultBox}>
            <Text style={styles.resultMeta}>
              Filled {filled} of {structure.shownDefs.length} catalog details in {(result.ms / 1000).toFixed(1)} s
              {result.primary_color ? ` · Colour: ${result.primary_color}` : ''}
            </Text>
            {result.category_matches === false && structure.categoryId ? (
              <View style={styles.warn}>
                <Icon name="alert-circle-outline" size={16} color="#B26A00" />
                <Text style={styles.warnText}>
                  This photo doesn't look like the category you chose.
                  {result.suggested_category ? ` Try: ${result.suggested_category}` : ''}
                </Text>
              </View>
            ) : null}
            <Text style={styles.label}>Product Name</Text>
            <TextInput style={styles.input} value={name} onChangeText={setName} />
            <Text style={[styles.label, styles.gap]}>Brand</Text>
            <TextInput style={styles.input} value={brand} onChangeText={setBrand} placeholder="Not visible in photo" placeholderTextColor="#9A9A9A" />
            <Text style={[styles.label, styles.gap]}>Description</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              value={description}
              onChangeText={setDescription}
              multiline
              textAlignVertical="top"
            />
            {structure.shownDefs.length ? (
              <Text style={styles.hint}>Catalog Details above have been filled in. Scroll up to check them.</Text>
            ) : (
              <Text style={styles.hint}>Pick a category to have its Catalog Details filled too.</Text>
            )}
          </View>
        ) : null}

        <Text style={styles.step}>4. Optional: model photo (fashion)</Text>
        <TouchableOpacity
          style={[styles.outlineBtn, (!photo || busy) && styles.btnOff]}
          onPress={makeModelPhoto}
          activeOpacity={0.85}
        >
          {busy === 'model' ? (
            <>
              <ActivityIndicator color={COLORS.green} />
              <Text style={styles.outlineBtnText}>Creating… about 30 seconds</Text>
            </>
          ) : (
            <>
              <Icon name="person-outline" size={18} color={COLORS.green} />
              <Text style={styles.outlineBtnText}>Generate model photo</Text>
            </>
          )}
        </TouchableOpacity>
        {modelImage ? (
          <View style={styles.modelWrap}>
            <Image source={{ uri: `data:image/jpeg;base64,${modelImage}` }} style={styles.modelImage} resizeMode="contain" />
            <AiImageActions base64={modelImage} prefix="kwikkart-model" color={COLORS.green} />
            <Text style={styles.hint}>AI preview, not a real photo of the product.</Text>
          </View>
        ) : null}

        <Text style={styles.step}>5. Catalog set (6 AI shots)</Text>
        <Text style={styles.hint}>Run step 3 first for better colour matching. About 1–2 minutes, ~Rs 20–25.</Text>
        <TouchableOpacity
          style={[styles.aiBtn, styles.gap, (!photo || busy || catalogBusy) && styles.btnOff]}
          onPress={makeCatalog}
          activeOpacity={0.85}
        >
          {catalogBusy ? (
            <>
              <ActivityIndicator color="#FFFFFF" />
              <Text style={styles.aiBtnText}>
                Creating {Object.values(catalog).filter((t) => t.status === 'done').length}/{CATALOG_VIEWS.length}…
              </Text>
            </>
          ) : (
            <>
              <Icon name="images-outline" size={18} color="#FFFFFF" />
              <Text style={styles.aiBtnText}>
                {Object.keys(catalog).length ? 'Retry missing shots' : 'Generate catalog set'}
              </Text>
            </>
          )}
        </TouchableOpacity>
        {Object.keys(catalog).length ? (
          <View style={styles.catalog}>
            {(name || result?.name) ? <Text style={styles.catalogTitle}>{name || result.name}</Text> : null}
            {catalogDone.length ? (
              <TouchableOpacity
                style={[styles.outlineBtn, styles.saveAllBtn, savingAll && styles.btnOff]}
                onPress={saveAllCatalog}
                activeOpacity={0.85}
              >
                {savingAll ? (
                  <ActivityIndicator color={COLORS.green} />
                ) : (
                  <>
                    <Icon name="download-outline" size={18} color={COLORS.green} />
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
                        <ActivityIndicator color={COLORS.green} />
                      ) : t?.status === 'error' ? (
                        <TouchableOpacity onPress={() => !catalogBusy && makeView(v.key)} style={styles.tileErr}>
                          <Icon name="refresh" size={20} color="#B00020" />
                          <Text style={styles.tileErrText} numberOfLines={3}>{t.error}</Text>
                        </TouchableOpacity>
                      ) : (
                        <Icon name="time-outline" size={20} color={COLORS.light} />
                      )}
                    </View>
                    <Text style={styles.tileLabel}>{v.label}</Text>
                    {t?.status === 'done' ? (
                      <AiImageActions base64={t.image} prefix={`kwikkart-${v.key}`} color={COLORS.green} compact />
                    ) : null}
                  </View>
                );
              })}
            </View>
            {photo ? (
              <View style={styles.detailRow}>
                <Image source={{ uri: photo.uri }} style={styles.detailImg} resizeMode="cover" />
                <View style={styles.detailText}>
                  <Text style={styles.tileLabel}>Real product photo</Text>
                  {result?.primary_color ? <Text style={styles.hint}>Colour: {result.primary_color}</Text> : null}
                  {structure.shownDefs
                    .filter((d) => !isEmpty(structure.attributes?.[d.attr_key]))
                    .slice(0, 5)
                    .map((d) => (
                      <Text key={d.attr_key} style={styles.hint}>
                        {d.label}: {[].concat(structure.attributes[d.attr_key]).join(', ')}
                      </Text>
                    ))}
                </View>
              </View>
            ) : null}
            <Text style={styles.hint}>AI previews, not real photos of the product. Check each shot matches before using.</Text>
          </View>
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
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E4E8',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerTitle: { fontSize: 16, fontWeight: '700', color: COLORS.dark },
  scroll: { padding: 16, paddingBottom: 40 },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.greenSoft,
    borderRadius: 8,
    padding: 10,
    marginBottom: 8,
  },
  noteText: { marginLeft: 8, color: COLORS.dark, fontSize: 13, flex: 1 },
  step: { fontSize: 15, fontWeight: '700', color: COLORS.dark, marginTop: 18, marginBottom: 10 },
  label: { fontSize: 13, fontWeight: '700', color: COLORS.dark, marginBottom: 8 },
  gap: { marginTop: 12 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.dark,
    backgroundColor: '#FFFFFF',
  },
  dropdown: { height: 46 },
  multiline: { minHeight: 90 },
  photoBox: {
    height: 220,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.green,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: '#FAFDF9',
  },
  photo: { width: '100%', height: '100%' },
  photoText: { marginTop: 8, color: COLORS.light, fontSize: 13 },
  aiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.green,
    borderRadius: 10,
    height: 48,
  },
  aiBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15, marginLeft: 8 },
  btnOff: { opacity: 0.5 },
  resultBox: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 12,
  },
  resultMeta: { color: COLORS.green, fontSize: 12, fontWeight: '600', marginBottom: 12 },
  hint: { color: COLORS.light, fontSize: 12, marginTop: 10 },
  warn: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFF4E0',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  warnText: { marginLeft: 8, color: '#7A4A00', fontSize: 13, flex: 1 },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.green,
    borderRadius: 10,
    height: 48,
  },
  outlineBtnText: { color: COLORS.green, fontWeight: '700', fontSize: 15, marginLeft: 8 },
  modelWrap: { marginTop: 12, alignItems: 'center' },
  modelImage: { width: '100%', aspectRatio: 2 / 3, borderRadius: 10, backgroundColor: '#F4F4F4' },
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
  detailRow: { flexDirection: 'row', marginTop: 4, marginBottom: 6 },
  detailImg: { width: 90, height: 90, borderRadius: 8, backgroundColor: '#F4F4F4' },
  detailText: { flex: 1, marginLeft: 10, alignItems: 'flex-start' },
});
