// Virtual Try-On credits as the SERVER reports them (GET /my/ai/plans). Nothing here decides who gets
// what: the server picks the grants that apply (stall / exhibition / org, by product and the exhibition
// the customer joined), checks their dates, and spends them first. This only formats that answer.
//   info.balance      platform credits { free, subscription, purchased, total }
//   info.grants       [{ scope_type, scope_name, remaining, valid_to }] that apply to this product
//   info.usable_total grants + platform credits -- what try-ons can actually use

// Credits one try-on can use right now. Falls back to the platform balance for an older server.
export const vtUsable = (info) => Number(info?.usable_total ?? info?.balance?.total ?? 0);

const tries = (n) => `${n} try-on${n === 1 ? '' : 's'}`;
const SCOPE_LABEL = { stall: 'seller', exhibition: 'exhibition', org: 'store' };
const day = (d) => {
  const t = new Date(d);
  return Number.isNaN(t.getTime()) ? null : t.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

// What the credit chip on the Virtual Try-On card shows: { text, free, note }.
//   free  -> green "gift" look (free tries or grant credits are available)
//   note  -> optional second line naming where grant credits come from and when they end
export function vtChipModel(info) {
  if (!info) return null;
  const usable = vtUsable(info);
  const grants = (info.grants || []).filter((g) => g.remaining > 0);
  const freeLeft = info.balance?.free || 0;
  if (grants.length) {
    return {
      free: true,
      text: `${tries(usable)} left`,
      note: grants
        .map((g) => {
          const until = g.valid_to ? day(g.valid_to) : null;
          return `${g.remaining} from ${g.scope_name || SCOPE_LABEL[g.scope_type] || 'offer'}${until ? ` (till ${until})` : ''}`;
        })
        .join(' · '),
    };
  }
  if (freeLeft > 0) {
    const perCycle = info.free?.configured && info.free?.per_cycle ? ` of ${info.free.per_cycle}` : '';
    return { free: true, text: `FREE · ${freeLeft}${perCycle} ${freeLeft === 1 ? 'try' : 'tries'} left`, note: null };
  }
  if (usable > 0) return { free: false, text: `${tries(usable)} left`, note: null };
  return { free: false, text: 'No try-ons left · see plans', note: null };
}
