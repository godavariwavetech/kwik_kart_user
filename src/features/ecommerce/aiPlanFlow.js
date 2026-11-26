import { colors } from "../../theme";
import { SETTLE_DELAYS } from "./subscriptionFlow";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Buys a Virtual Try-On plan. Same shape as subscriptionFlow.js / checkoutFlow.js: `api` and
// `checkout` are injected so it stays testable without native Razorpay.
//   api: { purchasePlan, confirmPayment, reconcilePayments, getPlans }
//
// Credits are only ever granted by the SERVER, after POST /payments/confirm has verified the
// Razorpay signature (or reconcile has asked Razorpay itself). The checkout callback here proves
// nothing on its own. Repeated taps/callbacks are safe: the server has one pending purchase per
// order and the confirm path is idempotent (status 1 -> 3 under a row lock, ledger keys unique).
//
// Resolves { ok: true, ...artifact } once the server says it's paid, { pending: true } when
// Razorpay reported success but the server hasn't recorded it yet (reconcile will), and rejects
// with err.paymentCancelled for a dismissed/failed checkout where nothing was taken.
export async function purchaseAiPlan({ plan, api, checkout, wait = sleep, label = "Virtual Try-On" }) {
  const res = await api.purchasePlan(plan.id);
  const d = res.data;

  let payment;
  try {
    payment = await checkout({
      key: d.key_id,
      order_id: d.rzp_order_id,
      amount: Math.round(d.amount * 100), // rupees -> paise
      currency: "INR",
      name: "Kwikkart",
      description: `${plan.name} - ${label}`,
      theme: { color: colors.primary },
    });
  } catch (err) {
    // A checkout "error" doesn't prove nothing was paid (UPI apps return errors after capture):
    // ask the server to check with Razorpay before telling the user it failed.
    const settled = await settle(plan, api, wait);
    if (settled) return { ok: true, ...settled };
    const e = new Error(
      err?.code === 0 || /cancel/i.test(err?.description || err?.message || "")
        ? "Payment cancelled."
        : "Payment was not completed. If money was deducted, your credits will be added automatically in a few minutes.",
    );
    e.paymentCancelled = true;
    e.cancelled = err?.code === 0 || /cancel/i.test(err?.description || err?.message || "");
    throw e;
  }

  try {
    const confirm = await api.confirmPayment({
      gateway_order_id: d.rzp_order_id,
      gateway_payment_id: payment.razorpay_payment_id,
      signature: payment.razorpay_signature,
    });
    return { ok: true, ...confirm.data };
  } catch (err) {
    // The server looked at the payment and refused it (bad signature, refunded...).
    if (err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) {
      err.afterPayment = true;
      throw err;
    }
    // Network drop / 5xx: Razorpay said paid, so give reconcile a chance to record it.
    const settled = await settle(plan, api, wait);
    if (settled) return { ok: true, ...settled };
    return { pending: true };
  }
}

// Asks the server to reconcile, then checks whether credits really arrived (the free/trial plan
// list no longer matters here -- only that reconcile recovered a payment). Never throws.
async function settle(plan, api, wait) {
  if (!api.reconcilePayments) return null;
  for (const ms of SETTLE_DELAYS) {
    if (ms) await wait(ms);
    try {
      const r = await api.reconcilePayments();
      if (r?.data?.recovered) return { recovered: true };
    } catch (e) {
      // offline for a moment -- try again
    }
  }
  return null;
}
