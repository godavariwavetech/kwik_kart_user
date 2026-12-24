// Bottom sheet shown on the product page when a customer taps Virtual Try-On after using all their
// free try-ons and having no credits left. "See credit packs" opens the plans screen (the
// Super Admin's plans, priced by the server); "Pay for this try-on only" appears only when the
// Super Admin has a one-try plan (1 credit), and opens the plans screen with that plan selected.
// Nothing is charged here -- the purchase itself happens on VirtualTryOnPlansScreen.
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

const PURPLE = '#641E32';
const PURPLE_SOFT = '#F1E3E7';
const DARK = '#641E32';
const LIGHT = '#7D6F70';
const rupees = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

// info: GET /my/ai/plans data. onSeePacks(planId | null)
export default function VirtualTryOnPaywallSheet({ visible, info, onSeePacks, onClose }) {
  const paid = (info?.plans || []).filter((p) => !p.is_trial);
  const single = paid.find((p) => p.credits === 1 && !p.unlimited) || null;
  const packs = paid.filter((p) => p.id !== single?.id);
  const fromPrice = packs.length ? Math.min(...packs.map((p) => p.price)) : paid.length ? Math.min(...paid.map((p) => p.price)) : null;
  const perCycle = info?.free?.per_cycle || 0;
  const perTry = info?.credits_per_try || 1;
  const [choice, setChoice] = useState('pack');

  useEffect(() => {
    if (visible) setChoice('pack');
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={styles.tap} activeOpacity={1} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.icon}>
            <Icon name="gift-outline" size={30} color={PURPLE} />
          </View>
          <Text style={styles.title}>
            {perCycle ? `You've used your ${perCycle} free try-on${perCycle === 1 ? '' : 's'}` : "You've used your free try-ons"}
          </Text>
          <Text style={styles.sub}>
            Virtual Try-On is now a paid feature. Buy credits once and use them on any product.
          </Text>
          {perCycle ? (
            <View style={styles.leftChip}>
              <Icon name="gift-outline" size={13} color={LIGHT} />
              <Text style={styles.leftText}>Free tries left: 0 of {perCycle}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.option, choice === 'pack' && styles.optionOn]}
            activeOpacity={0.9}
            onPress={() => setChoice('pack')}
          >
            <View style={[styles.radio, choice === 'pack' && styles.radioOn]}>
              {choice === 'pack' ? <View style={styles.radioDot} /> : null}
            </View>
            <View style={styles.flex1}>
              <Text style={styles.optionTitle}>Buy a credit pack</Text>
              <Text style={styles.optionSub}>1 try-on = {perTry} credit{perTry === 1 ? '' : 's'}</Text>
            </View>
            {fromPrice != null ? <Text style={styles.optionPrice}>from {rupees(fromPrice)}</Text> : null}
          </TouchableOpacity>

          {single ? (
            <TouchableOpacity
              style={[styles.option, choice === 'single' && styles.optionOn]}
              activeOpacity={0.9}
              onPress={() => setChoice('single')}
            >
              <View style={[styles.radio, choice === 'single' && styles.radioOn]}>
                {choice === 'single' ? <View style={styles.radioDot} /> : null}
              </View>
              <View style={styles.flex1}>
                <Text style={styles.optionTitle}>Pay for this try-on only</Text>
                <Text style={styles.optionSub}>One-time payment</Text>
              </View>
              <Text style={styles.optionPriceDark}>{rupees(single.price)}</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={styles.primary}
            activeOpacity={0.9}
            onPress={() => onSeePacks(choice === 'single' && single ? single.id : null)}
          >
            <Icon name="sparkles" size={17} color="#FFFFFF" />
            <Text style={styles.primaryText}>{choice === 'single' && single ? 'Continue to pay' : 'See credit packs'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.plain} onPress={onClose}>
            <Text style={styles.plainText}>Not now, keep shopping</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  tap: { flex: 1 },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 22, paddingTop: 12, paddingBottom: 26 },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: '#EADFD0', marginBottom: 16 },
  icon: { alignSelf: 'center', width: 64, height: 64, borderRadius: 32, backgroundColor: PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 21, fontWeight: '700', color: DARK, textAlign: 'center', marginTop: 14 },
  sub: { fontSize: 14, color: LIGHT, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  leftChip: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 12, marginBottom: 6, backgroundColor: '#EEE4D6', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 5 },
  leftText: { fontSize: 12.5, fontWeight: '700', color: '#2B1A1F' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12, padding: 14, borderRadius: 16, borderWidth: 1.5, borderColor: '#EADFD0', backgroundColor: '#FFFFFF' },
  optionOn: { borderColor: PURPLE, backgroundColor: '#F1E3E7' },
  radio: { width: 20, height: 20, borderRadius: 12, borderWidth: 2, borderColor: '#B3A6A1', alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: PURPLE },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: PURPLE },
  optionTitle: { fontSize: 15, fontWeight: '700', color: DARK },
  optionSub: { fontSize: 12.5, color: LIGHT, marginTop: 2 },
  optionPrice: { fontSize: 14, fontWeight: '700', color: PURPLE },
  optionPriceDark: { fontSize: 15, fontWeight: '700', color: DARK },
  primary: { marginTop: 18, backgroundColor: PURPLE, borderRadius: 16, paddingVertical: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  primaryText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  plain: { alignItems: 'center', paddingVertical: 14 },
  plainText: { fontSize: 15, fontWeight: '700', color: LIGHT },
});
