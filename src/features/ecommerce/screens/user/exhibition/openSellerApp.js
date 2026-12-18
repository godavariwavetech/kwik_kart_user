import { Linking } from 'react-native';

// The Exhibition Admin and Seller views live in the KwikKart Seller app (same mobile number, My
// Organizations > Exhibitions). Opens it if it is installed, else its Play Store page.
const SELLER_PACKAGE = 'com.kwikkart.seller';
const LAUNCH = `intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${SELLER_PACKAGE};end`;
const STORE = `https://play.google.com/store/apps/details?id=${SELLER_PACKAGE}`;

export async function openSellerApp() {
  try {
    await Linking.openURL(LAUNCH);
  } catch (e) {
    await Linking.openURL(STORE).catch(() => {});
  }
}
