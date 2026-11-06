import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { format, isToday, isYesterday } from 'date-fns';
import { STATUS } from '../../../../api/endpoints/notifications';

// Shared bits of the store notification screens (2026-11-06).

export const STATUS_UI = {
  [STATUS.SCHEDULED]: { label: 'Scheduled', color: '#2F6FDB', bg: '#EAF1FC' },
  [STATUS.SENDING]: { label: 'Sending', color: '#D9730D', bg: '#FFF3E0' },
  [STATUS.SENT]: { label: 'Sent', color: '#2E7D32', bg: '#EAF8EE' },
  [STATUS.CANCELLED]: { label: 'Cancelled', color: '#6B6B6B', bg: '#F0F0F0' },
  [STATUS.FAILED]: { label: 'Failed', color: '#C62828', bg: '#FDECEC' },
};

export const AUDIENCE_LABEL = { all: 'All customers', active: 'Active customers', selected: 'Selected customers' };

export const ACTION_LABEL = { store: 'Opens the store', product: 'Opens a product', category: 'Opens a category' };

export function StatusChip({ status }) {
  const s = STATUS_UI[status] || STATUS_UI[STATUS.SENT];
  return (
    <View style={[styles.chip, { backgroundColor: s.bg }]}>
      <Text style={[styles.chipText, { color: s.color }]}>{s.label}</Text>
    </View>
  );
}

// The backend sends epoch seconds (UNIX_TIMESTAMP), so this never depends on the DB time zone.
export function formatTs(ts, { withYear = false } = {}) {
  if (!ts) return '';
  const d = new Date(Number(ts) * 1000);
  if (isToday(d)) return `Today, ${format(d, 'h:mm a')}`;
  if (isYesterday(d)) return `Yesterday, ${format(d, 'h:mm a')}`;
  return format(d, withYear ? 'dd MMM yyyy, h:mm a' : 'dd MMM, h:mm a');
}

// "Sent Today, 4:10 PM" / "Scheduled for 12 Nov, 9:00 AM" / "Cancelled".
export function whenLine(n) {
  if (n.status === STATUS.SCHEDULED) return `Scheduled for ${formatTs(n.scheduled_ts)}`;
  if (n.status === STATUS.CANCELLED) return n.status_note || 'Cancelled';
  if (n.status === STATUS.SENDING) return 'Sending now…';
  return `Sent ${formatTs(n.sent_ts || n.scheduled_ts)}`;
}

const styles = StyleSheet.create({
  chip: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  chipText: { fontSize: 11, fontWeight: '600' },
});
