// One blue used for the profile badge across every vendor screen, whatever the header
// colour behind it (green on Orders, white elsewhere) — matches all six reference
// screens using the same badge colour regardless of header.
export const VENDOR_BLUE = '#2F6FE4';

// The vendor module's theme colour (client, 2026-09-19) — replaces the green borrowed
// from the devotee-facing ecommerce screens (YourOrdersScreen/OrderDetailsScreen's
// #0F8921/#009900) everywhere across Orders, Tracking, Details, and Profile.
export const VENDOR_GREEN = '#44A114';

// Order status -> pill/stepper colour, shared by VendorOrdersScreen (list pills),
// VendorOrderTrackingScreen (status pill + stepper), and VendorHistoryScreen (tab
// counts don't use this, but the cards under them do via VendorOrderCard).
export const STATUS_META = {
  new: { label: 'New', pillBg: '#EFEFEF', pillText: '#6B6B6B' },
  accepted: { label: 'Accepted', pillBg: 'rgba(219, 136, 39, 0.12)', pillText: '#DB8827' },
  out_for_delivery: { label: 'Out for Delivery', pillBg: 'rgba(47, 111, 228, 0.12)', pillText: '#2F6FE4' },
  delivered: { label: 'Delivered', pillBg: 'rgba(68, 161, 20, 0.12)', pillText: VENDOR_GREEN },
  cancelled: { label: 'Cancelled', pillBg: 'rgba(220, 38, 38, 0.12)', pillText: '#DC2626' },
  rejected: { label: 'Rejected', pillBg: 'rgba(220, 38, 38, 0.12)', pillText: '#DC2626' },
};

// ecommerce_orders_t.status (1 placed .. 6 cancelled, see 2026-09-16-ecommerce-module.sql)
// -> this module's UI status strings (STATUS_META/STEPS keys). The schema has no separate
// step for "packed" (3) — folded into 'accepted', matching VendorOrderTrackingScreen's
// existing 4-step STEPS array as-is, not adding a step for it. A cancelled (6) order reads
// as 'rejected' if it was cancelled before ever being accepted (confirmed_at still NULL) or
// 'cancelled' if it was accepted first — confirmed_at is the only signal the schema has for
// that distinction, so VendorHistoryScreen's Cancel/Reject tabs both read off this same rule.
export function toUiStatus(order) {
  switch (order.status) {
    case 1: return 'new';
    case 2:
    case 3: return 'accepted';
    case 4: return 'out_for_delivery';
    case 5: return 'delivered';
    case 6: return order.confirmed_at ? 'cancelled' : 'rejected';
    default: return 'new';
  }
}

// Raw GET /my/vendor/orders row -> the shape VendorOrderCard/VendorOrderTrackingScreen
// render (item_name/address_line renamed, status turned into the UI string above).
export function mapOrder(order) {
  return {
    ...order,
    item_name: order.item_name,
    address: order.address_line,
    status: toUiStatus(order),
  };
}

// vendors_t.open_time/close_time ("HH:MM:SS" or null) -> "10:00 AM to 11:00 PM" for
// VendorDetailsScreen/VendorProfileScreen's Timings row. Only the clock part matters,
// same convention as VendorFormScreen's toDate/toHHMM pickers.
export const fmtTime = (hhmmss) => {
  const [h, m] = String(hhmmss).split(':');
  const d = new Date();
  d.setHours(Number(h) || 0, Number(m) || 0, 0, 0);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};
export const fmtTimings = (openTime, closeTime) =>
  openTime && closeTime ? `${fmtTime(openTime)} to ${fmtTime(closeTime)}` : 'Not set';

// "27/3/2023 10:30" — every order card/detail across the vendor module formats its
// date/time this way (design refs throughout), so it lives in one place.
export const fmtVendorDate = (iso) => {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
};
