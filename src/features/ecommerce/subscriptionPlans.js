import { addDays, addMonths, differenceInCalendarDays, format } from "date-fns";

// Display math for supermart_subscription_plans_t rows (GET /ecommerce/subscription-plans).
// total_price is what one whole cycle costs (2026-10-19). free_months is a bonus on the FIRST
// period only: 6 months + 1 free runs 7 months before the first auto-renew charge, then renews
// every 6 (the backend's start_at / renewal math). plan_type 2 = trial.
// billing_cycle: 1 monthly, 2 annual, 3 quarterly, 4 half-yearly (mirrors the backend's CYCLE_MONTHS).
const CYCLES = {
  1: { months: 1, unit: "/month", cycleLabel: "Paid monthly", typeLabel: "Monthly Subscription", every: "month" },
  3: { months: 3, unit: "/3 months", cycleLabel: "Paid quarterly", typeLabel: "Quarterly Subscription", every: "3 months" },
  4: { months: 6, unit: "/6 months", cycleLabel: "Paid half-yearly", typeLabel: "Half-Yearly Subscription", every: "6 months" },
  2: { months: 12, unit: "/year", cycleLabel: "Paid annually", typeLabel: "Annual Subscription", every: "year" },
};

export const isTrial = (plan) => Number(plan?.plan_type) === 2;
export const isAnnual = (plan) => !isTrial(plan) && Number(plan?.billing_cycle) === 2;
export const planCycle = (plan) => CYCLES[Number(plan?.billing_cycle)] || CYCLES[1];
// Clamped 0-11 like the backend's freeMonths().
export const freeMonths = (plan) => (isTrial(plan) ? 0 : Math.min(Math.max(Number(plan?.free_months) || 0, 0), 11));

export const rupees = (n) => `₹${(Number(n) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export function planPricing(plan) {
  if (isTrial(plan)) {
    const days = Number(plan.trial_days) || 0;
    return { total: 0, original: 0, savings: 0, perMonth: 0, unit: "", cycleLabel: `${days}-day free trial`, typeLabel: "Free Trial" };
  }
  const total = Number(plan?.total_price) || 0;
  const cycle = planCycle(plan);
  const free = freeMonths(plan);
  const perMonth = total / cycle.months;
  // actual_price: Super Admin's pre-discount price for one cycle (struck through next to total_price).
  // Ignored unless it's above total_price; otherwise the plan's own rate is the "actual" one.
  const actual = Number(plan?.actual_price) || 0;
  const actualPerMonth = actual > total ? actual / cycle.months : perMonth;
  // What the first period (cycle + free months) would cost at the actual rate.
  const original = actualPerMonth * (cycle.months + free);
  return {
    total,
    original,
    savings: original - total,
    perMonth,
    freeMonths: free,
    months: cycle.months,
    unit: cycle.unit,
    cycleLabel: cycle.cycleLabel,
    typeLabel: cycle.typeLabel,
  };
}

// "2026-10-27" -> local Date for that calendar day (never shifted by timezone), or null.
export function parseYmd(s) {
  const [y, m, d] = String(s || "").split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
}

export const fmtDate = (d) => format(d, "dd MMM yyyy");

// Starts on `start` (today unless the plan begins after the free trial / current plan); end is
// the last day the first period covers -- the cycle plus any free months. firstRenewal is the
// day after (when auto-renew first charges), secondRenewal one plain cycle later.
export function planPeriod(plan, start = new Date()) {
  const next = isTrial(plan)
    ? addDays(start, Number(plan.trial_days) || 0)
    : addMonths(start, planCycle(plan).months + freeMonths(plan));
  const secondRenewal = isTrial(plan) ? null : addMonths(next, planCycle(plan).months);
  return { start, end: addDays(next, -1), firstRenewal: next, secondRenewal, fmt: fmtDate };
}

// What a paid plan works out to per day: its price over the calendar days this purchase covers
// (free months included -- they're part of what the price buys). null for a trial / unpriced plan.
// `amount` overrides the price spread over those days, e.g. planPricing's `original` for the
// struck-through actual per-day figure.
export function perDayPrice(plan, start = new Date(), amount = plan?.total_price) {
  if (isTrial(plan)) return null;
  const total = Number(amount) || 0;
  const days = differenceInCalendarDays(planPeriod(plan, start).firstRenewal, start);
  return total > 0 && days > 0 ? total / days : null;
}

export function planSubtitle(plan) {
  if (isTrial(plan)) return `Valid for ${Number(plan.trial_days) || 0} days · No payment required`;
  const p = planPricing(plan);
  return `${p.cycleLabel.replace("Paid", "Billed")} · ${rupees(p.total)} every ${planCycle(plan).every}`;
}

// When a plan bought now would start (GET /ecommerce/subscriptions/status): the day after the
// free trial or the current plan ends -- the server starts it there so no paid/free days are lost.
export function nextPlanStart(status) {
  if (!status) return new Date();
  const until = status.state === "active" ? status.subscription?.end_date : status.state === "trial" ? status.trial?.end : null;
  const end = parseYmd(until);
  return end ? addDays(end, 1) : new Date();
}

// What a plan's card lists: its dashboard feature bullets, or for a duration-based plan (plan_mode 2,
// no feature list) what every paid plan gives the store. [{ key, text, highlight }]
export function planBenefits(plan) {
  if (plan?.features?.length) {
    return plan.features.map((f) => ({ key: `f${f.id}`, text: f.feature_text, highlight: !!f.is_highlight }));
  }
  if (isTrial(plan)) return [];
  const { months } = planCycle(plan);
  const free = freeMonths(plan);
  return [
    free
      ? `Full Super Mart access for ${months + free} months (${months} + ${free} free) on your first purchase`
      : `Full Super Mart access for ${months} month${months > 1 ? "s" : ""}`,
    "Accept every customer order",
    "Unlimited sellers, products and orders",
  ].map((text, i) => ({ key: `d${i}`, text, highlight: false }));
}
