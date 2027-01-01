// Virtual Try-On credits (2026-11-26, redesigned): balance card, credit packs and a pay bar. The
// packs are the plans Super Admin created for customers (GET /my/ai/plans), bought through
// Razorpay. Credits are added by the server only after it verifies the payment -- see aiPlanFlow.js.
// Free try-ons first: while any are left only the free offer is shown; the trial and the packs
// appear once they are used up. Opened from VirtualTryOnPreview when the user has no credits left,
// from its balance chip, or from the product page's paywall sheet, with route.params
// { productId, productName, planId? } (planId preselects a pack).
// Returns to the try-on screen (goBack) after a purchase/trial so the user can carry on.
import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import RazorpayCheckout from 'react-native-razorpay';
import { showToast } from '../../toast';
import { purchaseAiPlan } from '../../aiPlanFlow';
import * as aiApi from '../../../../api/endpoints/aiCustomer';
import * as paymentsApi from '../../../../api/endpoints/payments';

const PURPLE = '#641E32';
const PURPLE_DARK = '#641E32';
const GREEN = '#4E7D5B';
const GREEN_SOFT = '#EAF1EA';
const DARK = '#641E32';
const LIGHT = '#7D6F70';
const BORDER = '#EADFD0';

const rupees = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const rupeesExact = (n) => `₹${Number(n).toFixed(2)}`;
const creditsOf = (p) => (p.unlimited ? null : p.credits || null);
const creditsText = (p) => (p.unlimited ? 'Unlimited try-ons' : p.credits ? `${p.credits} credits` : null);

export default function VirtualTryOnPlansScreen({ navigation, route }) {
  const { productId, productName, planId, exhibitionId, contestId, orgId, showPacks } = route?.params || {}; // planId: pack picked on the paywall sheet; showPacks: opened to buy, so the packs show even while free try-ons are left
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(null); // null | 'pay' | 'verify' | 'trial'

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await aiApi.getPlans(productId, exhibitionId, contestId ? { contestId, orgId } : undefined);
      setData(res.data);
      setSelected(
        (cur) =>
          cur ??
          res.data.plans.find((p) => !p.is_trial && p.id === planId)?.id ??
          res.data.plans.find((p) => !p.is_trial)?.id ??
          null,
      );
    } catch (e) {
      setError(e.message || 'Could not load plans');
    }
  }, [productId, planId, exhibitionId, contestId, orgId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const balance = data?.balance;
  // What a try-on can really spend: the exhibition / store credits given to this customer plus their own.
  const usable = data?.usable_total ?? balance?.total ?? 0;
  const grants = (data?.grants || []).filter((g) => Number(g.remaining) > 0);
  const freeLeft = balance?.free || 0;
  const perCycle = data?.free?.per_cycle || 0;
  const perTry = data?.credits_per_try || 1;
  const paid = (data?.plans || []).filter((p) => !p.is_trial);
  const trial = (data?.plans || []).find((p) => p.is_trial);
  // Free allowance still unused -> offer ONLY that; once it's used up (or none is configured) show
  // the trial and the credit packs.
  const freeAvailable = !!data?.free?.configured && freeLeft > 0;
  const buying = !freeAvailable || !!showPacks;
  const plan = !buying ? null : paid.find((p) => p.id === selected);

  // Per-try price of each pack, and "Save N%" against the dearest pack (or the pack's own MRP).
  const perTryPrice = (p) => (creditsOf(p) ? p.price / (creditsOf(p) / perTry) : null);
  const rates = paid.map(perTryPrice).filter((v) => v != null);
  const worst = rates.length ? Math.max(...rates) : null;
  const savePct = (p) => {
    if (p.mrp && p.mrp > p.price) return Math.round((1 - p.price / p.mrp) * 100);
    const r = perTryPrice(p);
    return r != null && worst && r < worst ? Math.round((1 - r / worst) * 100) : 0;
  };
  const popularId = paid.find((p) => p.badge_text)?.id ?? (paid.length > 2 ? paid[1].id : null);

  const done = (msg) => {
    showToast(msg);
    navigation.goBack(); // back into the try-on flow; it refreshes its balance on focus
  };

  const startTrial = async () => {
    if (busy || !trial) return;
    setBusy('trial');
    try {
      await aiApi.startTrial(trial.id);
      done('Free trial started - your try-ons are ready');
    } catch (e) {
      showToast(e.message || 'Could not start the trial');
      load();
    }
    setBusy(null);
  };

  const pay = async () => {
    if (busy || !plan) return;
    setBusy('pay');
    try {
      const r = await purchaseAiPlan({
        plan,
        api: {
          purchasePlan: aiApi.purchasePlan,
          confirmPayment: paymentsApi.confirmPayment,
          reconcilePayments: paymentsApi.reconcilePayments,
        },
        // 'pay' while Razorpay's sheet is open; once it returns we're verifying with the server.
        checkout: (options) => RazorpayCheckout.open(options).finally(() => setBusy('verify')),
      });
      if (r.pending) {
        showToast('Payment received - your credits will appear in a minute');
        navigation.goBack();
      } else {
        done('Payment successful - try-on credits added');
      }
    } catch (e) {
      if (e.cancelled) showToast('Payment cancelled');
      else showToast(e.message || 'Payment failed');
      load();
    }
    setBusy(null);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={10} disabled={!!busy}>
          <Icon name="arrow-back" size={24} color={DARK} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Try-On Credits</Text>
      </View>

      {!data && !error ? (
        <View style={styles.center}>
          <ActivityIndicator color={PURPLE} />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errText}>{error}</Text>
          <TouchableOpacity style={styles.retry} onPress={load}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {/* Balance */}
            <LinearGradient colors={[PURPLE, PURPLE_DARK]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.balanceCard}>
              <View style={styles.balanceTop}>
                <Text style={styles.balanceLabel}>Your balance</Text>
                <Icon name="sparkles" size={18} color="#FFFFFF" />
              </View>
              <View style={styles.balanceRow}>
                <Text style={styles.balanceNum}>{usable}</Text>
                <Text style={styles.balanceUnit}>credit{usable === 1 ? '' : 's'}</Text>
              </View>
              {grants.length ? (
                <View style={{ marginBottom: 8 }}>
                  {grants.map((g) => (
                    <Text key={g.id} style={styles.balanceSub}>
                      {g.scope_type === 'exhibition' ? 'Exhibition credits' : g.scope_type === 'stall' ? 'Stall credits' : 'Store credits'}
                      {g.scope_name ? ` · ${g.scope_name}` : ''}: {g.remaining}
                    </Text>
                  ))}
                  <Text style={styles.balanceSub}>Your own credits: {balance?.total || 0}</Text>
                </View>
              ) : null}
              <View style={styles.balanceBottom}>
                <Text style={styles.balanceSub}>
                  {data.free?.configured && freeLeft > 0 ? `Free tries: ${freeLeft} of ${perCycle || freeLeft} left` : ' '}
                </Text>
                <Text style={styles.balanceSub}>
                  1 try-on = {perTry} credit{perTry === 1 ? '' : 's'}
                </Text>
              </View>
            </LinearGradient>

            {productName ? <Text style={styles.forProduct} numberOfLines={1}>For: {productName}</Text> : null}

            {/* Free allowance first */}
            {freeAvailable ? (
              <>
                <View style={styles.freeCard}>
                  <Icon name="gift-outline" size={18} color={GREEN} />
                  <Text style={styles.freeText}>
                    FREE · {freeLeft} free try-on{freeLeft === 1 ? '' : 's'} available
                    {data.free.one_time ? '' : ' this month'}
                  </Text>
                </View>
                <TouchableOpacity style={styles.primaryBtn} activeOpacity={0.9} onPress={() => navigation.goBack()}>
                  <Icon name="sparkles" size={17} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Use my free try-on</Text>
                </TouchableOpacity>
              </>
            ) : null}
            {buying ? (
              <>
                {data.free?.configured && !freeAvailable ? <Text style={styles.usedUp}>Your free try-ons are used up.</Text> : null}

                {/* Free trial plan (Super Admin) */}
                {trial ? (
                  <View style={styles.trialCard}>
                    <View style={styles.flex1}>
                      <Text style={styles.planName}>{trial.name}</Text>
                      <Text style={styles.planSub}>
                        {[creditsText(trial), trial.trial_days ? `${trial.trial_days} days` : null].filter(Boolean).join(' · ') ||
                          'Free trial'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.trialBtn, busy && styles.disabled]}
                      activeOpacity={0.9}
                      onPress={startTrial}
                      disabled={!!busy}
                    >
                      {busy === 'trial' ? (
                        <ActivityIndicator color="#FFFFFF" size="small" />
                      ) : (
                        <Text style={styles.trialBtnText}>Start free</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                ) : null}

                {/* Credit packs */}
                <Text style={styles.section}>Choose a credit pack</Text>
                {paid.length === 0 ? (
                  <Text style={styles.muted}>No plans are available right now. Please check back soon.</Text>
                ) : (
                  paid.map((p) => {
                    const on = p.id === selected;
                    const popular = p.id === popularId;
                    const rate = perTryPrice(p);
                    const save = savePct(p);
                    return (
                      <TouchableOpacity
                        key={p.id}
                        style={[styles.packCard, on && styles.packCardOn, popular && styles.packCardPopular]}
                        activeOpacity={0.9}
                        onPress={() => setSelected(p.id)}
                      >
                        {popular ? (
                          <View style={styles.popularTag}>
                            <Text style={styles.popularText}>{(p.badge_text || 'Most popular').toUpperCase()}</Text>
                          </View>
                        ) : null}
                        <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
                        <View style={styles.flex1}>
                          <Text style={styles.packName}>{p.name}</Text>
                          {creditsText(p) ? <Text style={styles.packCredits}>{creditsText(p)}</Text> : null}
                          {rate != null ? <Text style={styles.packRate}>{rupeesExact(rate)} per try-on</Text> : null}
                        </View>
                        <View style={styles.priceCol}>
                          <Text style={styles.price}>{rupees(p.price)}</Text>
                          {save > 0 ? (
                            <View style={styles.saveChip}>
                              <Text style={styles.saveText}>Save {save}%</Text>
                            </View>
                          ) : null}
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}

                {paid.length ? (
                  <View style={styles.perks}>
                    <View style={styles.perkRow}>
                      <Icon name="checkmark" size={16} color={GREEN} />
                      <Text style={styles.perkText}>Use on any product with Virtual Try-On</Text>
                    </View>
                    <View style={styles.perkRow}>
                      <Icon name="checkmark" size={16} color={GREEN} />
                      <Text style={styles.perkText}>Credits never expire - use them whenever you want</Text>
                    </View>
                    <View style={styles.perkRow}>
                      <Icon name="shield-checkmark-outline" size={16} color={GREEN} />
                      <Text style={styles.perkText}>No credit is used if a preview fails to generate</Text>
                    </View>
                  </View>
                ) : null}

                {paid.length ? (
                  <View style={styles.payVia}>
                    <View style={styles.payViaIcon}>
                      <Icon name="lock-closed-outline" size={18} color={LIGHT} />
                    </View>
                    <View style={styles.flex1}>
                      <Text style={styles.payViaTitle}>Secure payment by Razorpay</Text>
                      <Text style={styles.payViaSub}>UPI, cards and netbanking - you choose when you pay</Text>
                    </View>
                  </View>
                ) : null}
              </>
            ) : null}
          </ScrollView>

          {plan ? (
            <View style={styles.footer}>
              <View style={styles.footerInfo}>
                <Text style={styles.footerPrice}>{rupees(plan.price)}</Text>
                {creditsText(plan) ? <Text style={styles.footerCredits}>{creditsText(plan)}</Text> : null}
              </View>
              <TouchableOpacity style={[styles.payBtn, busy && styles.disabled]} activeOpacity={0.9} onPress={pay} disabled={!!busy}>
                {busy ? (
                  <View style={styles.payBusy}>
                    <ActivityIndicator color="#FFFFFF" size="small" />
                    <Text style={styles.payBtnText}>{busy === 'verify' ? 'Verifying payment…' : 'Starting payment…'}</Text>
                  </View>
                ) : (
                  <Text style={styles.payBtnText}>Pay {rupees(plan.price)}</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : null}
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  container: { flex: 1, backgroundColor: '#F4ECDF' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#EADFD0',
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: DARK },
  body: { padding: 16, paddingBottom: 24 },
  forProduct: { fontSize: 13, color: LIGHT, marginTop: 12 },
  errText: { color: LIGHT, textAlign: 'center', marginBottom: 12 },
  retry: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: PURPLE },
  retryText: { color: PURPLE, fontWeight: '700' },

  balanceCard: { borderRadius: 18, padding: 18 },
  balanceTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  balanceLabel: { fontSize: 13, color: 'rgba(255,255,255,0.85)' },
  balanceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 6 },
  balanceNum: { fontSize: 40, fontWeight: '700', color: '#FFFFFF' },
  balanceUnit: { fontSize: 16, fontWeight: '600', color: '#FFFFFF' },
  balanceBottom: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  balanceSub: { fontSize: 12.5, color: 'rgba(255,255,255,0.9)' },

  freeCard: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: GREEN_SOFT },
  freeText: { fontSize: 14, fontWeight: '700', color: GREEN },
  usedUp: { marginTop: 12, fontSize: 13, color: LIGHT },
  primaryBtn: {
    marginTop: 10,
    backgroundColor: PURPLE,
    borderRadius: 14,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },

  trialCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 14,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#4E7D5B',
  },
  trialBtn: { backgroundColor: GREEN, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10, minWidth: 92, alignItems: 'center' },
  trialBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },

  section: { fontSize: 16, fontWeight: '700', color: DARK, marginTop: 20, marginBottom: 12 },
  muted: { fontSize: 13, color: LIGHT },
  planName: { fontSize: 15, fontWeight: '700', color: DARK },
  planSub: { fontSize: 12.5, color: LIGHT, marginTop: 2 },

  packCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: BORDER,
    marginBottom: 12,
  },
  packCardPopular: { marginTop: 8 },
  packCardOn: { borderColor: PURPLE, backgroundColor: '#F1E3E7' },
  popularTag: {
    position: 'absolute',
    top: -10,
    left: 14,
    backgroundColor: PURPLE,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  popularText: { fontSize: 10, fontWeight: '700', color: '#FFFFFF', letterSpacing: 0.4 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#B3A6A1', alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: PURPLE },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: PURPLE },
  packName: { fontSize: 15, fontWeight: '700', color: DARK },
  packCredits: { fontSize: 14, fontWeight: '700', color: DARK, marginTop: 2 },
  packRate: { fontSize: 12.5, color: LIGHT, marginTop: 2 },
  priceCol: { alignItems: 'flex-end', gap: 6 },
  price: { fontSize: 18, fontWeight: '700', color: DARK },
  saveChip: { backgroundColor: GREEN_SOFT, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  saveText: { fontSize: 12, fontWeight: '700', color: GREEN },

  perks: { marginTop: 8, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: '#EADFD0', gap: 10 },
  perkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  perkText: { flex: 1, fontSize: 13, color: DARK },

  payVia: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: '#EADFD0' },
  payViaIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#EEE4D6', alignItems: 'center', justifyContent: 'center' },
  payViaTitle: { fontSize: 14, fontWeight: '700', color: DARK },
  payViaSub: { fontSize: 12, color: LIGHT, marginTop: 2 },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EADFD0',
  },
  footerInfo: { minWidth: 84 },
  footerPrice: { fontSize: 20, fontWeight: '700', color: DARK },
  footerCredits: { fontSize: 12.5, fontWeight: '700', color: PURPLE },
  payBtn: { flex: 1, backgroundColor: PURPLE, borderRadius: 14, paddingVertical: 15, alignItems: 'center', justifyContent: 'center' },
  payBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  payBusy: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  disabled: { opacity: 0.65 },
});
