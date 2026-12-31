import { Platform } from "react-native";

// Release switches for features that are built but not shipped yet. Flip a flag to true to bring
// the feature's UI back -- no other code changes needed.
//   SHOW_STORE_REOPEN          Store Active/Inactive "reopening time": the picker sheet, the
//                              "Opens again ..." text for customers and sellers. (The plain
//                              Active/Inactive switch itself stays.)
//   SHOW_ACROSS_INDIA          "Within Delivery Radius / Across India" choice on the store and
//                              seller forms (forms keep the radius input only).
//   SHOW_DELIVERY_CHARGE_EDIT  Seller's "Edit Delivery Charges" button.
//   SHOW_SELLER_ADMIN_VIEW     Seller view and Admin (store dashboard) view in THIS (user) app: the
//                              landing after login, the sidebar items, the "+" seller button and the
//                              seller/admin push-notification taps. false = this app is customer
//                              only; sellers and admins use the Admin/Vendor app.
//   SHOW_PROFILE_TAB           Profile tab in the store bottom tab bar (StoreUserTabNavigator).
//   SHOW_DISCOVERY_HOME        Discovery Home (2026-12-29): the visitor home -- public / private / invite-only
//                              stores, exhibitions and fashion contests with the right join action. It is
//                              where a login with no active org lands, and the first row of Switch
//                              Organizations ("Visitor Home"). false = the old MartHome / exhibition landing.
//   STORE_ONLY_BUILD           iOS test / App Review build (ios-test-deploy). Login (phone + OTP) goes straight
//                              to the one store in config.js TEST_STORE_ORG_ID (set it, or no store home opens);
//                              no store switching, no fashion-contest tab. Store tabs: Home, Orders, Wishlist, Profile.
//                              false = the full user app (ios-deploy / main).
//                              iOS only: an Android build from this branch stays the full user app.
export const STORE_ONLY_BUILD = Platform.OS === "ios";
export const SHOW_DISCOVERY_HOME = true;
export const SHOW_SELLER_ADMIN_VIEW = false;
export const SHOW_PROFILE_TAB = true;
export const SHOW_STORE_REOPEN = true;
export const SHOW_ACROSS_INDIA = true;
export const SHOW_DELIVERY_CHARGE_EDIT = true;
