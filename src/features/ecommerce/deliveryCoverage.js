// Seller delivery coverage (2026-12-01, vendors_t.delivery_coverage):
//   'radius' -- Within Delivery Radius: delivery_radius_km (km from the store) is required, as before.
//   'india'  -- Across India: no radius; the server stores none and judges every address deliverable
//               (kwikkart_backend public_app/utils/serviceability.js).
//   'both'   -- (2026-12-19) both at once: customers within the radius get the Within Delivery
//               Radius delivery (radius charge, slots, payment as before); everyone else gets
//               Across India (India charge, +7 days, COD). The radius is required.
// The form control is components/DeliveryCoverageField.jsx.
export const COVERAGE_RADIUS = 'radius';
export const COVERAGE_INDIA = 'india';
export const COVERAGE_BOTH = 'both';

// A seller row -> its mode ('radius' when the server predates the column).
export const coverageOf = (vendor) =>
  vendor?.delivery_coverage === COVERAGE_INDIA || vendor?.delivery_coverage === COVERAGE_BOTH
    ? vendor.delivery_coverage
    : COVERAGE_RADIUS;

// Does this coverage include Within Delivery Radius / Across India?
export const usesRadius = (coverage) => coverage !== COVERAGE_INDIA;
export const usesIndia = (coverage) => coverage === COVERAGE_INDIA || coverage === COVERAGE_BOTH;

// Read-only text for profile/detail screens: "Across India" / "10 km" / "10 km + Across India" / null.
export function deliveryAreaText(vendor) {
  const coverage = coverageOf(vendor);
  if (coverage === COVERAGE_INDIA) return 'Across India';
  const km = vendor?.delivery_radius_km != null && vendor.delivery_radius_km !== '' ? `${vendor.delivery_radius_km} km` : null;
  if (coverage === COVERAGE_BOTH) return km ? `${km} + Across India` : 'Across India';
  return km;
}

// The request fields for a form's choice: Across India alone sends no radius.
export const deliveryAreaPayload = (coverage, radius) =>
  coverage === COVERAGE_INDIA
    ? { delivery_coverage: COVERAGE_INDIA }
    : {
        delivery_coverage: coverage === COVERAGE_BOTH ? COVERAGE_BOTH : COVERAGE_RADIUS,
        delivery_radius_km: String(radius ?? '').trim() || undefined,
      };

// ---- Across India (2026-12-16, simplified 2026-12-18) ----
// No seller settings: the server prices delivery from the customer's pincode (kwikkart_backend
// public_app/utils/indiaDelivery.js), the order is expected 7 days after it's placed, and payment
// is Cash on Delivery only. There are no delivery slots.
export const INDIA_DELIVERY_DAYS = 7;

// "2026-12-12" -> "12 Dec"
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const expectedDateText = (ymd) => {
  const p = String(ymd || '').split('-');
  return p.length === 3 ? `${Number(p[2])} ${MONTHS[Number(p[1]) - 1]}` : '';
};

// The seller's Across India delivery charge (2026-12-18, vendors_t.india_delivery_charge) -- separate
// from the Within Delivery Radius charge. As typed: '' = not set, '0' = free.
export const indiaChargeOf = (vendor) =>
  vendor?.india_delivery_charge === null || vendor?.india_delivery_charge === undefined || vendor?.india_delivery_charge === ''
    ? ''
    : String(Number(vendor.india_delivery_charge));

// Problem with the typed charge, or null (same rule as the server: 0 to 10000, up to 2 decimals).
export function indiaChargeError(v) {
  const s = String(v ?? '').trim();
  if (!s) return 'Enter the Across India delivery charge (0 for free delivery)';
  if (!/^\d+(\.\d{1,2})?$/.test(s) || Number(s) > 10000) return 'Across India delivery charge must be between 0 and 10000';
  return null;
}
