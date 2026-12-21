// The grocery-home Figma reference (2026-09-15) uses its own storefront palette — orange
// active-tab/accent, a lime CTA button, a mint promo card — distinct from the temple
// maroon/gold theme in `src/theme`. Scoped to this module rather than added to the shared
// theme so it doesn't leak an unrelated brand into the rest of the app.
export const ECOM = {
  bg: "#F9F3EA",
  // One brand colour across the app: burgundy for buttons / active states, gold as accent.
  primary: "#641E32",
  accent: "#C2A266",
  accentDark: "#8A6D3B",
  primarySoft: "#F4EDE4",
  lime: "#C2A266",
  mint: "#EADFD0",
  olive: "#8A6D3B",
  ink: "#2B1A1F",
  discount: "#8A6D3B",
};
