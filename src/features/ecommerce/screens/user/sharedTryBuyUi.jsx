import React from 'react';
import { View, Text, StyleSheet, Share } from 'react-native';
import { tryBuyShareUrl } from '../../../../lib/share';

// Shared Try & Buy (2026-11-17) -- bits used by the store page, the shared cart and the normal
// Try & Buy cart's "Share Try & Buy".

export const SHARE_GREEN = '#0F8A3C';
export const SHARE_PINK = '#E91E63';

const AVATAR_COLORS = ['#0F8A3C', '#2F6FED', '#8E44AD', '#D9480F', '#0E7490', '#B5179E'];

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

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' },
  avatarText: { color: '#FFFFFF', fontWeight: '800' },
  stack: { flexDirection: 'row', alignItems: 'center' },
  stackItem: {},
});
