// Seller delivery coverage (2026-12-01, vendors_t.delivery_coverage) -- one mode at a time:
//   'radius' -- Within Delivery Radius: delivery_radius_km (km from the store) is required, as before.
//   'india'  -- Across India: no radius; the server stores none and judges every address deliverable
//               (kwikkart_backend public_app/utils/serviceability.js).
// The form control is components/DeliveryCoverageField.jsx.
export const COVERAGE_RADIUS = 'radius';
export const COVERAGE_INDIA = 'india';

// A seller row -> its mode ('radius' when the server predates the column).
export const coverageOf = (vendor) => (vendor?.delivery_coverage === COVERAGE_INDIA ? COVERAGE_INDIA : COVERAGE_RADIUS);

// Read-only text for profile/detail screens: "Across India" / "10 km" / null.
export function deliveryAreaText(vendor) {
  if (coverageOf(vendor) === COVERAGE_INDIA) return 'Across India';
  return vendor?.delivery_radius_km != null && vendor.delivery_radius_km !== '' ? `${vendor.delivery_radius_km} km` : null;
}

// The request fields for a form's choice: Across India sends no radius.
export const deliveryAreaPayload = (coverage, radius) =>
  coverage === COVERAGE_INDIA
    ? { delivery_coverage: COVERAGE_INDIA }
    : { delivery_coverage: COVERAGE_RADIUS, delivery_radius_km: String(radius ?? '').trim() || undefined };
