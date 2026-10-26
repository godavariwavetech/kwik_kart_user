import api from "../axios";

export const confirmPayment = (payload) => api.post("/payments/confirm", payload);

// Ask the server to re-check any of this user's payments that never got confirmed (the app
// was killed or crashed after the gateway captured). Safe to call on every visit — it only
// touches rows still at "created" and is idempotent.
export const reconcilePayments = () => api.post("/payments/reconcile");
