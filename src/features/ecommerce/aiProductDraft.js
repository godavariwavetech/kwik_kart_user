// Draft of the seller's "Add Product with AI" work (2026-11-26): uploaded front/back photos, the
// AI-made details, edited fields, model images and catalog images. Kept on the phone so nothing is
// lost when the seller leaves the screen or reopens Add Product with AI; cleared after the product
// is created (or when they choose "Start over").
//
// Photos picked on the phone are data: URIs in memory. A few of those would blow past AsyncStorage's
// per-row limit, so they are written to files and only the file path goes into the draft JSON.
// AI results are https URLs already and are stored as they are.
import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactNativeBlobUtil from 'react-native-blob-util';

const KEY = 'vendor_ai_product_draft_v1';
const DIR = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/ai_product_draft`;
const written = new Map(); // data URI -> 'file://...' so an unchanged photo is not rewritten on every autosave

const dataMatch = (uri) => /^data:([^;]+);base64,(.*)$/s.exec(uri || '');

async function persistImage(uri) {
  if (!uri) return null;
  const m = dataMatch(uri);
  if (!m) return uri; // https URL or an existing file path
  if (written.has(uri)) return written.get(uri);
  const ext = m[1] === 'image/png' ? 'png' : m[1] === 'image/webp' ? 'webp' : 'jpg';
  if (!(await ReactNativeBlobUtil.fs.exists(DIR))) await ReactNativeBlobUtil.fs.mkdir(DIR);
  const path = `${DIR}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  await ReactNativeBlobUtil.fs.writeFile(path, m[2], 'base64');
  const file = `file://${path}`;
  written.set(uri, file);
  return file;
}

async function restoreImage(uri) {
  if (!uri || !uri.startsWith('file://')) return uri || null;
  const path = uri.replace('file://', '');
  try {
    if (!(await ReactNativeBlobUtil.fs.exists(path))) return null;
    const b64 = await ReactNativeBlobUtil.fs.readFile(path, 'base64');
    const mime = path.endsWith('.png') ? 'image/png' : path.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    const data = `data:${mime};base64,${b64}`;
    written.set(data, uri);
    return data;
  } catch (e) {
    return null;
  }
}

// draft: { front, back, form, structure, colours, models, catalog, gen } -- images as data:/https URIs.
export async function saveDraft(draft) {
  const out = {
    ...draft,
    front: await persistImage(draft.front),
    back: await persistImage(draft.back),
    models: await Promise.all((draft.models || []).map(persistImage)),
    catalog: await Promise.all((draft.catalog || []).map(async (c) => ({ ...c, url: await persistImage(c.url) }))),
    // Colour cards: every size / price / MRP / stock row and the colour's photos, not just the name.
    colours: await Promise.all((draft.colours || []).map(async (c) => ({ ...c, images: await Promise.all((c.images || []).map(persistImage)) }))),
    savedAt: Date.now(),
  };
  await AsyncStorage.setItem(KEY, JSON.stringify(out));
}

export async function loadDraft() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    d.front = await restoreImage(d.front);
    d.back = await restoreImage(d.back);
    d.models = (await Promise.all((d.models || []).map(restoreImage))).filter(Boolean);
    d.catalog = (await Promise.all((d.catalog || []).map(async (c) => ({ ...c, url: await restoreImage(c.url) })))).filter(
      (c) => c.url,
    );
    d.colours = await Promise.all(
      (d.colours || []).map(async (c) => ({ ...c, images: (await Promise.all((c.images || []).map(restoreImage))).filter(Boolean) })),
    );
    return d;
  } catch (e) {
    return null;
  }
}

export async function clearDraft() {
  written.clear();
  try {
    await AsyncStorage.removeItem(KEY);
    if (await ReactNativeBlobUtil.fs.exists(DIR)) await ReactNativeBlobUtil.fs.unlink(DIR);
  } catch (e) {
    // nothing to clean up
  }
}
