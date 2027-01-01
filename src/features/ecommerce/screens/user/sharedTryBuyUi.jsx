import React from 'react';
import { View, Text, StyleSheet, Share } from 'react-native';
import { tryBuyShareUrl } from '../../../../lib/share';
import * as tryBuyApi from '../../../../api/endpoints/tryBuy';
import { TRY_AT_HOME_MAX_QTY } from '../../../../store/slices/tryAtHomeSlice';

// Shared Try & Buy (2026-11-17) -- bits used by the store page, the shared cart and the normal
// Try & Buy cart's "Share Try & Buy".

export const SHARE_ACCENT = '#641E32';
export const SHARE_PINK = '#641E32';

const AVATAR_COLORS = ['#8C5A69', '#641E32', '#641E32', '#BD96A1', '#641E32', '#641E32'];

export const initialsOf = (name) => {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  const s = (parts[0]?.[0] || '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '');
  return s.toUpperCase();
};

export const firstNameOf = (name) => String(name || '').trim().split(/\s+/)[0] || 'Your friend';

export function Avatar({ name, userId, size = 30, style }) {
  const bg = AVATAR_COLORS[Math.abs(Number(userId) || 0) % AVATAR_COLORS.length];
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }, style]}>
      <Text style={[styles.avatarText, { fontSize: size * 0.38 }]}>{initialsOf(name)}</Text>
    </View>
  );
}

// Overlapping avatars of up to `max` members.
export function AvatarStack({ members, size = 26, max = 3 }) {
  const shown = (members || []).slice(0, max);
  return (
    <View style={styles.stack}>
      {shown.map((m, i) => (
        <Avatar
          key={String(m.user_id)}
          name={m.name}
          userId={m.user_id}
          size={size}
          style={[styles.stackItem, i > 0 && { marginLeft: -size * 0.3 }]}
        />
      ))}
    </View>
  );
}

const money = (n) => {
  const v = Math.round(Number(n || 0) * 100) / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
};
export const rupees = (n) => `₹${money(n)}`;
export const feeText = (n) => (Number(n) > 0 ? rupees(n) : 'Free');

// The invite: the link (opens the app, or the Play Store and then the app after install) and
// the code for typing in.
export async function shareTryBuyInvite({ code, ownerName, storeName, slotText, fee }) {
  const lines = [
    `${firstNameOf(ownerName)} invited you to Try & Buy from ${storeName} on Kwik Kart.`,
    slotText ? `Delivery: ${slotText}` : null,
    `Add the items you want to try to the same booking — ${
      fee != null ? `one delivery charge (${feeText(fee)}) for everyone, ` : ''
    }and pay only for what you keep.`,
    '',
    `Tap to join: ${tryBuyShareUrl(code)}`,
    `Or open Kwik Kart → Switch organization → Join shared Try & Buy → code *${code}*`,
  ].filter((l) => l !== null);
  return Share.share({ message: lines.join('\n') });
}

// The share payload for a placed Try & Buy order's lines: { product_id, variant_id, color, qty },
// one line per product + variant + colour (the server rejects duplicates), qty within its bound.
export function orderShareItems(lines) {
  const byKey = new Map();
  (lines || []).forEach((l) => {
    if (!l?.product_id) return;
    const variantId = l.variant_id ?? null;
    const color = l.color || null;
    const key = `${l.product_id}|${variantId || ''}|${color || ''}`;
    const prev = byKey.get(key);
    const qty = (prev ? prev.qty : 0) + Math.max(1, Math.round(Number(l.qty) || 1));
    byKey.set(key, { product_id: l.product_id, variant_id: variantId, color, qty });
  });
  return [...byKey.values()].map((it) => ({ ...it, qty: Math.min(it.qty, TRY_AT_HOME_MAX_QTY) }));
}

// Share from a placed order (2026-11-18): friends can add items only until one hour before that
// order's slot. The server sends add_closes_at / add_closed (share view and myShares) and enforces
// it too; the clock check here also closes a screen left open across the cutoff.
export const SHARE_CUTOFF_MESSAGE = 'Try & Buy sharing is no longer available for this slot.';
export function shareAddClosed(share) {
  if (!share) return false;
  if (share.add_closed) return true;
  const at = share.add_closes_at ? Date.parse(share.add_closes_at) : NaN;
  return Number.isFinite(at) && Date.now() >= at;
}

// "Try & Buy Share" on a placed Try & Buy order (2026-11-18): invites friends to try the same
// products, through the same shared Try & Buy as the cart's "Share Try & Buy" -- a shared booking
// for that seller starting with this order's items and the usual invite. The share is linked to
// this order's request (request_id), so it takes the order's slot and closes for adding one hour
// before it; a cart share in progress with that seller is kept apart and never overwritten. The
// items come from the booking (they carry the colour); the order's own lines are the fallback.
export async function shareTryBuyOrder({ vendorOrder, ownerName }) {
  const requests = await tryBuyApi
    .listRequests()
    .then((r) => r.data.requests || [])
    .catch(() => []);
  const req =
    requests.find((r) => vendorOrder.try_buy_request_id && String(r.id) === String(vendorOrder.try_buy_request_id)) ||
    requests.find((r) => r.order_number === vendorOrder.order_number);
  const requestId = req?.id || vendorOrder.try_buy_request_id || null;
  if (!requestId) throw new Error('Could not find this Try & Buy booking');
  const items = orderShareItems(req?.items?.length ? req.items : vendorOrder.items);
  if (!items.length) throw new Error('Nothing to share in this order');
  const r = await tryBuyApi.createShare({ items, request_id: requestId });
  return shareTryBuyInvite({ code: r.data.code, ownerName, storeName: vendorOrder.vendor_name || 'the store' });
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' },
  avatarText: { color: '#FFFFFF', fontWeight: '700' },
  stack: { flexDirection: 'row', alignItems: 'center' },
  stackItem: {},
});
