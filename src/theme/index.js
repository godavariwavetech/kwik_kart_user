export const colors = {
  primary: "#870B18",
  primaryDark: "#5C0710",
  bg: "#FFFFFF",
  surface: "#F7F4F0",
  cream: "#FDF8EC",
  text: "#1F2937",
  textMuted: "#6B7280",
  border: "#E5E7EB",
  skeleton: "#E7DFD2", // placeholder fill — reads as a tint of cream, not grey on grey
  success: "#16A34A",
  danger: "#DC2626",
  // Temple brass. The app's world is gold leaf on maroon, but gold only ever appeared
  // once (the date-strip border). `gold` is dark enough to read as a rule or a label on
  // cream; `goldLight` is the decorative tint already used on the programme cards.
  gold: "#B4832B",
  goldLight: "#F3E0BE",
  // Near-black with maroon in it — pure #000 headings sit outside the palette and are
  // what make a warm screen look like a default template.
  ink: "#3B0A0F",
  // The rule around a card. Grey borders (#E5E7EB) on a cream page are what made cards
  // read as pasted-on rectangles; this is the same value warmed into the palette, and it
  // is the only border colour a card should use (2026-08-01).
  hairline: "#F0E6D6",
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

export const radius = { s: 8, m: 12, l: 16, xl: 24, pill: 999 };

// Shadow tint: a very dark maroon, not black. On the cream body a pure-black shadow
// greys the warm palette; #2B0409 keeps the shade inside the brand hue. Android only
// reads `elevation` (colour comes from the OS), so both sets must be declared.
const SHADOW = "#2B0409";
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
