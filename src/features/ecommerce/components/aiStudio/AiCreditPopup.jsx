// Small bottom popup for a paid AI action (designs AI07 / AI10): either "Deduct N credits?" with a
// Confirm button, or "Not enough AI credits" with Buy plan / Continue without AI. AI never runs
// without the seller pressing Confirm here. Numbers come from the server (GET /my/vendor/ai/studio).
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { AI_PURPLE, AI_PURPLE_SOFT, AI_GREEN, AI_RED, AI_DARK, AI_LIGHT } from './aiStudioTheme';

const cr = (n) => `${n} credit${n === 1 ? '' : 's'}`;

// kind: 'confirm' | 'short'. actionName: e.g. "Fill product details". freeLeft: free credits in the balance.
export default function AiCreditPopup({ visible, kind, actionName, cost, balance, freeLeft, minPrice, onConfirm, onBuy, onClose }) {
  const short = kind === 'short';
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={styles.tap} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={[styles.icon, short && styles.iconRed]}>
            <Icon name={short ? 'wallet-outline' : 'sparkles'} size={30} color={short ? AI_RED : AI_PURPLE} />
          </View>
          {!short ? (
            <View style={styles.tag}>
              <Icon name="sparkles" size={12} color={AI_PURPLE} />
              <Text style={styles.tagText}>Paid AI feature</Text>
            </View>
          ) : null}
          <Text style={styles.title}>{short ? 'Not enough AI credits' : `Deduct ${cr(cost)}?`}</Text>
          <Text style={styles.sub}>
            {short
              ? 'Buy a plan to continue. You can always add your product without AI.'
              : freeLeft > 0
                ? 'This AI feature uses credits. Your free credits are used first.'
                : 'This AI feature is paid. Credits will be deducted from your balance.'}
          </Text>

          <View style={[styles.box, short && styles.boxRed]}>
            {short ? (
              <>
                <Row label={`${actionName} needs`} value={cr(cost)} bold />
                <Row label="Your balance" value={cr(balance)} red />
                <Row label="Short by" value={cr(Math.max(cost - balance, 0))} red />
              </>
            ) : (
              <>
                <Row label="AI action" value={actionName} bold />
                <Row label="Credits to deduct" value={cr(cost)} accent />
                <Row label="Balance" value={`${balance} → ${balance - cost} credits`} bold />
              </>
            )}
          </View>

          {!short ? (
            <View style={styles.safe}>
              <Icon name="shield-checkmark-outline" size={18} color={AI_GREEN} />
              <Text style={styles.safeText}>
                Credits are deducted only after the AI result is ready. You can still fill everything yourself.
              </Text>
            </View>
          ) : null}

          {short ? (
            <>
              <TouchableOpacity style={styles.primary} activeOpacity={0.9} onPress={onBuy}>
                <Icon name="sparkles" size={17} color="#fff" />
                <Text style={styles.primaryText}>Buy AI plan{minPrice ? ` · from ₹${minPrice}` : ''}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.outline} activeOpacity={0.9} onPress={onClose}>
                <Text style={styles.outlineText}>Continue without AI</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TouchableOpacity style={styles.primary} activeOpacity={0.9} onPress={onConfirm}>
                <Icon name="sparkles" size={17} color="#fff" />
                <Text style={styles.primaryText}>Confirm & generate</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.plain} onPress={onClose}>
                <Text style={styles.plainText}>Cancel</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

function Row({ label, value, bold, accent, red }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, bold && styles.rowBold, accent && { color: AI_PURPLE }, red && { color: AI_RED }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  tap: { flex: 1 },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, paddingTop: 12, paddingBottom: 28 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#D9D9D9', marginBottom: 14 },
  icon: { alignSelf: 'center', width: 70, height: 70, borderRadius: 35, backgroundColor: AI_PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  iconRed: { backgroundColor: '#FDE7E5' },
  tag: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 12, backgroundColor: AI_PURPLE_SOFT, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 5 },
  tagText: { fontSize: 13, fontWeight: '700', color: AI_PURPLE },
  title: { fontSize: 22, fontWeight: '800', color: AI_DARK, textAlign: 'center', marginTop: 12 },
  sub: { fontSize: 14, color: AI_LIGHT, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  box: { marginTop: 16, padding: 14, borderRadius: 14, backgroundColor: '#F6F2FF', borderWidth: 1, borderColor: '#E3D8FB' },
  boxRed: { backgroundColor: '#FFF4F3', borderColor: '#F5CFCB' },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  rowLabel: { fontSize: 14, color: AI_LIGHT, flexShrink: 1 },
  rowValue: { fontSize: 14, fontWeight: '700', color: AI_DARK, marginLeft: 10, textAlign: 'right', flexShrink: 1 },
  rowBold: { fontWeight: '800' },
  safe: { flexDirection: 'row', gap: 8, marginTop: 14, alignItems: 'flex-start' },
  safeText: { flex: 1, fontSize: 13, color: AI_LIGHT, lineHeight: 18 },
  primary: { marginTop: 14, backgroundColor: AI_PURPLE, borderRadius: 14, paddingVertical: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  outline: { marginTop: 10, borderWidth: 1.5, borderColor: AI_GREEN, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  outlineText: { color: AI_GREEN, fontSize: 15, fontWeight: '800' },
  plain: { alignItems: 'center', paddingVertical: 13 },
  plainText: { fontSize: 15, fontWeight: '700', color: AI_LIGHT },
});
