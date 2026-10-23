// Other apps' price range (2026-10-15) -- entered optionally on the admin / seller product form
// (other_price_min / other_price_max), shown to customers next to our price so they can compare.
// "₹100 – ₹150", "₹120" when both ends match, or null when not entered.
const fmt = (n) => `₹${Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export function otherPriceLabel(product) {
  const min = Number(product?.other_price_min);
  const max = Number(product?.other_price_max);
  if (!(min > 0) && !(max > 0)) return null;
  const lo = min > 0 ? min : max;
  const hi = max > 0 ? max : min;
  return lo === hi ? fmt(lo) : `${fmt(lo)} – ${fmt(hi)}`;
}
