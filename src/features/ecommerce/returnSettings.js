// Store return settings (2027-01-10) -- the form value { enabled: null | boolean, days, policy,
// terms } and how it maps to the API. Same rules as uapi public_app/utils/returnSettings.js.
export const RETURN_WINDOW_DAYS = [1, 2, 3, 5, 7, 10, 15, 30];

export const emptyReturnSettings = () => ({ enabled: null, days: null, policy: '', terms: '' });

// From a store row (GET /vendors/:id). enabled stays null until the store has chosen.
export const returnSettingsOf = (vendor) => ({
  enabled: vendor?.returns_enabled == null ? null : Number(vendor.returns_enabled) === 1,
  days: vendor?.return_window_days ? Number(vendor.return_window_days) : null,
  policy: vendor?.return_policy_text || '',
  terms: vendor?.return_terms || '',
});

export const returnSettingsError = (value) => {
  if (value?.enabled == null) return 'Choose whether products can be returned (Yes or No)';
  if (!value.enabled) return null;
  if (!value.days) return 'Select the return window (days)';
  if (!value.policy.trim()) return 'Enter the return policy customers will see';
  return null;
};

export const returnSettingsPayload = (value) =>
  value.enabled
    ? {
        returns_enabled: 1,
        return_window_days: value.days,
        return_policy_text: value.policy.trim(),
        return_terms: value.terms.trim(),
      }
    : { returns_enabled: 0 };
