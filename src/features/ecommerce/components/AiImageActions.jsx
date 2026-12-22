// Download / Share buttons for AI-made images (2026-11-19, test). OpenAI returns the picture as
// base64 JPEG, so we write it to the cache, then either copy it into the gallery
// (Pictures/Kwikkart via MediaStore, no storage permission on Android 10+) or open the share sheet.
import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet, Platform } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import ReactNativeBlobUtil from 'react-native-blob-util';
import Share from 'react-native-share';
import { showToast } from '../toast';

async function writeCacheFile(b64, prefix) {
  const name = `${prefix}-${Date.now()}.jpg`;
  const path = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/${name}`;
  await ReactNativeBlobUtil.fs.writeFile(path, b64, 'base64');
  return { name, path };
}

export async function saveAiImage(b64, prefix = 'kwikkart-ai') {
  const { name, path } = await writeCacheFile(b64, prefix);
  if (Platform.OS === 'android') {
    await ReactNativeBlobUtil.MediaCollection.copyToMediaStore(
      { name, parentFolder: 'Kwikkart', mimeType: 'image/jpeg' },
      'Image',
      path,
    );
    return true;
  }
  // iOS: no direct gallery write without extra libs, the share sheet has "Save Image".
  await Share.open({ url: `file://${path}`, type: 'image/jpeg', failOnCancel: false });
  return false;
}

export async function shareAiImage(b64, prefix = 'kwikkart-ai') {
  const { path } = await writeCacheFile(b64, prefix);
  await Share.open({ url: `file://${path}`, type: 'image/jpeg', failOnCancel: false });
}

// base64 of an image given as a data: URI or an https / file URL.
async function uriToBase64(uri) {
  const m = /^data:[^;]+;base64,(.*)$/s.exec(uri || '');
  if (m) return m[1];
  if ((uri || '').startsWith('file://')) return ReactNativeBlobUtil.fs.readFile(uri.replace('file://', ''), 'base64');
  const res = await ReactNativeBlobUtil.fetch('GET', uri);
  const status = res.info().status;
  if (status < 200 || status >= 300) throw new Error(`download failed (${status})`);
  return res.base64();
}

// One picture to Gallery > Kwikkart (Android) / the share sheet's Save Image (iOS), with a toast.
export async function downloadImage(uri, prefix = 'kwikkart-ai') {
  try {
    const inGallery = await saveAiImage(await uriToBase64(uri), prefix);
    if (inGallery) showToast('Saved to Gallery › Kwikkart');
    return true;
  } catch (e) {
    showToast('Could not save the image');
    return false;
  }
}

export async function shareImage(uri, prefix = 'kwikkart-ai') {
  try {
    await shareAiImage(await uriToBase64(uri), prefix);
  } catch (e) {
    showToast('Could not share the image');
  }
}

// Several pictures, one after another (a parallel burst of MediaStore writes is flaky on some phones).
export async function downloadAll(uris, prefix = 'kwikkart-ai') {
  let saved = 0;
  for (let i = 0; i < uris.length; i += 1) {
    try {
      await saveAiImage(await uriToBase64(uris[i]), `${prefix}-${i + 1}`);
      saved += 1;
    } catch (e) {
      // keep going; the toast below says how many made it
    }
  }
  if (Platform.OS === 'android') {
    showToast(saved === uris.length ? `${saved} images saved to Gallery › Kwikkart` : `${saved} of ${uris.length} images saved`);
  }
  return saved;
}

export default function AiImageActions({ base64, prefix, compact, color = '#4E7D5B' }) {
  const [busy, setBusy] = useState(null);
  if (!base64) return null;

  const run = async (kind) => {
    if (busy) return;
    setBusy(kind);
    try {
      if (kind === 'save') {
        const inGallery = await saveAiImage(base64, prefix);
        if (inGallery) showToast('Saved to Gallery › Kwikkart');
      } else {
        await shareAiImage(base64, prefix);
      }
    } catch (e) {
      showToast(kind === 'save' ? 'Could not save the image' : 'Could not share the image');
    } finally {
      setBusy(null);
    }
  };

  const Btn = ({ kind, icon, label }) => (
    <TouchableOpacity
      style={[styles.btn, { borderColor: color }, compact && styles.btnCompact]}
      onPress={() => run(kind)}
      activeOpacity={0.8}
      hitSlop={6}
    >
      {busy === kind ? (
        <ActivityIndicator size="small" color={color} />
      ) : (
        <Icon name={icon} size={compact ? 14 : 16} color={color} />
      )}
      {!compact && <Text style={[styles.label, { color }]}>{label}</Text>}
    </TouchableOpacity>
  );

  return (
    <View style={[styles.row, compact && styles.rowCompact]}>
      <Btn kind="save" icon="download-outline" label="Download" />
      <Btn kind="share" icon="share-social-outline" label="Share" />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, marginTop: 10 },
  rowCompact: { gap: 6, marginTop: 6, justifyContent: 'center' },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 9,
    backgroundColor: '#FFFFFF',
  },
  btnCompact: { flex: 0, paddingVertical: 5, paddingHorizontal: 10 },
  label: { fontSize: 14, fontWeight: '600' },
});
