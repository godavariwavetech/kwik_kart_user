import React, { useEffect, useMemo, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import StoreTimePickerModal from './StoreTimePickerModal';
import VendorCalendarModal from '../screens/vendor/components/VendorCalendarModal';
import {
  MAX_REOPEN_DAYS,
  STORE_CLOSED_TITLE,
  dayPhrase,
  reopenError,
  reopenLabel,
  timeLabel,
} from '../storeStatus';

// Seller's "make store Inactive" sheet (2026-11-30): when the store opens again -- Today / Tomorrow
// / a picked date, at a time -- or "Not sure" (no time). Also used to change the time while closed
// (mode 'edit'). The time is checked here (later than now, within MAX_REOPEN_DAYS) and again by
// the server. Customers see the preview line exactly as shown.

const DAY_OPTIONS = [
  { key: 'today', label: 'Today' },
  { key: 'tomorrow', label: 'Tomorrow' },
  { key: 'date', label: 'Pick date' },
  { key: 'none', label: 'Not sure' },
];

const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const atTime = (day, time) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.getHours(), time.getMinutes(), 0, 0);
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

// 'HH:MM[:SS]' store opening hour -> a Date carrying those hours/minutes, or null.
function parseClock(hhmm) {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || '');
  if (!m) return null;
  const d = new Date();
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return d;
}

// Where the sheet starts when closing: the store's next opening hour if it has one set (later
// today if that's still ahead, else tomorrow), otherwise the next hour or two from now -- or
// tomorrow at 10:00 AM late in the evening.
function suggestion(openTime, now = new Date()) {
  const open = parseClock(openTime);
  if (open) {
    const today = atTime(now, open);
    return today.getTime() > now.getTime() + 30 * 60000 ? today : atTime(addDays(now, 1), open);
  }
  const next = new Date(now);
  next.setHours(now.getHours() + 2, 0, 0, 0);
  if (sameDay(next, now) && next.getHours() <= 21) return next;
  const ten = new Date(now);
  ten.setHours(10, 0, 0, 0);
  return atTime(addDays(now, 1), ten);
}

// Sheet state for a reopening Date (or null = "Not sure").
function stateFor(at, now = new Date()) {
  if (!at) return { day: 'none', date: addDays(now, 2), time: suggestion(null, now) };
  const day = sameDay(at, now) ? 'today' : sameDay(at, addDays(now, 1)) ? 'tomorrow' : 'date';
  return { day, date: day === 'date' ? at : addDays(now, 2), time: at };
}

export default function StoreCloseSheet({
  visible,
  mode = 'close',
  reopenAt,
  openTime,
  saving,
  onConfirm,
  onClose,
  color = '#44A114',
}) {
  const insets = useSafeAreaInsets();
  const [day, setDay] = useState('today');
  const [date, setDate] = useState(() => addDays(new Date(), 2));
  const [time, setTime] = useState(() => suggestion(openTime));
  const [timeOpen, setTimeOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);

  // Re-seed each time the sheet opens: the current reopening time when editing, else a suggestion.
  useEffect(() => {
    if (!visible) return;
    const now = new Date();
    const current = mode === 'edit' && reopenAt ? new Date(reopenAt) : null;
    const s = mode === 'edit' ? stateFor(current, now) : stateFor(suggestion(openTime, now), now);
    setDay(s.day);
    setDate(s.date);
    setTime(s.time);
  }, [visible, mode, reopenAt, openTime]);

  const result = useMemo(() => {
    if (day === 'none') return null;
    const now = new Date();
    const base = day === 'today' ? now : day === 'tomorrow' ? addDays(now, 1) : date;
    return atTime(base, time);
  }, [day, date, time]);
  const error = reopenError(result);
  const preview = reopenLabel(result);

  const pickDay = (key) => {
    setDay(key);
    if (key === 'date') setCalendarOpen(true);
  };

  const today = new Date();
  const title = mode === 'edit' ? 'Change reopening time' : 'Make store Inactive';

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: 18 + insets.bottom }]}>
        <View style={styles.handle} />
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.sub}>
          {mode === 'edit'
            ? 'Customers will see the new time straight away.'
            : 'Customers can’t order until you reopen. Tell them when you’ll be back — your store turns Active again by itself at that time.'}
        </Text>

        <Text style={styles.label}>Opens again</Text>
        <View style={styles.chipsRow}>
          {DAY_OPTIONS.map((o) => {
            const active = day === o.key;
            const label = o.key === 'date' && day === 'date' ? dayPhrase(date).replace(/^on /, '') : o.label;
            return (
              <TouchableOpacity
                key={o.key}
                activeOpacity={0.8}
                onPress={() => pickDay(o.key)}
                style={[styles.chip, { borderColor: active ? color : '#E3E3E3' }, active && { backgroundColor: color }]}
              >
                {o.key === 'date' ? (
                  <Icon name="calendar-outline" size={13} color={active ? '#FFFFFF' : '#555555'} style={styles.chipIcon} />
                ) : null}
                <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {day !== 'none' ? (
          <>
            <Text style={styles.label}>At</Text>
            <TouchableOpacity style={styles.timeRow} activeOpacity={0.8} onPress={() => setTimeOpen(true)}>
              <Icon name="time-outline" size={18} color={color} />
              <Text style={styles.timeText}>{timeLabel(time)}</Text>
              <Text style={[styles.timeChange, { color }]}>Change</Text>
            </TouchableOpacity>
          </>
        ) : null}

        <View style={[styles.preview, error && styles.previewError]}>
          <Icon
            name={error ? 'alert-circle' : 'eye-outline'}
            size={16}
            color={error ? '#C62828' : '#667085'}
            style={styles.previewIcon}
          />
          <View style={styles.previewBody}>
            {error ? (
              <Text style={styles.errorText}>{error}</Text>
            ) : (
              <>
                <Text style={styles.previewCaption}>Customers will see</Text>
                <Text style={styles.previewTitle}>{STORE_CLOSED_TITLE}</Text>
                {preview ? <Text style={[styles.previewLine, { color }]}>{preview}</Text> : null}
              </>
            )}
          </View>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity style={styles.cancelBtn} activeOpacity={0.7} onPress={onClose} disabled={saving}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.confirmBtn, { backgroundColor: mode === 'edit' ? color : '#C62828' }, (error || saving) && styles.dim]}
            activeOpacity={0.85}
            disabled={!!error || saving}
            onPress={() => onConfirm(result)}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.confirmText}>{mode === 'edit' ? 'Save time' : 'Make Inactive'}</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>

      <StoreTimePickerModal
        visible={timeOpen}
        value={time}
        title="Reopening time"
        color={color}
        onSelect={setTime}
        onClose={() => setTimeOpen(false)}
      />
      {calendarOpen ? (
        <VendorCalendarModal
          title="Reopening date"
          value={date}
          minimumDate={today}
          maximumDate={addDays(today, MAX_REOPEN_DAYS)}
          onSelect={(d) => {
            setDate(d);
            // Today / tomorrow picked on the calendar read as those chips.
            if (sameDay(d, today)) setDay('today');
            else if (sameDay(d, addDays(today, 1))) setDay('tomorrow');
          }}
          onClose={() => setCalendarOpen(false)}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#D9D9D9', marginBottom: 14 },
  title: { fontSize: 17, fontWeight: '700', color: '#1A1A1A' },
  sub: { fontSize: 13, color: '#6B7280', marginTop: 4, lineHeight: 18 },

  label: { fontSize: 12, fontWeight: '700', color: '#555555', marginTop: 16, marginBottom: 8 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    maxWidth: '100%',
  },
  chipIcon: { marginRight: 5 },
  chipText: { fontSize: 13, fontWeight: '600', color: '#333333' },
  chipTextActive: { color: '#FFFFFF' },

  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E3E3E3',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  timeText: { flex: 1, fontSize: 16, fontWeight: '700', color: '#1A1A1A' },
  timeChange: { fontSize: 13, fontWeight: '700' },

  preview: {
    flexDirection: 'row',
    backgroundColor: '#F6F7F9',
    borderRadius: 14,
    padding: 12,
    marginTop: 16,
  },
  previewError: { backgroundColor: '#FDECEA' },
  previewIcon: { marginTop: 1, marginRight: 8 },
  previewBody: { flex: 1 },
  previewCaption: { fontSize: 11, color: '#667085', marginBottom: 2 },
  previewTitle: { fontSize: 14, fontWeight: '700', color: '#1A1A1A' },
  previewLine: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  errorText: { fontSize: 13, fontWeight: '600', color: '#C62828' },

  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E3E3E3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { fontSize: 14, fontWeight: '700', color: '#555555' },
  confirmBtn: { flex: 1.4, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  confirmText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  dim: { opacity: 0.5 },
});
