import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, StatusBar } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ECOM } from '../../palette';

// Help / About / Terms / Privacy, reached from Profile's Help & Support card and Login's legal
// links. route.params.page picks which one.
const PAGES = {
  help: {
    title: 'Help & Support',
    sections: [
      ['How do I place an order?', 'Browse a category or search for a product, add it to your cart, then open the cart and tap Place Order. Choose a delivery address and time slot before you confirm.'],
      ['How do I pay?', 'Kwik Kart currently supports Cash on Delivery. Pay the delivery partner when your order arrives.'],
      ['Where can I see my orders?', 'Open the Orders tab. Tap any order to see its items, bill details and delivery progress.'],
      ['Can I use a coupon?', 'Yes. Enter a coupon code at checkout, for example WELCOME50 (orders above ₹299) or KWIK10 (10% off, up to ₹100, on orders above ₹199).'],
      ['Contact us', 'Email support@kwikkart.example and we will get back to you within one working day.'],
    ],
  },
  about: {
    title: 'About Us',
    sections: [
      ['Kwik Kart', 'Kwik Kart brings groceries, fresh produce, snacks and personal care products from nearby stores to your door.'],
      ['What we offer', 'Fruits and vegetables, dairy, staples, snacks and drinks, and beauty and personal care, with bulk packs for larger orders.'],
      ['Version', 'This version of the app lets you browse the catalogue and place orders with Cash on Delivery.'],
    ],
  },
  terms: {
    title: 'Terms & Conditions',
    sections: [
      ['Using the app', 'By using Kwik Kart you agree to these terms. You must provide accurate details when you sign in and when you add delivery addresses.'],
      ['Orders', 'Prices, offers and availability are shown in the app and may change. An order is confirmed once it appears in your Orders list.'],
      ['Payments', 'Orders are paid by Cash on Delivery to the delivery partner.'],
      ['Cancellations', 'Contact support if you need to cancel an order before it is out for delivery.'],
      ['Changes', 'We may update these terms from time to time. Continuing to use the app means you accept the updated terms.'],
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    sections: [
      ['What we store', 'Your mobile number, name, email (if you add one), delivery addresses, cart, wishlist and order history.'],
      ['Where it is stored', 'In this version of the app, all of this information is stored only on your device. It is not sent to our servers or shared with third parties.'],
      ['Location', 'Kwik Kart does not access your device location. You choose your delivery area from a list.'],
      ['Deleting your data', 'Go to Profile and tap Delete Account to remove all of your information from this device. Uninstalling the app also removes it.'],
      ['Contact', 'For privacy questions, email support@kwikkart.example.'],
    ],
  },
};

export default function InfoScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const page = PAGES[route?.params?.page] || PAGES.about;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={ECOM.primary} />
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
          <Icon name="arrow-back" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.title}>{page.title}</Text>
      </View>
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
        {page.sections.map(([heading, text]) => (
          <View key={heading} style={styles.section}>
            <Text style={styles.heading}>{heading}</Text>
            <Text style={styles.text}>{text}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ECOM.primary,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  back: { padding: 4, marginRight: 12 },
  title: { fontSize: 18, fontWeight: '700', color: '#FFFFFF' },
  body: { padding: 16 },
  section: { marginBottom: 18 },
  heading: { fontSize: 15, fontWeight: '700', color: '#1A1A1A', marginBottom: 6 },
  text: { fontSize: 14, lineHeight: 21, color: '#4B5563' },
});
