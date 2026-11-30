import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Pressable,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as tryBuyApi from '../../../api/endpoints/tryBuy';
import { TRY_COLORS } from './TryAtHomeCard';
import { showToast } from '../toast';
import { dayLabel } from '../tryBuySlots';

const toMin = t => {
  const [h, m] = String(t || '').split(':');
  const v = Number(h) * 60 + Number(m || 0);
  return Number.isFinite(v) ? v : null;
};

// Video Conference booking from the Try & Buy cart. The customer fills nothing in: the title,
// slot (start time + length), invitee and notes are all taken from the cart and shown here to
// confirm. "Yes, book" creates the Google Meet link (POST /vendors/:id/meetings), places the Try & Buy
// booking through onBook(link) and then shows the link (Join / Share / Copy).
export default function TryBuyVideoConferenceModal({
  visible,
  onClose,
  onBook,
  vendorId,
  sellerName,
  slot,
  today,
  productNames = [],
  email,
  bottomInset = 16,
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (visible) {
      setBusy(false);
      setResult(null);
    }
  }, [visible]);

  const details = useMemo(() => {
    const a = toMin(slot?.start_time);
    const b = toMin(slot?.end_time);
    let startIso = null;
    if (slot?.date && slot?.start_time) {
      const [y, mo, d] = slot.date.split('-').map(Number);
      const [h, mi] = slot.start_time.split(':').map(Number);
      const dt = new Date(y, mo - 1, d, h, mi || 0, 0);
      if (!Number.isNaN(dt.getTime())) startIso = dt.toISOString();
    }
    return {
      title: `Try & Buy video call – ${sellerName}`,
      description: productNames.length
        ? `Items to see: ${productNames.slice(0, 6).join(', ')}`
        : '',
      attendees: email ? [email] : [],
      duration: a != null && b != null && b > a ? b - a : 30,
      startIso,
      when: slot ? `${dayLabel(slot.date, today)}, ${slot.label}` : '',
    };
  }, [slot, sellerName, productNames, email, today]);

  const book = async () => {
    setBusy(true);
    try {
      const r = await tryBuyApi.createMeeting(vendorId, {
        title: details.title,
        ...(details.description ? { description: details.description } : {}),
        attendees: details.attendees,
        ...(details.startIso ? { start_time: details.startIso } : {}),
        duration_minutes: details.duration,
      });
      const link = r?.data?.hangoutLink;
      if (!link) throw new Error('The meeting was created but no link came back');
      // Place the Try & Buy booking with the link; if that fails the parent shows why and no link sheet opens.
      if (onBook && !(await onBook(link))) return;
      setResult({ link });
    } catch (e) {
      showToast(e.message || 'Could not book the video conference');
    } finally {
      setBusy(false);
    }
  };

  const close = () => (busy ? null : onClose(!!result));

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} />
      <View style={[styles.sheet, { paddingBottom: Math.max(bottomInset, 16) }]}>
        <View style={styles.grabber} />
        {result ? (
          <>
            <View style={styles.successWrap}>
              <View style={styles.successIcon}>
                <Icon name="checkmark" size={34} color="#FFFFFF" />
              </View>
              <Text style={styles.title}>Video conference booked successfully</Text>
              <Text style={styles.successSub}>
                {details.when ? `${details.when}. ` : ''}You can join the call from Your orders / My bookings when it's time.
              </Text>
            </View>
            <TouchableOpacity style={styles.primaryBtn} onPress={close} activeOpacity={0.9}>
              <Text style={styles.primaryText}>View my bookings</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <View style={styles.head}>
              <View style={styles.headIcon}>
                <Icon name="videocam-outline" size={22} color={TRY_COLORS.main} />
              </View>
              <View style={styles.flex1}>
                <Text style={styles.title}>Book a video conference?</Text>
                <Text style={styles.sub}>
                  See the items live with {sellerName}. We'll create a link for the call.
                </Text>
              </View>
            </View>
            <View style={styles.card}>
              <Row icon="storefront-outline" label="Seller" value={sellerName} />
              <Row icon="calendar-outline" label="Slot" value={details.when} />
              <Row icon="time-outline" label="Duration" value={`${details.duration} minutes`} />
              {details.attendees.length ? (
                <Row icon="mail-outline" label="Invite sent to" value={details.attendees.join(', ')} />
              ) : null}
              {productNames.length ? (
                <Row
                  icon="shirt-outline"
                  label="Items"
                  value={`${productNames.length} ${productNames.length === 1 ? 'item' : 'items'} in your cart`}
                  last
                />
              ) : null}
            </View>
            <View style={styles.row}>
              <TouchableOpacity style={styles.outlineBtn} onPress={close} disabled={busy} activeOpacity={0.85}>
                <Text style={styles.outlineText}>No</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexBtn, busy && styles.off]}
                onPress={book}
                disabled={busy}
                activeOpacity={0.9}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryText}>Yes, book</Text>
                )}
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

function Row({ icon, label, value, last }) {
  return (
    <View style={[styles.detailRow, !last && styles.detailLine]}>
      <Icon name={icon} size={17} color="#5A5A5A" />
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 8,
  },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#D9D9D9', marginBottom: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: TRY_COLORS.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 17, fontWeight: '700', color: '#1A1A1A' },
  sub: { fontSize: 12.5, color: '#7A7A7A', marginTop: 3, lineHeight: 17 },
  card: {
    marginTop: 14,
    marginBottom: 16,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#F8F6FC',
    borderWidth: 1,
    borderColor: TRY_COLORS.border,
  },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11 },
  detailLine: { borderBottomWidth: 1, borderBottomColor: '#ECE6F6' },
  detailLabel: { fontSize: 12.5, color: '#6B6B6B', width: 92 },
  detailValue: { flex: 1, fontSize: 13.5, fontWeight: '600', color: '#1A1A1A', textAlign: 'right' },
  row: { flexDirection: 'row', gap: 10 },
  outlineBtn: {
    flex: 1,
    height: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: TRY_COLORS.main,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  outlineText: { fontSize: 14.5, fontWeight: '700', color: TRY_COLORS.main },
  primaryBtn: {
    height: 48,
    borderRadius: 10,
    backgroundColor: TRY_COLORS.main,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  flexBtn: { flex: 1.4, marginTop: 0 },
  primaryText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  off: { opacity: 0.6 },
  successWrap: { alignItems: 'center', paddingVertical: 10 },
  successIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#2E9E4F',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  successSub: { fontSize: 13, color: '#6B6B6B', textAlign: 'center', marginTop: 6, lineHeight: 18 },
});
