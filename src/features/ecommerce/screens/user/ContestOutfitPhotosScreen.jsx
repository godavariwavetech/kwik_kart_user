import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, ScrollView, TextInput, Platform, PermissionsAndroid, KeyboardAvoidingView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import ContestTryOnGallerySheet, { useContestTryOns } from '../../components/ContestTryOnGallerySheet';
import { showToast } from '../../toast';
import { LightHeader, PURPLE, PURPLE_SOFT } from './fashionContestUserUi';

// "Try Your Favourite Store Outfit" -- Virtual Try-On for a store with no products. A full screen (it used
// to be a bottom sheet). Everything below is required before Continue:
//   1. the outfit the customer likes in the store (camera or gallery)
//   2. the customer's own full-body photo (camera or gallery)
//   3. the stall number the outfit is at
//   4. the outfit's name
// Continue goes to the AI try-on screen; the stall number and name travel on to the contest entry.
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
          <Text style={styles.slotTitle}>{title} <Text style={styles.req}>*</Text></Text>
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

export default function ContestOutfitPhotosScreen() {
  const navigation = useNavigation();
  const { orgId, id, title } = useRoute().params || {};
  const insets = useSafeAreaInsets();
  const [outfit, setOutfit] = useState(null);
  const [person, setPerson] = useState(null);
  const [stallNumber, setStallNumber] = useState('');
  const [outfitName, setOutfitName] = useState('');
  const ready = !!outfit && !!person && stallNumber.trim().length > 0 && outfitName.trim().length > 0;

  // Earlier Try-On images for this contest: the shortcut only exists when there are some.
  const gallery = useContestTryOns(id, orgId);
  const [galleryOpen, setGalleryOpen] = useState(false);

  const go = () => {
    if (!outfit) return showToast('Add the outfit you like from the store');
    if (!stallNumber.trim()) return showToast('Enter the stall number');
    if (!outfitName.trim()) return showToast('Enter the stall name');
    if (!person) return showToast('Add your own photo');
    navigation.navigate('UserContestOutfitTryOn', {
      orgId, id, title, outfit, person, stallNumber: stallNumber.trim(), outfitName: outfitName.trim(),
    });
  };
  // Picking an earlier Try-On image goes on to the entry page with it; closing the sheet stays here.
  const onPickEarlier = (g) => {
    setGalleryOpen(false);
    navigation.navigate('UserContestSubmit', {
      orgId, id, title, method: 'virtual_tryon', productName: 'Store outfit', outfitFlow: true,
      tryonResultId: g.id, photoUri: g.result_image_url,
      stallNumber: stallNumber.trim(), outfitName: outfitName.trim(),
    });
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <LightHeader title="Try Your Favourite Store Outfit" subtitle={title || 'Fashion Contest'} />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 110 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {gallery.length ? (
          <TouchableOpacity style={styles.galleryLink} onPress={() => setGalleryOpen(true)} activeOpacity={0.8}>
            <Icon name="images-outline" size={16} color={PURPLE} />
            <Text style={styles.galleryLinkText}>Use an earlier Try-On image</Text>
          </TouchableOpacity>
        ) : null}
        <Text style={styles.sub}>Choose an outfit you like from the store and upload your photo to see how it looks on you.</Text>
        <Slot index={1} title="Favourite Store Outfit" hint="Take a picture of the outfit you like in the store, or pick one." value={outfit} onChange={setOutfit} />

        <View style={styles.slot}>
          <View style={styles.slotHead}>
            <View style={styles.num}><Text style={styles.numText}>2</Text></View>
            <View style={styles.flex}>
              <Text style={styles.slotTitle}>Stall Details <Text style={styles.req}>*</Text></Text>
              <Text style={styles.slotHint}>Which stall is the outfit at?</Text>
            </View>
          </View>
          <TextInput style={styles.input} value={stallNumber} onChangeText={setStallNumber} placeholder="Stall number *" placeholderTextColor="#B3A6A1" maxLength={30} autoCapitalize="characters" />
          <TextInput style={styles.input} value={outfitName} onChangeText={setOutfitName} placeholder="Stall name *" placeholderTextColor="#B3A6A1" maxLength={100} autoCapitalize="words" />
        </View>

        <Slot index={3} title="Your Photo" hint="A clear, full-body photo of you." value={person} onChange={setPerson} camera="front" />
      </ScrollView>

      <ContestTryOnGallerySheet visible={galleryOpen} images={gallery} onClose={() => setGalleryOpen(false)} onPick={onPickEarlier} />
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity style={[styles.cta, !ready && styles.ctaOff]} activeOpacity={0.9} onPress={go}>
          <Text style={styles.ctaText}>Continue</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  flex: { flex: 1 },
  body: { padding: 16 },
  sub: { fontSize: 13, color: '#7D6F70', lineHeight: 19 },
  req: { color: '#B3402F' },
  slot: { backgroundColor: '#F3E6EA', borderRadius: 16, padding: 12, marginTop: 12, borderWidth: 1, borderColor: '#F3E6EA' },
  slotHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  num: { width: 24, height: 24, borderRadius: 12, backgroundColor: PURPLE, alignItems: 'center', justifyContent: 'center' },
  numText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  slotTitle: { fontSize: 14.5, fontWeight: '800', color: '#2B1A1F' },
  slotHint: { fontSize: 12, color: '#7D6F70', marginTop: 1 },
  input: { marginTop: 10, backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#E6CFD6', paddingHorizontal: 12, paddingVertical: 11, color: '#2B1A1F', fontSize: 14 },
  drop: { marginTop: 10, height: 120, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#BD96A1', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  upIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  dropText: { fontSize: 12.5, fontWeight: '700', color: PURPLE, marginTop: 6 },
  previewWrap: { marginTop: 10, height: 190, borderRadius: 14, overflow: 'hidden', backgroundColor: '#F1E3E7' },
  preview: { width: '100%', height: '100%' },
  removeBtn: { position: 'absolute', top: 8, right: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(17,24,39,0.7)', alignItems: 'center', justifyContent: 'center' },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  outBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1.5, borderColor: PURPLE, borderRadius: 12, paddingVertical: 10, backgroundColor: '#FFFFFF' },
  outBtnText: { color: PURPLE, fontSize: 13.5, fontWeight: '800' },
  galleryLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1.5, borderColor: PURPLE, borderRadius: 12, paddingVertical: 12, marginBottom: 14, backgroundColor: '#FFFFFF' },
  galleryLinkText: { fontSize: 13.5, fontWeight: '800', color: PURPLE },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#F3E6EA' },
  cta: { alignItems: 'center', justifyContent: 'center', backgroundColor: PURPLE, borderRadius: 14, paddingVertical: 16 },
  ctaOff: { opacity: 0.45 },
  ctaText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
