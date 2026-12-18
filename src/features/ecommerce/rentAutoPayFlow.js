import { colors } from "../../theme";
import { SETTLE_DELAYS } from "./subscriptionFlow";
import { placeEcommerceOrder } from "./checkoutFlow";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Online payment for a RENT order, with or without AutoPay (2026-12-26). `createOrder` places the
// rent order (rentalApi.createOrder / packagesApi.rentOrder, sending auto_pay when the switch is on)
// and `api` / `checkout` are injected like checkoutFlow.js / subscriptionFlow.js, so this stays
// testable without native Razorpay.
//
// The server decides what was actually set up. A response with rzp_subscription_id is a Razorpay
// mandate (the same one the Super Mart auto-renew uses): Checkout takes the one-time approval and the
// first payment (rent + deposit + delivery) together, and /payments/confirm verifies the subscription
// signature. Anything else -- AutoPay off, not applicable, or the server fell back -- is the existing
// online order, handed straight to placeEcommerceOrder unchanged. Result: auto_pay = whether the
// mandate is set up.
export async function placeRentOnlineOrder({ createOrder, vendorName, api, checkout, wait = sleep }) {
  const res = await createOrder();
  const d = res.data;

  if (!d.rzp_subscription_id) {
    const paid = await placeEcommerceOrder({
      paymentMethod: "online",
      vendorName,
      api: {
        placeOrder: async () => res, // already placed above
        confirmPayment: api.confirmPayment,
        releaseOrder: api.releaseOrder,
      },
      checkout,
      wait,
    });
    return { ...paid, auto_pay: false };
  }

  const placed = {
    parent_order_id: d.parent_order_id,
    order_id: d.order_id,
    order_number: d.order_number,
    grand_total: d.grand_total,
    auto_pay: true,
  };

  let payment;
  try {
    payment = await checkout({
      key: d.key_id,
      subscription_id: d.rzp_subscription_id,
      name: "Utsav",
      description: vendorName ? `Rental from ${vendorName} (AutoPay)` : "Rental (AutoPay)",
      theme: { color: colors.primary },
    });
  } catch (err) {
    // A checkout "error" doesn't prove nothing was paid (returning from a UPI app often reports one
    // after the money was taken). The server asks Razorpay before releasing the order -- an
    // approved mandate is never released -- and replies paid / in progress / released.
    if (api.releaseOrder && d.parent_order_id) {
      for (let i = 0; i < SETTLE_DELAYS.length; i++) {
        if (SETTLE_DELAYS[i]) await wait(SETTLE_DELAYS[i]);
        let r;
        try {
          r = (await api.releaseOrder(d.parent_order_id, i === SETTLE_DELAYS.length - 1))?.data;
        } catch (e) {
          continue; // offline for a moment -- try again
        }
        if (r?.paid) return placed;
        if (!r?.in_progress) break; // released
      }
    }
    const cancelled = new Error(
      "Payment was not completed, so the order was not placed. If any amount was deducted, your order will be confirmed automatically.",
    );
    cancelled.paymentCancelled = true;
    throw cancelled;
  }

  // Razorpay returned the subscription id + payment id + signature: the mandate is approved and the
  // first payment taken. /payments/confirm is idempotent, so a network drop is retried; if it still
  // can't be reached the order is reported placed with confirmation pending (reconcile records it).
  const body = {
    gateway_subscription_id: payment.razorpay_subscription_id || d.rzp_subscription_id,
    gateway_payment_id: payment.razorpay_payment_id,
    signature: payment.razorpay_signature,
  };
  for (const ms of SETTLE_DELAYS) {
    if (ms) await wait(ms);
    try {
      const confirm = await api.confirmPayment(body);
      return { ...placed, ...confirm.data, auto_pay: true };
    } catch (err) {
      if (err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) {
        err.afterPayment = true;
        throw err;
      }
    }
  }
  return { ...placed, pending: true };
}
