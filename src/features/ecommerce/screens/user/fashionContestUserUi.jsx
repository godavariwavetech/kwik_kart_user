import React from 'react';
import { View, Text, TouchableOpacity, StatusBar, StyleSheet, Share } from 'react-native';
import { contestShareUrl } from '../../../../lib/share';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { format, differenceInCalendarDays } from 'date-fns';
import { CONTEST_PURPLE } from '../../components/FashionContestCard';
import { CONTEST_STATUS } from '../../fashionContest';

// Shared bits of the customer Fashion Contest screens (purple, after the Fashion Star reference).
export const PURPLE = CONTEST_PURPLE;
export const PURPLE_SOFT = '#F3E6EA';

// Where a customer's entry is on its way to being live -- a step tracker (Try & Buy has the longest
// road: booked -> delivered -> photo uploaded -> live). `request` is the entry's Try & Buy request
// from GET /ecommerce/try-buy/requests (status + order_status 5 = delivered), when there is one.
export function entrySteps(entry, request) {
  const photoIn = entry.status !== 'awaiting_photo';
  if (entry.source_module === 'try_and_buy') {
    const delivered = request ? request.status === 'accepted' && request.order_status === 5 : photoIn;
    return [
      { label: 'Booked', done: true },
      { label: 'Delivered', done: delivered || photoIn },
      { label: 'Photo uploaded', done: photoIn },
      { label: entry.status === 'rejected' ? 'Not approved' : 'Live', done: entry.status === 'approved', bad: entry.status === 'rejected' },
    ];
  }
  return [
    { label: 'Submitted', done: true },
    { label: 'Store review', done: entry.status === 'approved' || entry.status === 'rejected' },
    { label: entry.status === 'rejected' ? 'Not approved' : 'Live', done: entry.status === 'approved', bad: entry.status === 'rejected' },
  ];
}

export function entryHint(entry, request) {
  if (entry.source_module !== 'try_and_buy' || entry.status !== 'awaiting_photo') return null;
  const delivered = request && request.status === 'accepted' && request.order_status === 5;
  return delivered
    ? 'Delivered! Wear it and upload your photo to become a participant.'
    : "Once your product is delivered, wear it and upload your photo. You'll be a participant after that.";
}

export function EntryProgress({ entry, request }) {
  const steps = entrySteps(entry, request);
  const current = steps.findIndex((s) => !s.done); // the step in progress (-1 = all done)
  return (
    <View style={progressStyles.row}>
      {steps.map((s, i) => {
        const active = i === current;
        const color = s.bad ? '#B3402F' : s.done ? '#4E7D5B' : active ? PURPLE : '#B3A6A1';
        const nextOn = steps[i + 1] && (steps[i + 1].done || i + 1 === current);
        return (
          <View key={s.label} style={progressStyles.step}>
            <View style={progressStyles.top}>
              <View style={[progressStyles.line, i === 0 && progressStyles.none, { backgroundColor: s.done || active ? color : '#EADFD0' }]} />
              <View style={[progressStyles.dot, { borderColor: color, backgroundColor: s.done || s.bad ? color : '#FFFFFF' }]}>
                {s.done ? <Icon name="checkmark" size={11} color="#FFFFFF" /> : s.bad ? <Icon name="close" size={11} color="#FFFFFF" /> : null}
              </View>
              <View style={[progressStyles.line, i === steps.length - 1 && progressStyles.none, { backgroundColor: nextOn ? color : '#EADFD0' }]} />
            </View>
            <Text style={[progressStyles.label, { color: s.done || active ? '#641E32' : '#B3A6A1', fontWeight: active ? '800' : '600' }]} numberOfLines={2}>
              {s.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
const progressStyles = StyleSheet.create({
  row: { flexDirection: 'row', marginTop: 12 },
  step: { flex: 1, alignItems: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', width: '100%' },
  line: { flex: 1, height: 3, borderRadius: 2 },
  none: { opacity: 0 },
  dot: { width: 20, height: 20, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11, textAlign: 'center', marginTop: 5, paddingHorizontal: 2 },
});

export function PurpleHeader({ title, subtitle }) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
      <StatusBar barStyle="light-content" backgroundColor={PURPLE} />
      <TouchableOpacity style={styles.back} activeOpacity={0.8} onPress={() => navigation.goBack()}>
        <Icon name="arrow-back" size={24} color="#FFFFFF" />
      </TouchableOpacity>
      <View style={styles.titleCol}>
        <Text style={styles.headerTitle}>{title}</Text>
        {subtitle ? <Text style={styles.headerSub}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

// White header with a round back button -- the look of the redesigned participate screens.
export function LightHeader({ title, subtitle, onBack }) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.lhead, { paddingTop: insets.top + 12 }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <TouchableOpacity style={styles.lback} activeOpacity={0.8} onPress={onBack || (() => navigation.goBack())}>
        <Icon name="chevron-back" size={22} color="#2B1A1F" />
      </TouchableOpacity>
      <View style={styles.titleCol}>
        <Text style={styles.lTitle}>{title}</Text>
        {subtitle ? <Text style={styles.lSub} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

export function StatusChip({ status, dot = false, large = false }) {
  const s = CONTEST_STATUS[status] || { label: status, color: '#7D6F70', bg: '#EEE4D6' };
  return (
    <View style={[styles.chip, { backgroundColor: s.bg }, dot && styles.chipDot]}>
      {dot ? <View style={[styles.dotMark, { backgroundColor: s.color }]} /> : null}
      <Text style={[styles.chipText, { color: s.color }, large && styles.chipTextLg]}>{s.label}</Text>
    </View>
  );
}

// Share an entry's voting link (opens the app on the voting screen, or the Play Store first).
export async function shareEntry(entryCode, contestTitle) {
  try {
    await Share.share({
      message: `Vote for my look in the ${contestTitle || 'Fashion Contest'}! 👗\n${contestShareUrl(entryCode)}`,
    });
  } catch (e) {}
}

const valid = (v) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};
export const fmtDate = (v) => (valid(v) ? format(valid(v), 'dd MMM yyyy') : '-');
export const fmtRange = (c) => `${fmtDate(c.start_date)} – ${fmtDate(c.end_date)}`;

// "Ends in 3 days" / "Starts in 2 days" / "Ends today" for the live / upcoming contests.
export function timeLine(c) {
  const end = valid(c.end_date);
  const start = valid(c.start_date);
  if (c.status === 'active' && end) {
    const d = differenceInCalendarDays(end, new Date());
    return d < 0 ? 'Ending soon' : d === 0 ? 'Ends today' : `Ends in ${d} day${d === 1 ? '' : 's'}`;
  }
  if (c.status === 'upcoming' && start) {
    const d = differenceInCalendarDays(start, new Date());
    return d <= 0 ? 'Starting soon' : `Starts in ${d} day${d === 1 ? '' : 's'}`;
  }
  return null;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 16, backgroundColor: PURPLE },
  back: { marginRight: 12 },
  titleCol: { flex: 1 },
  lhead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12, backgroundColor: '#FFFFFF' },
  lback: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: '#EADFD0', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  lTitle: { fontSize: 18, fontWeight: '700', color: '#2B1A1F' },
  lSub: { fontSize: 12, color: '#7D6F70', marginTop: 1 },
  headerTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  headerSub: { color: '#F3E6EA', fontSize: 12, marginTop: 2 },
  chip: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  chipText: { fontSize: 11, fontWeight: '700' },
  chipTextLg: { fontSize: 14.5 },
  chipDot: { flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6 },
  dotMark: { width: 8, height: 8, borderRadius: 4 },
});
