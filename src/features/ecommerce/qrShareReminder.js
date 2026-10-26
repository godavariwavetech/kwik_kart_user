import AsyncStorage from '@react-native-async-storage/async-storage';

// Admin Home "share your QR PDF" reminder (2026-10-16).
//
// Shown on days 1, 3, 5 and 7 of an admin's first week with a store, then never again. Day 1 is
// the calendar day of `joined_at` -- the admin's own org_members_t row for THIS store (GET
// /my/orgs), which for a store's creator is the day they registered it. Days are counted on the
// phone's local calendar, not in 24h blocks, so "day 3" starts at local midnight whatever time
// they joined (joined_at arrives as a UTC instant; local midnight is what the admin lives in).
//
// A missed reminder day is caught up once, not stacked: opening the app first on day 4 shows the
// day-3 reminder; day 5 then shows its own. Each slot is recorded the moment it is shown, per
// admin AND per store, on the device -- so app restarts, re-logins and re-focusing Home never
// repeat a slot, and another admin on the same phone (or this admin's other store) has its own
// schedule.

export const REMINDER_DAYS = [1, 3, 5, 7];
const DAY_MS = 24 * 60 * 60 * 1000;

const startOfLocalDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

// 1 on the join day, 2 the next calendar day, ... ; null if joinedAt is missing/invalid.
export function dayOfMembership(joinedAt, now = new Date()) {
  const j = joinedAt ? new Date(joinedAt) : null;
  if (!j || isNaN(j.getTime())) return null;
  // Math.round absorbs the 23h/25h days a DST change makes.
  return Math.round((startOfLocalDay(now) - startOfLocalDay(j)) / DAY_MS) + 1;
}

// The reminder slot covering today (the latest REMINDER_DAYS entry <= today), or null outside
// the first week.
export function reminderSlot(joinedAt, now = new Date()) {
  const day = dayOfMembership(joinedAt, now);
  if (day == null || day < 1 || day > REMINDER_DAYS[REMINDER_DAYS.length - 1]) return null;
  return REMINDER_DAYS.filter((d) => d <= day).pop() ?? null;
}

// `prefix` keeps each popup on this schedule apart -- the QR reminder, and the "add products on
// the web" popup (sellerWeb.js), which runs on the same days 1/3/5/7.
const QR_PREFIX = 'martQrReminder.v1';
const keyFor = (prefix, userId, orgId) => `${prefix}:${userId}:${orgId}`;

async function shownSlots(key) {
  try {
    const raw = await AsyncStorage.getItem(key);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

// Claimed in this JS session but maybe not yet on disk -- so two focus events racing the
// AsyncStorage write can't both show it.
const claimed = new Set();

// The slot to show now, ALREADY recorded as shown, or null. Call when Home comes into view;
// show the popup only if this returns a slot.
export async function claimDueReminder({ userId, orgId, joinedAt, now = new Date(), prefix = QR_PREFIX }) {
  if (!userId || !orgId) return null;
  const slot = reminderSlot(joinedAt, now);
  if (!slot) return null;
  const key = keyFor(prefix, userId, orgId);
  const sessionKey = `${key}:${slot}`;
  if (claimed.has(sessionKey)) return null;
  claimed.add(sessionKey);
  const shown = await shownSlots(key);
  if (shown.includes(slot)) return null;
  try {
    await AsyncStorage.setItem(key, JSON.stringify([...shown, slot]));
  } catch (e) {
    // Not persisted: the session guard above still stops a repeat until the app restarts.
  }
  return slot;
}

// Tests only.
export function _resetSession() {
  claimed.clear();
}
