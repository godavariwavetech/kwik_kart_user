import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { COVERAGE_BOTH, COVERAGE_INDIA, COVERAGE_RADIUS, usesIndia, usesRadius } from '../deliveryCoverage';
import { SHOW_ACROSS_INDIA } from '../featureFlags';

// Delivery Coverage control (2026-12-01): Within Delivery Radius -- the form's existing
// "Delivery Radius (km from store)" input, passed as children, shown and required exactly as
// before -- or Across India (no radius). Used by Create Your Store, Create Seller / Become a
// Seller, the seller-code form and Edit Seller, each keeping its own radius input styling.
// The rules/helpers live in ../deliveryCoverage.js and are re-exported here.
export {
  COVERAGE_BOTH,
  COVERAGE_INDIA,
  COVERAGE_RADIUS,
  coverageOf,
  deliveryAreaPayload,
  deliveryAreaText,
} from '../deliveryCoverage';

const OPTIONS = [
  { key: COVERAGE_RADIUS, label: 'Within Delivery Radius', icon: 'locate-outline' },
  { key: COVERAGE_INDIA, label: 'Across India', icon: 'globe-outline' },
];

// `indiaChildren` (optional): extra fields shown under the Across India card, e.g. Edit Seller's
// delivery charge input.
// Both options can be on at once (2026-12-19): value 'radius' | 'india' | 'both'. At least one
// stays on -- unticking the only one does nothing.
export default function DeliveryCoverageField({ value, onChange, accent = '#44A114', title, children, indiaChildren, style }) {
  const coverage = value === COVERAGE_INDIA || value === COVERAGE_BOTH ? value : COVERAGE_RADIUS;
  const radiusOn = usesRadius(coverage);
  const indiaOn = usesIndia(coverage);
  const toggle = (key) => {
    const r = key === COVERAGE_RADIUS ? !radiusOn : radiusOn;
    const i = key === COVERAGE_INDIA ? !indiaOn : indiaOn;
    if (!r && !i) return;
    onChange(r && i ? COVERAGE_BOTH : i ? COVERAGE_INDIA : COVERAGE_RADIUS);
  };
  // Across India hidden for now: just the form's own radius input, as before.
  if (!SHOW_ACROSS_INDIA) return <View style={style}>{children}</View>;
  return (
    <View style={style}>
      {title === undefined ? (
        <Text style={styles.title}>
          Delivery Coverage<Text style={styles.star}> *</Text>
        </Text>
      ) : (
        title
      )}
      <Text style={styles.hint}>Choose one or both.</Text>
      <View style={styles.options}>
        {OPTIONS.map((o) => {
          const on = o.key === COVERAGE_RADIUS ? radiusOn : indiaOn;
          return (
            <TouchableOpacity
              key={o.key}
              activeOpacity={0.8}
              onPress={() => toggle(o.key)}
              style={[styles.option, on && { borderColor: accent, backgroundColor: `${accent}12` }]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
            >
              <View style={[styles.check, on && { borderColor: accent, backgroundColor: accent }]}>
                {on ? <Icon name="checkmark" size={13} color="#FFFFFF" /> : null}
              </View>
              <Icon name={o.icon} size={16} color={on ? accent : '#7A7A7A'} style={styles.optionIcon} />
              <Text style={[styles.optionText, on && styles.optionTextOn]} numberOfLines={1}>
                {o.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {radiusOn ? <View style={styles.radiusWrap}>{children}</View> : null}
      {indiaOn ? (
        <>
          <View style={[styles.indiaCard, { borderColor: `${accent}55`, backgroundColor: `${accent}10` }]}>
            <Text style={styles.indiaTitle}>Across India</Text>
            <View style={styles.indiaRow}>
              <Icon name="checkmark-circle" size={16} color={accent} />
              <Text style={styles.indiaText}>India-wide delivery enabled</Text>
            </View>
            <Text style={styles.indiaSub}>
              {radiusOn
                ? 'Customers outside your delivery radius get Across India delivery: 7 days from the order date, Cash on Delivery only.'
                : 'Delivers to any pincode in India, 7 days from the order date. Cash on Delivery only.'}
            </Text>
          </View>
          {indiaChildren ? <View style={styles.radiusWrap}>{indiaChildren}</View> : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 13, fontWeight: '600', color: '#1A1A1A', marginBottom: 8 },
  star: { color: '#D93025' },
  options: { gap: 8 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E3E3E3',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: '#FFFFFF',
  },
  hint: { fontSize: 12, color: '#7A7A7A', marginBottom: 8 },
  check: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#B5B5B5',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  optionIcon: { marginRight: 6 },
  optionText: { flex: 1, fontSize: 14, color: '#333333' },
  optionTextOn: { fontWeight: '700', color: '#1A1A1A' },
  radiusWrap: { marginTop: 12 },
  indiaCard: { marginTop: 12, borderWidth: 1, borderRadius: 10, padding: 12 },
  indiaTitle: { fontSize: 14, fontWeight: '700', color: '#1A1A1A' },
  indiaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  indiaText: { fontSize: 13, color: '#333333' },
  indiaSub: { fontSize: 12, color: '#555555', marginTop: 6 },
});
