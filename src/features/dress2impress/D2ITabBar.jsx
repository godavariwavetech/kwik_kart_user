import React from 'react';
import GlowTabBar from '../../components/ui/GlowTabBar';

// The bottom bar of a contest the visitor has joined: Home (the contest), Orders, Wish list, Cart, Profile; and
// Scoreboard once they have entered a contest that has products (without products the page has its own button).
// It only switches the tab; the contest screen shows that tab's content in place.
const ITEMS = [
  { key: 'Home', label: 'Home', icon: 'home', inactiveIcon: 'home-outline' },
  { key: 'Orders', label: 'Orders', icon: 'receipt', inactiveIcon: 'receipt-outline' },
  { key: 'Wishlist', label: 'Wish list', icon: 'heart', inactiveIcon: 'heart-outline' },
  { key: 'Cart', label: 'Cart', icon: 'cart', inactiveIcon: 'cart-outline' },
  { key: 'Profile', label: 'Profile', icon: 'person', inactiveIcon: 'person-outline' },
];

const WITH_SCORE = [ITEMS[0], { key: 'Scoreboard', label: 'Scoreboard', icon: 'stats-chart', inactiveIcon: 'stats-chart-outline' }, ...ITEMS.slice(1)];

export default function D2ITabBar({ active, onSelect, scoreboard = false }) {
  return <GlowTabBar items={scoreboard ? WITH_SCORE : ITEMS} activeKey={active} onPress={(k) => (k === active ? null : onSelect(k))} />;
}
