import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { accessMeta } from '../accessTypes';

// Small pill showing Public / Private / Invite only. Renders nothing when `type` is missing so it
// can sit on screens whose server response doesn't carry an access type yet.
export default function AccessBadge({ type, style }) {
  if (!type) return null;
  const m = accessMeta(type);
  return (
    <View style={[styles.pill, { backgroundColor: m.bg }, style]}>
      <Icon name={m.icon} size={11} color={m.fg} />
      <Text style={[styles.text, { color: m.fg }]}>{m.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99 },
  text: { fontSize: 10.5, fontWeight: '700' },
});
