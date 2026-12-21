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
  Platform,
  KeyboardAvoidingView,
  Alert,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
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
//   - which actions show = GET /ecommerce/rentals/:id -> actions (upgrade is true for a rental on rent with no open request, an
//     item or a whole package: the customer asks, the store approves, POST /ecommerce/rentals/:id/upgrade);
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
// A successful request / payment is a popup the customer has to acknowledge (errors stay toasts).
const showSuccess = (title, message) => Alert.alert(title, message, [{ text: 'OK' }]);
const money = (n) => formatRupees(Math.abs(Number(n) || 0));

// A clean message for any failure: the server's own message for a 4xx (they are written for
// customers), a generic one for network errors / 5xx -- never a raw error dump.
const errorText = (e, fallback) => {
  if (e?.status === 401) return 'Your session has expired. Please log in again.';
  if (e?.status && e.status < 500 && e.message) return e.message;
  return fallback || 'Something went wrong. Please check your connection and try again.';
};

// What an open request means for the customer, in place of the action buttons.
function requestLine(req, pickupDate) {
  const what = req.type === 'cancel' ? 'Cancellation' : req.type === 'return' ? 'Return' : req.type === 'upgrade' ? 'Upgrade' : 'Extension';
  if (req.status === 'pending') return `${what} requested · waiting for the store`;
  if (req.type === 'extend' && req.payment_method === 'cod') {
    return `Extension approved · pay ${money(req.amount)} to the store`;
  }
  if (req.type === 'extend') return `Extension approved · pay ${money(req.amount)} to confirm`;
  return pickupDate ? `${what} approved · pickup on ${fmtDate(pickupDate)}` : `${what} approved · pickup will be scheduled`;
}

export default function RentalActions({ rental, onChanged, style, showHistory }) {
  const [detail, setDetail] = useState(null);
  const [failed, setFailed] = useState(false);
  const [mode, setMode] = useState(null); // 'cancel' | 'return' | 'extend' | 'upgrade'
  const [paying, setPaying] = useState(false);
  const payingRef = useRef(false);
  const rentalId = rental?.id;
  const active = rental?.status === 'active';
  // Order Details also shows the requests / payments history, which stays useful after the rental
  // has ended (e.g. the deposit refund), so it loads the detail for any started rental too.
  const wantsDetail = active || (!!showHistory && !!rental?.status && rental.status !== 'requested');

  const load = useCallback(() => {
    if (!rentalId || !wantsDetail) return Promise.resolve();
    setFailed(false);
    return rentalApi
      .rentalDetail(rentalId)
      .then((res) => setDetail(res.data))
      .catch(() => setFailed(true));
  }, [rentalId, wantsDetail]);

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
          showSuccess(
            'Rental extended',
            r.new_end_date ? `Your rental is extended. New end date: ${fmtDate(r.new_end_date)}.` : 'Payment received. Your rental is extended.',
          );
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

  if (!wantsDetail || !rentalId) return null;
  if (!detail) {
    if (!active && !failed) return null;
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

  // An ended rental: just its history (nothing to act on).
  if (!active) return showHistory ? <View style={[styles.wrap, style]}><RentalHistory detail={detail} /></View> : null;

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
    !detail.actions?.upgrade ? 'Upgrade: not available for this rental right now.' : null,
  ].filter(Boolean);

  return (
    <View style={[styles.wrap, style]}>
      {open ? (
        <View style={styles.requestBox}>
          <MaterialCommunityIcons name="progress-clock" size={16} color={ECOM.primary} />
          <Text style={styles.requestText}>{requestLine(open, detail.rental?.pickup_date)}</Text>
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

      {showHistory ? <RentalHistory detail={detail} /> : null}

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
  // Cancel only: the pickup-ready date (default = today, sent only when changed) and optional comments.
  const [availableFrom, setAvailableFrom] = useState(null);
  const [showDate, setShowDate] = useState(false);
  const [comments, setComments] = useState('');
  const busyRef = useRef(false);
  const seq = useRef(0);
  // Upgrade only: what the rental can be swapped to (the server's list) and the pick -- { product_id, variant_id } or { package_id }.
  const [upOptions, setUpOptions] = useState(null);
  const [upError, setUpError] = useState(null);
  const [target, setTarget] = useState(null);

  const options = (detail.extension_options || []).filter((o) => o.available);
  const reasons = (detail.reasons && detail.reasons[mode]) || [];
  const rental = detail.rental || {};

  useEffect(() => {
    if (mode !== 'upgrade') return;
    rentalApi
      .upgradeOptions(rentalId)
      .then((r) => setUpOptions(r.data))
      .catch((e) => setUpError(errorText(e, 'Could not load the upgrade options. Please try again.')));
  }, [mode, rentalId]);

  // Price it on the server: cancel / return on open, extend once a period is picked, upgrade once furniture is picked.
  useEffect(() => {
    if (mode === 'extend' && !months) return;
    if (mode === 'upgrade' && !target) return;
    const s = ++seq.current;
    setQuote(null);
    setQuoteError(null);
    rentalApi
      .rentalQuote(
        rentalId,
        mode === 'extend'
          ? { type: 'extend', months }
          : mode === 'upgrade'
            ? { type: 'upgrade', target }
            : { type: mode, ...(mode === 'cancel' && availableFrom ? { available_from: ymd(availableFrom) } : {}) },
      )
      .then((r) => s === seq.current && setQuote(r.data))
      .catch((e) => s === seq.current && setQuoteError(errorText(e, 'Could not load the charges. Please try again.')));
  }, [mode, months, rentalId, availableFrom, target]);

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
        showSuccess(
          'Extension requested',
          req?.status === 'pending'
            ? 'Your extension request was sent. The store will review it.'
            : 'Your extension request was sent. Pay the store on collection to confirm it.',
        );
        return onDone();
      }
      if (mode === 'upgrade') {
        // The reason is optional free text; the server records it as an "other" reason.
        await rentalApi.upgradeRental(rentalId, {
          target,
          ...(reasonText.trim() ? { reason: 'other', reason_text: reasonText.trim() } : {}),
        });
        showSuccess('Upgrade requested', 'Your upgrade request was sent. The store will review it and schedule the swap.');
        return onDone();
      }
      const body = {
        ...(reason ? { reason } : {}),
        ...(reason === 'other' ? { reason_text: reasonText.trim() } : {}),
        ...(mode === 'cancel' && availableFrom ? { available_from: ymd(availableFrom) } : {}),
        ...(mode === 'cancel' && comments.trim() ? { comments: comments.trim() } : {}),
      };
      if (mode === 'cancel') await rentalApi.cancelRental(rentalId, body);
      else await rentalApi.returnRental(rentalId, body);
      showSuccess(
        mode === 'cancel' ? 'Cancellation requested' : 'Return requested',
        mode === 'cancel'
          ? 'Your cancellation request was sent. The store will schedule the pickup.'
          : 'Your return request was sent. The store will schedule the pickup.',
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

  // A rented package moves as one (backend `group`): the request covers every item, not just one.
  const pkgCount = detail.group && detail.group.length > 1 ? detail.group.length : 0;
  const pkgName = rental.package_name;
  const title = pkgCount
    ? mode === 'cancel' ? 'Cancel Rental Package?' : mode === 'return' ? 'Return Rental Package' : mode === 'upgrade' ? 'Upgrade Rental Package' : 'Extend Rental Package'
    : mode === 'cancel' ? 'Cancel Rental?' : mode === 'return' ? 'Return Rental' : mode === 'upgrade' ? 'Upgrade Rental' : 'Extend Rental';

  return (
    // The sheet's window runs under the system bars (both flags are needed on Android): otherwise the
    // strip under the button, where the nav bar is, shows the page behind the sheet undimmed.
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="slide"
      onRequestClose={busy ? undefined : onClose}
    >
      {/* Keyboard lifts the sheet; the bottom padding keeps the button clear of the system nav bar
          (a Modal can report no bottom inset on Android). */}
      <KeyboardAvoidingView style={styles.sheetWrap} behavior="padding">
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={busy ? undefined : onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) + 12 }]}>
        <View style={styles.sheetHeader}>
          <View style={styles.flex}>
            <Text style={styles.sheetTitle}>{title}</Text>
            <Text style={styles.sheetSub} numberOfLines={2}>
              {pkgCount
                ? `${pkgName || 'Rental package'} · all ${pkgCount} items · #${rental.order_number}`
                : `${rental.product_name}${rental.variant_name ? ` - ${rental.variant_name}` : ''} · #${rental.order_number}`}
            </Text>
          </View>
          <TouchableOpacity onPress={onClose} disabled={busy} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Icon name="close" size={24} color="#262522" />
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

          {mode === 'upgrade' ? (
            <UpgradePicker options={upOptions} error={upError} target={target} onPick={setTarget} pkg={!!rental.package_id} />
          ) : null}

          {/* The charges -- all from the server's quote. */}
          {(mode === 'extend' && !months) || (mode === 'upgrade' && !target) ? null : quoteError ? (
            <Text style={styles.error}>{quoteError}</Text>
          ) : !quote ? (
            <ActivityIndicator color={ECOM.primary} style={styles.loading} />
          ) : mode === 'upgrade' ? (
            <UpgradeSummary q={quote} />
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
            <Settlement q={quote} mode={mode} full={mode === 'cancel'} />
          )}

          {mode === 'extend' && quote ? (
            <>
              <Text style={styles.section}>Payment</Text>
              <Choice selected={method === 'online'} onPress={() => setMethod('online')} label="Pay online" />
              <Choice selected={method === 'cod'} onPress={() => setMethod('cod')} label="Pay the store on collection" />
            </>
          ) : null}

          {mode !== 'extend' && mode !== 'upgrade' && reasons.length ? (
            <>
              <Text style={styles.section}>Reason{mode === 'return' ? ' (optional)' : ''}</Text>
              {reasons.map((c) => (
                <Choice key={c} selected={reason === c} onPress={() => setReason(reason === c ? null : c)} label={reasonLabel(c)} />
              ))}
              {reason === 'other' ? (
                <TextInput
                  style={styles.input}
                  placeholder="Tell us the reason"
                  placeholderTextColor="#A8A39B"
                  value={reasonText}
                  onChangeText={setReasonText}
                  maxLength={300}
                  multiline
                />
              ) : null}
            </>
          ) : null}
          {mode === 'upgrade' ? (
            <>
              <Text style={styles.section}>Reason (optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="Tell us why you want to upgrade"
                placeholderTextColor="#A8A39B"
                value={reasonText}
                onChangeText={setReasonText}
                maxLength={300}
                multiline
              />
            </>
          ) : null}
          {mode === 'cancel' ? (
            <>
              <Text style={styles.section}>Ready for pickup</Text>
              <TouchableOpacity style={styles.dateRow} onPress={() => setShowDate(true)} activeOpacity={0.8}>
                <MaterialCommunityIcons name="calendar-outline" size={18} color={ECOM.primary} />
                <Text style={styles.choiceText}>{fmtDate(availableFrom ? ymd(availableFrom) : ymd(new Date()))}</Text>
                <Text style={styles.choiceSub}>Change</Text>
              </TouchableOpacity>
              <Text style={styles.note}>The store confirms the actual pickup date after you request.</Text>
              {showDate ? (
                <DateTimePicker
                  value={availableFrom || new Date()}
                  mode="date"
                  minimumDate={new Date()}
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={(ev, d) => {
                    setShowDate(Platform.OS === 'ios');
                    if (ev?.type !== 'dismissed' && d) setAvailableFrom(d);
                  }}
                />
              ) : null}
              <Text style={styles.section}>Comments (optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="Anything the store should know"
                placeholderTextColor="#A8A39B"
                value={comments}
                onChangeText={setComments}
                maxLength={500}
                multiline
              />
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
                    : mode === 'upgrade'
                      ? 'Request Upgrade'
                      : method === 'online'
                        ? 'Continue to Payment'
                        : 'Request Extension'}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// Upgrade: what the rental (or the whole package) can be swapped to -- the server's list, same seller,
// each priced on its plan for the booked tenure. Nothing is worked out here.
function UpgradePicker({ options, error, target, onPick, pkg }) {
  if (error) return <Text style={styles.error}>{error}</Text>;
  if (!options) return <ActivityIndicator color={ECOM.primary} style={styles.loading} />;
  const per = (p) => (p ? `${formatRupees(p.monthly_rent)}/month` : null);
  if (options.kind === 'package') {
    const list = options.packages || [];
    return (
      <>
        <Text style={styles.section}>Choose the new package</Text>
        {list.length ? (
          list.map((p) => (
            <Choice
              key={p.package_id}
              selected={target?.package_id === p.package_id}
              onPress={() => onPick({ package_id: p.package_id })}
              label={`${p.name}${p.item_count ? ` · ${p.item_count} items` : ''}`}
              sub={per(p.plan)}
            />
          ))
        ) : (
          <Text style={styles.note}>
            {(options.skipped || [])[0]?.reason || 'No other package is available to upgrade to right now.'}
          </Text>
        )}
      </>
    );
  }
  const rows = [];
  (options.products || []).forEach((p) =>
    (p.options || []).forEach((o) =>
      rows.push({ key: `${p.product_id}-${o.variant_id || 0}`, product_id: p.product_id, variant_id: o.variant_id || null, label: `${p.name}${o.variant_name ? ` - ${o.variant_name}` : ''}`, plan: o.plan }),
    ),
  );
  return (
    <>
      <Text style={styles.section}>{pkg ? 'Choose the new package' : 'Choose the new furniture'}</Text>
      {rows.length ? (
        rows.map((r) => (
          <Choice
            key={r.key}
            selected={target?.product_id === r.product_id && (target?.variant_id || null) === r.variant_id}
            onPress={() => onPick({ product_id: r.product_id, ...(r.variant_id ? { variant_id: r.variant_id } : {}) })}
            label={r.label}
            sub={per(r.plan)}
          />
        ))
      ) : (
        <Text style={styles.note}>No other furniture is available to upgrade to right now.</Text>
      )}
    </>
  );
}

// The server's upgrade quote: the new rent / deposit, what carries over from the old deposit, and the net.
function UpgradeSummary({ q }) {
  const u = q.upgrade || {};
  const net = Number(u.net_collect) || 0;
  return (
    <View style={styles.box}>
      <Text style={styles.boxTitle}>Upgrade Summary</Text>
      {q.replacement?.name ? <Line label="New furniture" value={q.replacement.name} /> : null}
      <Line label="New monthly rent" value={formatRupees(u.new_monthly_rent)} />
      {q.remaining_months != null ? (
        <Line label="Remaining rental" value={tenureLabel(q.remaining_months)} />
      ) : null}
      <Line label="New security deposit" value={formatRupees(u.new_deposit)} />
      <Line label="Deposit carried over" value={formatRupees(u.deposit_carried)} />
      {Number(u.deposit_topup) > 0 ? <Line label="Deposit top-up" value={formatRupees(u.deposit_topup)} /> : null}
      {Number(u.deposit_return) > 0 ? <Line label="Deposit refunded" value={formatRupees(u.deposit_return)} /> : null}
      {Number(u.cancellation_adjustment) ? (
        <Line label={u.cancellation_adjustment > 0 ? 'Rent adjustment you pay' : 'Rent adjustment refunded'} value={money(u.cancellation_adjustment)} />
      ) : null}
      <Line
        label={net > 0 ? 'Settlement · you pay the store' : net < 0 ? 'Settlement · you receive' : 'Settlement'}
        value={net ? money(net) : formatRupees(0)}
        strong
      />
      <Text style={styles.note}>
        The store approves the upgrade, collects the old furniture and delivers the new. This is settled with the store then.
      </Text>
    </View>
  );
}

// Cancel / return charges, as the backend splits them: the rent adjustment, the deposit refund
// (after pickup and inspection) and the final settlement.
function Settlement({ q, mode, full }) {
  const adj = Number(q.cancellation_adjustment) || 0;
  const net = Number(q.net_collect) || 0;
  return (
    <View style={styles.box}>
      <Text style={styles.boxTitle}>{mode === 'cancel' ? 'Cancellation charges' : 'Return charges'}</Text>
      {full && q.original_plan ? (
        <Line label="Original plan" value={`${tenureLabel(q.original_plan.tenure_months)} · ${formatRupees(q.original_plan.monthly_rent)}/month`} />
      ) : null}
      {q.months_used != null ? <Line label={full ? 'Completed duration' : 'Months used'} value={`${q.months_used}${full ? (Number(q.months_used) === 1 ? ' month' : ' months') : ''}`} /> : null}
      {q.applicable_plan ? (
        <Line label={full ? 'Applicable plan' : 'Re-priced at'} value={`${tenureLabel(q.applicable_plan.tenure_months)} plan`} />
      ) : null}
      {full ? (
        <>
          <Line label="Applicable rent" value={formatRupees(q.applicable_rent)} />
          <Line label="Applicable deposit" value={formatRupees(q.applicable_deposit)} />
          <Line label="Applicable plan total" value={formatRupees(q.applicable_total)} />
          <Line label="Deposit paid" value={formatRupees(q.deposit_paid)} />
          <Line label="Amount already paid" value={formatRupees(q.amount_paid)} />
        </>
      ) : null}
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

const LEDGER_LABEL = {
  rent_payment: 'Rent payment',
  deposit_received: 'Security deposit paid',
  extension_charge: 'Extension payment',
  rent_adjustment: 'Rent adjustment',
  rent_refund: 'Rent refund',
  deposit_release: 'Deposit released',
  settlement_payout: 'Refund to you',
  settlement_collection: 'Collected from you',
  deposit_difference: 'Deposit difference',
};
const titleCase = (s) => String(s || '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

// The customer's requests (cancel / return / extend, with the backend's own status) and the money
// in / out of this rental -- exactly what GET /ecommerce/rentals/:id returns for a customer.
function RentalHistory({ detail }) {
  const requests = detail.requests || [];
  const ledger = detail.ledger || [];
  if (!requests.length && !ledger.length) return null;
  return (
    <View style={styles.histBox}>
      {requests.length ? <Text style={styles.histTitle}>Requests</Text> : null}
      {requests.map((r) => (
        <View key={`q${r.id}`} style={styles.histRow}>
          <Text style={styles.histMain}>
            {titleCase(r.type)} · {titleCase(r.status)}
          </Text>
          <Text style={styles.histSub}>
            {fmtDate(r.created_at)}
            {r.reason ? ` · ${r.reason === 'other' && r.reason_text ? r.reason_text : reasonLabel(r.reason)}` : ''}
          </Text>
          {r.decision_note ? <Text style={styles.histSub}>Store note: {r.decision_note}</Text> : null}
        </View>
      ))}
      {ledger.length ? <Text style={[styles.histTitle, requests.length && styles.histGap]}>Payments</Text> : null}
      {ledger.map((e) => (
        <View key={`l${e.id}`} style={styles.histLine}>
          <View style={styles.flex}>
            <Text style={styles.histMain}>{LEDGER_LABEL[e.entry_type] || titleCase(e.entry_type)}</Text>
            <Text style={styles.histSub}>
              {fmtDate(e.created_at)}
              {e.method ? ` · ${e.method === 'cod' ? 'cash' : e.method}` : ''}
              {e.status && e.status !== 'success' ? ` · ${titleCase(e.status)}` : ''}
            </Text>
          </View>
          <Text style={[styles.histAmt, e.direction === 'out' && styles.histOut]}>
            {e.direction === 'out' ? '+' : ''}
            {formatRupees(e.amount)}
          </Text>
        </View>
      ))}
    </View>
  );
}

const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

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
      <Icon name={selected ? 'radio-button-on' : 'radio-button-off'} size={18} color={selected ? ECOM.primary : '#77736D'} />
      <Text style={styles.choiceText}>{label}</Text>
      {sub ? <Text style={styles.choiceSub}>{sub}</Text> : null}
    </TouchableOpacity>
  );
}

const DANGER = '#B3402F';
const GREY = '#77736D'; // Extend / Upgrade not available right now

const styles = StyleSheet.create({
  wrap: { marginBottom: 12 },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#EAE3D8',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 6,
  },
  histBox: { marginTop: 10, borderTopWidth: 1, borderTopColor: '#EAE3D8', paddingTop: 10 },
  histTitle: { fontSize: 13, fontWeight: '700', color: '#262522', marginBottom: 6 },
  histGap: { marginTop: 10 },
  histRow: { marginBottom: 8 },
  histLine: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  histMain: { fontSize: 13, color: '#262522' },
  histSub: { fontSize: 11.5, color: '#77736D', marginTop: 1 },
  histAmt: { fontSize: 13, fontWeight: '700', color: '#262522' },
  histOut: { color: '#4E7D5B' },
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
  actionBtnGrey: { borderColor: '#EAE3D8', backgroundColor: '#F3F3F1' },
  actionTextGrey: { color: GREY },
  greyNote: { fontSize: 11, color: '#77736D', marginTop: 6 },
  btnOff: { opacity: 0.5 },
  retry: { fontSize: 12, color: '#77736D' },
  requestBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EAF1EA',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  requestText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#262522' },
  payBtn: { backgroundColor: ECOM.primary, borderRadius: 6, paddingHorizontal: 14, paddingVertical: 6, minWidth: 56, alignItems: 'center' },
  payText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },

  sheetWrap: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '90%', paddingTop: 16 },
  sheetHeader: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 18, marginBottom: 6, gap: 12 },
  flex: { flex: 1 },
  sheetTitle: { fontSize: 18, fontWeight: 'bold', color: '#262522' },
  sheetSub: { fontSize: 12, color: '#77736D', marginTop: 2 },
  sheetBody: { paddingHorizontal: 18, paddingBottom: 8 },
  lead: { fontSize: 14, color: '#262522', marginVertical: 8 },
  section: { fontSize: 13, fontWeight: 'bold', color: '#262522', marginTop: 14, marginBottom: 6 },
  box: { borderWidth: 1, borderColor: '#EAE3D8', borderRadius: 14, padding: 12, marginTop: 12 },
  boxTitle: { fontSize: 13, fontWeight: 'bold', color: '#262522', marginBottom: 4 },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  lineLabel: { fontSize: 13, color: '#77736D', flex: 1, marginRight: 12 },
  lineValue: { fontSize: 13, color: '#262522', fontWeight: '600' },
  lineStrong: { fontWeight: 'bold', color: '#262522', fontSize: 14 },
  note: { fontSize: 11, color: '#77736D', marginTop: 4 },
  error: { fontSize: 13, color: DANGER, marginTop: 12 },
  loading: { marginVertical: 20 },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#EAE3D8',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 6,
  },
  choiceOn: { borderColor: ECOM.primary, backgroundColor: '#EAF1EA' },
  choiceText: { flex: 1, fontSize: 13, color: '#262522', fontWeight: '600' },
  choiceSub: { fontSize: 12, color: '#77736D' },
  input: {
    borderWidth: 1,
    borderColor: '#EAE3D8',
    borderRadius: 12,
    padding: 10,
    minHeight: 60,
    fontSize: 13,
    color: '#262522',
    textAlignVertical: 'top',
  },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 18, paddingTop: 10 },
  ghostBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#A8A39B',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  ghostText: { fontSize: 15, fontWeight: '700', color: '#262522' },
  cta: { flex: 1, backgroundColor: ECOM.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  ctaDanger: { backgroundColor: DANGER },
  ctaOff: { backgroundColor: '#A8A39B' },
  ctaText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  processing: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
