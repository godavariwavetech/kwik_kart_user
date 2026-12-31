import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import LinearGradient from 'react-native-linear-gradient';
import { D } from './d2i';

// My Stores: the store types' icons, from Tabler Icons 3.64 (tabler.io/icons, MIT licence), 24 x 24 outline. Only the ones
// used are kept here (the paths of each icon), so the app does not carry the whole library.
const ART = {
  // basket
  grocery: [
    'M10 14a2 2 0 1 0 4 0a2 2 0 0 0 -4 0',
    'M5.001 8h13.999a2 2 0 0 1 1.977 2.304l-1.255 7.152a3 3 0 0 1 -2.966 2.544h-9.512a3 3 0 0 1 -2.965 -2.544l-1.255 -7.152a2 2 0 0 1 1.977 -2.304',
    'M17 10l-2 -6',
    'M7 10l2 -6',
  ],
  // shopping-cart
  supermarket: [
    'M4 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
    'M15 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
    'M17 17h-11v-14h-2',
    'M6 5l14 1l-1 7h-13',
  ],
  // apple
  fruits: [
    'M4 11.319c0 3.102 .444 5.319 2.222 7.978c1.351 1.797 3.156 2.247 5.08 .988c.426 -.268 .97 -.268 1.397 0c1.923 1.26 3.728 .809 5.079 -.988c1.778 -2.66 2.222 -4.876 2.222 -7.977c0 -2.661 -1.99 -5.32 -4.444 -5.32c-1.267 0 -2.41 .693 -3.22 1.44a.5 .5 0 0 1 -.672 0c-.809 -.746 -1.953 -1.44 -3.22 -1.44c-2.454 0 -4.444 2.66 -4.444 5.319',
    'M7 12c0 -1.47 .454 -2.34 1.5 -3',
    'M12 7c0 -1.2 .867 -4 3 -4',
  ],
  // perfume
  beauty: [
    'M10 6v3',
    'M14 6v3',
    'M5 11a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2l0 -8',
    'M10 15a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
    'M9 3h6v3h-6l0 -3',
  ],
  // milk
  dairy: [
    'M8 6h8v-2a1 1 0 0 0 -1 -1h-6a1 1 0 0 0 -1 1v2',
    'M16 6l1.094 1.759a6 6 0 0 1 .906 3.17v8.071a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2v-8.071a6 6 0 0 1 .906 -3.17l1.094 -1.759',
    'M10 16a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
    'M10 10h4',
  ],
  // cake
  bakery: [
    'M3 20h18v-8a3 3 0 0 0 -3 -3h-12a3 3 0 0 0 -3 3v8',
    'M3 14.803c.312 .135 .654 .204 1 .197a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1a2.4 2.4 0 0 0 2 -1a2.4 2.4 0 0 1 2 -1a2.4 2.4 0 0 1 2 1a2.4 2.4 0 0 0 2 1c.35 .007 .692 -.062 1 -.197',
    'M12 4l1.465 1.638a2 2 0 1 1 -3.015 .099l1.55 -1.737',
  ],
  // cup
  snacks: [
    'M5 11h14v-3h-14l0 3',
    'M17.5 11l-1.5 10h-8l-1.5 -10',
    'M6 8v-1a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v1',
    'M15 5v-2',
  ],
  // candle
  pooja: [
    'M9 21h6v-10a1 1 0 0 0 -1 -1h-4a1 1 0 0 0 -1 1l0 10',
    'M12 2l1.465 1.638a2 2 0 1 1 -3.015 .099l1.55 -1.737',
  ],
  // first-aid-kit
  medical: [
    'M8 8v-2a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2v2',
    'M4 10a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -8',
    'M10 14h4',
    'M12 12v4',
  ],
  // shirt
  fashion: [
    'M15 4l6 2v5h-3v8a1 1 0 0 1 -1 1h-10a1 1 0 0 1 -1 -1v-8h-3v-5l6 -2a3 3 0 0 0 6 0',
  ],
  // sunglasses
  accessories: [
    'M8 4h-2l-3 10',
    'M16 4h2l3 10',
    'M10 16h4',
    'M21 16.5a3.5 3.5 0 0 1 -7 0v-2.5h7v2.5',
    'M10 16.5a3.5 3.5 0 0 1 -7 0v-2.5h7v2.5',
    'M4 14l4.5 4.5',
    'M15 14l4.5 4.5',
  ],
  // hammer
  hardware: [
    'M11.414 10l-7.383 7.418a2.091 2.091 0 0 0 0 2.967a2.11 2.11 0 0 0 2.976 0l7.407 -7.385',
    'M18.121 15.293l2.586 -2.586a1 1 0 0 0 0 -1.414l-7.586 -7.586a1 1 0 0 0 -1.414 0l-2.586 2.586a1 1 0 0 0 0 1.414l7.586 7.586a1 1 0 0 0 1.414 0',
  ],
  // wall
  building: [
    'M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -12',
    'M4 8h16',
    'M20 12h-16',
    'M4 16h16',
    'M9 4v4',
    'M14 8v4',
    'M8 12v4',
    'M16 12v4',
    'M11 16v4',
  ],
  // devices
  electronics: [
    'M13 9a1 1 0 0 1 1 -1h6a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-6a1 1 0 0 1 -1 -1v-10',
    'M18 8v-3a1 1 0 0 0 -1 -1h-13a1 1 0 0 0 -1 1v12a1 1 0 0 0 1 1h9',
    'M16 9h2',
  ],
  // armchair
  furniture: [
    'M5 11a2 2 0 0 1 2 2v2h10v-2a2 2 0 1 1 4 0v4a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-4a2 2 0 0 1 2 -2',
    'M5 11v-5a3 3 0 0 1 3 -3h8a3 3 0 0 1 3 3v5',
    'M6 19v2',
    'M18 19v2',
  ],
  // paw
  pet: [
    'M14.7 13.5c-1.1 -2 -1.441 -2.5 -2.7 -2.5c-1.259 0 -1.736 .755 -2.836 2.747c-.942 1.703 -2.846 1.845 -3.321 3.291c-.097 .265 -.145 .677 -.143 .962c0 1.176 .787 2 1.8 2c1.259 0 3 -1 4.5 -1s3.241 1 4.5 1c1.013 0 1.8 -.823 1.8 -2c0 -.285 -.049 -.697 -.146 -.962c-.475 -1.451 -2.512 -1.835 -3.454 -3.538',
    'M20.188 8.082a1.039 1.039 0 0 0 -.406 -.082h-.015c-.735 .012 -1.56 .75 -1.993 1.866c-.519 1.335 -.28 2.7 .538 3.052c.129 .055 .267 .082 .406 .082c.739 0 1.575 -.742 2.011 -1.866c.516 -1.335 .273 -2.7 -.54 -3.052l-.001 0',
    'M9.474 9c.055 0 .109 0 .163 -.011c.944 -.128 1.533 -1.346 1.32 -2.722c-.203 -1.297 -1.047 -2.267 -1.932 -2.267c-.055 0 -.109 0 -.163 .011c-.944 .128 -1.533 1.346 -1.32 2.722c.204 1.293 1.048 2.267 1.933 2.267',
    'M16.456 6.733c.214 -1.376 -.375 -2.594 -1.32 -2.722a1.164 1.164 0 0 0 -.162 -.011c-.885 0 -1.728 .97 -1.93 2.267c-.214 1.376 .375 2.594 1.32 2.722c.054 .007 .108 .011 .162 .011c.885 0 1.73 -.974 1.93 -2.267',
    'M5.69 12.918c.816 -.352 1.054 -1.719 .536 -3.052c-.436 -1.124 -1.271 -1.866 -2.009 -1.866c-.14 0 -.277 .027 -.407 .082c-.816 .352 -1.054 1.719 -.536 3.052c.436 1.124 1.271 1.866 2.009 1.866c.14 0 .277 -.027 .407 -.082',
  ],
  // meat
  meat: [
    'M13.62 8.382l1.966 -1.967a2 2 0 1 1 3.414 -1.415a2 2 0 1 1 -1.413 3.414l-1.82 1.821',
    'M5.904 18.596c2.733 2.734 5.9 4 7.07 2.829c1.172 -1.172 -.094 -4.338 -2.828 -7.071c-2.733 -2.734 -5.9 -4 -7.07 -2.829c-1.172 1.172 .094 4.338 2.828 7.071',
    'M7.5 16l1 1',
    'M12.975 21.425c3.905 -3.906 4.855 -9.288 2.121 -12.021c-2.733 -2.734 -8.115 -1.784 -12.02 2.121',
  ],
  // building-store
  store: [
    'M3 21l18 0',
    'M3 7v1a3 3 0 0 0 6 0v-1m0 1a3 3 0 0 0 6 0v-1m0 1a3 3 0 0 0 6 0v-1h-18l2 -4h14l2 4',
    'M5 21l0 -10.15',
    'M19 21l0 -10.15',
    'M9 21v-4a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v4',
  ],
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

function Glyph({ art, size, color }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      {ART[art].map((d) => <Path key={d} d={d} />)}
    </Svg>
  );
}

// One store type in the My Stores grid, as grocery apps show categories: a soft square tile with its name below. The
// chosen one is burgundy; `count` = how many of the visitor's stores are of this type.
export function StoreTypeTile({ name, width, count, selected, onPress }) {
  const { art, bg } = kindOf(name);
  const label = String(name || '').replace(/ Store$/i, '').replace(/ (Products|Materials)$/i, '').replace(/Personal Care/i, 'Care');
  return (
    <TouchableOpacity style={{ width }} activeOpacity={0.8} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!selected }} accessibilityLabel={label}>
      <LinearGradient colors={selected ? ['#8A1A40', D.burgundy] : bg} style={[styles.tile, { height: Math.round(width * 0.92) }]}>
        <Glyph art={art} size={Math.round(width * 0.46)} color={selected ? '#FFFFFF' : D.burgundy} />
      </LinearGradient>
      {count ? <View style={styles.count}><Text style={styles.countText} allowFontScaling={false}>{count}</Text></View> : null}
      <Text style={[styles.label, selected && styles.labelOn]} numberOfLines={2}>{label}</Text>
    </TouchableOpacity>
  );
}

// A store type's icon on its medallion. `selected` rings it in burgundy; `radius` squares it off for list rows.
export default function StoreTypeIcon({ name, size = 84, radius = size / 2, selected = false }) {
  const { art, bg } = kindOf(name);
  const icon = Math.round(size * 0.5);
  const row = size < 60;
  return (
    <View style={[styles.disc, row ? styles.flat : null, { width: size, height: size, borderRadius: radius }, selected && styles.on]}>
      <LinearGradient colors={bg} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={[styles.fill, { borderRadius: radius - 3 }]}>
        <Glyph art={art} size={icon} color={D.burgundy} />
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 12, lineHeight: 15.5, fontWeight: '600', color: D.ink, textAlign: 'center', marginTop: 6 },
  labelOn: { color: D.burgundy, fontWeight: '800' },
  count: { position: 'absolute', top: -5, right: -3, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 4, backgroundColor: D.burgundy, borderWidth: 2, borderColor: D.paper, alignItems: 'center', justifyContent: 'center' },
  countText: { color: '#FFFFFF', fontSize: 10.5, lineHeight: 14, fontWeight: '800' },
  disc: { backgroundColor: '#FFFFFF', padding: 2, borderWidth: 1.5, borderColor: '#E6CD94', elevation: 4, shadowColor: D.deep, shadowOpacity: 0.16, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  flat: { elevation: 0, shadowOpacity: 0, borderWidth: 1 },
  on: { borderColor: D.burgundy, borderWidth: 2.5 },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
