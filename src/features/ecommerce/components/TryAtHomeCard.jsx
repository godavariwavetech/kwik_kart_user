import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { ECOM } from '../palette';

// Purple, not the store green: Try & Buy needs to read as a different path from the normal
// green "Add to cart" at a glance (2026-11-11).
export const TRY_COLORS = {
  main: '#262522',
  soft: '#F4ECDD',
  border: '#262522',
};

// The feature's name comes from the server (the vertical attribute's own label, product.try_buy
// .label); this is only the fallback before anything has loaded.
export const TRY_LABEL = 'Try & Buy';

// A Try & Buy booking's order (2026-11-18): is_try_buy from the order lists. 'TRY' order numbers
// are only written for Try & Buy (uapi tryBuyModel.createRequests) -- the fallback for a server
// without is_try_buy yet.
export const isTryBuyOrder = (o) =>
  !!o?.is_try_buy || /^TRY/.test(String(o?.order_number || ''));

const money = (n) => {
  const v = Math.round(Number(n || 0) * 100) / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
};
export const formatCharge = (n) => (Number(n) > 0 ? `₹${money(n)}` : 'Free');

export function TryAtHomeBadge({ style, small, label = TRY_LABEL }) {
  return (
    <View style={[styles.badge, small && styles.badgeSmall, style]}>
      <Icon name="home" size={small ? 10 : 12} color="#FFFFFF" />
      <Text style={[styles.badgeText, small && styles.badgeTextSmall]}>{label}</Text>
    </View>
  );
}

// Single-choice chip row. options: [{ key, label }].
export function OptionChips({ options, value, onChange, compact }) {
  return (
    <View style={styles.chipsRow}>
      {options.map((opt) => {
        const on = opt.key === value;
        return (
          <TouchableOpacity
            key={String(opt.key)}
            style={[styles.chip, compact && styles.chipCompact, on && styles.chipOn]}
            activeOpacity={0.8}
            onPress={() => onChange(opt.key)}
            accessibilityState={{ selected: on }}
          >
            <Text style={[styles.chipText, compact && styles.chipTextCompact, on && styles.chipTextOn]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// Product Details card, rendered only when the server says product.try_buy.available.
// sizes: [{ key: variantId, label }] -- only the options the seller opted in (empty = the product
// has no size options); colors: [{ key, label }] (empty = no colour choice).
// onAdd (2026-11-12): the card's own "Add to Try & Buy" button -- adds to the separate Try & Buy
// list; the screen's normal Add to cart stays as the other choice.
export default function TryAtHomeCard({ label = TRY_LABEL, deliveryCharge, sizes, colors, size, color, onSize, onColor, missing, onAdd }) {
  return (
    <View style={styles.card}>
      <View style={styles.headRow}>
        <View style={styles.iconDisc}>
          <Icon name="shirt-outline" size={18} color={TRY_COLORS.main} />
        </View>
        <View style={styles.flex1}>
          <Text style={styles.title}>{label} available</Text>
          <Text style={styles.sub}>
            Try it at home and decide once you've seen it on.{' '}
            <Text style={styles.chargeValue}>Delivery {formatCharge(deliveryCharge)}</Text>
          </Text>
        </View>
      </View>

      <View style={styles.body}>
        {sizes.length ? (
          <>
            <Text style={styles.label}>
              Size{size != null ? <Text style={styles.labelValue}>: {sizes.find((s) => s.key === size)?.label}</Text> : null}
            </Text>
            <OptionChips options={sizes} value={size} onChange={onSize} />
            {missing && size == null ? <Text style={styles.missing}>Select a size</Text> : null}
          </>
        ) : null}

        {colors.length ? (
          <>
            <Text style={[styles.label, sizes.length ? styles.labelGap : null]}>
              Colour{color ? <Text style={styles.labelValue}>: {color}</Text> : null}
            </Text>
            <OptionChips options={colors} value={color} onChange={onColor} />
            {missing && !color ? <Text style={styles.missing}>Select a colour</Text> : null}
          </>
        ) : null}

        {onAdd ? (
          <TouchableOpacity style={styles.addBtn} activeOpacity={0.9} onPress={onAdd} accessibilityRole="button">
            <Icon name="home-outline" size={16} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Add to {label}</Text>
          </TouchableOpacity>
        ) : null}

        <View style={styles.note}>
          <Icon name="information-circle-outline" size={14} color={TRY_COLORS.main} />
          <Text style={styles.noteText}>
            This adds to your separate {label} cart, not your shopping cart.
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: TRY_COLORS.main,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  badgeSmall: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3, gap: 3 },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  badgeTextSmall: { fontSize: 10 },

  card: {
    backgroundColor: TRY_COLORS.soft,
    borderWidth: 1,
    borderColor: TRY_COLORS.border,
    borderRadius: 14,
    padding: 14,
    marginBottom: 20,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: TRY_COLORS.main,
    borderRadius: 10,
    paddingVertical: 12,
    marginTop: 16,
  },
  addBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  body: { marginTop: 12 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconDisc: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 14, fontWeight: '800', color: ECOM.ink },
  sub: { fontSize: 12, color: '#77736D', marginTop: 2, lineHeight: 17 },
  chargeValue: { fontWeight: '800', color: ECOM.ink },
  label: { fontSize: 13, fontWeight: '600', color: ECOM.ink, marginBottom: 8 },
  labelGap: { marginTop: 12 },
  labelValue: { fontWeight: '800' },
  missing: { fontSize: 11.5, color: '#B3402F', marginTop: 6, fontWeight: '600' },

  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minWidth: 48,
    borderWidth: 1,
    borderColor: '#A8A39B',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  chipCompact: { minWidth: 36, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  chipOn: { backgroundColor: TRY_COLORS.main, borderColor: TRY_COLORS.main },
  chipText: { fontSize: 13, fontWeight: '700', color: '#262522' },
  chipTextCompact: { fontSize: 11.5 },
  chipTextOn: { color: '#FFFFFF' },

  note: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 },
  noteText: { flex: 1, fontSize: 11.5, color: '#77736D' },
});
