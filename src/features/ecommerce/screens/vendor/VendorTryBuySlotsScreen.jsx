import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Switch,
  Modal,
  Pressable,
  TextInput,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import DateTimePicker from '@react-native-community/datetimepicker';
import VendorHeader from './components/VendorHeader';
import VendorTabBar from './components/VendorTabBar';
import { VENDOR_GREEN } from './vendorMock';
import * as tryBuyApi from '../../../../api/endpoints/tryBuy';
import { showToast, confirm } from '../../toast';
import { DAY_SHORT, dayLabel, daysText, time12 } from '../../tryBuySlots';

// Try & Buy delivery slots (2026-11-22) -- reached from Profile's Try & Buy card. The seller adds
// weekly slots (time, days, max orders, booking cutoff, how many days ahead customers can book),
// turns them on/off, and extends one date's slot. Every rule -- overlap, capacity vs bookings,
// cutoff, extension conflicts/expiry -- is checked by the server (tryBuySlotsCtrl); this screen
// shows what it answers.

const C = {
  green: VENDOR_GREEN,
  bg: '#F8F9FA',
  card: '#FFFFFF',
  ink: '#1A1A1A',
  gray: '#7A7A7A',
  border: '#ECEEF2',
  soft: '#EAF7EC',
};

const STATE_PILL = {
  available: { label: 'Open', fg: '#067647', bg: '#ECFDF3' },
  full: { label: 'Full', fg: '#B42318', bg: '#FEF3F2' },
  closed: { label: 'Booking closed', fg: '#B54708', bg: '#FFFAEB' },
  ended: { label: 'Ended', fg: '#6B6B6B', bg: '#F1F1F1' },
  disabled: { label: 'Off', fg: '#6B6B6B', bg: '#F1F1F1' },
};

const EMPTY_FORM = {
  id: null,
  start: '10:00',
  end: '11:00',
  days: [0, 1, 2, 3, 4, 5, 6],
  capacity: '5',
  cutoff: '30',
  advance: '7',
  grace: '0',
  is_active: true,
};

const hhmm = (t) => String(t || '').slice(0, 5);
const toDate = (t) => {
  const [h, m] = hhmm(t).split(':').map(Number);
  const d = new Date();
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
};
const fromDate = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

export default function VendorTryBuySlotsScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const vendorId = route?.params?.vendorId;
  const label = route?.params?.label || 'Try & Buy';
  const [data, setData] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [form, setForm] = useState(null); // slot form sheet
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState(null); // 'start' | 'end' | 'extend'
  const [extend, setExtend] = useState(null); // { slot_id, date, label, end_time, newEnd }
  const [busy, setBusy] = useState(null);

  const load = useCallback(() => {
    if (!vendorId) return Promise.resolve();
    return tryBuyApi
      .getSlots(vendorId)
      .then((r) => setData(r.data))
      .catch((e) => {
        showToast(e.message);
        setData((d) => d || { slots: [], days: [], today: null });
      });
  }, [vendorId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const openNew = () => setForm({ ...EMPTY_FORM });
  const openEdit = (s) =>
    setForm({
      id: s.id,
      start: hhmm(s.start_time),
      end: hhmm(s.end_time),
      days: s.days,
      capacity: String(s.capacity ?? ''),
      cutoff: String(s.booking_cutoff_minutes ?? 30),
      advance: String(s.advance_days ?? 7),
      grace: String(s.grace_minutes ?? 0),
      is_active: s.is_active,
    });

  const toggleDay = (d) =>
    setForm((f) => ({ ...f, days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d].sort() }));

  const save = async () => {
    const body = {
      start_time: form.start,
      end_time: form.end,
      days: form.days,
      capacity: Number(form.capacity),
      booking_cutoff_minutes: form.cutoff === '' ? undefined : Number(form.cutoff),
      advance_days: form.advance === '' ? undefined : Number(form.advance),
      grace_minutes: form.grace === '' ? 0 : Number(form.grace),
      is_active: form.is_active,
    };
    setSaving(true);
    try {
      if (form.id) await tryBuyApi.updateSlot(vendorId, form.id, body);
      else await tryBuyApi.createSlot(vendorId, body);
      showToast(form.id ? 'Slot updated' : 'Slot added');
      setForm(null);
      load();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (s) => {
    setBusy(`a${s.id}`);
    try {
      await tryBuyApi.setSlotActive(vendorId, s.id, !s.is_active);
      await load();
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(null);
    }
  };

  const remove = async (s) => {
    const ok = await confirm({
      title: 'Delete this slot?',
      message: `${s.label} (${daysText(s.days)}) will be removed. Customers won't see it any more.`,
      confirmText: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    setBusy(`d${s.id}`);
    try {
      await tryBuyApi.deleteSlot(vendorId, s.id);
      showToast('Slot deleted');
      load();
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(null);
    }
  };

  const saveExtend = async () => {
    setSaving(true);
    try {
      const r = await tryBuyApi.extendSlot(vendorId, extend.slot_id, extend.date, extend.newEnd);
      showToast(`Extended to ${r.data.label}`);
      setExtend(null);
      load();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  const slots = data?.slots || [];
  const activeCount = slots.filter((s) => s.is_active).length;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <VendorHeader
        navigation={navigation}
        title="Delivery Slots"
        right={
          <TouchableOpacity style={styles.addBtn} activeOpacity={0.8} onPress={openNew}>
            <Icon name="add" size={16} color={C.green} />
            <Text style={styles.addText}>Add slot</Text>
          </TouchableOpacity>
        }
      />

      {data === null ? (
        <ActivityIndicator color={C.green} style={styles.loading} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load().finally(() => setRefreshing(false));
              }}
            />
          }
        >
          <View style={[styles.note, !activeCount && styles.noteWarn]}>
            <Icon name={activeCount ? 'information-circle-outline' : 'alert-circle-outline'} size={16} color={activeCount ? C.green : '#B54708'} />
            <Text style={[styles.noteText, !activeCount && styles.noteTextWarn]}>
              {activeCount
                ? `Customers pick one of these slots when they request ${label}. A slot closes for booking at its cutoff, and stops taking requests once it is full.`
                : `Customers can't see ${label} for your products until you add at least one slot and turn it on.`}
            </Text>
          </View>

          <Text style={styles.sectionTitle}>Your slots</Text>
          {!slots.length ? (
            <TouchableOpacity style={styles.emptyCard} onPress={openNew} activeOpacity={0.85}>
              <Icon name="time-outline" size={26} color={C.green} />
              <Text style={styles.emptyText}>No slots yet. Tap to add your first delivery slot.</Text>
            </TouchableOpacity>
          ) : (
            slots.map((s) => (
              <View key={s.id} style={[styles.card, !s.is_active && styles.cardOff]}>
                <View style={styles.rowBetween}>
                  <View style={styles.flex1}>
                    <Text style={styles.slotTime}>{s.label}</Text>
                    <Text style={styles.meta}>{daysText(s.days)}</Text>
                  </View>
                  {busy === `a${s.id}` ? (
                    <ActivityIndicator color={C.green} />
                  ) : (
                    <Switch
                      value={s.is_active}
                      onValueChange={() => toggleActive(s)}
                      trackColor={{ true: '#A7E3B4', false: '#D9D9D9' }}
                      thumbColor={s.is_active ? C.green : '#F4F4F4'}
                    />
                  )}
                </View>
                <Text style={styles.meta}>
                  Max {s.capacity} orders · booking closes {s.booking_cutoff_minutes} min before the slot ends · bookable{' '}
                  {s.advance_days} {s.advance_days === 1 ? 'day' : 'days'} ahead
                  {s.grace_minutes ? ` · can extend up to ${s.grace_minutes} min after it ends` : ''}
                </Text>
                <View style={styles.cardActions}>
                  <TouchableOpacity style={styles.linkBtn} onPress={() => openEdit(s)}>
                    <Icon name="create-outline" size={15} color={C.green} />
                    <Text style={styles.linkText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.linkBtn} onPress={() => remove(s)} disabled={busy === `d${s.id}`}>
                    <Icon name="trash-outline" size={15} color="#D32F2F" />
                    <Text style={[styles.linkText, styles.deleteText]}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}

          {(data.days || []).length ? (
            <>
              <View style={[styles.rowBetween, styles.upcomingHead]}>
                <Text style={styles.sectionTitle}>Upcoming bookings</Text>
                <TouchableOpacity onPress={() => navigation.navigate('VendorTryBuyRequests', { vendorId, label })}>
                  <Text style={styles.linkText}>All requests</Text>
                </TouchableOpacity>
              </View>
              {data.days.map((d) => (
                <View key={d.date} style={styles.dayBlock}>
                  <Text style={styles.dayTitle}>{dayLabel(d.date, data.today)}</Text>
                  {d.slots.map((s) => {
                    const pill = STATE_PILL[s.state] || STATE_PILL.disabled;
                    return (
                      <View key={s.slot_id} style={styles.occRow}>
                        <TouchableOpacity
                          style={styles.flex1}
                          activeOpacity={0.8}
                          onPress={() =>
                            navigation.navigate('VendorTryBuyRequests', { vendorId, label, date: d.date, slotId: s.slot_id })
                          }
                        >
                          <View style={styles.occTop}>
                            <Text style={styles.occTime}>{s.label}</Text>
                            {s.extended ? <Text style={styles.extBadge}>Extended</Text> : null}
                            <View style={[styles.pill, { backgroundColor: pill.bg }]}>
                              <Text style={[styles.pillText, { color: pill.fg }]}>{pill.label}</Text>
                            </View>
                          </View>
                          <Text style={styles.meta}>
                            {s.booked}/{s.capacity} booked · {s.remaining} left
                            {s.pending ? ` · ${s.pending} to accept` : ''}
                            {s.accepted ? ` · ${s.accepted} accepted` : ''}
                          </Text>
                        </TouchableOpacity>
                        {s.can_extend ? (
                          <TouchableOpacity
                            style={styles.extendBtn}
                            onPress={() =>
                              setExtend({ slot_id: s.slot_id, date: d.date, label: s.label, end_time: s.end_time, newEnd: null })
                            }
                          >
                            <Icon name="time-outline" size={14} color={C.green} />
                            <Text style={styles.extendText}>Extend</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              ))}
            </>
          ) : null}
        </ScrollView>
      )}

      <VendorTabBar navigation={navigation} active="details" />

      {/* Add / edit slot */}
      <Modal visible={!!form} transparent animationType="slide" onRequestClose={() => setForm(null)}>
        <Pressable style={styles.backdrop} onPress={() => setForm(null)} />
        {form ? (
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.rowBetween}>
              <Text style={styles.sheetTitle}>{form.id ? 'Edit slot' : 'Add slot'}</Text>
              <TouchableOpacity onPress={() => setForm(null)} hitSlop={8}>
                <Icon name="close" size={22} color={C.ink} />
              </TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <View style={styles.timeRow}>
                <TouchableOpacity style={styles.timeBox} onPress={() => setPicker('start')}>
                  <Text style={styles.fieldLabel}>Starts</Text>
                  <Text style={styles.timeValue}>{time12(form.start)}</Text>
                </TouchableOpacity>
                <Icon name="arrow-forward" size={16} color={C.gray} />
                <TouchableOpacity style={styles.timeBox} onPress={() => setPicker('end')}>
                  <Text style={styles.fieldLabel}>Ends</Text>
                  <Text style={styles.timeValue}>{time12(form.end)}</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>Days</Text>
              <View style={styles.dayChips}>
                {DAY_SHORT.map((n, d) => {
                  const on = form.days.includes(d);
                  return (
                    <TouchableOpacity key={n} style={[styles.dayChip, on && styles.dayChipOn]} onPress={() => toggleDay(d)}>
                      <Text style={[styles.dayChipText, on && styles.dayChipTextOn]}>{n}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <NumField label="Max orders per slot" value={form.capacity} onChange={(v) => setForm((f) => ({ ...f, capacity: v }))} />
              <NumField
                label="Booking closes (minutes before the slot ends)"
                hint="Default 30. Customers can't book after this."
                value={form.cutoff}
                onChange={(v) => setForm((f) => ({ ...f, cutoff: v }))}
              />
              <NumField
                label="Customers can book up to (days ahead, today included)"
                hint="Default 7."
                value={form.advance}
                onChange={(v) => setForm((f) => ({ ...f, advance: v }))}
              />
              <NumField
                label="Grace period to extend after the slot ends (minutes)"
                hint="0 = a slot can only be extended before it ends."
                value={form.grace}
                onChange={(v) => setForm((f) => ({ ...f, grace: v }))}
              />

              <View style={[styles.rowBetween, styles.activeRow]}>
                <Text style={styles.fieldLabelInline}>Slot is on</Text>
                <Switch
                  value={form.is_active}
                  onValueChange={(v) => setForm((f) => ({ ...f, is_active: v }))}
                  trackColor={{ true: '#A7E3B4', false: '#D9D9D9' }}
                  thumbColor={form.is_active ? C.green : '#F4F4F4'}
                />
              </View>
            </ScrollView>
            <TouchableOpacity style={[styles.saveBtn, saving && styles.saveBtnOff]} onPress={save} disabled={saving}>
              {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.saveText}>Save slot</Text>}
            </TouchableOpacity>
          </View>
        ) : null}
        {picker === 'start' || picker === 'end' ? (
          <DateTimePicker
            value={toDate(form?.[picker])}
            mode="time"
            minuteInterval={5}
            onChange={(e, d) => {
              const which = picker;
              setPicker(null);
              if (d && e.type !== 'dismissed') setForm((f) => ({ ...f, [which]: fromDate(d) }));
            }}
          />
        ) : null}
      </Modal>

      {/* Extend one date's slot */}
      <Modal visible={!!extend} transparent animationType="slide" onRequestClose={() => setExtend(null)}>
        <Pressable style={styles.backdrop} onPress={() => setExtend(null)} />
        {extend ? (
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <View style={styles.rowBetween}>
              <Text style={styles.sheetTitle}>Extend slot</Text>
              <TouchableOpacity onPress={() => setExtend(null)} hitSlop={8}>
                <Icon name="close" size={22} color={C.ink} />
              </TouchableOpacity>
            </View>
            <Text style={styles.meta}>
              {dayLabel(extend.date, data?.today)} · {extend.label}
            </Text>
            <Text style={[styles.meta, styles.extendNote]}>
              Only this date changes. Customers who already booked keep their original time. New customers can book
              until the cutoff before the new end time. It can't run into your next slot.
            </Text>
            <TouchableOpacity style={styles.timeBoxWide} onPress={() => setPicker('extend')}>
              <Text style={styles.fieldLabel}>New end time</Text>
              <Text style={styles.timeValue}>{extend.newEnd ? time12(extend.newEnd) : 'Choose time'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBtn, (!extend.newEnd || saving) && styles.saveBtnOff]}
              onPress={saveExtend}
              disabled={!extend.newEnd || saving}
            >
              {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.saveText}>Extend</Text>}
            </TouchableOpacity>
          </View>
        ) : null}
        {picker === 'extend' && extend ? (
          <DateTimePicker
            value={toDate(extend.newEnd || extend.end_time)}
            mode="time"
            minuteInterval={5}
            onChange={(e, d) => {
              setPicker(null);
              if (d && e.type !== 'dismissed') setExtend((x) => ({ ...x, newEnd: fromDate(d) }));
            }}
          />
        ) : null}
      </Modal>
    </View>
  );
}

function NumField({ label, hint, value, onChange }) {
  return (
    <View style={styles.numField}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={(t) => onChange(t.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        maxLength={4}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  flex1: { flex: 1 },
  loading: { marginTop: 40 },
  scroll: { padding: 16, paddingBottom: 40 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },

  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: C.soft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  addText: { fontSize: 12, fontWeight: '700', color: C.green },

  note: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: C.soft,
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  noteWarn: { backgroundColor: '#FFFAEB' },
  noteText: { flex: 1, fontSize: 12, color: '#24543A', lineHeight: 17 },
  noteTextWarn: { color: '#93370D', fontWeight: '600' },

  sectionTitle: { fontSize: 13, fontWeight: '700', color: C.green, marginBottom: 10 },
  upcomingHead: { marginTop: 10 },
  emptyCard: {
    alignItems: 'center',
    gap: 8,
    backgroundColor: C.card,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#BFE5C8',
    borderRadius: 12,
    padding: 22,
    marginBottom: 14,
  },
  emptyText: { fontSize: 12.5, color: C.gray, textAlign: 'center' },

  card: {
    backgroundColor: C.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    padding: 14,
    marginBottom: 12,
    gap: 6,
  },
  cardOff: { opacity: 0.65 },
  slotTime: { fontSize: 15, fontWeight: '700', color: C.ink },
  meta: { fontSize: 12, color: C.gray, lineHeight: 17 },
  cardActions: { flexDirection: 'row', gap: 18, marginTop: 4 },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 2 },
  linkText: { fontSize: 12.5, fontWeight: '700', color: C.green },
  deleteText: { color: '#D32F2F' },

  dayBlock: {
    backgroundColor: C.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 14,
    paddingTop: 12,
    marginBottom: 12,
  },
  dayTitle: { fontSize: 13, fontWeight: '700', color: C.ink, marginBottom: 6 },
  occRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F2F2F2',
  },
  occTop: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 2 },
  occTime: { fontSize: 13.5, fontWeight: '700', color: C.ink },
  extBadge: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#5925DC',
    backgroundColor: '#F4F3FF',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  pill: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  pillText: { fontSize: 10.5, fontWeight: '800' },
  extendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    borderColor: '#BFE5C8',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  extendText: { fontSize: 12, fontWeight: '700', color: C.green },
  extendNote: { marginTop: 8 },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 16,
    maxHeight: '88%',
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: C.ink },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 14 },
  timeBox: { flex: 1, borderWidth: 1, borderColor: '#E3E3E3', borderRadius: 10, padding: 12 },
  timeBoxWide: { borderWidth: 1, borderColor: '#E3E3E3', borderRadius: 10, padding: 12, marginVertical: 14 },
  timeValue: { fontSize: 16, fontWeight: '700', color: C.ink },
  fieldLabel: { fontSize: 12, fontWeight: '600', color: '#4A4A4A', marginBottom: 6 },
  fieldLabelInline: { fontSize: 13, fontWeight: '600', color: C.ink },
  dayChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  dayChip: { borderWidth: 1, borderColor: '#DADADA', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  dayChipOn: { backgroundColor: C.green, borderColor: C.green },
  dayChipText: { fontSize: 12.5, fontWeight: '700', color: C.ink },
  dayChipTextOn: { color: '#FFFFFF' },
  numField: { marginBottom: 12 },
  input: {
    borderWidth: 1,
    borderColor: '#E3E3E3',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: C.ink,
  },
  hint: { fontSize: 11, color: '#8A8A8A', marginTop: 4 },
  activeRow: { marginBottom: 12 },
  saveBtn: { backgroundColor: C.green, borderRadius: 10, alignItems: 'center', paddingVertical: 13, marginTop: 6 },
  saveBtnOff: { opacity: 0.5 },
  saveText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
