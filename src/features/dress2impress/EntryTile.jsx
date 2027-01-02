import React from 'react';
import { Text, TouchableOpacity, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import Svg, { Path, Rect, G } from 'react-native-svg';
import { D } from './d2i';

// The two tabs at the top of Visitor Home (Dress 2 Impress / My Stores): the open one is burgundy, the other cream.
const ON = ['#C52C5E', '#8A1A40', '#560621'];
const OFF = ['#FCF1EA', '#F7E8DE'];

function Hanger({ color }) {
  return (
    <Svg width={42} height={38} viewBox="0 0 42 38">
      <G fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
        <Path d="M16.5 8.2a4.6 4.6 0 1 1 6.6 4.1c-1.5.8-2.1 1.7-2.1 3.3" />
        <Path d="M21 15.6 38.2 28c2 1.5 1 4.4-1.5 4.4H5.3c-2.5 0-3.5-2.9-1.5-4.4Z" />
      </G>
    </Svg>
  );
}

function Shop() {
  const stripes = ['#EE9F58', '#C94732', '#F6B45E', '#C94732', '#EE9F58'];
  return (
    <Svg width={42} height={40} viewBox="0 0 42 40">
      <Rect x={6} y={15} width={30} height={22} rx={1.5} fill="#D08A3E" />
      <Rect x={6} y={33.5} width={30} height={3.5} rx={1} fill="#A9652A" />
      <Rect x={12} y={20} width={8.5} height={11.5} rx={0.8} fill="#FFF0BF" />
      <Rect x={21.5} y={20} width={8.5} height={11.5} rx={0.8} fill="#FFF0BF" />
      {/* awning: five stripes, each ending in a scallop */}
      {stripes.map((c, i) => {
        const top = 7 + i * 5.6; const low = 1 + i * 8;
        return <Path key={i} d={`M${top} 3h5.6L${low + 8} 14v1a4 4 0 0 1-8 0v-1Z`} fill={c} />;
      })}
      <Rect x={7} y={2} width={28} height={2} rx={1} fill="#B5672B" />
    </Svg>
  );
}

// The skirt showing at the bottom left of the open Dress 2 Impress tab.
function Skirt() {
  return (
    <Svg style={styles.skirt} width={92} height={34} viewBox="0 0 92 34" pointerEvents="none">
      <Path d="M27 3c9-3 19-3 28 0 9 8 23 20 37 31H0C10 24 20 13 27 3Z" fill="#8E1B42" />
      <Path d="M31 3c-3 11-9 22-17 31h13c4-9 7-20 8-32ZM43 1c0 12 1 23 4 33h12C52 24 48 12 47 1Z" fill="#B02B58" opacity={0.75} />
      <Path d="M37 2c-1 12-3 22-7 32h9c1-10 2-21 1-33ZM51 2c3 11 10 22 20 32h9C68 25 58 14 54 3Z" fill="#5E0B28" opacity={0.6} />
    </Svg>
  );
}

export default function EntryTile({ kind, label, selected, onPress }) {
  return (
    <TouchableOpacity style={[styles.wrap, selected && styles.wrapOn]} activeOpacity={0.88} onPress={onPress} accessibilityRole="tab" accessibilityState={{ selected }} testID={`entry-${kind}`}>
      <LinearGradient colors={selected ? ON : OFF} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.tile}>
        {selected && kind === 'dress' ? <Skirt /> : null}
        {kind === 'dress' ? <Hanger color={selected ? '#FFF1DC' : D.crimson} /> : <Shop />}
        <Text style={[styles.text, selected && styles.textOn]}>{label}</Text>
        <Icon name="chevron-forward" size={20} color={selected ? '#FFFFFF' : D.ink} />
      </LinearGradient>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, borderRadius: 18, backgroundColor: '#F9ECE4', elevation: 3, shadowColor: D.deep, shadowOpacity: 0.14, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  wrapOn: { backgroundColor: '#8A1A40' },
  tile: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, paddingVertical: 13, paddingHorizontal: 12, overflow: 'hidden' },
  skirt: { position: 'absolute', left: 0, bottom: 0 },
  text: { flex: 1, fontSize: 16, fontWeight: '700', color: D.ink, lineHeight: 21 },
  textOn: { color: '#FFFFFF' },
});
