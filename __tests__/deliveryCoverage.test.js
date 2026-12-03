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
