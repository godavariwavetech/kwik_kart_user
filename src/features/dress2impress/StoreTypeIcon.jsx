import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Path, Rect, Circle, Ellipse } from 'react-native-svg';
import LinearGradient from 'react-native-linear-gradient';
import { D } from './d2i';

// My Stores: one hand-drawn icon set for the store types -- burgundy line, gold accent, blush fill (48 x 48 box).
const GOLD = '#E3BC66';
const BLUSH = '#F6DDE3';
const line = (ink) => ({ stroke: ink, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' });

const ART = {
  // Paper bag with a loaf and a leaf
  grocery: (p) => <>
    <Path d="M16 19V11a4 4 0 0 1 8 0v8" fill={GOLD} {...p} />
    <Path d="M28 19c-1-6 2-10 8-11 1 5-1 9-4 11" fill="#BFD3B4" {...p} />
    <Path d="M11 19h26l2 20a3 3 0 0 1-3 3H12a3 3 0 0 1-3-3z" fill={BLUSH} {...p} />
    <Path d="M18 27a6 6 0 0 0 12 0" fill="none" {...p} />
  </>,
  // Trolley
  supermarket: (p) => <>
    <Path d="M12 14h30l-4 16H16z" fill={BLUSH} {...p} />
    <Path d="M5 8h5l6 22-2 5h23" fill="none" {...p} />
    <Path d="M22 14l1.500 16M32 14l-1.500 16M14 22h26" fill="none" {...p} />
    <Circle cx="18" cy="40" r="3" fill={GOLD} {...p} />
    <Circle cx="34" cy="40" r="3" fill={GOLD} {...p} />
  </>,
  // Apple
  fruits: (p) => <>
    <Path d="M24 17c-4-4-15-3-15 9 0 9 6 16 11 16 2 0 2.500-1 4-1s2 1 4 1c5 0 11-7 11-16 0-12-11-13-15-9z" fill={BLUSH} {...p} />
    <Path d="M24 17c0-4 0-7-2-10" fill="none" {...p} />
    <Path d="M25 12c2-5 7-7 11-6-1 5-6 8-11 6z" fill="#BFD3B4" {...p} />
    <Path d="M15 26c0-3 1.500-4.500 4-5" fill="none" {...p} />
  </>,
  // Lipstick
  beauty: (p) => <>
    <Path d="M19 20V11l10-5v14z" fill="#D9849A" {...p} />
    <Rect x="17" y="20" width="14" height="7" rx="1.500" fill={GOLD} {...p} />
    <Rect x="14" y="27" width="20" height="15" rx="2.500" fill={BLUSH} {...p} />
    <Path d="M19 32v5" fill="none" {...p} />
  </>,
  // Milk bottle
  dairy: (p) => <>
    <Path d="M19 11v5l-5 8v15a3 3 0 0 0 3 3h14a3 3 0 0 0 3-3V24l-5-8v-5z" fill="#FFFFFF" {...p} />
    <Path d="M14 29c3.500-3 6.500 2 10 0s6.500-3 10 0v10a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3z" fill={BLUSH} {...p} />
    <Rect x="17" y="6" width="14" height="5" rx="2" fill={GOLD} {...p} />
  </>,
  // Cupcake
  bakery: (p) => <>
    <Path d="M12 27h24l-3.500 15h-17z" fill={GOLD} {...p} />
    <Path d="M20 31l1 7M28 31l-1 7" fill="none" {...p} />
    <Path d="M12 27c-4-1-4-8 2-8 0-6 5-9 10-9s10 3 10 9c6 0 6 7 2 8z" fill={BLUSH} {...p} />
    <Circle cx="24" cy="8" r="3" fill="#D9849A" {...p} />
    <Path d="M19 17c2-1.500 4-2 6-2" fill="none" {...p} />
  </>,
  // Cup with a straw
  snacks: (p) => <>
    <Path d="M25 13l3-9h6" fill="none" {...p} />
    <Path d="M13 18h22l-2.500 22a2.500 2.500 0 0 1-2.500 2H18a2.500 2.500 0 0 1-2.500-2z" fill={BLUSH} {...p} />
    <Path d="M14 26h20l-1 9H15z" fill="#FFFFFF" {...p} />
    <Rect x="11" y="13" width="26" height="5" rx="2" fill={GOLD} {...p} />
  </>,
  // Lit diya
  pooja: (p) => <>
    <Path d="M24 5c5 5 7 8 7 12a7 7 0 0 1-14 0c0-4 2-7 7-12z" fill={GOLD} {...p} />
    <Path d="M24 14c2 2 2.500 3 2.500 4.500a2.500 2.500 0 0 1-5 0c0-1.500.5-2.500 2.500-4.500z" fill="#FFFFFF" {...p} />
    <Path d="M6 27h36c0 7-7 12-18 12S6 34 6 27z" fill={BLUSH} {...p} />
    <Path d="M16 43h16M15 32c2.500 1.500 5.500 2 9 2" fill="none" {...p} />
  </>,
  // First-aid case
  medical: (p) => <>
    <Path d="M17 14v-3a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3" fill="none" {...p} />
    <Rect x="6" y="14" width="36" height="27" rx="5" fill={BLUSH} {...p} />
    <Path d="M21.500 19.500h5v5.500h5.500v5h-5.500v5.500h-5V30H16v-5h5.500z" fill={GOLD} {...p} />
  </>,
  // Dress
  fashion: (p) => <>
    <Path d="M17 5v5l-1 3 3 8-9 19c4 2 9 3 14 3s10-1 14-3l-9-19 3-8-1-3V5c-1 4-4 6-7 6s-6-2-7-6z" fill={BLUSH} {...p} />
    <Path d="M19 20h10l1.500 4h-13z" fill={GOLD} {...p} />
    <Path d="M21 29l-3 9M27 29l3 9" fill="none" {...p} />
  </>,
  // Handbag
  accessories: (p) => <>
    <Path d="M15 20v-4a9 9 0 0 1 18 0v4" fill="none" {...p} />
    <Path d="M10 19h28l4 20a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" fill={BLUSH} {...p} />
    <Path d="M9 25c4 4 9 5 15 5s11-1 15-5" fill="none" {...p} />
    <Rect x="20" y="26" width="8" height="8" rx="2" fill={GOLD} {...p} />
  </>,
  // Hammer
  hardware: (p) => <>
    <Rect x="19" y="18" width="8" height="25" rx="3" fill={BLUSH} {...p} />
    <Path d="M11 7h19c6 0 10 4 11 10-4-3-7-3-11-2v3H11z" fill={GOLD} {...p} />
    <Rect x="6" y="6" width="6" height="13" rx="2" fill={GOLD} {...p} />
    <Path d="M23 32v6" fill="none" {...p} />
  </>,
  // Brick wall
  building: (p) => <>
    <Rect x="6" y="10" width="21" height="10" rx="1.500" fill={BLUSH} {...p} />
    <Rect x="27" y="10" width="15" height="10" rx="1.500" fill={GOLD} {...p} />
    <Rect x="6" y="20" width="12" height="10" rx="1.500" fill={GOLD} {...p} />
    <Rect x="18" y="20" width="24" height="10" rx="1.500" fill={BLUSH} {...p} />
    <Rect x="6" y="30" width="21" height="10" rx="1.500" fill={BLUSH} {...p} />
    <Rect x="27" y="30" width="15" height="10" rx="1.500" fill={BLUSH} {...p} />
  </>,
  // Laptop and phone
  electronics: (p) => <>
    <Rect x="7" y="9" width="30" height="22" rx="3" fill={BLUSH} {...p} />
    <Path d="M3 37h24" fill="none" {...p} />
    <Path d="M7 31l-4 6" fill="none" {...p} />
    <Rect x="28" y="18" width="16" height="25" rx="3.500" fill={GOLD} {...p} />
    <Path d="M34 38h4" fill="none" {...p} />
  </>,
  // Armchair
  furniture: (p) => <>
    <Path d="M12 37v5M36 37v5" fill="none" {...p} />
    <Path d="M11 27V15a7 7 0 0 1 7-7h12a7 7 0 0 1 7 7v12z" fill={BLUSH} {...p} />
    <Path d="M5 25a4.500 4.500 0 0 1 9 0v4h20v-4a4.500 4.500 0 0 1 9 0v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z" fill={GOLD} {...p} />
  </>,
  // Paw
  pet: (p) => <>
    <Path d="M24 23c6 0 12 8 12 13 0 4-3 6-6 6-2 0-4-1-6-1s-4 1-6 1c-3 0-6-2-6-6 0-5 6-13 12-13z" fill={BLUSH} {...p} />
    <Ellipse cx="9" cy="22" rx="4" ry="5" fill={GOLD} {...p} />
    <Ellipse cx="18" cy="12" rx="4" ry="5.500" fill={GOLD} {...p} />
    <Ellipse cx="30" cy="12" rx="4" ry="5.500" fill={GOLD} {...p} />
    <Ellipse cx="39" cy="22" rx="4" ry="5" fill={GOLD} {...p} />
  </>,
  // Drumstick
  meat: (p) => <>
    <Path d="M18 28l-8 8a3.500 3.500 0 1 0 1 5 3.500 3.500 0 1 0 5 1l8-8" fill="#FFFFFF" {...p} />
    <Path d="M42 17c0 10-8 18-18 17l-7-7C16 16 22 6 32 6c6 0 10 5 10 11z" fill={GOLD} {...p} />
    <Path d="M29 12c-4 1-6 4-7 8" fill="none" {...p} />
  </>,
  // Shop front
  store: (p, fill) => <>
    <Path d="M9 20v19a3 3 0 0 0 3 3h24a3 3 0 0 0 3-3V20z" fill={fill} {...p} />
    <Path d="M9 7h30l4 11a4.700 4.700 0 0 1-9.500 0 4.700 4.700 0 0 1-9.500 0 4.700 4.700 0 0 1-9.500 0A4.700 4.700 0 0 1 5 18z" fill={GOLD} {...p} />
    <Path d="M19 42V31a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v11" fill="#FFFFFF" {...p} />
  </>,
};

// Matched on the store type's name; the narrower names come first. The two colours are the medallion's gradient.
const KINDS = [
  [/super ?market/i, 'supermarket', ['#FFF8EA', '#F8E3BC']], [/grocery/i, 'grocery', ['#F6FAF1', '#DCEBD2']],
  [/vegetable|fruit/i, 'fruits', ['#F4FAF1', '#D5E9CC']], [/accessor/i, 'accessories', ['#F8F3FC', '#E3D6F1']],
  [/fashion|cloth|garment/i, 'fashion', ['#FFF3F6', '#F7D3DE']], [/pet/i, 'pet', ['#F8F3FC', '#E3D6F1']],
  [/dairy|milk/i, 'dairy', ['#F3F8FD', '#D2E4F5']], [/meat|chicken|fish/i, 'meat', ['#FFF5EE', '#F8DAC4']],
  [/bakery|sweet/i, 'bakery', ['#FFF7EA', '#F9DFB6']], [/medical|pharma/i, 'medical', ['#F1FAF8', '#CDE9E3']],
  [/beauty|personal/i, 'beauty', ['#FFF3F8', '#F7D2E3']], [/electronic|gadget/i, 'electronics', ['#F3F6FD', '#D3DDF4']],
  [/furniture/i, 'furniture', ['#FBF6EE', '#EADCC6']], [/building|construction/i, 'building', ['#FFF4EE', '#F3D7C8']],
  [/hardware|tool/i, 'hardware', ['#F8F8F8', '#DFE1E5']], [/pooja|puja/i, 'pooja', ['#FFF6EC', '#FBDDBE']],
  [/snack|beverage/i, 'snacks', ['#FFF7EA', '#FADFC0']],
];
const kindOf = (name) => { const k = KINDS.find((x) => x[0].test(name || '')); return k ? { art: k[1], bg: k[2] } : { art: 'store', bg: ['#FCF3F5', '#EFD9DF'] }; };

// The shop front on its own (the My Stores tile).
export function StoreFrontIcon({ size = 34, color = D.crimson, fill = BLUSH }) {
  return <Svg width={size} height={size} viewBox="0 0 48 48">{ART.store(line(color), fill)}</Svg>;
}

// A store type's icon on its medallion. `selected` rings it in burgundy; `radius` squares it off for list rows.
export default function StoreTypeIcon({ name, size = 84, radius = size / 2, selected = false }) {
  const { art, bg } = kindOf(name);
  const icon = Math.round(size * 0.54);
  const row = size < 60;
  return (
    <View style={[styles.disc, row ? styles.flat : null, { width: size, height: size, borderRadius: radius }, selected && styles.on]}>
      <LinearGradient colors={bg} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={[styles.fill, { borderRadius: radius - 3 }]}>
        <Svg width={icon} height={icon} viewBox="0 0 48 48">{ART[art](line(D.crimson), BLUSH)}</Svg>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  disc: { backgroundColor: '#FFFFFF', padding: 2, borderWidth: 1.5, borderColor: '#E6CD94', elevation: 4, shadowColor: D.deep, shadowOpacity: 0.16, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  flat: { elevation: 0, shadowOpacity: 0, borderWidth: 1 },
  on: { borderColor: D.burgundy, borderWidth: 2.5 },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
