import React from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';

import { INDIA_DELIVERY_DAYS } from '../deliveryCoverage';

// Across India (2026-12-16, simplified 2026-12-18), shown under DeliveryCoverageField's Across India
// card (Create Your Store, Edit Seller). The only setting is the seller's Across India delivery
// charge (vendors_t.india_delivery_charge -- separate from the Within Delivery Radius charge).
// Delivery is expected 7 days after the order is placed, and payment is Cash on Delivery only.
//   charge: the typed amount (string; '' = not set, '0' = free)
function InfoRow({ icon, title, text, accent }) {
  return (
    <View style={styles.row}>
      <Icon name={icon} size={16} color={accent} style={styles.icon} />
      <View style={styles.flex}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.text}>{text}</Text>
      </View>
    </View>
  );
}

export default function IndiaDeliverySettings({ charge, onChangeCharge, accent = '#44A114' }) {
  return (
    <View>
      <Text style={styles.label}>
        Across India Delivery Charge
        <Text style={styles.star}> *</Text>
      </Text>
      <View style={styles.inputWrap}>
        <Text style={styles.rupee}>₹</Text>
        <TextInput
          style={styles.input}
          value={String(charge ?? '')}
          onChangeText={(v) => onChangeCharge(v.replace(/[^0-9.]/g, '').slice(0, 8))}
          placeholder="0 for free delivery"
          placeholderTextColor="#B5B5B5"
          keyboardType="decimal-pad"
          accessibilityLabel="Across India delivery charge"
        />
      </View>

      <View style={styles.card}>
        <InfoRow
          icon="calendar-outline"
          title="Estimated Delivery"
          text={`${INDIA_DELIVERY_DAYS} days from the date the order is placed.`}
          accent={accent}
        />
        <InfoRow
          icon="wallet-outline"
          title="Payment Method"
          text="Cash on Delivery. Customers will pay when the order is delivered."
          accent={accent}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '600', color: '#1A1A1A', marginBottom: 8 },
  star: { color: '#D93025' },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E3E3E3',
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
    marginBottom: 12,
  },
  rupee: { fontSize: 15, color: '#333333', marginRight: 4 },
  input: { flex: 1, fontSize: 14, color: '#1A1A1A', paddingVertical: 10 },
  card: { borderWidth: 1, borderColor: '#E3E3E3', borderRadius: 12, paddingHorizontal: 12, paddingTop: 12, backgroundColor: '#FFFFFF' },
  row: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  icon: { marginRight: 10, marginTop: 1 },
  flex: { flex: 1 },
  title: { fontSize: 13, fontWeight: '600', color: '#1A1A1A' },
  text: { fontSize: 12, color: '#555555', marginTop: 2 },
});
