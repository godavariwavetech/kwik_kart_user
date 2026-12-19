import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Modal, ScrollView, Platform, PermissionsAndroid } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import { showToast } from '../../toast';
import { PURPLE, PURPLE_SOFT } from './fashionContestUserUi';

// "Try Your Favourite Store Outfit": the two photos a Virtual Try-On needs for a store with no products.
//   1. the outfit the customer likes in the store (camera or gallery)
//   2. the customer's own full-body photo (camera or gallery)
// Both are required before Continue. onContinue({ outfit, person }) gets { uri, name, type } for each.
const PICK = { mediaType: 'photo', includeBase64: false, maxWidth: 1600, maxHeight: 1600, quality: 0.85 };

function Slot({ index, title, hint, value, onChange, camera }) {
  const take = async () => {
    if (Platform.OS === 'android') {
      const ok = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (ok !== PermissionsAndroid.RESULTS.GRANTED) return showToast('Camera permission is needed');
    }
    done(await launchCamera({ ...PICK, saveToPhotos: false, ...(camera ? { cameraType: camera } : {}) }));
  };
  const choose = async () => done(await launchImageLibrary(PICK));
  const done = (r) => {
    if (r?.didCancel) return;
    if (r?.errorCode) return showToast(r.errorMessage || 'Could not open the camera or gallery');
    const a = r?.assets?.[0];
    if (a?.uri) onChange({ uri: a.uri, name: a.fileName || 'photo.jpg', type: a.type || 'image/jpeg' });
  };

  return (
    <View style={styles.slot}>
      <View style={styles.slotHead}>
        <View style={styles.num}><Text style={styles.numText}>{index}</Text></View>
        <View style={styles.flex}>
          <Text style={styles.slotTitle}>{title}</Text>
          <Text style={styles.slotHint}>{hint}</Text>
        </View>
      </View>
      {value ? (
        <View style={styles.previewWrap}>
          <Image source={{ uri: value.uri }} style={styles.preview} resizeMode="cover" />
          <TouchableOpacity style={styles.removeBtn} onPress={() => onChange(null)} activeOpacity={0.85} accessibilityLabel={`Remove ${title}`}>
            <Icon name="close" size={16} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      ) : (
        <TouchableOpacity style={styles.drop} activeOpacity={0.85} onPress={choose}>
          <View style={styles.upIcon}><Icon name="image-outline" size={22} color={PURPLE} /></View>
          <Text style={styles.dropText}>Tap to add a photo</Text>
        </TouchableOpacity>
      )}
      <View style={styles.btnRow}>
        <TouchableOpacity style={styles.outBtn} activeOpacity={0.85} onPress={take}>
          <Icon name="camera-outline" size={16} color={PURPLE} />
          <Text style={styles.outBtnText}>{value ? 'Retake' : 'Camera'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.outBtn} activeOpacity={0.85} onPress={choose}>
          <Icon name="images-outline" size={16} color={PURPLE} />
          <Text style={styles.outBtnText}>{value ? 'Change' : 'Gallery'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function OutfitPhotoModal({ visible, onClose, onContinue, onUseGallery }) {
  const insets = useSafeAreaInsets();
  const [outfit, setOutfit] = useState(null);
  const [person, setPerson] = useState(null);
  useEffect(() => { if (!visible) { setOutfit(null); setPerson(null); } }, [visible]);
  const ready = !!outfit && !!person;

  const go = () => {
    if (!outfit) return showToast('Add the outfit you like from the store');
    if (!person) return showToast('Add your own photo');
    onContinue({ outfit, person });
  };

  return (
    <Modal visible={!!visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={styles.backdropTap} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}>
          <View style={styles.grab} />
          <View style={styles.titleRow}>
            <View style={styles.sparkle}><Icon name="sparkles" size={20} color={PURPLE} /></View>
            <View style={styles.flex}>
              <Text style={styles.title}>Try Your Favourite Store Outfit</Text>
              <Text style={styles.sub}>Choose an outfit you like from the store and upload your photo to see how it looks on you.</Text>
            </View>
          </View>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
            <Slot index={1} title="Favourite Store Outfit" hint="Take a picture of the outfit you like in the store, or pick one." value={outfit} onChange={setOutfit} />
            <Slot index={2} title="Your Photo" hint="A clear, full-body photo of you." value={person} onChange={setPerson} camera="front" />
          </ScrollView>
          <TouchableOpacity style={[styles.cta, !ready && styles.ctaOff]} activeOpacity={0.9} onPress={go}>
            <Text style={styles.ctaText}>Continue</Text>
          </TouchableOpacity>
          {onUseGallery ? (
            <TouchableOpacity style={styles.galleryLink} onPress={onUseGallery} activeOpacity={0.8}>
              <Icon name="images-outline" size={16} color={PURPLE} />
              <Text style={styles.galleryLinkText}>Use an earlier Try-On image</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.cancel} onPress={onClose}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  backdropTap: { flex: 1 },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 10, maxHeight: '92%' },
  grab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#D8CFF2', marginBottom: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  sparkle: { width: 42, height: 42, borderRadius: 21, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '800', color: '#111827' },
  sub: { fontSize: 12.5, color: '#6B7280', marginTop: 3, lineHeight: 18 },
  slot: { backgroundColor: '#F8F5FF', borderRadius: 16, padding: 12, marginTop: 10, borderWidth: 1, borderColor: '#ECE6FA' },
  slotHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  num: { width: 24, height: 24, borderRadius: 12, backgroundColor: PURPLE, alignItems: 'center', justifyContent: 'center' },
  numText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  slotTitle: { fontSize: 14.5, fontWeight: '800', color: '#1F2937' },
  slotHint: { fontSize: 12, color: '#6B7280', marginTop: 1 },
  drop: { marginTop: 10, height: 120, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#9B7BEA', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  upIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  dropText: { fontSize: 12.5, fontWeight: '700', color: PURPLE, marginTop: 6 },
  previewWrap: { marginTop: 10, height: 170, borderRadius: 14, overflow: 'hidden', backgroundColor: '#EFE7FF' },
  preview: { width: '100%', height: '100%' },
  removeBtn: { position: 'absolute', top: 8, right: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(17,24,39,0.7)', alignItems: 'center', justifyContent: 'center' },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  outBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1.5, borderColor: PURPLE, borderRadius: 12, paddingVertical: 10, backgroundColor: '#FFFFFF' },
  outBtnText: { color: PURPLE, fontSize: 13.5, fontWeight: '800' },
  cta: { marginTop: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: PURPLE, borderRadius: 14, paddingVertical: 15 },
  ctaOff: { opacity: 0.45 },
  ctaText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  galleryLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingTop: 14 },
  galleryLinkText: { fontSize: 13.5, fontWeight: '800', color: PURPLE },
  cancel: { alignItems: 'center', paddingVertical: 12 },
  cancelText: { fontSize: 14, fontWeight: '700', color: '#6B7280' },
});
