import {
  reopenLabel,
  sellerClosedLine,
  reopenError,
  dayPhrase,
  MAX_REOPEN_DAYS,
} from '../src/features/ecommerce/storeStatus';

// Store Active/Inactive with a reopening time (2026-11-30). Times are the phone's local clock.
const NOW = new Date(2026, 10, 30, 14, 0); // 30 Nov 2026, 2:00 PM
const at = (mo, d, h, mi, y = 2026) => new Date(y, mo - 1, d, h, mi);

describe('reopenLabel', () => {
  test('today / tomorrow / another date / next year', () => {
    expect(reopenLabel(at(11, 30, 18, 0), NOW)).toBe('Opens again today at 6:00 PM');
    expect(reopenLabel(at(12, 1, 10, 0), NOW)).toBe('Opens again tomorrow at 10:00 AM');
    expect(reopenLabel(at(12, 2, 10, 0), NOW)).toBe('Opens again on 2 December at 10:00 AM');
    expect(reopenLabel(at(1, 3, 9, 5, 2027), NOW)).toBe('Opens again on 3 January 2027 at 9:05 AM');
  });
  test('ISO strings from the server', () => {
    expect(reopenLabel(at(11, 30, 18, 0).toISOString(), NOW)).toBe('Opens again today at 6:00 PM');
  });
  test('no time, junk, passed', () => {
    expect(reopenLabel(null, NOW)).toBe(null);
    expect(reopenLabel('nope', NOW)).toBe(null);
    expect(reopenLabel(at(11, 30, 13, 0), NOW)).toBe('Opening soon');
  });
  test('12 AM / 12 PM', () => {
    expect(reopenLabel(at(12, 1, 0, 0), NOW)).toBe('Opens again tomorrow at 12:00 AM');
    expect(reopenLabel(at(12, 1, 12, 30), NOW)).toBe('Opens again tomorrow at 12:30 PM');
  });
});

test('dayPhrase', () => {
  expect(dayPhrase(at(11, 30, 23, 59), NOW)).toBe('today');
  expect(dayPhrase(at(12, 1, 0, 1), NOW)).toBe('tomorrow');
  expect(dayPhrase(at(12, 25, 9, 0), NOW)).toBe('on 25 December');
});

test('sellerClosedLine', () => {
  expect(sellerClosedLine(at(11, 30, 18, 0), NOW)).toBe('Closed · Opens again today at 6:00 PM');
  expect(sellerClosedLine(null, NOW)).toBe('Closed · No reopening time set');
});

describe('reopenError', () => {
  test('no time is allowed', () => {
    expect(reopenError(null, NOW)).toBe(null);
  });
  test('must be later than now', () => {
    expect(reopenError(at(11, 30, 13, 0), NOW)).toMatch(/later than now/);
    expect(reopenError(at(11, 30, 14, 0), NOW)).toMatch(/later than now/);
    expect(reopenError(at(11, 30, 14, 5), NOW)).toBe(null);
  });
  test('within the limit', () => {
    const limit = new Date(NOW.getTime() + MAX_REOPEN_DAYS * 86400000);
    expect(reopenError(new Date(limit.getTime() - 60000), NOW)).toBe(null);
    expect(reopenError(new Date(limit.getTime() + 60000), NOW)).toMatch(/within the next/);
  });
});
