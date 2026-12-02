import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { resolveImage } from '../../imageUrl';
import { PurpleHeader, PURPLE, PURPLE_SOFT, shareEntry } from './fashionContestUserUi';

// Participation confirmation (after Submit): the entry, what happens next, Share link, and the
// scoreboard. params.entry is the server's { id, entry_code, status, photo_url }.
export default function ContestResultScreen() {
  const navigation = useNavigation();
  const { orgId, id, title, entry } = useRoute().params || {};
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <PurpleHeader title="Entry submitted" subtitle={title || 'Fashion Contest'} />
      <View style={styles.body}>
        <View style={styles.doneIcon}><Icon name="checkmark" size={44} color="#FFFFFF" /></View>
        <Text style={styles.doneTitle}>You're in!</Text>
        <Text style={styles.doneText}>
          {entry?.status === 'awaiting_photo'
            ? 'Your Try & Buy booking is placed and your entry is saved. After the product is delivered, wear it and upload your photo from the Scoreboard (My entries). You become a participant once the photo is uploaded.'
            : entry?.status === 'approved'
            ? 'Your look is live! Members of the store can vote for it now. Share your link so friends can vote.'
            : "Your look is in the contest. The store reviews it first, then members of the store can vote. Share your link so friends can vote once it's approved."}
        </Text>
        {entry?.photo_url ? <Image source={{ uri: resolveImage(entry.photo_url) }} style={styles.photo} /> : null}
        {entry?.entry_code ? <Text style={styles.code}>Entry code {entry.entry_code}</Text> : null}
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        {entry?.entry_code ? (
          <TouchableOpacity style={styles.cta} activeOpacity={0.9} onPress={() => shareEntry(entry.entry_code, title)}>
            <Icon name="share-social-outline" size={18} color="#FFFFFF" />
            <Text style={styles.ctaText}>Share my entry</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={styles.outline} activeOpacity={0.9} onPress={() => navigation.replace('UserContestLeaderboard', { orgId, id, title })}>
          <Icon name="podium-outline" size={18} color={PURPLE} />
          <Text style={styles.outlineText}>View scoreboard</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => navigation.popToTop()}><Text style={styles.link}>Back to store</Text></TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F5FC' },
  body: { flex: 1, alignItems: 'center', padding: 24 },
  doneIcon: { width: 84, height: 84, borderRadius: 42, backgroundColor: '#2E7D32', alignItems: 'center', justifyContent: 'center', marginTop: 10 },
  doneTitle: { fontSize: 22, fontWeight: '800', color: '#1F2937', marginTop: 14 },
  doneText: { fontSize: 13.5, color: '#6B7280', textAlign: 'center', marginTop: 8, lineHeight: 20 },
  photo: { width: 150, height: 200, borderRadius: 14, marginTop: 18, backgroundColor: PURPLE_SOFT },
  code: { marginTop: 10, fontSize: 12.5, fontWeight: '800', color: PURPLE, letterSpacing: 1 },
  footer: { padding: 16, gap: 10, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#ECE6FA', alignItems: 'stretch' },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: PURPLE, borderRadius: 14, paddingVertical: 14 },
  ctaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  outline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1.5, borderColor: PURPLE, borderRadius: 14, paddingVertical: 13 },
  outlineText: { color: PURPLE, fontSize: 15, fontWeight: '800' },
  link: { color: PURPLE, fontWeight: '800', fontSize: 13.5, textAlign: 'center', paddingVertical: 4 },
});
