// Virtual Try-On results kept on the phone (2026-11-26), so a customer can come back to a look
// after the screen turned off, the app went to the background, or they left the screen.
//
//  - Results: when a try-on finishes, the picture is downloaded into the app's own folder and listed
//    in AsyncStorage (newest first, capped). The try-on screen reopens the latest one for that
//    product, and it still shows with no internet.
//  - Pending: the request key + photo of a try-on that was started but not finished (app killed,
//    network dropped). The server keeps one result per request key, so asking again with the SAME key
//    gives the finished picture without charging a second time.
import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactNativeBlobUtil from 'react-native-blob-util';

const RESULTS_KEY = 'vto_results_v1';
const PENDING_KEY = 'vto_pending_v1';
const DIR = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/tryon`;
const MAX_RESULTS = 20;
const PENDING_MAX_AGE = 60 * 60 * 1000; // a pending try-on older than an hour is dropped

const readJson = async (key, fallback) => {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
};

// Downloads the picture and records it. Returns the saved record, or null if it could not be saved
// (the caller still has the remote URL, so nothing is lost for this session).
export async function saveResult({ productId, productName, url }) {
  try {
    if (!(await ReactNativeBlobUtil.fs.exists(DIR))) await ReactNativeBlobUtil.fs.mkdir(DIR);
    const path = `${DIR}/${productId || 'p'}-${Date.now()}.jpg`;
    const res = await ReactNativeBlobUtil.config({ path }).fetch('GET', url);
    const status = res.info().status;
    if (status < 200 || status >= 300) {
      await ReactNativeBlobUtil.fs.unlink(path).catch(() => {});
      return null;
    }
    const rec = { productId, productName: productName || '', uri: `file://${path}`, url, createdAt: Date.now() };
    const list = await readJson(RESULTS_KEY, []);
    const next = [rec, ...list];
    // Over the cap: forget the oldest records and delete their files.
    next.slice(MAX_RESULTS).forEach((old) => ReactNativeBlobUtil.fs.unlink(old.uri.replace('file://', '')).catch(() => {}));
    await AsyncStorage.setItem(RESULTS_KEY, JSON.stringify(next.slice(0, MAX_RESULTS)));
    return rec;
  } catch (e) {
    return null;
  }
}

// Latest saved result for a product whose file is still there.
export async function latestFor(productId) {
  const list = await readJson(RESULTS_KEY, []);
  for (const rec of list) {
    if (String(rec.productId) !== String(productId)) continue;
    if (await ReactNativeBlobUtil.fs.exists(rec.uri.replace('file://', '')).catch(() => false)) return rec;
  }
  return null;
}

export async function setPending(productId, pending) {
  const all = await readJson(PENDING_KEY, {});
  all[String(productId)] = { ...pending, at: Date.now() };
  await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(all)).catch(() => {});
}

export async function getPending(productId) {
  const all = await readJson(PENDING_KEY, {});
  const p = all[String(productId)];
  if (!p) return null;
  if (Date.now() - p.at > PENDING_MAX_AGE) {
    await clearPending(productId);
    return null;
  }
  return p;
}

export async function clearPending(productId) {
  const all = await readJson(PENDING_KEY, {});
  if (!(String(productId) in all)) return;
  delete all[String(productId)];
  await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(all)).catch(() => {});
}
