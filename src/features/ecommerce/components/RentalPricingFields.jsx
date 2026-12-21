import React from 'react';
import { View, Text, TextInput, TouchableOpacity, Switch, StyleSheet, ActivityIndicator } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { emptyPlan, MAX_PLANS, MAX_TENURE } from '../furnitureOptions';

// Rental Pricing (2026-12-16) -- the Super Admin dashboard's grid, shown when "Available on Rent" is
// ticked: tenure (months) -> monthly rent + refundable deposit, each plan switchable on/off.
// Saved after the product itself (api/endpoints/rental.savePlans). Rules in ../furnitureOptions.plansPayload.
//
// rows: [{ tenure_months, monthly_rent, deposit, is_active }]   onChange(rows)
// loading: plans still loading   blockedText: shown instead of the grid (e.g. not this seller's product)
// hint (2026-12-23, optional): replaces the product wording above the grid (rental packages use it).
export default function RentalPricingFields({ rows, onChange, accent = '#327C15', loading, blockedText, hint }) {
  const update = (i, patch) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const remove = (i) => onChange(rows.filter((_, j) => j !== i));
  const add = () => rows.length < MAX_PLANS && onChange([...rows, emptyPlan()]);

  return (
    <View style={styles.wrap}>
      <View style={styles.headRow}>
        <Text style={styles.title}>Rental Pricing</Text>
        {!blockedText && !loading && rows.length < MAX_PLANS ? (
          <TouchableOpacity onPress={add} activeOpacity={0.7}>
            <Text style={[styles.addText, { color: accent }]}>+ Add Plan</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      {blockedText ? (
        <Text style={styles.hint}>{blockedText}</Text>
      ) : loading ? (
        <ActivityIndicator color={accent} style={styles.loader} />
      ) : (
        <>
          <Text style={styles.hint}>
            {hint ||
              `Customers pick a tenure and pay the first month's rent + the refundable deposit on delivery. Add at least one plan, or Rent isn't shown for this product. Up to ${MAX_PLANS} plans, 1–${MAX_TENURE} months.`}
          </Text>
          {rows.length ? (
            <View style={styles.labelsRow}>
              <Text style={[styles.colLabel, styles.colTenure]}>Months</Text>
              <Text style={[styles.colLabel, styles.colMoney]}>Rent / month</Text>
              <Text style={[styles.colLabel, styles.colMoney]}>Deposit</Text>
              <Text style={[styles.colLabel, styles.colActive]}>Active</Text>
              <View style={styles.colRemove} />
            </View>
          ) : null}
          {rows.map((r, i) => (
            <View key={r.id ?? `new-${i}`} style={styles.planRow}>
              <TextInput
                style={[styles.input, styles.colTenure]}
                value={r.tenure_months}
                onChangeText={(t) => update(i, { tenure_months: t.replace(/[^0-9]/g, '') })}
                placeholder="3"
                placeholderTextColor="#9A9A9A"
                keyboardType="number-pad"
                maxLength={2}
              />
              <View style={[styles.input, styles.moneyBox, styles.colMoney]}>
                <Text style={styles.prefix}>₹</Text>
                <TextInput
                  style={styles.moneyInput}
                  value={r.monthly_rent}
                  onChangeText={(t) => update(i, { monthly_rent: t.replace(/[^0-9.]/g, '') })}
                  placeholder="0"
                  placeholderTextColor="#9A9A9A"
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={[styles.input, styles.moneyBox, styles.colMoney]}>
                <Text style={styles.prefix}>₹</Text>
                <TextInput
                  style={styles.moneyInput}
                  value={r.deposit}
                  onChangeText={(t) => update(i, { deposit: t.replace(/[^0-9.]/g, '') })}
                  placeholder="0"
                  placeholderTextColor="#9A9A9A"
                  keyboardType="decimal-pad"
                />
              </View>
              <View style={styles.colActive}>
                <Switch
                  value={!!r.is_active}
                  onValueChange={(v) => update(i, { is_active: v })}
                  trackColor={{ false: '#D9D9D9', true: accent }}
                  thumbColor="#FFFFFF"
                />
              </View>
              <TouchableOpacity style={styles.colRemove} onPress={() => remove(i)} hitSlop={8}>
                <Icon name="trash-outline" size={16} color="#DC2626" />
              </TouchableOpacity>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 16, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#E3E3E3', backgroundColor: '#FFFFFF' },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 13, fontWeight: '700', color: '#1A1A1A' },
  addText: { fontSize: 12, fontWeight: '700' },
  hint: { fontSize: 11, color: '#8A8A8A', marginTop: 4, marginBottom: 6, lineHeight: 16 },
  loader: { marginVertical: 10 },
  labelsRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  colLabel: { fontSize: 11, color: '#666666' },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  colTenure: { width: 54 },
  colMoney: { flex: 1, minWidth: 0 },
  colActive: { width: 50, alignItems: 'center' },
  colRemove: { width: 20, alignItems: 'center' },
  input: {
    borderWidth: 1,
    borderColor: '#DADADA',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
    fontSize: 14,
    color: '#1A1A1A',
    backgroundColor: '#FAFAFA',
    textAlign: 'center',
  },
  moneyBox: { flexDirection: 'row', alignItems: 'center', paddingVertical: 0 },
  prefix: { fontSize: 13, color: '#1A1A1A', fontWeight: '600' },
  moneyInput: { flex: 1, fontSize: 14, color: '#1A1A1A', paddingVertical: 8, paddingHorizontal: 2 },
});
