import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { ECOM } from '../palette';
import { dayLabel } from '../tryBuySlots';

// Normal checkout (2026-11-24): pick one seller's delivery slot. `section` is one seller's entry
// from GET /ecommerce/checkout/delivery-slots -- only bookable slots are in it (the server leaves
// out expired / full / closed / switched-off ones), earliest first. No seller name is shown.
// Separate from the Try at Home slot sheet (TryAtHomeCartScreen), which stays as it is.
//   pick: { slot_id, date, label } | null      onPick(pick)      onClose()      onRefresh()
export default function DeliverySlotSheet({ visible, title, section, pick, onPick, onClose, onRefresh }) {
  const insets = useSafeAreaInsets();
  const days = section?.days || [];
  const [date, setDate] = useState(null);

  // Open on the picked date (or the first one), and keep the shown date valid as slots reload.
  useEffect(() => {
    if (!visible) return;
    setDate((cur) => {
      if (pick && days.some((d) => d.date === pick.date)) return cur && days.some((d) => d.date === cur) ? cur : pick.date;
      if (cur && days.some((d) => d.date === cur)) return cur;
      return days[0]?.date || null;
    });
  }, [visible, section]); // eslint-disable-line react-hooks/exhaustive-deps

  const slots = days.find((d) => d.date === date)?.slots || [];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.head}>
          <Text style={styles.title} numberOfLines={1}>{title || 'Choose a delivery slot'}</Text>
          <View style={styles.headActions}>
            {onRefresh ? (
              <TouchableOpacity onPress={onRefresh} hitSlop={8} style={styles.refresh}>
                <Icon name="refresh" size={14} color={ECOM.primary} />
                <Text style={styles.refreshText}>Refresh</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity onPress={onClose} hitSlop={8} accessibilityLabel="Close">
              <Icon name="close" size={22} color="#262522" />
            </TouchableOpacity>
          </View>
        </View>

        {!days.length ? (
          <Text style={styles.empty}>No delivery slots are open right now. These items will be delivered as usual.</Text>
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayRow}>
              {days.map((d) => {
                const on = d.date === date;
                return (
                  <TouchableOpacity
                    key={d.date}
                    style={[styles.dayChip, on && styles.dayChipOn]}
                    activeOpacity={0.85}
                    onPress={() => setDate(d.date)}
                  >
                    <Text style={[styles.dayChipText, on && styles.dayChipTextOn]}>{dayLabel(d.date, section?.today)}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
              {slots.map((s) => {
                const on = pick?.slot_id === s.slot_id && pick?.date === date;
                return (
                  <TouchableOpacity
                    key={s.slot_id}
                    style={[styles.row, on && styles.rowOn]}
                    activeOpacity={0.85}
                    onPress={() => onPick({ slot_id: s.slot_id, date, label: s.label })}
                    accessibilityState={{ selected: on }}
                  >
                    <Icon name={on ? 'radio-button-on' : 'radio-button-off'} size={18} color={on ? ECOM.primary : '#A8A39B'} />
                    <Text style={[styles.rowText, on && styles.rowTextOn]}>{s.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 16,
    maxHeight: '75%',
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 },
  title: { flex: 1, fontSize: 16, fontWeight: '800', color: '#262522' },
  headActions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  refresh: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  refreshText: { fontSize: 12.5, fontWeight: '700', color: ECOM.primary },
  empty: { fontSize: 13, color: '#77736D', paddingVertical: 20, textAlign: 'center' },
  dayRow: { gap: 8, paddingBottom: 12 },
  dayChip: { borderWidth: 1, borderColor: '#EAE3D8', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 7 },
  dayChipOn: { backgroundColor: ECOM.primary, borderColor: ECOM.primary },
  dayChipText: { fontSize: 12.5, fontWeight: '700', color: '#262522' },
  dayChipTextOn: { color: '#FFFFFF' },
  list: { marginBottom: 4 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#EAE3D8',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
  },
  rowOn: { borderColor: ECOM.primary, backgroundColor: '#EAF1EA' },
  rowText: { fontSize: 14, fontWeight: '600', color: '#262522' },
  rowTextOn: { color: ECOM.primary },
});
