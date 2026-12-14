// Furniture rental packages (2026-12-23) -- what the package screens share. Colours are the
// Manage Products / seller screens' own (ManageProducts.jsx COLORS), so the package screens read
// as part of the same module. Store admin and seller use the same screens; `scope` says which:
//   store admin: { orgId }                 seller: { seller: true, storeId? }
// (api/endpoints/packages.js turns it into /orgs/:id/packages or /my/vendor/packages).

export const PKG_COLORS = {
  primaryGreen: '#2D8037',
  background: '#F8F9FA',
  cardBg: '#FFFFFF',
  textDark: '#1A1A1A',
  textLight: '#7A7A7A',
  border: '#ECEEF2',
  chipBg: '#F1F3F6',
  badgeGreenBg: '#EAF7EB',
  badgeGreenText: '#2D8037',
  badgeRedBg: '#FEECEC',
  badgeRedText: '#D32F2F',
  orange: '#F57C00',
  orangeSoft: '#FFF3E0',
};

export const fmtMoney = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

// "+₹500" / "−₹200" / "₹0" for a price difference.
export const fmtDiff = (n) => {
  const v = Number(n) || 0;
  if (v > 0) return `+${fmtMoney(v)}`;
  if (v < 0) return `−${fmtMoney(-v)}`;
  return fmtMoney(0);
};

export const monthsLabel = (m) => `${m} ${Number(m) === 1 ? 'Month' : 'Months'}`;

// The lowest monthly rent of a package's ACTIVE plans (customers see "from ₹X/month"), or null.
export const rentFrom = (plans) => {
  const live = (plans || []).filter((p) => p.is_active !== false);
  return live.length ? Math.min(...live.map((p) => Number(p.monthly_rent))) : null;
};

// Route params -> scope, and scope -> the params to pass on to the next package screen.
export const scopeFromParams = (params) =>
  params?.seller ? { seller: true, storeId: params.storeId || null } : { orgId: params?.orgId };
export const scopeParams = (scope) => (scope.seller ? { seller: true, storeId: scope.storeId || null } : { orgId: scope.orgId });
