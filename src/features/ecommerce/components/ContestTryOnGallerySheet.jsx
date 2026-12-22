import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, ScrollView, Modal } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import * as contestApi from '../../../api/endpoints/fashionContestCustomer';
import { resolveImage } from '../imageUrl';
import { PURPLE_SOFT } from '../screens/user/fashionContestUserUi';

// The customer's earlier Virtual Try-On pictures for a contest (outfit try-ons made in the contest AND try-ons made
// from a product page at its stalls), listed once per screen focus. Empty until loaded or when there are none --
// callers show their "use an earlier Try-On" entry only when images.length > 0.
export function useContestTryOns(id, orgId) {
  const [images, setImages] = useState([]);
  useFocusEffect(useCallback(() => {
    let live = true;
    contestApi.tryOnGallery(id, orgId).then((r) => { if (live) setImages(r.data?.images || []); }).catch(() => { if (live) setImages([]); });
    return () => { live = false; };
  }, [id, orgId]));
  return images;
}

// Bottom sheet of those pictures. Tapping a picture calls onPick(image); tapping outside / Back calls onClose
// and nothing else happens. A picture already entered in the contest is dimmed and cannot be picked.
export default function ContestTryOnGallerySheet({ visible, images, onClose, onPick }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={styles.tap} activeOpacity={1} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 14 }]}>
          <View style={styles.grab} />
          <Text style={styles.title}>Your Virtual Try-Ons</Text>
          <Text style={styles.sub}>Choose a picture to enter the contest with.</Text>
          <ScrollView contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false}>
            {images.map((g) => (
              <TouchableOpacity
                key={g.id}
                style={[styles.cell, g.used && styles.cellUsed]}
                activeOpacity={0.85}
                disabled={g.used}
                onPress={() => onPick(g)}
              >
                <Image source={{ uri: resolveImage(g.result_image_url) }} style={styles.img} resizeMode="cover" />
                {g.used ? <View style={styles.used}><Text style={styles.usedText}>Entered</Text></View> : null}
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  tap: { flex: 1 },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 10, maxHeight: '75%' },
  grab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#F3E6EA', marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '700', color: '#2B1A1F' },
  sub: { fontSize: 12.5, color: '#7D6F70', marginTop: 3, marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingBottom: 8 },
  cell: { width: '31%', aspectRatio: 0.75, borderRadius: 12, overflow: 'hidden', backgroundColor: PURPLE_SOFT },
  cellUsed: { opacity: 0.45 },
  img: { width: '100%', height: '100%' },
  used: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(43,26,31,0.65)', paddingVertical: 3, alignItems: 'center' },
  usedText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '700' },
});
