import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { STORE_CLOSED_TITLE, reopenLabel } from '../storeStatus';

// What a customer sees while a store is switched Inactive (2026-11-30): never a bare "closed" --
// it says when the store opens again, e.g.
//   Store is currently unavailable
//   Opens again today at 6:00 PM
// `name` names one seller instead of the whole store (checkout / product page); `compact` is the
// one-block-inside-a-list size.
export default function StoreClosedNotice({ reopenAt, name, compact, style }) {
  const label = reopenLabel(reopenAt);
  return (
    <View style={[styles.box, compact && styles.boxCompact, style]} accessibilityRole="alert">
      <View style={[styles.iconWrap, compact && styles.iconWrapCompact]}>
        <Icon name="time-outline" size={compact ? 16 : 20} color="#8C5A69" />
      </View>
      <View style={styles.body}>
        <Text style={[styles.title, compact && styles.titleCompact]}>
          {name ? `${name} is currently unavailable` : STORE_CLOSED_TITLE}
        </Text>
        <Text style={[styles.line, compact && styles.lineCompact]}>
          {label || 'Please check back later.'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1E3E7',
    borderWidth: 1,
    borderColor: '#BD96A1',
    borderRadius: 16,
    padding: 14,
  },
  boxCompact: { borderRadius: 12, paddingVertical: 9, paddingHorizontal: 10 },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F1E3E7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  iconWrapCompact: { width: 28, height: 28, borderRadius: 16, marginRight: 9 },
  body: { flex: 1 },
  title: { fontSize: 15, fontWeight: '700', color: '#2B1A1F' },
  titleCompact: { fontSize: 13, fontWeight: '700' },
  line: { fontSize: 14, fontWeight: '700', color: '#8C5A69', marginTop: 2 },
  lineCompact: { fontSize: 12 },
});
