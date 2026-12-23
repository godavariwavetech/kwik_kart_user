import React from 'react';
import GlowTabBar from '../../../components/ui/GlowTabBar';

// The exhibition's bottom bar (Contests, Stalls, Cart, Orders, Profile), shared by every screen that
// belongs to that flow so it stays in place as you move between them: each screen draws this same
// bar with its own tab highlighted, and a tab already in the stack is returned to (popTo) rather
// than stacked again, so it behaves like switching tabs, not like opening new pages.
export default function ExhibitionTabBar({ navigation, exhibitionId, active, contests, orgName }) {
  const items = [
    ...(contests ? [{ key: 'Contests', label: 'Contests', icon: 'trophy', inactiveIcon: 'trophy-outline' }] : []),
    { key: 'Stalls', label: 'Stalls', icon: 'storefront', inactiveIcon: 'storefront-outline' },
    { key: 'Cart', label: 'Cart', icon: 'cart', inactiveIcon: 'cart-outline' },
    { key: 'Orders', label: 'Orders', icon: 'receipt', inactiveIcon: 'receipt-outline' },
    { key: 'Profile', label: 'Profile', icon: 'person', inactiveIcon: 'person-outline' },
  ];
  const go = (key) => {
    // Only THIS exhibition's data on each (the screens filter by exhibition_id, not by store).
    const to = (name, params) => (navigation.popTo ? navigation.popTo(name, params) : navigation.navigate(name, params));
    switch (key) {
      case 'Contests': return to('UserFashionContests', { exhibitionId, orgName, contests: true });
      case 'Stalls': return to('ExhibitionHome', { exhibitionId, skipContests: true, contests: !!contests });
      case 'Cart': return to('EcommerceCheckout', { exhibitionId, contests: !!contests });
      case 'Orders': return to('EcommerceYourOrders', { exhibitionId, contests: !!contests });
      case 'Profile': return to('MartProfile', { showBack: true, exhibitionId, contests: !!contests });
      default: return null;
    }
  };
  return <GlowTabBar items={items} activeKey={active} onPress={(key) => (key === active ? null : go(key))} />;
}
