import React from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { Dropdown } from 'react-native-element-dropdown';
import { RETURN_WINDOW_DAYS, emptyReturnSettings } from '../returnSettings';

const DAY_OPTIONS = RETURN_WINDOW_DAYS.map((d) => ({ label: `${d} ${d === 1 ? 'day' : 'days'}`, value: d }));

// Return settings on Create / Edit Store. value/onChange: see ../returnSettings.js.
export default function ReturnPolicyFields({ value, onChange, accent = '#005D28' }) {
  const v = value || emptyReturnSettings();
  const set = (patch) => onChange({ ...v, ...patch });

  const choice = (label, enabled) => {
    const on = v.enabled === enabled;
    return (
      <TouchableOpacity
        style={[styles.choice, on && { borderColor: accent, backgroundColor: accent }]}
        activeOpacity={0.8}
        onPress={() => set({ enabled })}
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
      >
        <Text style={[styles.choiceText, on && styles.choiceTextOn]}>{label}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Return Available *</Text>
      <View style={styles.choices}>
        {choice('Yes', true)}
        {choice('No', false)}
      </View>

      {v.enabled ? (
        <>
          <Text style={styles.label}>Return Window (days after delivery) *</Text>
          <Dropdown
            style={styles.input}
            data={DAY_OPTIONS}
            labelField="label"
            valueField="value"
            value={v.days}
            placeholder="Select days"
            placeholderStyle={styles.placeholder}
            selectedTextStyle={styles.inputText}
            itemTextStyle={styles.inputText}
            onChange={(item) => set({ days: item.value })}
          />

          <Text style={styles.label}>Return Policy (shown to customers) *</Text>
          <TextInput
            style={[styles.input, styles.multiline, styles.inputText]}
            value={v.policy}
            onChangeText={(policy) => set({ policy })}
            placeholder="e.g. Delivery charges are not refunded. Only the product amount is refunded."
            placeholderTextColor="#9A9A9A"
            multiline
            maxLength={2000}
          />

          <Text style={styles.label}>Return Terms & Conditions (Optional)</Text>
          <TextInput
            style={[styles.input, styles.multiline, styles.inputText]}
            value={v.terms}
            onChangeText={(terms) => set({ terms })}
            placeholder="e.g. The product must be unused and in its original packaging."
            placeholderTextColor="#9A9A9A"
            multiline
            maxLength={2000}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: '700', color: '#1F1F1F', marginBottom: 8, marginTop: 4 },
  choices: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  choice: { flex: 1, height: 44, borderRadius: 10, borderWidth: 1, borderColor: '#DADADA', alignItems: 'center', justifyContent: 'center' },
  choiceText: { fontSize: 14, fontWeight: '700', color: '#1F1F1F' },
  choiceTextOn: { color: '#FFFFFF' },
  input: { borderWidth: 1, borderColor: '#DADADA', borderRadius: 10, paddingHorizontal: 12, minHeight: 46, marginBottom: 12 },
  inputText: { fontSize: 14, color: '#1F1F1F' },
  placeholder: { fontSize: 14, color: '#9A9A9A' },
  multiline: { minHeight: 88, paddingVertical: 10, textAlignVertical: 'top' },
});
