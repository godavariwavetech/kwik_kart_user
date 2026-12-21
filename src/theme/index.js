// Kwickart premium palette: burgundy + cream (#F4ECDF) + dusty rose (#BD96A1) + white.
// Text is a deep burgundy-brown ink; the rose is the selected / premium accent.
export const colors = {
  primary: "#641E32", // burgundy: primary buttons, headers
  primaryDark: "#4A1424",
  bg: "#FFFFFF", // white: cards, sheets, inputs
  surface: "#EEE4D6", // light neutral fill
  cream: "#F4ECDF", // screen background
  ivory: "#F4ECDF",
  text: "#2B1A1F", // deep burgundy-brown ink
  textMuted: "#7D6F70",
  border: "#EADFD0",
  skeleton: "#EADFD0",
  success: "#4E7D5B",
  danger: "#B3402F",
  gold: "#BD96A1", // dusty rose accent (kept as `gold` so existing references resolve)
  goldLight: "#F1E3E7",
  ink: "#2B1A1F",
  hairline: "#EADFD0", // the one border colour for cards
  beige: "#EADFD0",
  grey: "#EEE4D6",
  burgundy: "#641E32",
  burgundyTint: "#F3E6EA",
};

export const spacing = { xs: 4, s: 8, m: 16, l: 24, xl: 32 };

export const type = { title: 22, h1: 18, body: 15, small: 13 };

// Display sizes for headings and the amount a devotee is choosing; body copy stays smaller.
export const display = { section: 17, amount: 40, prefix: 22 };
// Heading/amount accent. Was the bundled STIX Two Text serif, dropped 2026-07-23 — the
// design is SF Pro Display (the device system font), so this is just system + bold. Spread
// it into a style (`{ ...serifBold, fontSize }`), don't assign it to `fontFamily`. Leaving
// no fontFamily lets each OS use its own UI face: SF Pro on iOS, Roboto on Android.
export const serifBold = { fontWeight: "700" };

export const radius = { s: 10, m: 14, l: 18, xl: 26, pill: 999 };

// Shadow tint: a very dark maroon, not black. On the cream body a pure-black shadow
// greys the warm palette; #2B0409 keeps the shade inside the brand hue. Android only
// reads `elevation` (colour comes from the OS), so both sets must be declared.
const SHADOW = "#2B1A1F";
export const elevation = {
  // Barely there, and wide. A card with no shadow at all reads as pasted onto the page
  // ("sticky and flat", client 2026-08-01) while `low` reads as a UI control lifting off
  // it. This is the in-between a printed card actually casts: no visible edge, just the
  // page going slightly warm underneath. Pair it with a `colors.hairline` border — the
  // hairline draws the shape, the shade gives it somewhere to sit.
  soft: {
    shadowColor: SHADOW,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 1,
  },
  low: {
    shadowColor: SHADOW,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  mid: {
    shadowColor: SHADOW,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 5,
  },
  high: {
    shadowColor: SHADOW,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 12,
  },
};

// Durations in ms. `stagger` is the per-item delay for list/grid entry animations —
// 40ms reads as one wave across a 10-tile grid without making the last tile feel late.
export const motion = {
  fast: 120,
  base: 220,
  slow: 360,
  stagger: 40,
  spring: { damping: 18, stiffness: 260, mass: 0.6 },
};
