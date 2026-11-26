// "AI Photo Studio" card for the seller's Add Product form (design AI05). Optional: manual photo
// upload is untouched; this only opens the studio sheet (AiPhotoStudioSheet). Shows the seller's
// AI credit balance and the cheapest action's cost. `balance` / `minCredits` come from the
// parent's GET /my/vendor/ai/studio (null while loading -> the chip is simply omitted).
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { AI_PURPLE, AI_PURPLE_SOFT } from './aiStudioTheme';

export default function AiPhotoStudioCard({ balance, minCredits, disabled, onOpen }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={styles.iconCircle}>
          <Icon name="sparkles" size={22} color={AI_PURPLE} />
        </View>
        <View style={styles.flex1}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>AI Photo Studio</Text>
            <View style={styles.optional}>
              <Text style={styles.optionalText}>Optional</Text>
            </View>
          </View>
          <Text style={styles.desc}>
            Enhance your photos or turn them into model shots. Paid feature, uses your AI credits.
          </Text>
        </View>
      </View>

      <View style={styles.metaRow}>
        {balance != null ? (
          <View style={styles.chip}>
            <Icon name="sparkles" size={12} color="#FFFFFF" />
            <Text style={styles.chipText}>
              {balance} credit{balance === 1 ? '' : 's'}
            </Text>
          </View>
        ) : (
          <View />
        )}
        {minCredits ? (
          <Text style={styles.from}>
            Actions from {minCredits} credit{minCredits === 1 ? '' : 's'}
          </Text>
        ) : null}
      </View>

      <TouchableOpacity
        style={[styles.btn, disabled && styles.btnOff]}
        activeOpacity={0.9}
        onPress={onOpen}
        disabled={disabled}
      >
        <Icon name="sparkles" size={16} color="#FFFFFF" />
        <Text style={styles.btnText}>Open AI Studio</Text>
      </TouchableOpacity>

      <Text style={styles.skip}>
        Not now?{' '}
        <Text style={styles.skipLink} onPress={() => setHidden(true)}>
          Continue with my photos
        </Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  card: {
    marginTop: 4,
    marginBottom: 16,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#DCCFFA',
    backgroundColor: '#FAF7FF',
  },
  top: { flexDirection: 'row', gap: 12 },
  iconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: AI_PURPLE_SOFT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 16, fontWeight: '800', color: '#1A1A1A' },
  optional: { backgroundColor: '#ECECEC', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3 },
  optionalText: { fontSize: 11, fontWeight: '600', color: '#666666' },
  desc: { fontSize: 13, color: '#666666', marginTop: 4, lineHeight: 18 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: AI_PURPLE,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  chipText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  from: { fontSize: 12.5, color: '#666666' },
  btn: {
    marginTop: 12,
    backgroundColor: AI_PURPLE,
    borderRadius: 12,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnOff: { opacity: 0.6 },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  skip: { textAlign: 'center', marginTop: 10, fontSize: 13, color: '#666666' },
  skipLink: { color: '#0F8A3C', fontWeight: '700' },
});
