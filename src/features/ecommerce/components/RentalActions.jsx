import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import RazorpayCheckout from 'react-native-razorpay';
import * as rentalApi from '../../../api/endpoints/rental';
import { showToast } from '../toast';
import { ECOM } from '../palette';
import { formatRupees, tenureLabel } from './RentSelectSheet';

// Rental quick actions (2026-12-11): Return / Cancel / Upgrade / Extend on a Rental Orders card
// and on Rental Details. Everything comes from the backend's rental lifecycle
// (kwikkart_backend docs/specs/2026-12-23-rental-lifecycle.md):
//   - which actions show = GET /ecommerce/rentals/:id -> actions (upgrade is always false there:
//     Phase 2, not built, so it never shows);
//   - every amount = POST /ecommerce/rentals/:id/quote, shown before the customer confirms;
//   - a request (cancel / return / extend) is made with the rental's own id, then the card reloads.
// Both screens use this one component, so the logic lives in one place.

const ACTIONS = [
  { key: 'return', label: 'Return', icon: 'keyboard-return' },
  { key: 'cancel', label: 'Cancel', icon: 'close-circle-outline' },
  { key: 'upgrade', label: 'Upgrade', icon: 'arrow-up-bold-circle-outline' },
  { key: 'extend', label: 'Extend', icon: 'calendar-plus' },
];

const REASON_LABEL = {
  relocating: 'Relocating',
  no_longer_needed: 'No longer needed',
  buying_own: 'Buying my own',
  quality_issue: 'Quality issue',
  financial: 'Financial reasons',
  tenure_completed: 'Rental period completed',
  damaged_or_faulty: 'Damaged or faulty',
  upgrade_elsewhere: 'Upgrading elsewhere',
  other: 'Other',
};
const reasonLabel = (c) => REASON_LABEL[c] || String(c).replace(/_/g, ' ');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDate = (v) => {
  if (!v) return '—';
  const [y, m, d] = String(v).slice(0, 10).split('-').map(Number);
  return y && m && d ? `${d} ${MONTHS[m - 1]} ${y}` : String(v);
};
const money = (n) => formatRupees(Math.abs(Number(n) || 0));

// A clean message for any failure: the server's own message for a 4xx (they are written for
// customers), a generic one for network errors / 5xx -- never a raw error dump.
const errorText = (e, fallback) => {
  if (e?.status === 401) return 'Your session has expired. Please log in again.';
  if (e?.status && e.status < 500 && e.message) return e.message;
  return fallback || 'Something went wrong. Please check your connection and try again.';
};

// What an open request means for the customer, in place of the action buttons.
function requestLine(req) {
  const what = req.type === 'cancel' ? 'Cancellation' : req.type === 'return' ? 'Return' : 'Extension';
  if (req.status === 'pending') return `${what} requested · waiting for the store`;
  if (req.type === 'extend' && req.payment_method === 'cod') {
    return `Extension approved · pay ${money(req.amount)} to the store`;
  }
  if (req.type === 'extend') return `Extension approved · pay ${money(req.amount)} to confirm`;
  return `${what} approved · pickup will be scheduled`;
}

export default function RentalActions({ rental, onChanged, style }) {
  const [detail, setDetail] = useState(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState(null); // 'cancel' | 'return' | 'extend'
  const [paying, setPaying] = useState(false);
  const payingRef = useRef(false);
  const rentalId = rental?.id;
  const active = rental?.status === 'active';

  const load = useCallback(() => {
    if (!rentalId || !active) return Promise.resolve();
    setFailed(false);
    return rentalApi
      .rentalDetail(rentalId)
      .then((res) => setDetail(res.data))
      .catch(() => setFailed(true));
  }, [rentalId, active]);

  useEffect(() => {
    load();
  }, [load, rental?.end_date, rental?.status]);

  // Done (or refused because something changed): reload this rental and let the screen refresh.
  const changed = useCallback(() => {
    load();
    onChanged?.();
  }, [load, onChanged]);

  // Online extension, once approved: the backend's Razorpay order -> checkout -> server confirm.
  // The end date only moves when the server confirms the payment.
  const payExtension = useCallback(
    async (req) => {
      if (payingRef.current) return;
      payingRef.current = true;
      setPaying(true);
      try {
        const p = (await rentalApi.payRentalRequest(req.id)).data;
        let paid;
        try {
          paid = await RazorpayCheckout.open({
            key: p.key_id,
            order_id: p.rzp_order_id,
            amount: Math.round(Number(p.amount) * 100), // rupees -> paise
            currency: p.currency || 'INR',
            name: 'Kwikkart',
            description: `Rental extension · ${tenureLabel(req.extension_months)}`,
            theme: { color: ECOM.primary },
          });
        } catch (err) {
          const cancelled = err?.code === 0 || /cancel/i.test(err?.description || err?.message || '');
          showToast(cancelled ? 'Payment cancelled. Your rental was not extended.' : 'Payment failed. Your rental was not extended.');
          return;
        }
        try {
          const r = (await rentalApi.confirmRentalPayment(req.id, {
            razorpay_order_id: paid.razorpay_order_id || p.rzp_order_id,
            razorpay_payment_id: paid.razorpay_payment_id,
            razorpay_signature: paid.razorpay_signature,
          })).data;
          showToast(r.new_end_date ? `Rental extended. New end date: ${fmtDate(r.new_end_date)}` : 'Payment received. Rental extended.');
        } catch (e) {
          showToast(
            e?.status && e.status < 500
              ? errorText(e)
              : 'Payment received. Your new end date will show once it is confirmed.',
          );
        }
      } catch (e) {
        showToast(errorText(e, 'Could not start the payment. Please try again.'));
      } finally {
        payingRef.current = false;
        setPaying(false);
        changed();
      }
    },
    [changed],
  );

  if (!active || !rentalId) return null;
  if (!detail) {
    return failed ? (
      <TouchableOpacity style={[styles.wrap, style]} onPress={load} activeOpacity={0.7}>
        <Text style={styles.retry}>Could not load rental actions. Tap to retry.</Text>
      </TouchableOpacity>
    ) : (
      <View style={[styles.wrap, style]}>
        <ActivityIndicator size="small" color={ECOM.primary} />
      </View>
    );
  }

  const open = detail.open_request;
  const allowed = ACTIONS.filter((a) => detail.actions?.[a.key]);
  // Extend / Upgrade the server does not allow right now are shown greyed out with a note
  // (2026-12-11); Return / Cancel still show only when allowed.
  const GREYABLE = ['extend', 'upgrade'];
  const shown = ACTIONS.filter((a) => detail.actions?.[a.key] || GREYABLE.includes(a.key));
  const extendReason = (detail.extension_options || []).find((o) => !o.available && o.reason)?.reason;
  const notes = [
    !detail.actions?.extend
      ? `Extend: ${
          extendReason
            ? extendReason.replace(/\d{4}-\d{2}-\d{2}/g, (d) => fmtDate(d))
            : 'Extension is not available for this rental.'
        }`
      : null,
    !detail.actions?.upgrade ? 'Upgrade: coming soon.' : null,
  ].filter(Boolean);

  return (
    <View style={[styles.wrap, style]}>
      {open ? (
        <View style={styles.requestBox}>
          <MaterialCommunityIcons name="progress-clock" size={16} color={ECOM.primary} />
          <Text style={styles.requestText}>{requestLine(open)}</Text>
          {open.type === 'extend' && open.status === 'approved' && open.payment_method === 'online' ? (
            <TouchableOpacity
              style={[styles.payBtn, paying && styles.btnOff]}
              disabled={paying}
              onPress={() => payExtension(open)}
              activeOpacity={0.8}
            >
              {paying ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.payText}>Pay</Text>}
            </TouchableOpacity>
          ) : null}
        </View>
      ) : shown.length ? (
        <>
          <View style={styles.row}>
            {shown.map((a) => {
              const off = !allowed.includes(a);
              return (
                <TouchableOpacity
                  key={a.key}
                  style={[
                    styles.actionBtn,
                    a.key === 'cancel' && styles.actionBtnDanger,
                    off && styles.actionBtnGrey,
                    paying && styles.btnOff,
                  ]}
                  disabled={off || paying || !!mode}
                  onPress={() => setMode(a.key)}
                  activeOpacity={0.75}
                >
                  <MaterialCommunityIcons
                    name={a.icon}
                    size={14}
                    color={off ? GREY : a.key === 'cancel' ? DANGER : ECOM.primary}
                  />
                  <Text style={[styles.actionText, a.key === 'cancel' && styles.actionTextDanger, off && styles.actionTextGrey]}>
                    {a.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {notes.map((n) => (
            <Text key={n} style={styles.greyNote}>
              {n}
            </Text>
          ))}
        </>
      ) : null}

      {mode ? (
        <RentalActionSheet
          mode={mode}
          rentalId={rentalId}
          detail={detail}
          onClose={() => setMode(null)}
          onDone={(result) => {
            setMode(null);
            changed();
            if (result?.payRequest) payExtension(result.payRequest);
          }}
          onStale={() => {
            setMode(null);
            changed();
          }}
        />
      ) : null}
    </View>
  );
}

// The confirm sheet for one action: the server's charges first, then the request.
function RentalActionSheet({ mode, rentalId, detail, onClose, onDone, onStale }) {
  const insets = useSafeAreaInsets();
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState(null);
  const [months, setMonths] = useState(null);
  const [method, setMethod] = useState('online');
  const [reason, setReason] = useState(null);
  const [reasonText, setReasonText] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const seq = useRef(0);

  const options = (detail.extension_options || []).filter((o) => o.available);
  const reasons = (detail.reasons && detail.reasons[mode]) || [];
  const rental = detail.rental || {};

  // Price it on the server: cancel / return on open, extend once a period is picked.
  useEffect(() => {
    if (mode === 'extend' && !months) return;
    const s = ++seq.current;
    setQuote(null);
    setQuoteError(null);
    rentalApi
      .rentalQuote(rentalId, mode === 'extend' ? { type: 'extend', months } : { type: mode })
      .then((r) => s === seq.current && setQuote(r.data))
      .catch((e) => s === seq.current && setQuoteError(errorText(e, 'Could not load the charges. Please try again.')));
  }, [mode, months, rentalId]);

  const reasonOk = mode === 'extend' || (mode === 'cancel' ? !!reason : true);
  const otherOk = reason !== 'other' || reasonText.trim().length > 0;
  const canSubmit = !!quote && !busy && reasonOk && otherOk;

  const submit = async () => {
    if (!canSubmit || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      if (mode === 'extend') {
        const r = (await rentalApi.extendRental(rentalId, months, method)).data;
        const req = r.request;
        if (req?.status === 'approved' && method === 'online') return onDone({ payRequest: req });
        showToast(
          req?.status === 'pending'
            ? 'Extension requested. The store will review it.'
            : 'Extension requested. Pay the store on collection to confirm it.',
        );
        return onDone();
      }
      const body = {
        ...(reason ? { reason } : {}),
        ...(reason === 'other' ? { reason_text: reasonText.trim() } : {}),
      };
      if (mode === 'cancel') await rentalApi.cancelRental(rentalId, body);
      else await rentalApi.returnRental(rentalId, body);
      showToast(
        mode === 'cancel'
          ? 'Cancellation requested. The store will schedule the pickup.'
          : 'Return requested. The store will schedule the pickup.',
      );
      return onDone();
    } catch (e) {
      showToast(errorText(e));
      // The rental moved on under us (request already open, no longer active, window passed...):
      // close and reload so the card shows what is allowed now.
      if (e?.status && e.status < 500 && e?.payload?.code) onStale();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const title = mode === 'cancel' ? 'Cancel Rental?' : mode === 'return' ? 'Return Rental' : 'Extend Rental';

  return (
    <Modal visible transparent animationType="slide" onRequestClose={busy ? undefined : onClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={busy ? undefined : onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.sheetHeader}>
          <View style={styles.flex}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Text style={styles.sheetSub} numberOfLines={2}>
              {rental.product_name}
              {rental.variant_name ? ` - ${rental.variant_name}` : ''} · #{rental.order_number}
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} disabled={busy} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Icon name="close" size={24} color="#1A1A1A" />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled">
          {mode === 'cancel' ? (
            <Text style={styles.lead}>Are you sure you want to cancel this rental?</Text>
          ) : null}

          {mode === 'extend' ? (
            <>
              <Line label="Current End Date" value={fmtDate(rental.end_date)} />
              <Text style={styles.section}>Select Extension</Text>
              {options.length ? (
                options.map((o) => (
                  <Choice
                    key={o.months}
                    selected={months === o.months}
                    onPress={() => setMonths(o.months)}
                    label={tenureLabel(o.months)}
                    sub={o.monthly_rent != null ? `${formatRupees(o.monthly_rent)}/month` : null}
                  />
                ))
              ) : (
                <Text style={styles.note}>No extension periods are available for this rental right now.</Text>
              )}
            </>
          ) : null}

          {/* The charges -- all from the server's quote. */}
          {mode === 'extend' && !months ? null : quoteError ? (
            <Text style={styles.error}>{quoteError}</Text>
          ) : !quote ? (
            <ActivityIndicator color={ECOM.primary} style={styles.loading} />
          ) : mode === 'extend' ? (
            <View style={styles.box}>
              <Text style={styles.boxTitle}>Extension Summary</Text>
              <Line label="Current End Date" value={fmtDate(quote.current_end_date)} />
              <Line label="Extension" value={tenureLabel(quote.months)} />
              <Line label="New End Date" value={fmtDate(quote.new_end_date)} />
              <Line label="Extension Amount" value={formatRupees(quote.extension_rent)} />
              <Line
                label="Security Deposit"
                value={Number(quote.deposit_due) > 0 ? formatRupees(quote.deposit_due) : 'No new deposit'}
              />
              <Line label="Total Payable" value={formatRupees(quote.pay_now)} strong />
              {quote.needs_approval ? (
                <Text style={styles.note}>The store approves extensions for this product before you pay.</Text>
              ) : null}
            </View>
          ) : (
            <Settlement q={quote} mode={mode} />
          )}

          {mode === 'extend' && quote ? (
            <>
              <Text style={styles.section}>Payment</Text>
              <Choice selected={method === 'online'} onPress={() => setMethod('online')} label="Pay online" />
              <Choice selected={method === 'cod'} onPress={() => setMethod('cod')} label="Pay the store on collection" />
            </>
          ) : null}

          {mode !== 'extend' && reasons.length ? (
            <>
              <Text style={styles.section}>Reason{mode === 'return' ? ' (optional)' : ''}</Text>
              {reasons.map((c) => (
                <Choice key={c} selected={reason === c} onPress={() => setReason(reason === c ? null : c)} label={reasonLabel(c)} />
              ))}
              {reason === 'other' ? (
                <TextInput
                  style={styles.input}
                  placeholder="Tell us the reason"
                  placeholderTextColor="#B0B0B0"
                  value={reasonText}
                  onChangeText={setReasonText}
                  maxLength={300}
                  multiline
                />
              ) : null}
            </>
          ) : null}
        </ScrollView>

        <View style={styles.footer}>
          {mode === 'cancel' ? (
            <TouchableOpacity style={[styles.ghostBtn]} onPress={onClose} disabled={busy} activeOpacity={0.8}>
              <Text style={styles.ghostText}>Keep Rental</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            style={[styles.cta, mode === 'cancel' && styles.ctaDanger, !canSubmit && styles.ctaOff]}
            onPress={submit}
            disabled={!canSubmit}
            activeOpacity={0.85}
          >
            {busy ? (
              <View style={styles.processing}>
                <ActivityIndicator size="small" color="#FFFFFF" />
                <Text style={styles.ctaText}>Processing...</Text>
              </View>
            ) : (
              <Text style={styles.ctaText}>
                {mode === 'cancel'
                  ? 'Cancel Rental'
                  : mode === 'return'
                    ? 'Request Return'
                    : method === 'online'
                      ? 'Continue to Payment'
                      : 'Request Extension'}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

// Cancel / return charges, as the backend splits them: the rent adjustment, the deposit refund
// (after pickup and inspection) and the final settlement.
function Settlement({ q, mode }) {
  const adj = Number(q.cancellation_adjustment) || 0;
  const net = Number(q.net_collect) || 0;
  return (
    <View style={styles.box}>
      <Text style={styles.boxTitle}>{mode === 'cancel' ? 'Cancellation charges' : 'Return charges'}</Text>
      {q.applicable_plan ? (
        <Line label="Re-priced at" value={`${tenureLabel(q.applicable_plan.tenure_months)} plan`} />
      ) : null}
      {q.months_used != null ? <Line label="Months used" value={String(q.months_used)} /> : null}
      <Line label="Rent paid" value={formatRupees(q.rent_paid)} />
      <Line
        label={adj > 0 ? 'Adjustment you pay' : adj < 0 ? 'Adjustment refunded' : 'Rent adjustment'}
        value={adj ? money(adj) : formatRupees(0)}
      />
      <Line label="Security deposit refund" value={formatRupees(q.deposit_refund)} />
      <Text style={styles.note}>The deposit is refunded after pickup and inspection.</Text>
      <Line
        label={net > 0 ? 'Final settlement · you pay' : net < 0 ? 'Final settlement · you receive' : 'Final settlement'}
        value={net ? money(net) : formatRupees(0)}
        strong
      />
    </View>
  );
}

function Line({ label, value, strong }) {
  return (
    <View style={styles.line}>
      <Text style={[styles.lineLabel, strong && styles.lineStrong]}>{label}</Text>
      <Text style={[styles.lineValue, strong && styles.lineStrong]}>{value}</Text>
    </View>
  );
}

function Choice({ selected, onPress, label, sub }) {
  return (
    <TouchableOpacity style={[styles.choice, selected && styles.choiceOn]} onPress={onPress} activeOpacity={0.8}>
      <Icon name={selected ? 'radio-button-on' : 'radio-button-off'} size={18} color={selected ? ECOM.primary : '#9E9E9E'} />
      <Text style={styles.choiceText}>{label}</Text>
      {sub ? <Text style={styles.choiceSub}>{sub}</Text> : null}
    </TouchableOpacity>
  );
}

const DANGER = '#D32F2F';
const GREY = '#9E9E9E'; // Extend / Upgrade not available right now

const styles = StyleSheet.create({
  wrap: { marginBottom: 12 },
  row: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: ECOM.primary,
    borderRadius: 8,
    paddingVertical: 7,
  },
  actionBtnDanger: { borderColor: DANGER },
  actionText: { fontSize: 12, fontWeight: '700', color: ECOM.primary },
  actionTextDanger: { color: DANGER },
  actionBtnGrey: { borderColor: '#D9D9D9', backgroundColor: '#F5F5F5' },
  actionTextGrey: { color: GREY },
  greyNote: { fontSize: 11, color: '#8A8A8A', marginTop: 6 },
  btnOff: { opacity: 0.5 },
  retry: { fontSize: 12, color: '#8A8A8A' },
  requestBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0F9EC',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  requestText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#1A1A1A' },
  payBtn: { backgroundColor: ECOM.primary, borderRadius: 6, paddingHorizontal: 14, paddingVertical: 6, minWidth: 56, alignItems: 'center' },
  payText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '90%', paddingTop: 16 },
  sheetHeader: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 18, marginBottom: 6, gap: 12 },
  flex: { flex: 1 },
  sheetTitle: { fontSize: 18, fontWeight: 'bold', color: '#1A1A1A' },
  sheetSub: { fontSize: 12, color: '#8A8A8A', marginTop: 2 },
  sheetBody: { paddingHorizontal: 18, paddingBottom: 8 },
  lead: { fontSize: 14, color: '#1A1A1A', marginVertical: 8 },
  section: { fontSize: 13, fontWeight: 'bold', color: '#1A1A1A', marginTop: 14, marginBottom: 6 },
  box: { borderWidth: 1, borderColor: '#EAEAEA', borderRadius: 12, padding: 12, marginTop: 12 },
  boxTitle: { fontSize: 13, fontWeight: 'bold', color: '#1A1A1A', marginBottom: 4 },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  lineLabel: { fontSize: 13, color: '#5A5A5A', flex: 1, marginRight: 12 },
  lineValue: { fontSize: 13, color: '#1A1A1A', fontWeight: '600' },
  lineStrong: { fontWeight: 'bold', color: '#1A1A1A', fontSize: 14 },
  note: { fontSize: 11, color: '#8A8A8A', marginTop: 4 },
  error: { fontSize: 13, color: DANGER, marginTop: 12 },
  loading: { marginVertical: 20 },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#EAEAEA',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 6,
  },
  choiceOn: { borderColor: ECOM.primary, backgroundColor: '#F0F9EC' },
  choiceText: { flex: 1, fontSize: 13, color: '#1A1A1A', fontWeight: '600' },
  choiceSub: { fontSize: 12, color: '#5A5A5A' },
  input: {
    borderWidth: 1,
    borderColor: '#EAEAEA',
    borderRadius: 10,
    padding: 10,
    minHeight: 60,
    fontSize: 13,
    color: '#1A1A1A',
    textAlignVertical: 'top',
  },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 18, paddingTop: 10 },
  ghostBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#D0D0D0',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  ghostText: { fontSize: 15, fontWeight: '700', color: '#1A1A1A' },
  cta: { flex: 1, backgroundColor: ECOM.primary, borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  ctaDanger: { backgroundColor: DANGER },
  ctaOff: { backgroundColor: '#B0B0B0' },
  ctaText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  processing: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
