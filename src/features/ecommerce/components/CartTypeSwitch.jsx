import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import { ECOM } from '../palette';
import { selectTryAtHomeCount } from '../../../store/slices/tryAtHomeSlice';
import { selectShopOrgId } from '../../../store/slices/ecommerceSlice';
import { TRY_LABEL } from './TryAtHomeCard';
import { useIsFashionStore } from '../fashionStore';

// "Cart | Try at Home" switch shown under the header of both cart screens (2026-11-11). The two
// are separate screens with separate state -- this only moves between them (navigation.replace,
// so Back still returns to wherever the shopper opened the cart from). Each side shows its own
// count; the two are never added together.
// Someone who joined this store through a friend's shared Try & Buy (2026-11-17) has Try & Buy
// only here: no normal cart, so no switch (server: GET /orgs/:id/my-access try_buy_only).
export const useTryBuyOnly = () =>
  useSelector((s) => !!s.access?.byOrg?.[selectShopOrgId(s)]?.try_buy_only);

export default function CartTypeSwitch({ navigation, value }) {
  const cartCount = useSelector((s) => s.ecommerce.cart.items.reduce((n, it) => n + it.qty, 0));
  const tryCount = useSelector(selectTryAtHomeCount);
  const tryBuyOnly = useTryBuyOnly();
  const orgId = useSelector(selectShopOrgId);
  const isFashion = useIsFashionStore(orgId);
  // No Try & Buy slots in this store: nothing can be booked, so the normal cart doesn't offer it. (Not known yet
  // counts as none while the cart loads. The Try & Buy screen keeps the switch: it is the way back to the cart.)
  const slots = useSelector((s) => s.ecommerce.cart.tryBuySlots);
  const cartStatus = useSelector((s) => s.ecommerce.cartStatus);
  const noSlots = slots === false || (slots === undefined && cartStatus === 'loading');
  // Try & Buy belongs to Fashion stores only: a grocery store's cart shows no switch. (Kept if the
  // Try & Buy cart already holds items, so nothing becomes unreachable.)
  if (value === 'cart' && noSlots) return null;
  if (tryBuyOnly || (!isFashion && tryCount === 0)) return null;

  const tabs = [
    { key: 'cart', label: 'Cart', icon: 'cart-outline', count: cartCount, route: 'EcommerceCheckout' },
    { key: 'try', label: TRY_LABEL, icon: 'shirt-outline', count: tryCount, route: 'EcommerceTryAtHomeCart' },
  ];

  return (
    <View style={styles.track} accessibilityRole="tablist">
      {tabs.map((t) => {
        const on = t.key === value;
        return (
          <TouchableOpacity
            key={t.key}
            style={[styles.segment, on && styles.segmentOn]}
            activeOpacity={0.85}
            onPress={() => (on ? null : navigation.replace(t.route))}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
          >
            <Icon name={t.icon} size={15} color={on ? '#FFFFFF' : ECOM.ink} />
            <Text style={[styles.label, on && styles.labelOn]}>{t.label}</Text>
            {t.count > 0 ? (
              <View style={[styles.count, on && styles.countOn]}>
                <Text style={[styles.countText, on && styles.countTextOn]}>
                  {t.count > 99 ? '99+' : t.count}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    backgroundColor: '#EEE4D6',
    borderRadius: 14,
    padding: 4,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 9,
  },
  segmentOn: { backgroundColor: ECOM.primary },
  label: { fontSize: 13, fontWeight: '700', color: ECOM.ink },
  labelOn: { color: '#FFFFFF' },
  count: {
    minWidth: 20,
    paddingHorizontal: 5,
    height: 18,
    borderRadius: 9,
    backgroundColor: ECOM.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countOn: { backgroundColor: '#FFFFFF' },
  countText: { fontSize: 11, fontWeight: '700', color: ECOM.accentDark },
  countTextOn: { color: ECOM.accentDark },
});
