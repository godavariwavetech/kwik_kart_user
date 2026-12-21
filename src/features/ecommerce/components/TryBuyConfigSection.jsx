import React from 'react';
import { View, Text, TextInput, Switch, StyleSheet } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

// Try & Buy configuration on Create Store / Edit Store (2026-11-21). Rendered from the server's
// department list (GET /ecommerce/store-types/:id/try-buy-departments or /vendors/:id/try-buy-
// settings): only departments whose vertical carries the Try & Buy attribute are shown -- never
// decided by department name or id here. Nothing at all renders when none support it.
//
// value: { [departmentId]: { enabled: boolean, charge: string } } -- helpers in ../tryBuyConfig.js.
import { supportedDepartments } from '../tryBuyConfig';

export { supportedDepartments, initTryBuyValue, validateTryBuy, toTryBuySettings } from '../tryBuyConfig';

// common: one toggle + one charge for the whole store (Create Store), written to every supported
// department's row so the per-department API/value shape stays the same.
export default function TryBuyConfigSection({ departments, value, onChange, accent = '#005D28', loading, common = false }) {
  const list = supportedDepartments(departments);
  if (loading || !list.length) return null;
  const label = list[0].try_buy_label || 'Try & Buy';

  const patch = (id, p) => onChange({ ...value, [id]: { ...(value?.[id] || { enabled: false, charge: '' }), ...p } });
  const sanitize = (t) => t.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');

  if (common) {
    const row = value?.[list[0].id] || { enabled: false, charge: '' };
    const patchAll = (p) => {
      const next = { ...value };
      list.forEach((d) => {
        next[d.id] = { ...row, ...p };
      });
      onChange(next);
    };
    return (
      <View style={styles.wrap}>
        <View style={styles.deptCard}>
          <View style={styles.deptRow}>
            <MaterialCommunityIcons name="hanger" size={18} color={accent} />
            <View style={styles.flex1}>
              <Text style={styles.deptName}>{label}</Text>
              <Text style={styles.deptState}>Let customers try products at home before buying.</Text>
            </View>
            <Switch
              value={!!row.enabled}
              onValueChange={(v) => patchAll({ enabled: v })}
              trackColor={{ false: '#D5D5D5', true: accent }}
              thumbColor="#FFFFFF"
              accessibilityLabel={label}
            />
          </View>
          {row.enabled ? (
            <View style={styles.chargeBlock}>
              <Text style={styles.chargeLabel}>{label} Delivery Charges</Text>
              <View style={styles.amountRow}>
                <Text style={styles.currency}>₹</Text>
                <TextInput
                  style={styles.amountInput}
                  value={row.charge}
                  onChangeText={(t) => patchAll({ charge: sanitize(t) })}
                  placeholder="Enter amount"
                  placeholderTextColor="#9AA59D"
                  keyboardType="decimal-pad"
                  maxLength={8}
                />
              </View>
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.headRow}>
        <MaterialCommunityIcons name="hanger" size={16} color={accent} />
        <Text style={styles.title}>{label}</Text>
      </View>
      <Text style={styles.help}>
        Let customers try products at home before buying. Set it for each department that offers it.
      </Text>

      {list.map((d) => {
        const row = value?.[d.id] || { enabled: false, charge: '' };
        return (
          <View key={d.id} style={styles.deptCard}>
            <View style={styles.deptRow}>
              <View style={styles.flex1}>
                <Text style={styles.deptName}>{d.name}</Text>
                <Text style={styles.deptState}>{label}: {row.enabled ? 'Enabled' : 'Disabled'}</Text>
              </View>
              <Switch
                value={!!row.enabled}
                onValueChange={(v) => patch(d.id, { enabled: v })}
                trackColor={{ false: '#D5D5D5', true: accent }}
                thumbColor="#FFFFFF"
                accessibilityLabel={`${label} for ${d.name}`}
              />
            </View>
            {row.enabled ? (
              <View style={styles.chargeBlock}>
                <Text style={styles.chargeLabel}>{label} Delivery Charges</Text>
                <View style={styles.amountRow}>
                  <Text style={styles.currency}>₹</Text>
                  <TextInput
                    style={styles.amountInput}
                    value={row.charge}
                    onChangeText={(t) => patch(d.id, { charge: sanitize(t) })}
                    placeholder="Enter amount"
                    placeholderTextColor="#9AA59D"
                    keyboardType="decimal-pad"
                    maxLength={8}
                  />
                </View>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  wrap: { marginBottom: 18 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  title: { fontSize: 14, fontWeight: '700', color: '#12301D' },
  help: { fontSize: 12, color: '#5A6E60', marginBottom: 10, lineHeight: 17 },
  deptCard: { borderWidth: 1, borderColor: '#E3E9E5', borderRadius: 14, padding: 12, marginBottom: 10, backgroundColor: '#FFFFFF' },
  deptRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  deptName: { fontSize: 14, fontWeight: '700', color: '#12301D' },
  deptState: { fontSize: 12, color: '#5A6E60', marginTop: 2 },
  chargeBlock: { marginTop: 10 },
  chargeLabel: { fontSize: 12.5, fontWeight: '600', color: '#12301D', marginBottom: 6 },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E3E9E5',
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  currency: { fontSize: 15, fontWeight: '700', color: '#12301D', marginRight: 6 },
  amountInput: { flex: 1, fontSize: 14, color: '#12301D', paddingVertical: 10 },
});
