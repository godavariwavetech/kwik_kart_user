// Try & Buy delivery slots (2026-11-22) -- display helpers only. Every availability decision
// (full / closed / ended, capacity, cutoff, extension) is made by the server.

export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "HH:MM[:SS]" -> "10:00 AM"
export const time12 = (hhmm) => {
  if (!hhmm) return '';
  const [h, m] = String(hhmm).split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

// "2026-11-12" -> "Thu, 12 Nov"; today / tomorrow by name when `today` is given.
export const dayLabel = (ymd, today) => {
  if (!ymd) return '';
  const [y, mo, d] = ymd.split('-').map(Number);
  if (today) {
    if (ymd === today) return 'Today';
    const t = new Date(Date.UTC(...today.split('-').map((n, i) => (i === 1 ? Number(n) - 1 : Number(n)))));
    t.setUTCDate(t.getUTCDate() + 1);
    const tomorrow = `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
    if (ymd === tomorrow) return 'Tomorrow';
  }
  const wd = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
  return `${DAY_SHORT[wd]}, ${d} ${MONTHS[mo - 1]}`;
};

export const daysText = (days) => {
  const set = [...(days || [])].sort();
  if (set.length === 7) return 'Every day';
  if (set.join() === '1,2,3,4,5') return 'Mon – Fri';
  if (set.join() === '0,6') return 'Weekends';
  return set.map((d) => DAY_SHORT[d]).join(', ');
};

export const SLOT_STATE_TEXT = {
  available: null,
  full: 'Full',
  closed: 'Booking closed',
  ended: 'Ended',
  disabled: 'Unavailable',
};

// Server error codes that mean "the slot you picked changed" -- reload the slots.
export const SLOT_ERROR_CODES = ['SLOT_FULL', 'SLOT_UNAVAILABLE', 'SLOT_REQUIRED'];
