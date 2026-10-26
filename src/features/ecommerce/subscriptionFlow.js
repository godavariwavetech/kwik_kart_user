import { colors } from "../../theme";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// How long to keep asking the server whether a payment landed (ms before each try, ~15s total).
// Right after returning from a UPI app Razorpay often hasn't marked the payment captured yet, so
// one check straight away can miss money that was taken (2026-10-15).
export const SETTLE_DELAYS = [0, 2000, 3000, 4000, 6000];

// Buys a Super Mart plan for a store, same shape as checkoutFlow.js: `api` and `checkout` are
// injected so this stays unit-testable without native Razorpay. The server prices the plan; a
// trial comes back already active, a paid plan goes through Razorpay then /payments/confirm.
//
// Never reports a paid plan as failed (client, 2026-10-15): resolves with the activated plan, or
// with { pending: true } when Razorpay says it was paid but the server hasn't recorded it yet
// (reconcile / Home's getSubscriptionStatusFresh finish that) -- either way the buyer gets the
// success screen. It only rejects when nothing was paid, or the server definitively refused.
export async function purchaseSubscription({ orgId, plan, autoRenew, api, checkout, wait = sleep }) {
  const res = await api.startSubscription(orgId, plan.id, autoRenew);
  const d = res.data;
  if (d.trial) return d;
  // Auto-renew (2026-10-15): the server returns a Razorpay Subscription (rzp_subscription_id) --
  // Checkout then takes the one-time mandate approval (UPI AutoPay / card / e-mandate) and the first
  // period's payment together. Without one (auto-renew off, or the server fell back) it's a
  // one-off order. d.auto_renew is what was actually set up -- never assume the request was honoured.
  const mandate = !!d.rzp_subscription_id;
  const done = (data) => ({ subscription_id: d.subscription_id, auto_renew: !!d.auto_renew, ...data });

  let payment;
  try {
    payment = await checkout(
      mandate
        ? {
            key: d.key_id,
            subscription_id: d.rzp_subscription_id,
            name: "Utsav",
            description: `${plan.name} subscription (auto-renew)`,
            theme: { color: colors.primary },
          }
        : {
            key: d.key_id,
            order_id: d.rzp_order_id,
            amount: Math.round(d.amount * 100), // rupees -> paise
            currency: "INR",
            name: "Utsav",
            description: `${plan.name} subscription`,
            theme: { color: colors.primary },
          },
    );
  } catch (err) {
    // A checkout "error" doesn't prove nothing was paid (2026-10-14): returning from a UPI app
    // (GPay etc.) hands back "Something went wrong" -- or the app gets restarted -- after the
    // money was captured. Ask the server to check with Razorpay before saying otherwise.
    const settled = await settlePayment(orgId, d.subscription_id, api, wait);
    if (settled) return done(settled);
    const cancelled = new Error(
      "Payment was not completed. If any amount was deducted, your plan will be activated automatically in a few minutes.",
    );
    cancelled.paymentCancelled = true;
    throw cancelled;
  }

  try {
    const confirm = await api.confirmPayment(
      mandate
        ? {
            gateway_subscription_id: payment.razorpay_subscription_id || d.rzp_subscription_id,
            gateway_payment_id: payment.razorpay_payment_id,
            signature: payment.razorpay_signature,
          }
        : {
            gateway_order_id: d.rzp_order_id,
            gateway_payment_id: payment.razorpay_payment_id,
            signature: payment.razorpay_signature,
          },
    );
    return done(confirm.data);
  } catch (err) {
    // The server looked at this payment and refused it (e.g. refunded) -- that's its answer.
    if (err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) {
      err.afterPayment = true;
      throw err;
    }
    // Network drop / server error: Razorpay already said paid, so this IS a success -- just
    // not recorded yet. Give reconcile a chance to activate it, else report it as activating.
    const settled = await settlePayment(orgId, d.subscription_id, api, wait);
    if (settled) return done(settled);
    return done({ pending: true });
  }
}

// The activated plan once the server shows THIS subscription active (reconcile fulfils anything
// Razorpay captured), else null after SETTLE_DELAYS runs out. Never throws.
async function settlePayment(orgId, subscriptionId, api, wait) {
  if (!api.reconcilePayments || !api.getSubscriptionStatus) return null;
  for (const ms of SETTLE_DELAYS) {
    if (ms) await wait(ms);
    try {
      const r = await api.reconcilePayments().catch(() => null);
      const st = await api.getSubscriptionStatus(orgId);
      const sub = st?.data?.subscription;
      if (sub && (subscriptionId ? Number(sub.id) === Number(subscriptionId) : r?.data?.recovered)) return sub;
    } catch (e) {
      // offline for a moment -- try again
    }
  }
  return null;
}
