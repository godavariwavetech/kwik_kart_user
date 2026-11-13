// Try & Buy store configuration helpers (2026-11-21) -- pure, shared by Create Store
// (CreateYourStore) and Edit Store (VendorFormScreen) via components/TryBuyConfigSection.
// Departments come from the server; support is the server's try_buy_supported flag (the
// department's vertical has the Try & Buy attribute) -- never decided by name or id here.
//
// value: { [departmentId]: { enabled: boolean, charge: string } }

export const supportedDepartments = (departments) => (departments || []).filter((d) => d.try_buy_supported);

// Initial form value from the server rows (saved enabled/delivery_charge when editing).
export const initTryBuyValue = (departments) => {
  const v = {};
  supportedDepartments(departments).forEach((d) => {
    v[d.id] = {
      enabled: !!d.enabled,
      charge: d.delivery_charge != null ? String(d.delivery_charge) : '',
    };
  });
  return v;
};

const validCharge = (s) => /^\d+(\.\d{1,2})?$/.test(String(s ?? '').trim());

// First problem, or null. Same rules the server re-checks (utils/tryBuy.validateSettings).
// common: the single store-wide setting (Create Store) -- messages don't name a department.
export const validateTryBuy = (departments, value, common = false) => {
  for (const d of supportedDepartments(departments)) {
    const row = value?.[d.id];
    if (!row) continue;
    const charge = String(row.charge ?? '').trim();
    const label = d.try_buy_label || 'Try & Buy';
    if (row.enabled && !charge) return common ? `Enter the ${label} delivery charge` : `Enter the ${label} delivery charge for ${d.name}`;
    if (charge && !validCharge(charge))
      return common
        ? `${label} delivery charge must be a valid amount (0 or more)`
        : `${d.name}: delivery charge must be a valid amount (0 or more)`;
  }
  return null;
};

// PUT /vendors/:id/try-buy-settings body rows.
export const toTryBuySettings = (departments, value) =>
  supportedDepartments(departments).map((d) => {
    const row = value?.[d.id] || {};
    const charge = String(row.charge ?? '').trim();
    return { department_id: d.id, enabled: !!row.enabled, delivery_charge: charge === '' ? null : Number(charge) };
  });
