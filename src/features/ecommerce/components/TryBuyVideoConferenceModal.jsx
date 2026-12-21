import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Pressable,
  Linking,
  Platform,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import DateTimePicker from '@react-native-community/datetimepicker';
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
//
// Furniture rental (optional props, all off by default so the Try & Buy flow is unchanged):
//   pickTime  the customer picks the date and time here instead of using a cart slot
//   purpose   sent to POST /vendors/:id/meetings ('rental' lets a shopper book with a Furniture seller)
//   titlePrefix / itemIcon / itemsLabel  wording and icon for the call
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
  pickTime = false,
  onViewCalls,
  purpose,
  titlePrefix = 'Try & Buy video call',
  itemIcon = 'shirt-outline',
  itemsLabel = 'in your cart',
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [picked, setPicked] = useState(defaultCallTime);
  const [pickerMode, setPickerMode] = useState(null); // 'date' | 'time' | null

  useEffect(() => {
    if (visible) {
      setBusy(false);
      setResult(null);
      setPicked(defaultCallTime());
      setPickerMode(null);
    }
  }, [visible]);

  const onPick = (event, value) => {
    if (Platform.OS !== 'ios') setPickerMode(null);
    if (event?.type === 'dismissed' || !value) return;
    setPicked((cur) => {
      const next = new Date(cur);
      if (pickerMode === 'date') next.setFullYear(value.getFullYear(), value.getMonth(), value.getDate());
      else next.setHours(value.getHours(), value.getMinutes(), 0, 0);
      return next;
    });
  };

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
    if (pickTime) {
      return {
        title: `${titlePrefix} – ${sellerName}`,
        description: productNames.length ? `Items to see: ${productNames.slice(0, 6).join(', ')}` : '',
        attendees: email ? [email] : [],
        duration: 30,
        startIso: picked.toISOString(),
        when: `${picked.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}, ${picked.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`,
      };
    }
    return {
      title: `${titlePrefix} – ${sellerName}`,
      description: productNames.length
        ? `Items to see: ${productNames.slice(0, 6).join(', ')}`
        : '',
      attendees: email ? [email] : [],
      duration: a != null && b != null && b > a ? b - a : 30,
      startIso,
      when: slot ? `${dayLabel(slot.date, today)}, ${slot.label}` : '',
    };
  }, [slot, sellerName, productNames, email, today, pickTime, picked, titlePrefix]);

  const book = async () => {
    if (pickTime && picked.getTime() < Date.now() + 60000) {
      showToast('Choose a time in the future');
      return;
    }
    setBusy(true);
    try {
      const r = await tryBuyApi.createMeeting(vendorId, {
        title: details.title,
        ...(details.description ? { description: details.description } : {}),
        attendees: details.attendees,
        ...(details.startIso ? { start_time: details.startIso } : {}),
        duration_minutes: details.duration,
        ...(purpose ? { purpose } : {}),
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
                {details.when ? `${details.when}. ` : ''}
                {pickTime
                  ? details.attendees.length
                    ? 'A calendar invite was sent to your email. Join with the link below at the scheduled time.'
                    : 'Join with the link below at the scheduled time.'
                  : "You can join the call from Your orders / My bookings when it's time."}
              </Text>
            </View>
            {pickTime ? (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => Linking.openURL(result.link).catch(() => showToast('Could not open the link'))}
                activeOpacity={0.9}
              >
                <Icon name="videocam" size={18} color="#FFFFFF" />
                <Text style={styles.primaryText}>Join video call</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={pickTime ? [styles.outlineBtn, styles.doneBtn] : styles.primaryBtn}
              onPress={close}
              activeOpacity={0.9}
            >
              <Text style={pickTime ? styles.outlineText : styles.primaryText}>{pickTime ? 'Done' : 'View my bookings'}</Text>
            </TouchableOpacity>
            {pickTime && onViewCalls ? (
              <TouchableOpacity style={styles.viewCallsLink} onPress={onViewCalls} activeOpacity={0.7}>
                <Text style={styles.viewCallsText}>View my video calls</Text>
              </TouchableOpacity>
            ) : null}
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
              {pickTime ? (
                <>
                  <TouchableOpacity activeOpacity={0.7} onPress={() => setPickerMode('date')}>
                    <Row
                      icon="calendar-outline"
                      label="Date"
                      value={picked.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity activeOpacity={0.7} onPress={() => setPickerMode('time')}>
                    <Row
                      icon="alarm-outline"
                      label="Time"
                      value={picked.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}
                    />
                  </TouchableOpacity>
                </>
              ) : (
                <Row icon="calendar-outline" label="Slot" value={details.when} />
              )}
              <Row icon="time-outline" label="Duration" value={`${details.duration} minutes`} />
              {details.attendees.length ? (
                <Row icon="mail-outline" label="Invite sent to" value={details.attendees.join(', ')} />
              ) : null}
              {productNames.length ? (
                <Row
                  icon={itemIcon}
                  label="Items"
                  value={`${productNames.length} ${productNames.length === 1 ? 'item' : 'items'} ${itemsLabel}`}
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
        {pickerMode ? (
          <DateTimePicker
            value={picked}
            mode={pickerMode}
            minimumDate={pickerMode === 'date' ? new Date() : undefined}
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={onPick}
          />
        ) : null}
      </View>
    </Modal>
  );
}

// Tomorrow, 11:00 -- where the date / time pickers start.
function defaultCallTime() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(11, 0, 0, 0);
  return d;
}

function Row({ icon, label, value, last }) {
  return (
    <View style={[styles.detailRow, !last && styles.detailLine]}>
      <Icon name={icon} size={17} color="#77736D" />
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
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#EAE3D8', marginBottom: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: TRY_COLORS.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 17, fontWeight: '700', color: '#262522' },
  sub: { fontSize: 12.5, color: '#77736D', marginTop: 3, lineHeight: 17 },
  card: {
    marginTop: 14,
    marginBottom: 16,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#F4ECDD',
    borderWidth: 1,
    borderColor: TRY_COLORS.border,
  },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11 },
  detailLine: { borderBottomWidth: 1, borderBottomColor: '#F4ECDD' },
  detailLabel: { fontSize: 12.5, color: '#77736D', width: 92 },
  detailValue: { flex: 1, fontSize: 13.5, fontWeight: '600', color: '#262522', textAlign: 'right' },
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
  doneBtn: { flex: 0, marginTop: 10 },
  viewCallsLink: { alignSelf: 'center', paddingVertical: 12 },
  viewCallsText: { fontSize: 13.5, fontWeight: '600', color: TRY_COLORS.main, textDecorationLine: 'underline' },
  successWrap: { alignItems: 'center', paddingVertical: 10 },
  successIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#4E7D5B',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  successSub: { fontSize: 13, color: '#77736D', textAlign: 'center', marginTop: 6, lineHeight: 18 },
});
