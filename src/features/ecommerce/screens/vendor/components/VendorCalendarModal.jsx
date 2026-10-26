import React, { useState } from 'react';
import { Modal, View, Text, TouchableOpacity, Pressable, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  addMonths,
  subMonths,
  isSameDay,
  isSameMonth,
  isBefore,
  isAfter,
  format,
} from 'date-fns';
import { VENDOR_GREEN } from '../vendorMock';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

// Supermart's own date picker (2026-10-01). The native OS calendar
// (@react-native-community/datetimepicker) takes its colour from the single app-wide Android
// theme (android:datePickerDialogTheme in styles.xml), which is deliberately Utsav maroon for
// the rest of the app (CreatePoojaScreen, CreateDonationScreen, etc. all use the same native
// dialog) -- there's no per-instance Android colour prop on this library to override just here.
// Rather than fork that global theme, the vendor module gets this small JS calendar instead, so
// it can be green without touching anything outside Super Mart. Used by VendorHistoryScreen and
// VendorAccountHistoryScreen in place of <DateTimePicker>.
export default function VendorCalendarModal({ value, onSelect, onClose, minimumDate, maximumDate, title }) {
  const [month, setMonth] = useState(startOfMonth(value || new Date()));

  const gridStart = startOfWeek(startOfMonth(month));
  const gridEnd = endOfWeek(endOfMonth(month));
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });

  const prevMonthEnd = endOfMonth(subMonths(month, 1));
  const nextMonthStart = startOfMonth(addMonths(month, 1));
  const canGoPrev = !minimumDate || !isBefore(prevMonthEnd, minimumDate);
  const canGoNext = !maximumDate || !isAfter(nextMonthStart, maximumDate);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={() => {}}>
          {title ? <Text style={styles.title}>{title}</Text> : null}

          <View style={styles.monthRow}>
            <TouchableOpacity disabled={!canGoPrev} activeOpacity={0.7} onPress={() => setMonth((m) => subMonths(m, 1))} style={styles.navBtn}>
              <Icon name="chevron-back" size={20} color={canGoPrev ? VENDOR_GREEN : '#D9D9D9'} />
            </TouchableOpacity>
            <Text style={styles.monthLabel}>{format(month, 'MMMM yyyy')}</Text>
            <TouchableOpacity disabled={!canGoNext} activeOpacity={0.7} onPress={() => setMonth((m) => addMonths(m, 1))} style={styles.navBtn}>
              <Icon name="chevron-forward" size={20} color={canGoNext ? VENDOR_GREEN : '#D9D9D9'} />
            </TouchableOpacity>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAYS.map((w) => (
              <Text key={w} style={styles.weekLabel}>{w}</Text>
            ))}
          </View>

          <View style={styles.grid}>
            {days.map((d) => {
              const inMonth = isSameMonth(d, month);
              const selected = value && isSameDay(d, value);
              const disabled =
                (minimumDate && isBefore(d, minimumDate) && !isSameDay(d, minimumDate)) ||
                (maximumDate && isAfter(d, maximumDate) && !isSameDay(d, maximumDate));
              return (
                <TouchableOpacity
                  key={d.toISOString()}
                  disabled={disabled}
                  activeOpacity={0.7}
                  onPress={() => {
                    onSelect(d);
                    onClose();
                  }}
                  style={styles.dayCell}
                >
                  <View style={[styles.dayInner, selected && styles.daySelected]}>
                    <Text
                      style={[
                        styles.dayText,
                        !inMonth && styles.dayTextMuted,
                        disabled && styles.dayTextDisabled,
                        selected && styles.dayTextSelected,
                      ]}
                    >
                      {d.getDate()}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity style={styles.closeBtn} activeOpacity={0.7} onPress={onClose}>
            <Text style={styles.closeBtnText}>Cancel</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
  card: { width: 320, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16 },
  title: { fontSize: 14, fontWeight: '700', color: '#1A1A1A', marginBottom: 8, textAlign: 'center' },

  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  navBtn: { padding: 6 },
  monthLabel: { fontSize: 15, fontWeight: '700', color: '#1A1A1A' },

  weekRow: { flexDirection: 'row', marginBottom: 4 },
  weekLabel: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', color: '#8A8A8A' },

  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { width: '14.2857%', alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  dayInner: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  daySelected: { backgroundColor: VENDOR_GREEN },
  dayText: { fontSize: 13, color: '#1A1A1A' },
  dayTextMuted: { color: '#C7C7C7' },
  dayTextDisabled: { color: '#E0E0E0' },
  dayTextSelected: { color: '#FFFFFF', fontWeight: '700' },

  closeBtn: { alignItems: 'center', marginTop: 12, paddingVertical: 8 },
  closeBtnText: { fontSize: 13, fontWeight: '700', color: VENDOR_GREEN },
});
