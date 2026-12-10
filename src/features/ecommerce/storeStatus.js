// Store Active/Inactive with a reopening time (2026-11-30). A seller's store is open while
// vendors_t.status = 1; switched Inactive (2) it may carry reopen_at -- when it opens again by
// itself (the server switches it back then). These helpers word it the same way the server does
// (kwikkart_backend public_app/utils/storeHours.js), in the phone's own time.

import { SHOW_STORE_REOPEN } from './featureFlags';

export const STORE_CLOSED_TITLE = 'Store is currently unavailable';
// How far ahead a reopening time may be set -- the server's limit too.
export const MAX_REOPEN_DAYS = 60;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September',
  'October', 'November', 'December'];

const toDate = (v) => {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function timeLabel(d) {
  const h = d.getHours();
  const m = d.getMinutes();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

// "today" / "tomorrow" / "on 2 December" (year added when not this year).
export function dayPhrase(d, now = new Date()) {
  const days = Math.round((startOfDay(d) - startOfDay(now)) / 86400000);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  return `on ${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? ` ${d.getFullYear()}` : ''}`;
}

// "Opens again today at 6:00 PM" / "... tomorrow at 10:00 AM" / "... on 2 December at 10:00 AM".
// null when no time was given; "Opening soon" once it has passed (the server is about to reopen it).
export function reopenLabel(reopenAt, now = new Date()) {
  if (!SHOW_STORE_REOPEN) return null;
  const d = toDate(reopenAt);
  if (!d) return null;
  if (d.getTime() <= now.getTime()) return 'Opening soon';
  return `Opens again ${dayPhrase(d, now)} at ${timeLabel(d)}`;
}

// The seller's own view: "Closed · Opens again today at 6:00 PM" or "Closed · No reopening time set".
export function sellerClosedLine(reopenAt, now) {
  if (!SHOW_STORE_REOPEN) return 'Closed';
  return `Closed · ${reopenLabel(reopenAt, now) || 'No reopening time set'}`;
}

// Why a chosen reopening time can't be saved, or null when it's fine.
export function reopenError(d, now = new Date()) {
  if (!d) return null;
  if (d.getTime() <= now.getTime() + 60 * 1000) return 'Pick a time later than now.';
  if (d.getTime() > now.getTime() + MAX_REOPEN_DAYS * 86400000) {
    return `Pick a time within the next ${MAX_REOPEN_DAYS} days.`;
  }
  return null;
}

// A vendor row (status, reopen_at) is open to customers.
export const isStoreOpen = (vendor) => !vendor || Number(vendor.status) === 1;
