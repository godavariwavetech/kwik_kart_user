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
export const PURPLE_SOFT = '#F1EBFF';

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

export function StatusChip({ status }) {
  const s = CONTEST_STATUS[status] || { label: status, color: '#6B6B6B', bg: '#F0F0F0' };
  return (
    <View style={[styles.chip, { backgroundColor: s.bg }]}>
      <Text style={[styles.chipText, { color: s.color }]}>{s.label}</Text>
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
  headerTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  headerSub: { color: '#E4DAFF', fontSize: 12, marginTop: 2 },
  chip: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  chipText: { fontSize: 11, fontWeight: '700' },
});
