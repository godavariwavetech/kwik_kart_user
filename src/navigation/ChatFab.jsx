import React, { useEffect, useState } from 'react';
import { Keyboard, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { ECOM } from '../features/ecommerce/palette';

// The customer's browsing and order pages. Not on the Home pages, and left off elsewhere so it never
// covers a checkout, cart, form or seller/admin control; Profile has its own Help button at the top.
const FAB_ROUTES = [
  'StoreOrders', 'StoreWishlist', 'StoreContests',
  'EcommerceYourOrders', 'EcommerceOrderDetails',
  'MyExhibitions',
];

// The floating Help button: opens Help & Support.
export default function ChatFab({ routeName, onPress }) {
  const insets = useSafeAreaInsets();
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  // It would sit on top of the field being typed in.
  if (typing || !FAB_ROUTES.includes(routeName)) return null;
  return (
    <TouchableOpacity
      style={[styles.fab, { bottom: insets.bottom + 96 }]}
      activeOpacity={0.85}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Help and Support"
    >
      <Icon name="headset" size={24} color="#FFFFFF" />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute', right: 16, width: 54, height: 54, borderRadius: 27, backgroundColor: ECOM.primary,
    alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF', elevation: 8,
    shadowColor: '#2B1A1F', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 4 },
  },
});
