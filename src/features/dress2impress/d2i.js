import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactNativeBlobUtil from 'react-native-blob-util';

// Dress 2 Impress palette -- the app's burgundy / cream / rose, with gold for the crown and rules.
export const D = {
  burgundy: '#641E32', deep: '#4A1424', crimson: '#7C2A42', cream: '#F4ECDF', paper: '#FBF6EE', rose: '#BD96A1',
  tint: '#F1E3E7', tint2: '#F8ECEF', gold: '#C9A24B', ink: '#2B1A1F', muted: '#7D6F70', border: '#EADFD0',
  white: '#FFFFFF', ok: '#4E7D5B', danger: '#B3402F', lav: '#EEE9F7', lavInk: '#4B3F72',
};

export const SERIF = { fontFamily: 'serif', fontStyle: 'italic' };

// "Dec 20 – Jan 20, 2027"
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dt = (v) => { const d = new Date(v); return Number.isNaN(d.getTime()) ? null : d; };
export function dateRange(a, b) {
  const s = dt(a); const e = dt(b);
  if (!s || !e) return '';
  return `${MON[s.getMonth()]} ${String(s.getDate()).padStart(2, '0')} – ${MON[e.getMonth()]} ${String(e.getDate()).padStart(2, '0')}, ${e.getFullYear()}`;
}

// A contest as the screens address it: exhibition contests carry exhibitionId (no org), store contests orgId.
export const ctxOf = (c) => ({ id: c.id, orgId: c.exhibition_id ? null : c.org_id || null, exhibitionId: c.exhibition_id || null });

// ---- Saved try-ons (the "Saved List") -------------------------------------------------------------------
// Every try-on the customer saves stays here (per user + contest) with the product it was made from, so it is
// still there when they move between screens or reopen the app. The server keeps its own copy of every
// generated picture (the contest gallery); this adds the product details the entry form needs.
const key = (userId, contestId) => `d2i:saved:${userId || 0}:${contestId}`;

export async function loadSaved(userId, contestId) {
  try {
    const raw = await AsyncStorage.getItem(key(userId, contestId));
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// item: { resultId, url, productId, productName, productImage, vendorName, price }. Same resultId = no duplicate.
export async function addSaved(userId, contestId, item) {
  const list = await loadSaved(userId, contestId);
  const without = list.filter((x) => String(x.resultId) !== String(item.resultId));
  const next = [{ ...item, savedAt: Date.now() }, ...without].slice(0, 60);
  try { await AsyncStorage.setItem(key(userId, contestId), JSON.stringify(next)); } catch { /* keep going */ }
  return next;
}

export async function removeSaved(userId, contestId, resultId) {
  const list = (await loadSaved(userId, contestId)).filter((x) => String(x.resultId) !== String(resultId));
  try { await AsyncStorage.setItem(key(userId, contestId), JSON.stringify(list)); } catch { /* ignore */ }
  return list;
}

// ---- the customer's own try-on photo: kept on the phone so it is there next time ----
const photoKey = (userId) => `d2i:photo:${userId || 'anon'}`;
export async function loadPhoto(userId) {
  try {
    const raw = await AsyncStorage.getItem(photoKey(userId));
    if (!raw) return null;
    const p = JSON.parse(raw);
    const path = String(p.uri || '').replace(/^file:\/\//, '');
    if (!path || !(await ReactNativeBlobUtil.fs.exists(path))) return null;
    return p;
  } catch { return null; }
}
// Copies the picked photo out of the picker's cache (which Android may clear) into the app's own folder.
export async function savePhoto(userId, photo) {
  try {
    const src = String(photo.uri).replace(/^file:\/\//, '');
    const dest = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/d2i-photo-${userId || 'anon'}-${Date.now()}.jpg`;
    await ReactNativeBlobUtil.fs.cp(src, dest);
    const old = await AsyncStorage.getItem(photoKey(userId));
    const saved = { uri: `file://${dest}`, name: photo.name || 'photo.jpg', type: photo.type || 'image/jpeg' };
    await AsyncStorage.setItem(photoKey(userId), JSON.stringify(saved));
    try { if (old) await ReactNativeBlobUtil.fs.unlink(String(JSON.parse(old).uri).replace(/^file:\/\//, '')); } catch { /* ignore */ }
    return saved;
  } catch { return photo; }
}

// The photo a previous try-on was made from (stored with the result on the server): downloaded so it can be
// re-used as the customer's current photo on a fresh install / another phone.
export async function adoptRemotePhoto(userId, url) {
  try {
    const res = await ReactNativeBlobUtil.config({ fileCache: true, appendExt: 'jpg' }).fetch('GET', url);
    const path = res.path();
    const saved = await savePhoto(userId, { uri: `file://${path}`, name: 'photo.jpg', type: 'image/jpeg' });
    try { await ReactNativeBlobUtil.fs.unlink(path); } catch { /* ignore */ }
    return saved;
  } catch { return null; }
}
