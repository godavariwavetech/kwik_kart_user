// Seller AI plans (designs AI02-AI04): the plans Super Admin created for AI (clothing stores only),
// bought through Razorpay. Free credits are used first; this is where a seller goes once they run
// out. Credits are added by the SERVER only after it verifies the payment (POST /payments/confirm,
// see aiPlanFlow.js) -- the app never grants them itself. goBack() returns to the AI screen, which
// refreshes its balance on focus.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, Modal, StatusBar, AppState } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import RazorpayCheckout from 'react-native-razorpay';
import { showToast } from '../../toast';
import { purchaseAiPlan } from '../../aiPlanFlow';
import * as aiSellerApi from '../../../../api/endpoints/aiSeller';
import * as paymentsApi from '../../../../api/endpoints/payments';
import { AI_PURPLE, AI_PURPLE_SOFT, AI_GREEN, AI_RED, AI_DARK, AI_LIGHT } from '../../components/aiStudio/aiStudioTheme';

const rupees = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const cr = (n) => `${n} credit${n === 1 ? '' : 's'}`;
const PLAN_ICONS = ['sunny-outline', 'diamond-outline', 'layers-outline', 'rocket-outline'];

export default function VendorAiCreditsScreen({ navigation }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [summary, setSummary] = useState(false);
  const [busy, setBusy] = useState(null); // null | 'pay' | 'verify' | 'trial'
  const [done, setDone] = useState(null); // { plan, before, after | null, pending, trial }

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await aiSellerApi.getStudio();
      setData(res.data);
      return res.data;
    } catch (e) {
      setError(e.message || 'Could not load AI plans');
      return null;
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const plans = (data?.plans || []).filter((p) => !p.is_trial);
  const trial = (data?.plans || []).find((p) => p.is_trial);
  const actions = data?.actions || [];
  const total = data?.balance?.total ?? 0;
  const free = data?.balance?.free ?? 0;
  // Free credits first: while any are left, offer only those; trial/paid plans show once they're used up.
  const freeAvailable = free > 0;
  const plan = plans.find((p) => p.id === selected);
  const popularId = plans.length > 2 ? plans[1].id : null;

  const startTrial = async () => {
    if (busy || !trial) return;
    setBusy('trial');
    const before = total;
    try {
      await aiSellerApi.startTrial(trial.id);
      const fresh = await load();
      setDone({ plan: trial, before, after: fresh ? fresh.balance.total : null, trial: true });
    } catch (e) {
      showToast(e.message || 'Could not start the trial');
      load();
    }
    setBusy(null);
  };

  // Paying by UPI can send the user to another app; when that app is used the Razorpay sheet's
  // result sometimes never reaches this one (Android drops the activity result), leaving the
  // screen on "Starting payment…" even though the money was taken. So when the app comes back to
  // the foreground mid-payment, ask the server to check with Razorpay itself (the same
  // /payments/reconcile sweep aiPlanFlow uses) and show the success screen if it was paid.
  const payRef = useRef(null); // { plan, before, finished } for the payment in flight
  useEffect(() => {
    if (busy !== 'pay' && busy !== 'verify') return undefined;
    let checking = false;
    const sub = AppState.addEventListener('change', async (state) => {
      const cur = payRef.current;
      if (state !== 'active' || !cur || cur.finished || checking) return;
      checking = true;
      for (const ms of [1500, 3000, 4000, 6000, 8000]) {
        await new Promise((r) => setTimeout(r, ms));
        if (cur.finished) break;
        try {
          const r = await paymentsApi.reconcilePayments();
          if (r?.data?.recovered) {
            cur.finished = true;
            const fresh = await load();
            setSummary(false);
            setDone({ plan: cur.plan, before: cur.before, after: fresh ? fresh.balance.total : null, pending: false });
            setBusy(null);
            break;
          }
        } catch (e) {
          // offline for a moment -- try again
        }
      }
      checking = false;
    });
    return () => sub.remove();
  }, [busy, load]);

  const pay = async () => {
    if (busy || !plan) return;
    setBusy('pay');
    const before = total;
    payRef.current = { plan, before, finished: false };
    try {
      const r = await purchaseAiPlan({
        plan,
        label: 'AI credits',
        api: {
          purchasePlan: aiSellerApi.purchasePlan,
          confirmPayment: paymentsApi.confirmPayment,
          reconcilePayments: paymentsApi.reconcilePayments,
        },
        // 'pay' while Razorpay's sheet is open; once it returns we're verifying with the server.
        checkout: (options) => RazorpayCheckout.open(options).finally(() => setBusy('verify')),
      });
      if (payRef.current?.finished) return; // the foreground check already showed the result
      payRef.current.finished = true;
      setSummary(false);
      const fresh = await load();
      setDone({ plan, before, after: fresh ? fresh.balance.total : null, pending: !!r.pending });
    } catch (e) {
      if (payRef.current?.finished) return;
      payRef.current.finished = true;
      setSummary(false);
      if (e.cancelled) showToast('Payment cancelled');
      else showToast(e.message || 'Payment failed');
      load();
    }
    setBusy(null);
  };

  if (done) {
    const added = done.plan.credits;
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <StatusBar barStyle="dark-content" backgroundColor="#F4F5F4" />
        <View style={styles.doneWrap}>
          <View style={styles.doneRing}>
            <View style={styles.doneCircle}>
              <Icon name="checkmark" size={40} color="#fff" />
            </View>
          </View>
          <Text style={styles.doneTitle}>
            {done.pending ? 'Payment received' : done.trial ? 'Free trial started' : added ? `${added} AI credits added` : 'Plan activated'}
          </Text>
          <Text style={styles.doneSub}>
            {done.pending
              ? 'Your credits will appear in a minute.'
              : 'Use your credits to fill product details and create photos with AI.'}
          </Text>
          {done.after != null && !done.pending ? (
            <View style={styles.doneChip}>
              <Icon name="sparkles" size={14} color="#fff" />
              <Text style={styles.doneChipText}>{cr(done.after)} available</Text>
            </View>
          ) : null}
          <View style={styles.doneCard}>
            <DRow label="Plan" value={`${done.plan.name}${added ? ` · ${cr(added)}` : ''}`} />
            {!done.trial ? <DRow label="Paid" value={rupees(done.plan.price)} /> : null}
            {done.after != null && !done.pending ? <DRow label="Balance" value={`${done.before} → ${done.after} credits`} /> : null}
          </View>
        </View>
        <View style={styles.doneFooter}>
          <TouchableOpacity style={styles.doneBtn} activeOpacity={0.9} onPress={() => navigation.goBack()}>
            <Icon name="sparkles" size={18} color="#fff" />
            <Text style={styles.doneBtnText}>Continue with AI</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={10} disabled={!!busy}>
          <Icon name="arrow-back" size={24} color={AI_DARK} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>AI Plans</Text>
      </View>

      {!data && !error ? (
        <View style={styles.center}>
          <ActivityIndicator color={AI_PURPLE} />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.muted}>{error}</Text>
          <TouchableOpacity style={styles.retry} onPress={load}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          <View style={styles.hero}>
            <View style={styles.flex1}>
              <Text style={styles.heroTitle}>Add products faster with AI</Text>
              <Text style={styles.heroSub}>
                Use your free credits first, then pick a plan. Balance:{' '}
                <Text style={[styles.heroBal, total < 1 && { color: AI_RED }]}>{cr(total)}</Text>
                {free > 0 ? ` (${free} free)` : ''}
              </Text>
            </View>
            <View style={styles.heroIcon}>
              <Icon name="sparkles" size={26} color={AI_PURPLE} />
            </View>
          </View>

          {freeAvailable ? (
            <View style={styles.trialCard}>
              <View style={styles.flex1}>
                <Text style={styles.planName}>Free credits</Text>
                <Text style={styles.muted}>
                  {cr(free)} free · use them first, plans appear once they're used up
                </Text>
              </View>
              <TouchableOpacity style={styles.trialBtn} activeOpacity={0.9} onPress={() => navigation.goBack()}>
                <Text style={styles.trialBtnText}>Use free</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {false && !freeAvailable && trial ? (
            <View style={styles.trialCard}>
              <View style={styles.flex1}>
                <Text style={styles.planName}>{trial.name}</Text>
                <Text style={styles.muted}>
                  {[trial.credits ? cr(trial.credits) : null, trial.trial_days ? `${trial.trial_days} days` : null]
                    .filter(Boolean)
                    .join(' · ') || 'Free trial'}
                </Text>
              </View>
              <TouchableOpacity style={[styles.trialBtn, busy && styles.btnOff]} activeOpacity={0.9} onPress={startTrial} disabled={!!busy}>
                {busy === 'trial' ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.trialBtnText}>Start free</Text>}
              </TouchableOpacity>
            </View>
          ) : null}

          {plans.length === 0 ? (
            <Text style={[styles.muted, styles.noPlans]}>No plans are available right now. Please check back soon.</Text>
          ) : (
            plans.map((p, i) => {
              const best = p.id === popularId;
              return (
                <View key={p.id} style={[styles.pack, best && styles.packBest]}>
                  <View style={styles.packTop}>
                    {p.badge_text || best ? (
                      <View style={[styles.tag, { backgroundColor: AI_GREEN }]}>
                        <Text style={styles.tagText}>{p.badge_text || 'Most Popular'}</Text>
                      </View>
                    ) : (
                      <View />
                    )}
                    {p.per_credit ? (
                      <View style={styles.perCredit}>
                        <Icon name="sparkles" size={11} color={AI_PURPLE} />
                        <Text style={styles.perCreditText}>{rupees(p.per_credit)} / credit</Text>
                      </View>
                    ) : null}
                  </View>
                  <View style={styles.packHead}>
                    <View style={styles.packIcon}>
                      <Icon name={PLAN_ICONS[i % PLAN_ICONS.length]} size={22} color={AI_PURPLE} />
                    </View>
                    <Text style={styles.packName}>{p.name}</Text>
                  </View>
                  <View style={styles.priceRow}>
                    <Text style={styles.price}>{rupees(p.price)}</Text>
                    {p.mrp && p.mrp > p.price ? <Text style={styles.mrp}> {rupees(p.mrp)}</Text> : null}
                    {p.credits ? <Text style={styles.muted}> · {cr(p.credits)}</Text> : p.unlimited ? <Text style={styles.muted}> · Unlimited</Text> : null}
                  </View>
                  {p.features.map((f, fi) => (
                    <View key={`${p.id}-${fi}`} style={styles.tick}>
                      <Icon name="checkmark" size={16} color={AI_GREEN} />
                      <Text style={[styles.tickText, f.highlight && styles.tickHi]}>{f.text}</Text>
                    </View>
                  ))}
                  <View style={styles.tick}>
                    <Icon name="checkmark" size={16} color={AI_GREEN} />
                    <Text style={styles.tickText}>One-time payment · credits never expire</Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.buy, best && styles.buyBest]}
                    activeOpacity={0.9}
                    onPress={() => {
                      setSelected(p.id);
                      setSummary(true);
                    }}
                  >
                    <Text style={[styles.buyText, best && styles.buyTextBest]}>Buy {p.name}</Text>
                  </TouchableOpacity>
                </View>
              );
            })
          )}

          {false && (actions.length || data?.fill_cost) ? (
            <View style={styles.perAction}>
              <Text style={styles.perActionTitle}>Credits needed per action</Text>
              {data?.fill_cost ? (
                <View style={styles.actionRow}>
                  <View style={styles.actionIcon}>
                    <Icon name="create-outline" size={18} color={AI_PURPLE} />
                  </View>
                  <View style={styles.flex1}>
                    <Text style={styles.actionName}>Fill product details</Text>
                    <Text style={styles.muted}>Name, category, details & description</Text>
                  </View>
                  <View style={styles.costPill}>
                    <Text style={styles.costText}>{cr(data.fill_cost)}</Text>
                  </View>
                </View>
              ) : null}
              {actions.map((a, i) => (
                <View key={a.key} style={[styles.actionRow, i === actions.length - 1 && styles.actionRowLast]}>
                  <View style={styles.actionIcon}>
                    <Icon name={a.icon} size={18} color={AI_PURPLE} />
                  </View>
                  <View style={styles.flex1}>
                    <Text style={styles.actionName}>{a.name}</Text>
                    <Text style={styles.muted}>
                      {a.desc}
                      {a.images > 1 ? ` · ${a.images} images` : ''}
                    </Text>
                  </View>
                  <View style={styles.costPill}>
                    <Text style={styles.costText}>{cr(a.credits)}</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.note}>
            <Icon name="information-circle-outline" size={16} color={AI_LIGHT} />
            <Text style={styles.noteText}>
              Credits are added once your payment is verified and are deducted only after a successful result.
            </Text>
          </View>
        </ScrollView>
      )}

      {/* Payment summary -- shown before any payment (design AI03) */}
      <Modal visible={summary} transparent animationType="slide" onRequestClose={() => !busy && setSummary(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Payment summary</Text>
            {plan ? (
              <>
                <View style={styles.sumCard}>
                  <View style={styles.packIcon}>
                    <Icon name="sparkles" size={22} color={AI_PURPLE} />
                  </View>
                  <View style={styles.flex1}>
                    <Text style={styles.packName}>{plan.name}</Text>
                    <Text style={styles.muted}>{plan.credits ? `${cr(plan.credits)} · ` : ''}never expire</Text>
                  </View>
                </View>
                <View style={styles.sumRow}>
                  <Text style={styles.sumLabel}>Amount to pay</Text>
                  <Text style={styles.sumTotal}>{rupees(plan.price)}</Text>
                </View>
                {plan.credits ? (
                  <View style={styles.afterBox}>
                    <Text style={styles.sumLabel}>Credits after purchase</Text>
                    <Text style={styles.afterValue}>
                      {total} + {plan.credits} = {total + plan.credits} credits
                    </Text>
                  </View>
                ) : null}
              </>
            ) : null}
            <TouchableOpacity style={[styles.payBtn, busy && styles.btnOff]} onPress={pay} disabled={!!busy} activeOpacity={0.9}>
              {busy ? (
                <View style={styles.payBusy}>
                  <ActivityIndicator color="#fff" size="small" />
                  <Text style={styles.payText}>{busy === 'verify' ? 'Verifying payment…' : 'Starting payment…'}</Text>
                </View>
              ) : (
                <Text style={styles.payText}>Pay {plan ? rupees(plan.price) : ''}</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancel} onPress={() => setSummary(false)} disabled={!!busy}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <View style={styles.secure}>
              <Icon name="lock-closed-outline" size={14} color={AI_LIGHT} />
              <Text style={styles.noteText}>Secure payment by Razorpay (UPI, cards, net banking).</Text>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function DRow({ label, value }) {
  return (
    <View style={styles.dRow}>
      <Text style={styles.dLabel}>{label}</Text>
      <Text style={styles.dValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  container: { flex: 1, backgroundColor: '#F4F5F4' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  muted: { fontSize: 12.5, color: AI_LIGHT },
  btnOff: { opacity: 0.65 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#EEE' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: AI_DARK },
  body: { padding: 16, paddingBottom: 28 },
  retry: { marginTop: 12, borderWidth: 1, borderColor: AI_PURPLE, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 9 },
  retryText: { color: AI_PURPLE, fontWeight: '700' },

  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, backgroundColor: '#E3F4E8', marginBottom: 14 },
  heroTitle: { fontSize: 19, fontWeight: '800', color: AI_DARK, lineHeight: 25 },
  heroSub: { fontSize: 13.5, color: AI_LIGHT, marginTop: 6, lineHeight: 19 },
  heroBal: { fontWeight: '800', color: AI_GREEN },
  heroIcon: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  noPlans: { textAlign: 'center', marginVertical: 24 },

  trialCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#BFE5CB', marginBottom: 14 },
  trialBtn: { backgroundColor: AI_GREEN, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 11, minWidth: 96, alignItems: 'center' },
  trialBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  planName: { fontSize: 16, fontWeight: '800', color: AI_DARK },

  pack: { padding: 16, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#E7E7E7', marginBottom: 14 },
  packBest: { borderColor: AI_GREEN },
  packTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 26 },
  tag: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  tagText: { color: '#fff', fontSize: 12.5, fontWeight: '800' },
  perCredit: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: AI_PURPLE_SOFT, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  perCreditText: { fontSize: 12.5, fontWeight: '700', color: AI_PURPLE },
  packHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  packIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: AI_PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  packName: { fontSize: 18, fontWeight: '800', color: AI_DARK, flexShrink: 1 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', marginTop: 12, marginBottom: 6 },
  price: { fontSize: 32, fontWeight: '800', color: AI_DARK },
  mrp: { fontSize: 15, color: '#999', textDecorationLine: 'line-through' },
  tick: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  tickText: { flex: 1, fontSize: 14, color: AI_DARK },
  tickHi: { fontWeight: '800' },
  buy: { marginTop: 14, borderWidth: 1.5, borderColor: AI_GREEN, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  buyBest: { backgroundColor: AI_GREEN },
  buyText: { fontSize: 16, fontWeight: '800', color: AI_GREEN },
  buyTextBest: { color: '#fff' },

  perAction: { padding: 16, borderRadius: 18, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E7E7E7', marginTop: 4 },
  perActionTitle: { fontSize: 17, fontWeight: '800', color: AI_DARK, marginBottom: 8 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F0F0F0' },
  actionRowLast: { borderBottomWidth: 0 },
  actionIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: AI_PURPLE_SOFT, alignItems: 'center', justifyContent: 'center' },
  actionName: { fontSize: 15, fontWeight: '700', color: AI_DARK },
  costPill: { backgroundColor: AI_PURPLE_SOFT, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 5 },
  costText: { fontSize: 12.5, fontWeight: '700', color: AI_PURPLE },
  note: { flexDirection: 'row', gap: 6, marginTop: 14, alignItems: 'flex-start' },
  noteText: { flex: 1, fontSize: 12, color: AI_LIGHT, lineHeight: 17 },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, paddingBottom: 28 },
  sheetTitle: { fontSize: 19, fontWeight: '800', color: AI_DARK, marginBottom: 14 },
  sumCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: '#E7E7E7' },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 16 },
  sumLabel: { fontSize: 14.5, color: AI_LIGHT },
  sumTotal: { fontSize: 22, fontWeight: '800', color: AI_DARK },
  afterBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14, borderRadius: 14, backgroundColor: '#F6F2FF', borderWidth: 1, borderColor: '#E3D8FB' },
  afterValue: { fontSize: 14.5, fontWeight: '800', color: AI_PURPLE },
  payBtn: { marginTop: 18, backgroundColor: AI_GREEN, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  payBusy: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  payText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  cancel: { alignItems: 'center', paddingVertical: 12 },
  cancelText: { fontSize: 14, fontWeight: '600', color: AI_LIGHT },
  secure: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },

  doneWrap: { flex: 1, alignItems: 'center', paddingHorizontal: 20, paddingTop: 70 },
  doneRing: { width: 130, height: 130, borderRadius: 65, backgroundColor: '#E3F4E8', alignItems: 'center', justifyContent: 'center' },
  doneCircle: { width: 92, height: 92, borderRadius: 46, backgroundColor: AI_GREEN, alignItems: 'center', justifyContent: 'center' },
  doneTitle: { fontSize: 24, fontWeight: '800', color: AI_DARK, marginTop: 26, textAlign: 'center' },
  doneSub: { fontSize: 14.5, color: AI_LIGHT, marginTop: 10, textAlign: 'center', lineHeight: 21 },
  doneChip: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 18, backgroundColor: AI_PURPLE, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 9 },
  doneChipText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  doneCard: { alignSelf: 'stretch', marginTop: 22, padding: 16, borderRadius: 16, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E7E7E7' },
  dRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  dLabel: { fontSize: 14.5, color: AI_LIGHT },
  dValue: { fontSize: 14.5, fontWeight: '800', color: AI_DARK, flexShrink: 1, textAlign: 'right', marginLeft: 12 },
  doneFooter: { padding: 16 },
  doneBtn: { backgroundColor: AI_GREEN, borderRadius: 14, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  doneBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
