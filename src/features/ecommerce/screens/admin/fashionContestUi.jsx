import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { format } from 'date-fns';
import { CONTEST_STATUS, ENTRY_STATUS, APPROVAL_STATUS } from '../../fashionContest';
import { showToast } from '../../toast';
import { ECOM } from '../../palette';

// Shared bits of the Fashion Contest admin screens (list / form / details).

export function StatusPill({ status, map = CONTEST_STATUS }) {
  const s = map[status] || { label: status || '-', color: '#6B6B6B', bg: '#F0F0F0' };
  return (
    <View style={[styles.pill, { backgroundColor: s.bg }]}>
      <Text style={[styles.pillText, { color: s.color }]}>{s.label}</Text>
    </View>
  );
}
export const ApprovalPill = (p) => <StatusPill {...p} map={APPROVAL_STATUS} />;

// Super Admin's reason, shown on a rejected contest.
export function RejectionNotice({ contest }) {
  if (contest?.approval_status !== 'rejected') return null;
  return (
    <View style={styles.rejectBox}>
      <Text style={styles.rejectTitle}>Rejected by Super Admin</Text>
      <Text style={styles.rejectText}>{contest.rejection_reason || 'No reason was given.'}</Text>
      <Text style={styles.rejectHint}>Edit the contest and save it to resubmit it for review.</Text>
    </View>
  );
}
export const EntryPill = (p) => <StatusPill {...p} map={ENTRY_STATUS} />;

export const fmtDate = (v) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? format(d, 'dd MMM yyyy') : '-';
};
export const fmtRange = (c) => `${fmtDate(c.start_date)} – ${fmtDate(c.end_date)}`;
// MySQL DATETIME the backend expects.
export const toSql = (d) => format(d, 'yyyy-MM-dd HH:mm:ss');

// A failed contest request just toasts its message (e.g. "Only the store admin can manage Fashion Contests").
export const handleContestError = (e) => showToast(e?.message || 'Something went wrong');

export function Field({ label, required, children }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={{ color: '#C62828' }}> *</Text> : null}
      </Text>
      {children}
    </View>
  );
}

export const styles = StyleSheet.create({
  rejectBox: { backgroundColor: '#FDECEC', borderRadius: 10, padding: 12, marginTop: 10 },
  rejectTitle: { color: '#C62828', fontWeight: '700', fontSize: 12.5 },
  rejectText: { color: '#7F1D1D', fontSize: 13, marginTop: 4, lineHeight: 18 },
  rejectHint: { color: '#6B7280', fontSize: 11.5, marginTop: 6 },
  pill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  pillText: { fontSize: 11, fontWeight: '700' },
  loginCard: {
    margin: 16,
    padding: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EEF0F3',
    alignItems: 'center',
  },
  loginTitle: { fontSize: 17, fontWeight: '700', color: ECOM.ink, marginTop: 8 },
  loginSub: { fontSize: 12.5, color: '#6B7280', textAlign: 'center', marginTop: 6, marginBottom: 14, lineHeight: 18 },
  input: {
    alignSelf: 'stretch',
    borderWidth: 1,
    borderColor: '#DADDE2',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: ECOM.ink,
    backgroundColor: '#FFFFFF',
    marginBottom: 10,
  },
  primaryBtn: {
    alignSelf: 'stretch',
    backgroundColor: ECOM.primary,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  field: { marginBottom: 14 },
  label: { fontSize: 12.5, fontWeight: '600', color: '#4B5563', marginBottom: 6 },
});
