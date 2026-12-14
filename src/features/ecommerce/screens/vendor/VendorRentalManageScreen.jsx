import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  ActivityIndicator,
  TextInput,
  Platform,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import DateTimePicker from '@react-native-community/datetimepicker';
import Icon from 'react-native-vector-icons/Ionicons';
import VendorHeader from './components/VendorHeader';
import { VENDOR_GREEN } from './vendorMock';
import * as rentalApi from '../../../../api/endpoints/rental';
import { showToast, confirm } from '../../toast';
import { formatRupees, tenureLabel } from '../../components/RentSelectSheet';
import { fmtRentalDate, rentalName } from '../../components/RentalOrderInfo';

// Seller > Rentals > Rental Request (2026-12-11): everything the store does on one rental, in the
// order it happens -- review the customer's request (approve with a pickup date / reject with a
// reason), confirm the pickup, inspect and settle the deposit, and mark cash paid. Every amount is
// the server's (the request's own quote, /settle-quote); the server re-checks every step and owns
// the rules (the Super Admin dashboard's rental lifecycle). See vendorRentalsCtrl on the backend.

const DANGER = '#D32F2F';
const TYPE_TEXT = { cancel: 'Cancellation', return: 'Return', extend: 'Extension' };
const REQ_STATUS = { pending: 'Waiting for you', approved: 'Approved', rejected: 'Rejected', completed: 'Completed', withdrawn: 'Withdrawn' };
const CONDITION_TEXT = { good: 'Good', minor_damage: 'Minor damage', major_damage: 'Major damage', missing_items: 'Missing items' };
const METHODS = [
  { key: 'cash', label: 'Cash' },
  { key: 'upi', label: 'UPI' },
  { key: 'bank', label: 'Bank' },
  { key: 'card', label: 'Card' },
  { key: 'cheque', label: 'Cheque' },
];
const LEDGER_TEXT = {
  rent_payment: 'Rent received',
  deposit_received: 'Deposit received',
  extension_charge: 'Extension charge',
  settlement_payout: 'Paid to customer',
  settlement_collection: 'Collected from customer',
};
const REASON_TEXT = {
  relocating: 'Relocating',
  no_longer_needed: 'No longer needed',
  buying_own: 'Buying their own',
  quality_issue: 'Quality issue',
  financial: 'Financial reasons',
  tenure_completed: 'Rental period completed',
  damaged_or_faulty: 'Damaged or faulty',
  upgrade_elsewhere: 'Upgrading elsewhere',
  other: 'Other',
};

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromYmd = (s) => {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, m - 1, d);
};
const money = (n) => formatRupees(Math.abs(Number(n) || 0));
const errorText = (e) =>
  e?.status && e.status < 500 && e.message ? e.message : 'Something went wrong. Please check your connection and try again.';

export default function VendorRentalManageScreen({ navigation, route }) {
  const rentalId = route?.params?.rentalId;
  const [d, setD] = useState(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(null); // which action is running
  const busyRef = useRef(false);

  const load = useCallback(
    () =>
      rentalApi
        .vendorRentalManage(rentalId)
        .then((res) => {
          setD(res.data);
          setFailed(false);
        })
        .catch((e) => {
          setFailed(true);
          showToast(errorText(e));
        }),
    [rentalId],
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // One action at a time; afterwards (done or refused) reload so the screen shows the real state.
  const run = async (key, fn, okText) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(key);
    try {
      const out = await fn();
      showToast(typeof okText === 'function' ? okText(out) : okText);
    } catch (e) {
      showToast(errorText(e));
    } finally {
      busyRef.current = false;
      setBusy(null);
      load();
    }
  };

  if (!d) {
    return (
      <View style={styles.container}>
        <VendorHeader navigation={navigation} title="Rental Request" />
        {failed ? (
          <TouchableOpacity onPress={load} style={styles.center}>
            <Text style={styles.muted}>Could not load this rental. Tap to retry.</Text>
          </TouchableOpacity>
        ) : (
          <ActivityIndicator color={VENDOR_GREEN} style={styles.center} />
        )}
      </View>
    );
  }

  const r = d.rental;
  const a = d.seller_actions || {};
  const open = d.open_request;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <VendorHeader navigation={navigation} title="Rental Request" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
            colors={[VENDOR_GREEN]}
          />
        }
      >
        <View style={styles.card}>
          <Text style={styles.title}>{rentalName(r)}</Text>
          <Text style={styles.muted}>
            #{r.order_number} · {tenureLabel(r.tenure_months)}
            {r.qty > 1 ? ` · Qty ${r.qty}` : ''}
          </Text>
          <View style={styles.statusPill}>
            <Text style={styles.statusPillText}>{r.status_label || r.status}</Text>
          </View>
          <Line label="Customer" value={[d.customer?.name, d.customer?.mobile].filter(Boolean).join(' · ') || '—'} />
          <Line label="Start Date" value={fmtRentalDate(r.start_date) || '—'} />
          <Line label="End Date" value={fmtRentalDate(r.end_date) || '—'} />
          <Line label="Monthly rent" value={formatRupees(r.monthly_rent)} />
          <Line label="Deposit held" value={formatRupees(r.deposit_held)} />
          {r.pickup_date ? <Line label="Pickup date" value={fmtRentalDate(r.pickup_date)} /> : null}
          {r.picked_up_at ? <Line label="Picked up" value={fmtRentalDate(r.picked_up_at)} /> : null}
        </View>

        {open ? <RequestCard req={open} /> : null}

        {a.review_request && open ? (
          <ReviewPanel
            req={open}
            busy={busy}
            onApprove={(pickupDate) =>
              run(
                'approve',
                () => rentalApi.vendorApproveRequest(open.id, open.type === 'extend' ? {} : { pickup_date: pickupDate }),
                open.type === 'extend'
                  ? 'Extension approved. The customer has been told to pay.'
                  : `Approved. Pickup on ${fmtRentalDate(pickupDate)}.`,
              )
            }
            onReject={(note) => run('reject', () => rentalApi.vendorRejectRequest(open.id, note), 'Request rejected. The customer has been told.')}
          />
        ) : null}

        {a.extension_mark_paid && open ? (
          <MarkPaidPanel
            title="Collect extension payment"
            amount={open.amount}
            hint="The customer chose to pay the store. Mark it paid once you have the money; the new end date applies then."
            busy={busy === 'ext_paid'}
            onSubmit={(method, reference) =>
              run(
                'ext_paid',
                () => rentalApi.vendorMarkExtensionPaid(open.id, { method, ...(reference ? { reference } : {}) }),
                (out) => `Rental extended. New end date: ${fmtRentalDate(out?.data?.new_end_date) || '—'}`,
              )
            }
          />
        ) : null}

        {a.picked_up ? (
          <PickupPanel
            minDate={r.start_date}
            busy={busy === 'picked_up'}
            onSubmit={(date) => run('picked_up', () => rentalApi.vendorMarkPickedUp(rentalId, date), 'Pickup confirmed. Now inspect and settle.')}
          />
        ) : null}

        {a.settle ? (
          <SettlePanel
            rentalId={rentalId}
            conditions={d.conditions || Object.keys(CONDITION_TEXT)}
            busy={busy === 'settle'}
            onSubmit={(body) =>
              run('settle', () => rentalApi.vendorSettleRental(rentalId, body), (out) =>
                out?.data?.rental_status === 'settlement_pending'
                  ? 'Inspection saved. Mark the pending payments paid when done.'
                  : 'Settled. The customer has been told.',
              )
            }
          />
        ) : null}

        {a.complete_settlement ? (
          <PendingSettlement
            ledger={d.ledger || []}
            busy={busy}
            onPaid={(entry, method) =>
              run(`ledger_${entry.id}`, () => rentalApi.vendorMarkLedgerPaid(entry.id, { status: 'success', method }), 'Marked paid.')
            }
            onFailed={(entry) =>
              run(`ledger_${entry.id}`, () => rentalApi.vendorMarkLedgerPaid(entry.id, { status: 'failed' }), 'Marked failed. You can retry it.')
            }
          />
        ) : null}

        <History requests={d.requests || []} ledger={d.ledger || []} />
      </ScrollView>
    </View>
  );
}

// The customer's request and what they were shown when they made it (the server's quote).
function RequestCard({ req }) {
  const q = req.quote || {};
  return (
    <View style={styles.card}>
      <View style={styles.rowBetween}>
        <Text style={styles.section}>{TYPE_TEXT[req.type] || 'Request'} request</Text>
        <Text style={[styles.reqStatus, req.status === 'pending' && styles.reqStatusPending]}>{REQ_STATUS[req.status] || req.status}</Text>
      </View>
      {req.created_at ? <Line label="Requested on" value={fmtRentalDate(req.created_at)} /> : null}
      {req.reason ? (
        <Line label="Reason" value={req.reason === 'other' && req.reason_text ? req.reason_text : REASON_TEXT[req.reason] || req.reason} />
      ) : null}
      {req.comments ? <Line label="Comments" value={req.comments} /> : null}
      {req.available_from ? <Line label="Ready for pickup from" value={fmtRentalDate(req.available_from)} /> : null}
      {req.type === 'extend' ? (
        <>
          <Line label="Extension" value={tenureLabel(req.extension_months)} />
          {q.new_end_date ? <Line label="New end date" value={fmtRentalDate(q.new_end_date)} /> : null}
          <Line label="Amount" value={formatRupees(req.amount ?? q.pay_now)} />
          <Line label="Payment" value={req.payment_method === 'online' ? 'Online (customer pays in the app)' : 'Pay the store'} />
        </>
      ) : q && q.deposit_refund !== undefined ? (
        <>
          <Text style={styles.subhead}>Estimate shown to the customer</Text>
          <Line label="Rent paid" value={formatRupees(q.rent_paid)} />
          <Line
            label={Number(q.cancellation_adjustment) > 0 ? 'Adjustment customer pays' : Number(q.cancellation_adjustment) < 0 ? 'Adjustment refunded' : 'Rent adjustment'}
            value={money(q.cancellation_adjustment)}
          />
          <Line label="Deposit refund (after inspection)" value={formatRupees(q.deposit_refund)} />
          <Text style={styles.note}>The final amounts are worked out when you settle, after pickup and inspection.</Text>
        </>
      ) : null}
    </View>
  );
}

function ReviewPanel({ req, busy, onApprove, onReject }) {
  const needsDate = req.type === 'cancel' || req.type === 'return';
  const [date, setDate] = useState(() => {
    const from = req.available_from ? fromYmd(req.available_from) : new Date();
    return from < new Date() ? new Date() : from;
  });
  const [picker, setPicker] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');

  const approve = async () => {
    const ok = await confirm({
      title: 'Approve request?',
      message: needsDate
        ? `Approve this ${TYPE_TEXT[req.type].toLowerCase()} and schedule the pickup on ${fmtRentalDate(ymd(date))}?`
        : 'Approve this extension? The customer will be asked to pay.',
      confirmText: 'Approve',
      cancelText: 'Back',
    });
    if (ok) onApprove(ymd(date));
  };

  return (
    <View style={styles.card}>
      <Text style={styles.section}>Review</Text>
      {needsDate ? (
        <>
          <Text style={styles.label}>Pickup date</Text>
          <TouchableOpacity style={styles.input} onPress={() => setPicker(true)} activeOpacity={0.8}>
            <Text style={styles.inputText}>{fmtRentalDate(ymd(date))}</Text>
            <Icon name="calendar-outline" size={18} color="#6B7280" />
          </TouchableOpacity>
          {picker ? (
            <DateTimePicker
              value={date}
              mode="date"
              minimumDate={new Date()}
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={(event, picked) => {
                if (Platform.OS === 'android') setPicker(false);
                if (event.type === 'set' && picked) setDate(picked);
              }}
            />
          ) : null}
        </>
      ) : null}
      {rejecting ? (
        <>
          <Text style={styles.label}>Reason for rejecting (the customer sees this)</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={note}
            onChangeText={setNote}
            placeholder="e.g. Minimum rental period not completed"
            placeholderTextColor="#B0B0B0"
            multiline
            maxLength={300}
          />
          <View style={styles.btnRow}>
            <Btn label="Back" ghost onPress={() => setRejecting(false)} disabled={!!busy} />
            <Btn label="Reject" danger loading={busy === 'reject'} disabled={!!busy || !note.trim()} onPress={() => onReject(note.trim())} />
          </View>
        </>
      ) : (
        <View style={styles.btnRow}>
          <Btn label="Reject" ghostDanger onPress={() => setRejecting(true)} disabled={!!busy} />
          <Btn label="Approve" loading={busy === 'approve'} disabled={!!busy} onPress={approve} />
        </View>
      )}
    </View>
  );
}

function MethodChips({ value, onChange }) {
  return (
    <View style={styles.chips}>
      {METHODS.map((m) => (
        <TouchableOpacity
          key={m.key}
          style={[styles.chip, value === m.key && styles.chipOn]}
          onPress={() => onChange(m.key)}
          activeOpacity={0.8}
        >
          <Text style={[styles.chipText, value === m.key && styles.chipTextOn]}>{m.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function MarkPaidPanel({ title, amount, hint, busy, onSubmit }) {
  const [method, setMethod] = useState(null);
  const [reference, setReference] = useState('');
  return (
    <View style={styles.card}>
      <Text style={styles.section}>{title}</Text>
      <Line label="Amount" value={formatRupees(amount)} strong />
      {hint ? <Text style={styles.note}>{hint}</Text> : null}
      <Text style={styles.label}>Received by</Text>
      <MethodChips value={method} onChange={setMethod} />
      <TextInput
        style={styles.input}
        value={reference}
        onChangeText={setReference}
        placeholder="Reference (optional)"
        placeholderTextColor="#B0B0B0"
        maxLength={100}
      />
      <View style={styles.btnRow}>
        <Btn label="Mark paid" loading={busy} disabled={busy || !method} onPress={() => onSubmit(method, reference.trim())} />
      </View>
    </View>
  );
}

function PickupPanel({ minDate, busy, onSubmit }) {
  const [date, setDate] = useState(new Date());
  const [picker, setPicker] = useState(false);
  const submit = async () => {
    const ok = await confirm({
      title: 'Confirm pickup?',
      message: `The furniture was collected on ${fmtRentalDate(ymd(date))}.`,
      confirmText: 'Confirm',
      cancelText: 'Back',
    });
    if (ok) onSubmit(ymd(date));
  };
  return (
    <View style={styles.card}>
      <Text style={styles.section}>Pickup</Text>
      <Text style={styles.label}>Collected on</Text>
      <TouchableOpacity style={styles.input} onPress={() => setPicker(true)} activeOpacity={0.8}>
        <Text style={styles.inputText}>{fmtRentalDate(ymd(date))}</Text>
        <Icon name="calendar-outline" size={18} color="#6B7280" />
      </TouchableOpacity>
      {picker ? (
        <DateTimePicker
          value={date}
          mode="date"
          maximumDate={new Date()}
          minimumDate={minDate ? fromYmd(minDate) : undefined}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={(event, picked) => {
            if (Platform.OS === 'android') setPicker(false);
            if (event.type === 'set' && picked) setDate(picked);
          }}
        />
      ) : null}
      <View style={styles.btnRow}>
        <Btn label="Mark picked up" loading={busy} disabled={busy} onPress={submit} />
      </View>
    </View>
  );
}

// Inspection + settlement. The breakdown is the server's (/settle-quote, re-priced as deductions
// change); the store only records the condition, any damage deductions, and how each payment was made.
function SettlePanel({ rentalId, conditions, busy, onSubmit }) {
  const [condition, setCondition] = useState('good');
  const [note, setNote] = useState('');
  const [deductions, setDeductions] = useState([]);
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState(null);
  const [adjPending, setAdjPending] = useState(false);
  const [adjMethod, setAdjMethod] = useState(null);
  const [refPending, setRefPending] = useState(false);
  const [refMethod, setRefMethod] = useState(null);
  const seq = useRef(0);

  const valid = deductions
    .filter((x) => x.label.trim() || x.amount)
    .map((x) => ({ label: x.label.trim(), amount: Number(x.amount) }));
  const dedKey = JSON.stringify(valid);
  const dedOk = valid.every((x) => x.label && x.amount > 0);

  useEffect(() => {
    if (!dedOk) return undefined;
    const s = ++seq.current;
    const t = setTimeout(() => {
      setQuoteError(null);
      rentalApi
        .vendorSettleQuote(rentalId, JSON.parse(dedKey))
        .then((res) => s === seq.current && setQuote(res.data))
        .catch((e) => s === seq.current && setQuoteError(errorText(e)));
    }, 350);
    return () => clearTimeout(t);
  }, [rentalId, dedKey, dedOk]);

  const adj = Number(quote?.cancellation_adjustment) || 0;
  const refund = Number(quote?.deposit_refund) || 0;
  const needsNote = condition !== 'good' && !valid.length;
  const ready =
    !!quote &&
    dedOk &&
    (!needsNote || note.trim()) &&
    (adj === 0 || adjPending || adjMethod) &&
    (refund <= 0 || refPending || refMethod);

  const submit = async () => {
    const ok = await confirm({
      title: 'Settle this rental?',
      message: 'This records the inspection and the payments below. It cannot be undone.',
      confirmText: 'Settle',
      cancelText: 'Back',
    });
    if (!ok) return;
    onSubmit({
      condition,
      ...(note.trim() ? { note: note.trim() } : {}),
      deductions: valid,
      adjustment: adjPending ? { status: 'pending' } : { status: 'success', ...(adjMethod ? { method: adjMethod } : {}) },
      refund: refPending ? { status: 'pending' } : { status: 'success', ...(refMethod ? { method: refMethod } : {}) },
    });
  };

  return (
    <View style={styles.card}>
      <Text style={styles.section}>Inspect & settle</Text>
      <Text style={styles.label}>Condition</Text>
      <View style={styles.chips}>
        {conditions.map((c) => (
          <TouchableOpacity key={c} style={[styles.chip, condition === c && styles.chipOn]} onPress={() => setCondition(c)} activeOpacity={0.8}>
            <Text style={[styles.chipText, condition === c && styles.chipTextOn]}>{CONDITION_TEXT[c] || c}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <TextInput
        style={[styles.input, styles.textArea]}
        value={note}
        onChangeText={setNote}
        placeholder={needsNote ? 'Describe the damage (required)' : 'Inspection note (optional)'}
        placeholderTextColor="#B0B0B0"
        multiline
        maxLength={300}
      />

      <View style={styles.rowBetween}>
        <Text style={styles.label}>Damage deductions</Text>
        <TouchableOpacity onPress={() => setDeductions((x) => [...x, { label: '', amount: '' }])}>
          <Text style={styles.link}>+ Add</Text>
        </TouchableOpacity>
      </View>
      {deductions.map((x, i) => (
        <View key={i} style={styles.dedRow}>
          <TextInput
            style={[styles.input, styles.dedLabel]}
            value={x.label}
            onChangeText={(t) => setDeductions((all) => all.map((y, j) => (j === i ? { ...y, label: t } : y)))}
            placeholder="What"
            placeholderTextColor="#B0B0B0"
            maxLength={60}
          />
          <TextInput
            style={[styles.input, styles.dedAmount]}
            value={x.amount}
            onChangeText={(t) => setDeductions((all) => all.map((y, j) => (j === i ? { ...y, amount: t.replace(/[^0-9.]/g, '') } : y)))}
            placeholder="₹"
            placeholderTextColor="#B0B0B0"
            keyboardType="decimal-pad"
          />
          <TouchableOpacity onPress={() => setDeductions((all) => all.filter((_, j) => j !== i))} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Icon name="close-circle" size={20} color="#9E9E9E" />
          </TouchableOpacity>
        </View>
      ))}

      {quoteError ? (
        <Text style={styles.error}>{quoteError}</Text>
      ) : !quote ? (
        <ActivityIndicator color={VENDOR_GREEN} style={styles.loadingSmall} />
      ) : (
        <View style={styles.box}>
          {quote.applicable_plan && quote.early ? (
            <Line label="Re-priced at" value={`${tenureLabel(quote.applicable_plan.tenure_months)} plan`} />
          ) : null}
          <Line label="Months used" value={String(quote.months_used ?? '—')} />
          <Line label="Rent paid" value={formatRupees(quote.rent_paid)} />
          <Line
            label={adj > 0 ? 'Adjustment to collect' : adj < 0 ? 'Adjustment to refund' : 'Rent adjustment'}
            value={money(adj)}
          />
          <Line label="Deposit held" value={formatRupees(quote.deposit_held)} />
          {Number(quote.deposit_deduction) > 0 ? <Line label="Damage deducted" value={formatRupees(quote.deposit_deduction)} /> : null}
          <Line label="Deposit to refund" value={formatRupees(refund)} />
          {Number(quote.damage_excess) > 0 ? <Line label="Damage beyond deposit (collect)" value={formatRupees(quote.damage_excess)} /> : null}
          <Line
            label={Number(quote.net_collect) > 0 ? 'Net: collect from customer' : Number(quote.net_collect) < 0 ? 'Net: pay to customer' : 'Net'}
            value={money(quote.net_collect)}
            strong
          />
        </View>
      )}

      {quote && adj !== 0 ? (
        <PayChoice
          title={adj > 0 ? `Adjustment ${money(adj)} collected` : `Adjustment ${money(adj)} refunded`}
          pending={adjPending}
          setPending={setAdjPending}
          method={adjMethod}
          setMethod={setAdjMethod}
        />
      ) : null}
      {quote && refund > 0 ? (
        <PayChoice
          title={`Deposit refund ${formatRupees(refund)}`}
          pending={refPending}
          setPending={setRefPending}
          method={refMethod}
          setMethod={setRefMethod}
        />
      ) : null}

      <View style={styles.btnRow}>
        <Btn label="Settle" loading={busy} disabled={busy || !ready} onPress={submit} />
      </View>
    </View>
  );
}

function PayChoice({ title, pending, setPending, method, setMethod }) {
  return (
    <View style={styles.payChoice}>
      <Text style={styles.label}>{title}</Text>
      <View style={styles.chips}>
        <TouchableOpacity style={[styles.chip, !pending && styles.chipOn]} onPress={() => setPending(false)} activeOpacity={0.8}>
          <Text style={[styles.chipText, !pending && styles.chipTextOn]}>Done now</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.chip, pending && styles.chipOn]} onPress={() => setPending(true)} activeOpacity={0.8}>
          <Text style={[styles.chipText, pending && styles.chipTextOn]}>Later (pending)</Text>
        </TouchableOpacity>
      </View>
      {!pending ? <MethodChips value={method} onChange={setMethod} /> : null}
    </View>
  );
}

// Settlement entries left pending (or failed) at settle time: pay / collect each, then the rental closes.
function PendingSettlement({ ledger, busy, onPaid, onFailed }) {
  const entries = ledger.filter(
    (e) => ['pending', 'failed'].includes(e.status) && ['settlement_payout', 'settlement_collection'].includes(e.entry_type),
  );
  const [methods, setMethods] = useState({});
  return (
    <View style={styles.card}>
      <Text style={styles.section}>Pending payments</Text>
      {entries.length ? (
        entries.map((e) => (
          <View key={e.id} style={styles.payChoice}>
            <Line
              label={`${e.direction === 'out' ? 'Pay customer' : 'Collect from customer'}${e.status === 'failed' ? ' (failed)' : ''}`}
              value={formatRupees(e.amount)}
              strong
            />
            {e.note ? <Text style={styles.note}>{e.note}</Text> : null}
            <MethodChips value={methods[e.id]} onChange={(m) => setMethods((x) => ({ ...x, [e.id]: m }))} />
            <View style={styles.btnRow}>
              <Btn label="Failed" ghostDanger disabled={!!busy} onPress={() => onFailed(e)} />
              <Btn
                label="Mark paid"
                loading={busy === `ledger_${e.id}`}
                disabled={!!busy || !methods[e.id]}
                onPress={() => onPaid(e, methods[e.id])}
              />
            </View>
          </View>
        ))
      ) : (
        <Text style={styles.muted}>Nothing pending.</Text>
      )}
    </View>
  );
}

function History({ requests, ledger }) {
  if (!requests.length && !ledger.length) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.section}>History</Text>
      {requests.map((q) => (
        <Line
          key={`q${q.id}`}
          label={`${TYPE_TEXT[q.type] || q.type} · ${fmtRentalDate(q.created_at) || ''}`}
          value={REQ_STATUS[q.status] || q.status}
        />
      ))}
      {ledger
        .filter((e) => e.direction === 'in' || e.direction === 'out')
        .map((e) => (
          <Line
            key={`l${e.id}`}
            label={`${LEDGER_TEXT[e.entry_type] || e.entry_type.replace(/_/g, ' ')}${e.method ? ` · ${e.method.toUpperCase()}` : ''}${
              e.status !== 'success' ? ` · ${e.status}` : ''
            }`}
            value={`${e.direction === 'out' ? '−' : '+'}${formatRupees(e.amount)}`}
          />
        ))}
    </View>
  );
}

function Line({ label, value, strong }) {
  return (
    <View style={styles.line}>
      <Text style={[styles.lineLabel, strong && styles.strong]}>{label}</Text>
      <Text style={[styles.lineValue, strong && styles.strong]}>{value}</Text>
    </View>
  );
}

function Btn({ label, onPress, disabled, loading, ghost, danger, ghostDanger }) {
  return (
    <TouchableOpacity
      style={[
        styles.btn,
        ghost && styles.btnGhost,
        danger && styles.btnDanger,
        ghostDanger && styles.btnGhostDanger,
        disabled && !ghost && !ghostDanger && styles.btnOff,
      ]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}
    >
      {loading ? (
        <View style={styles.processing}>
          <ActivityIndicator size="small" color="#FFFFFF" />
          <Text style={styles.btnText}>Processing...</Text>
        </View>
      ) : (
        <Text style={[styles.btnText, ghost && styles.btnGhostText, ghostDanger && styles.btnGhostDangerText]}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FA' },
  center: { marginTop: 40, alignItems: 'center' },
  scroll: { padding: 16, paddingBottom: 40 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#EAEAEA', padding: 14, marginBottom: 12 },
  title: { fontSize: 16, fontWeight: 'bold', color: '#1A1A1A' },
  muted: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  statusPill: { alignSelf: 'flex-start', backgroundColor: '#EAF6E3', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3, marginVertical: 8 },
  statusPillText: { fontSize: 12, fontWeight: '700', color: VENDOR_GREEN },
  section: { fontSize: 14, fontWeight: 'bold', color: '#1A1A1A', marginBottom: 6 },
  subhead: { fontSize: 12, fontWeight: '700', color: '#1A1A1A', marginTop: 8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reqStatus: { fontSize: 12, fontWeight: '700', color: VENDOR_GREEN },
  reqStatusPending: { color: '#E08A00' },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  lineLabel: { flex: 1, fontSize: 13, color: '#5A5A5A', marginRight: 12 },
  lineValue: { fontSize: 13, fontWeight: '600', color: '#1A1A1A', flexShrink: 1, textAlign: 'right' },
  strong: { fontWeight: 'bold', color: '#1A1A1A' },
  note: { fontSize: 11, color: '#8A8A8A', marginTop: 4 },
  error: { fontSize: 13, color: DANGER, marginTop: 8 },
  label: { fontSize: 12, fontWeight: '700', color: '#1A1A1A', marginTop: 10, marginBottom: 6 },
  link: { fontSize: 13, fontWeight: '700', color: VENDOR_GREEN, marginTop: 10 },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#1A1A1A',
    marginTop: 4,
  },
  inputText: { fontSize: 13, color: '#1A1A1A' },
  textArea: { minHeight: 60, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: '#D9D9D9', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 },
  chipOn: { borderColor: VENDOR_GREEN, backgroundColor: '#EAF6E3' },
  chipText: { fontSize: 12, color: '#1A1A1A', fontWeight: '600' },
  chipTextOn: { color: VENDOR_GREEN },
  dedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dedLabel: { flex: 1 },
  dedAmount: { width: 90 },
  box: { borderWidth: 1, borderColor: '#EAEAEA', borderRadius: 10, padding: 10, marginTop: 12 },
  payChoice: { marginTop: 8, borderTopWidth: 1, borderTopColor: '#F0F0F0', paddingTop: 4 },
  loadingSmall: { marginVertical: 12 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  btn: { flex: 1, backgroundColor: VENDOR_GREEN, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  btnGhost: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D0D0D0' },
  btnDanger: { backgroundColor: DANGER },
  btnGhostDanger: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: DANGER },
  btnOff: { backgroundColor: '#B0B0B0' },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  btnGhostText: { color: '#1A1A1A' },
  btnGhostDangerText: { color: DANGER },
  processing: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
