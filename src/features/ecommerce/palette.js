// The grocery-home Figma reference (2026-09-15) uses its own storefront palette — orange
// active-tab/accent, a lime CTA button, a mint promo card — distinct from the temple
// maroon/gold theme in `src/theme`. Scoped to this module rather than added to the shared
// theme so it doesn't leak an unrelated brand into the rest of the app.
export const ECOM = {
  bg: "#F4ECDF",
  // One brand colour across the app: burgundy for buttons / active states, gold as accent.
  primary: "#641E32",
  accent: "#BD96A1",
  accentDark: "#8C5A69",
  primarySoft: "#EEE4D6",
  lime: "#BD96A1",
  mint: "#EADFD0",
  olive: "#8C5A69",
  ink: "#2B1A1F",
  discount: "#8C5A69",
};
