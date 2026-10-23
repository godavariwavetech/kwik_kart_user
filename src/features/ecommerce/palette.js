// The grocery-home Figma reference (2026-09-15) uses its own storefront palette — orange
// active-tab/accent, a lime CTA button, a mint promo card — distinct from the temple
// maroon/gold theme in `src/theme`. Scoped to this module rather than added to the shared
// theme so it doesn't leak an unrelated brand into the rest of the app.
export const ECOM = {
  bg: "#FFF9F3",
  // Ecommerce brand green (client, 2026-09-19) — the one colour for buttons, active tabs and accents.
  primary: "#44A114",
  accent: "#44A114",
  accentDark: "#37860F",
  primarySoft: "#EAF7EB", // pale tint of primary — icon discs, empty-state medallions
  lime: "#E4FA3D",
  mint: "#E7EEEC",
  olive: "#8A7B1E",
  ink: "#1F2937",
  discount: "#2F80ED",
};
