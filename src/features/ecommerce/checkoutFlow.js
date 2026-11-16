import { colors } from "../../theme";
import { SETTLE_DELAYS } from "./subscriptionFlow";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Orchestrates ecommerce checkout, same shape as donations/donateFlow.js and
// sevas/bookingFlow.js: `api` and `checkout` are injected so this stays unit-testable
// without native Razorpay. `payment_method` picks the branch server-side; only the
// 'online' branch needs the Razorpay round trip.
export async function placeEcommerceOrder({
  orgId,
  addressId,
  deliverySlotId,
  couponCode,
  sellerCoupons, // [{ vendor_id, code }] -- one per seller (2026-11-19)
  sellerSlots, // [{ vendor_id, slot_id, date }] -- one per seller that has slots (2026-11-24)
  instructions,
  paymentMethod,
  useWallet = false,
  vendorName,
  api,
  checkout,
  wait = sleep,
}) {
  const res = await api.placeOrder({
    org_id: orgId, // orders only this org's cart
    address_id: addressId,
    delivery_slot_id: deliverySlotId,
    coupon_code: couponCode || undefined,
    seller_coupons: sellerCoupons && sellerCoupons.length ? sellerCoupons : undefined,
    // Sent even when empty: it tells the server this build picks seller slots, so a seller that
    // has bookable slots must have one picked. undefined (older callers) = no slots, as before.
    seller_slots: Array.isArray(sellerSlots) ? sellerSlots : undefined,
    instructions: instructions || undefined,
    payment_method: paymentMethod,
    use_wallet: useWallet || undefined, // spend wallet coins first (server caps it at the total)
  });
  const d = res.data;
  const placed = {
    parent_order_id: d.parent_order_id, // the buyer's one order for this checkout (multi-vendor)
    parent_order_number: d.parent_order_number, // its buyer-facing number (CheckoutScreen's success modal)
    order_id: d.order_id, order_number: d.order_number, grand_total: d.grand_total,
    wallet_amount: d.wallet_amount, payable_amount: d.payable_amount,
  };

  // Coins covered the whole online order: already paid, no Razorpay sheet.
  if (paymentMethod !== "online" || d.paid_by_wallet) return { ...placed, orders: d.orders };

  let payment;
  try {
    payment = await checkout({
      key: d.key_id,
      order_id: d.rzp_order_id,
      amount: Math.round(d.amount * 100), // rupees -> paise
      currency: "INR",
      name: "Utsav",
      description: vendorName ? `Order from ${vendorName}` : "Ecommerce order",
      theme: { color: colors.primary },
    });
  } catch (err) {
    // Sheet closed or payment failed (2026-10-09): the server reserved stock and emptied the cart
    // when the order was created -- release it so the stock returns and the items come back to the
    // cart. But a checkout "error" doesn't prove nothing was paid (2026-10-15): returning from a
    // UPI app reports one even when the money was taken. The server checks Razorpay before
    // releasing -- paid comes back as a success, in progress is asked again for ~15s.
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
        if (!r?.in_progress) break; // released (or nothing left to release)
      }
    }
    const cancelled = new Error(
      "Payment was not completed. Your items are back in your cart. If any amount was deducted, your order will be confirmed automatically.",
    );
    cancelled.paymentCancelled = true;
    throw cancelled;
  }

  // Razorpay handed back a payment id + signature: the money IS taken. /payments/confirm is
  // idempotent, so a network drop / server error is retried, and if it still can't be reached
  // the order is reported placed with confirmation pending (reconcile records it) -- never as an
  // error (client, 2026-10-15). Only a definitive 4xx refusal (e.g. refunded) is passed on.
  const body = {
    gateway_order_id: d.rzp_order_id,
    gateway_payment_id: payment.razorpay_payment_id,
    signature: payment.razorpay_signature,
  };
  for (const ms of SETTLE_DELAYS) {
    if (ms) await wait(ms);
    try {
      const confirm = await api.confirmPayment(body);
      return { ...placed, ...confirm.data };
    } catch (err) {
      if (err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) {
        err.afterPayment = true;
        throw err;
      }
    }
  }
  return { ...placed, pending: true };
}
