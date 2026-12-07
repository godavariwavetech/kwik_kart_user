import {
  COVERAGE_INDIA,
  COVERAGE_RADIUS,
  coverageOf,
  deliveryAreaPayload,
  deliveryAreaText,
} from '../src/features/ecommerce/deliveryCoverage';

// Seller delivery coverage (2026-12-01): Within Delivery Radius / Across India.

test('coverageOf defaults to radius (older servers send no column)', () => {
  expect(coverageOf(undefined)).toBe(COVERAGE_RADIUS);
  expect(coverageOf({ delivery_radius_km: 5 })).toBe(COVERAGE_RADIUS);
  expect(coverageOf({ delivery_coverage: 'india' })).toBe(COVERAGE_INDIA);
});

test('deliveryAreaPayload sends a radius only within-radius', () => {
  expect(deliveryAreaPayload(COVERAGE_RADIUS, ' 10 ')).toEqual({ delivery_coverage: 'radius', delivery_radius_km: '10' });
  expect(deliveryAreaPayload(COVERAGE_RADIUS, '')).toEqual({ delivery_coverage: 'radius', delivery_radius_km: undefined });
  expect(deliveryAreaPayload(COVERAGE_INDIA, '10')).toEqual({ delivery_coverage: 'india' });
});

test('deliveryAreaText', () => {
  expect(deliveryAreaText({ delivery_coverage: 'india', delivery_radius_km: null })).toBe('Across India');
  expect(deliveryAreaText({ delivery_coverage: 'radius', delivery_radius_km: 10 })).toBe('10 km');
  expect(deliveryAreaText({ delivery_radius_km: null })).toBe(null);
});

// Across India (2026-12-18): no seller settings; expected date = order date + 7 days (from the server).
test('across India expected date text', () => {
  const { expectedDateText, INDIA_DELIVERY_DAYS } = require('../src/features/ecommerce/deliveryCoverage');
  expect(INDIA_DELIVERY_DAYS).toBe(7);
  expect(expectedDateText('2026-12-12')).toBe('12 Dec');
  expect(expectedDateText('2027-01-04')).toBe('4 Jan');
  expect(expectedDateText(null)).toBe('');
});

// The seller's Across India delivery charge (2026-12-18) -- separate from the radius charge.
test('across India seller charge', () => {
  const { indiaChargeOf, indiaChargeError } = require('../src/features/ecommerce/deliveryCoverage');
  expect(indiaChargeOf({ india_delivery_charge: '150.00', delivery_charge: 50 })).toBe('150');
  expect(indiaChargeOf({ india_delivery_charge: null, delivery_charge: 50 })).toBe('');
  expect(indiaChargeError('150')).toBe(null);
  expect(indiaChargeError('0')).toBe(null);
  expect(indiaChargeError('')).toMatch(/Across India/);
  expect(indiaChargeError('20000')).toMatch(/between/);
});

// Both coverages at once (2026-12-19).
test('both coverages', () => {
  const dc = require('../src/features/ecommerce/deliveryCoverage');
  expect(dc.coverageOf({ delivery_coverage: 'both' })).toBe('both');
  expect(dc.usesRadius('both')).toBe(true);
  expect(dc.usesIndia('both')).toBe(true);
  expect(dc.usesRadius('india')).toBe(false);
  expect(dc.usesIndia('radius')).toBe(false);
  expect(dc.deliveryAreaPayload('both', '5')).toEqual({ delivery_coverage: 'both', delivery_radius_km: '5' });
  expect(dc.deliveryAreaText({ delivery_coverage: 'both', delivery_radius_km: 5 })).toBe('5 km + Across India');
});
