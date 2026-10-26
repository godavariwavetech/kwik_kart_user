// Order item quantities after a vendor modification (2026-10-22). `qty` is the packs ordered;
// `revised_qty` (decimal, may be a partial pack) is set once the store cut it for lack of stock.
// Shared by the vendor's VendorOrderTrackingScreen and the buyer's OrderDetailsScreen.

export const effectiveQty = (item) =>
  item.revised_qty !== null && item.revised_qty !== undefined ? Number(item.revised_qty) : Number(item.qty);

export const isRevised = (item) =>
  item.revised_qty !== null && item.revised_qty !== undefined && Number(item.revised_qty) !== Number(item.qty);

// A line the store added while modifying the order -- another size of a product the customer
// ordered, e.g. 2 kg packs instead of a 5 kg bag (2026-10-24).
export const isAdded = (item) => Number(item.added_by_modification) === 1;

// 1 -> "1", 0.5 -> "0.5", 0.333 -> "0.333"
export const fmtQty = (n) => String(Math.round(Number(n) * 1000) / 1000);

const UNITS = { g: ['g', 1], gm: ['g', 1], gms: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], l: ['ml', 1000], ltr: ['ml', 1000] };

// The weight/volume a quantity of packs comes to, when weight_label reads like "500 g" or "1 kg":
// (0.5, "500 g") -> "250 g", (1.5, "1 kg") -> "1.5 kg". null when the label isn't a plain amount.
export function amountFor(qty, weightLabel) {
  const m = String(weightLabel || '').trim().match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)$/);
  if (!m || !UNITS[m[2].toLowerCase()]) return null;
  const [base, factor] = UNITS[m[2].toLowerCase()];
  const total = Number(m[1]) * factor * Number(qty);
  const big = base === 'g' ? 'kg' : 'l';
  const value = total >= 1000 ? `${Math.round(total) / 1000} ${big}` : `${Math.round(total * 10) / 10} ${base}`;
  return value;
}

export const fmtMoney = (n) => `₹${(Number(n) || 0).toFixed(2)}`;
