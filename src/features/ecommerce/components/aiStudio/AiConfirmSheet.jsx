// Bottom sheet that asks before ANY paid AI action in Add Product with AI: what it does, how many
// credits it costs and the balance after. Credits are only taken by the server after the result
// exists, and never before the seller presses the primary button here. Numbers come from the
// server (GET /my/vendor/ai/studio); this component only displays what it is given.
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, ScrollView } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { AI_PURPLE, AI_PURPLE_SOFT, AI_GREEN, AI_DARK, AI_LIGHT } from './aiStudioTheme';

const cr = (n) => `${n} credit${n === 1 ? '' : 's'}`;

// items: ["Product details", ...] shown as ticks. secondaryLabel/onSecondary: optional second choice
// (e.g. "Edit / Add manually"). cost/balance/freeLeft in credits.
export default function AiConfirmSheet({
  visible,
  title,
  sub,
  items,
  cost,
  balance,
  freeLeft,
  primaryLabel = 'Confirm & Generate',
  onPrimary,
  secondaryLabel,
  onSecondary,
  onClose,
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={styles.tap} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={styles.icon}>
              <Icon name="sparkles" size={30} color={AI_PURPLE} />
            </View>
            <View style={styles.tag}>
              <Icon name="sparkles" size={12} color={AI_PURPLE} />
              <Text style={styles.tagText}>Paid AI feature</Text>
            </View>
            <Text style={styles.title}>{title}</Text>
            {sub ? <Text style={styles.sub}>{sub}</Text> : null}

            {items?.length ? (
              <View style={styles.items}>
                {items.map((t) => (
                  <View key={t} style={styles.itemRow}>
                    <Icon name="checkmark-circle" size={18} color={AI_GREEN} />
                    <Text style={styles.itemText}>{t}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={styles.box}>
              <Row label="Credits required" value={cr(cost)} accent />
              <Row
                label="Available credits"
                value={`${balance}${freeLeft > 0 ? ` (${freeLeft} free)` : ''}`}
                bold
              />
              <Row label="Balance after" value={cr(Math.max(balance - cost, 0))} bold />
            </View>

            <View style={styles.safe}>
              <Icon name="shield-checkmark-outline" size={18} color={AI_GREEN} />
              <Text style={styles.safeText}>
                Credits are deducted only after each AI result is ready. Anything that fails is not charged.
              </Text>
            </View>
          </ScrollView>

          <TouchableOpacity style={styles.primary} activeOpacity={0.9} onPress={onPrimary}>
            <Icon name="sparkles" size={17} color="#fff" />
            <Text style={styles.primaryText}>{primaryLabel}</Text>
          </TouchableOpacity>
          {secondaryLabel ? (
            <TouchableOpacity style={styles.outline} activeOpacity={0.9} onPress={onSecondary}>
              <Text style={styles.outlineText}>{secondaryLabel}</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.plain} onPress={onClose}>
            <Text style={styles.plainText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

function Row({ label, value, bold, accent }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, bold && styles.rowBold, accent && { color: AI_PURPLE }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  tap: { flex: 1 },
  sheet: {
    maxHeight: '88%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 22,
    paddingTop: 12,
    paddingBottom: 24,
  },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#D9D9D9', marginBottom: 14 },
  icon: {
    alignSelf: 'center',
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: AI_PURPLE_SOFT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tag: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 10,
    backgroundColor: AI_PURPLE_SOFT,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  tagText: { fontSize: 13, fontWeight: '700', color: AI_PURPLE },
  title: { fontSize: 21, fontWeight: '800', color: AI_DARK, textAlign: 'center', marginTop: 12 },
  sub: { fontSize: 14, color: AI_LIGHT, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  items: { marginTop: 14, gap: 8 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemText: { flex: 1, fontSize: 14, color: AI_DARK },
  box: {
    marginTop: 16,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#F6F2FF',
    borderWidth: 1,
    borderColor: '#E3D8FB',
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  rowLabel: { fontSize: 14, color: AI_LIGHT, flexShrink: 1 },
  rowValue: { fontSize: 14, fontWeight: '700', color: AI_DARK, marginLeft: 10, textAlign: 'right', flexShrink: 1 },
  rowBold: { fontWeight: '800' },
  safe: { flexDirection: 'row', gap: 8, marginTop: 14, alignItems: 'flex-start' },
  safeText: { flex: 1, fontSize: 13, color: AI_LIGHT, lineHeight: 18 },
  primary: {
    marginTop: 14,
    backgroundColor: AI_PURPLE,
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  outline: { marginTop: 10, borderWidth: 1.5, borderColor: AI_GREEN, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  outlineText: { color: AI_GREEN, fontSize: 15, fontWeight: '800' },
  plain: { alignItems: 'center', paddingVertical: 13 },
  plainText: { fontSize: 15, fontWeight: '700', color: AI_LIGHT },
});
