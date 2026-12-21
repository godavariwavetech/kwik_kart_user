import React, { useEffect, useRef, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, Pressable, ScrollView, StyleSheet } from 'react-native';

// Supermart's own time picker (2026-10-03) -- the time counterpart of VendorCalendarModal. The
// native OS clock (@react-native-community/datetimepicker) takes its colours from the app-wide
// Android theme (Utsav maroon), with no per-instance colour prop, so Super Mart screens use this
// small JS picker instead to stay in the store's green. Hours/AM-PM plus minutes in 5-minute
// steps; returns a Date with only hours/minutes meaningful.
const ITEM_H = 40;
const HOURS = Array.from({ length: 12 }, (_, i) => i + 1); // 1..12
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5); // 0..55
const PERIODS = ['AM', 'PM'];

const pad = (n) => String(n).padStart(2, '0');

function split(date) {
  const d = date || new Date(2000, 0, 1, 9, 0);
  const h24 = d.getHours();
  return {
    hour: h24 % 12 === 0 ? 12 : h24 % 12,
    // Round to the nearest 5-minute step so the current value is always one of the options.
    minute: (Math.round(d.getMinutes() / 5) * 5) % 60,
    period: h24 >= 12 ? 'PM' : 'AM',
  };
}

function Column({ items, selected, onSelect, format, color }) {
  const ref = useRef(null);
  const index = Math.max(0, items.indexOf(selected));
  return (
    <ScrollView
      ref={ref}
      style={styles.column}
      showsVerticalScrollIndicator={false}
      // Open with the selected value scrolled into the middle of the column.
      onLayout={() => ref.current?.scrollTo({ y: Math.max(0, (index - 2) * ITEM_H), animated: false })}
    >
      {items.map((it) => {
        const active = it === selected;
        return (
          <TouchableOpacity
            key={it}
            activeOpacity={0.7}
            style={[styles.item, active && { backgroundColor: color }]}
            onPress={() => onSelect(it)}
          >
            <Text style={[styles.itemText, active && styles.itemTextActive]}>{format ? format(it) : it}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

export default function StoreTimePickerModal({ visible, value, title, onSelect, onClose, color = '#005D28' }) {
  const [sel, setSel] = useState(split(value));

  // Re-seed from the field's current value each time the picker opens.
  useEffect(() => {
    if (visible) setSel(split(value));
  }, [visible, value]);

  const confirm = () => {
    const h24 = (sel.hour % 12) + (sel.period === 'PM' ? 12 : 0);
    const d = new Date();
    d.setHours(h24, sel.minute, 0, 0);
    onSelect(d);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={() => {}}>
          {title ? <Text style={styles.title}>{title}</Text> : null}
          <Text style={[styles.display, { color }]}>
            {sel.hour}:{pad(sel.minute)} {sel.period}
          </Text>

          <View style={styles.columnsRow}>
            <Column items={HOURS} selected={sel.hour} color={color} onSelect={(hour) => setSel((s) => ({ ...s, hour }))} />
            <Text style={styles.colon}>:</Text>
            <Column
              items={MINUTES}
              selected={sel.minute}
              color={color}
              format={pad}
              onSelect={(minute) => setSel((s) => ({ ...s, minute }))}
            />
            <View style={styles.periodCol}>
              {PERIODS.map((p) => {
                const active = sel.period === p;
                return (
                  <TouchableOpacity
                    key={p}
                    activeOpacity={0.7}
                    style={[styles.periodBtn, { borderColor: color }, active && { backgroundColor: color }]}
                    onPress={() => setSel((s) => ({ ...s, period: p }))}
                  >
                    <Text style={[styles.periodText, { color }, active && styles.itemTextActive]}>{p}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={styles.actions}>
            <TouchableOpacity style={styles.actionBtn} activeOpacity={0.7} onPress={onClose}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.actionBtn, { backgroundColor: color }]} activeOpacity={0.85} onPress={confirm}>
              <Text style={styles.setText}>Set</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  card: { width: 300, backgroundColor: '#FFFFFF', borderRadius: 18, padding: 16 },
  title: { fontSize: 14, fontWeight: '700', color: '#1A1A1A', textAlign: 'center' },
  display: { fontSize: 30, fontWeight: '700', textAlign: 'center', marginVertical: 10 },

  columnsRow: { flexDirection: 'row', alignItems: 'center', height: ITEM_H * 5 },
  column: { flex: 1, height: ITEM_H * 5 },
  colon: { fontSize: 20, fontWeight: '700', color: '#1A1A1A', marginHorizontal: 4 },
  item: { height: ITEM_H, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginHorizontal: 4 },
  itemText: { fontSize: 16, color: '#1A1A1A' },
  itemTextActive: { color: '#FFFFFF', fontWeight: '700' },

  periodCol: { marginLeft: 10, gap: 10 },
  periodBtn: { width: 56, height: ITEM_H, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  periodText: { fontSize: 14, fontWeight: '700' },

  actions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  actionBtn: { flex: 1, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontSize: 14, fontWeight: '700', color: '#7D8E82' },
  setText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
});
