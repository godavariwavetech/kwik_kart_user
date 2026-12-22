import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { useSelector } from "react-redux";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Icon from "react-native-vector-icons/Ionicons";
import EcommerceScreen from "../features/ecommerce/screens/user/EcommerceScreen";
import YourOrdersScreen from "../features/ecommerce/screens/user/YourOrdersScreen";
import WishlistScreen from "../features/ecommerce/screens/user/Wishlist";
import UserProfileScreen from "../features/ecommerce/screens/user/UserProfile";
import { ECOM } from "../features/ecommerce/palette";
import FashionContestsScreen from "../features/ecommerce/screens/user/FashionContestsScreen";
import { CONTEST_PURPLE } from "../features/ecommerce/components/FashionContestCard";
import { useIsFashionStore } from "../features/ecommerce/fashionStore";
import { openVendorDashboard } from "../features/ecommerce/vendorFlow";
import { SHOW_SELLER_ADMIN_VIEW, SHOW_PROFILE_TAB } from "../features/ecommerce/featureFlags";
import { useSupermartNotificationPrompt } from "../lib/push";
import { useSupermartLocation } from "../features/ecommerce/location";
import LocationGate from "../features/ecommerce/components/LocationGate";

const Tab = createBottomTabNavigator();

// Placeholder route: the centre button never shows a screen. openVendorDashboard (shared with
// EventHubScreen's "Vendor Dashboard" switcher row) sends a returning applicant straight to
// their registration status (pending / rejected), an approved vendor to the Become a Vendor
// intro once ("Start Selling") and the vendor home directly after that. If the lookup fails the
// intro is the safe fallback (submitting there is still validated server-side).
const Placeholder = () => null;

function CenterButton({ onPress }) {
  return (
    <View style={styles.centerWrap} pointerEvents="box-none">
      <TouchableOpacity style={styles.centerBtn} activeOpacity={0.85} onPress={onPress}>
        <Icon name="add" size={34} color="#BD96A1" />
      </TouchableOpacity>
    </View>
  );
}

const ICONS = {
  StoreHome: ["home", "home-outline"],
  StoreOrders: ["receipt", "receipt-outline"],
  StoreWishlist: ["heart", "heart-outline"],
  StoreProfile: ["person", "person-outline"],
  StoreContests: ["trophy", "trophy-outline"],
};

// Member-side storefront: opened by the "Ecommerce" module tile. Stack screens the tabs push
// (categories, product detail, checkout, order details) live in RootNavigator and are reached by
// bubbling up, so the tab bar hides while those are open.
//
// orgId/orgName arrive as this navigator's own route params (from EventHubScreen) and don't
// auto-propagate into nested tab screens -- forwarded explicitly via initialParams to StoreHome,
// the only tab that browses the org-scoped catalog.
//
// The universal tab-bar landing (a plain login/org-switch into a Mart account, not the
// Utsav-flow module tile) never passes params here at all -- EcommerceScreen falls back to
// Redux's activeOrgId itself for that case, but this navigator's own screenOptions (the "+"
// button) sit outside EcommerceScreen and need the same fallback, or orgId stayed undefined
// there and openVendorDashboard fell through to its old cross-org lookup even after being
// passed an orgId argument (2026-09-30).
export default function StoreUserTabNavigator({ route }) {
  useSupermartNotificationPrompt();
  // Buyer location for delivery serviceability (2026-10-03), refreshed each time the store opens.
  // Required since 2026-10-05: LocationGate covers the store until there is one.
  useSupermartLocation();
  const activeOrgId = useSelector((s) => s.auth.activeOrgId);
  const { orgId: paramOrgId, orgName } = route.params || {};
  const orgId = paramOrgId ?? activeOrgId;
  // Fashion (Clothing) stores: Home, Orders, "+" and a Fashion Contest tab -- Wishlist and Profile
  // move to the Home header. Every other store keeps the five original tabs.
  const fashion = useIsFashionStore(orgId);
  const insets = useSafeAreaInsets();
  // Never answered for this store yet (first time ever, e.g. right after switching to it): show
  // nothing for that instant instead of the wrong set of tabs. The splash normally learns it first.
  if (fashion === undefined) return <View style={styles.root} />;
  return (
    <View style={styles.root}>
      <Tab.Navigator
        initialRouteName="StoreHome"
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: ECOM.primary,
          tabBarInactiveTintColor: "#9A8E8F",
          tabBarLabelStyle: { fontSize: 11, fontWeight: "700" },
          tabBarItemStyle: { flex: 1 },
          tabBarStyle: fashion
            ? {
                backgroundColor: "#FFFFFF",
                borderTopWidth: 0,
                marginHorizontal: 14,
                marginBottom: insets.bottom + 8, // clear of Android's own nav buttons / gesture bar
                height: 64,
                paddingTop: 6,
                paddingBottom: 6,
                borderRadius: 32,
                elevation: 10,
                shadowColor: "#2B1A1F",
                shadowOffset: { width: 0, height: 3 },
                shadowOpacity: 0.12,
                shadowRadius: 10,
              }
            : {
                backgroundColor: "#FFFFFF",
                borderTopColor: "#EADFD0",
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
              },
          tabBarIcon: ({ focused, color, size }) =>
            ICONS[route.name] ? (
              <Icon name={ICONS[route.name][focused ? 0 : 1]} size={size} color={color} />
            ) : null,
        })}
      >
        <Tab.Screen
          name="StoreHome"
          component={EcommerceScreen}
          options={{ title: "Home" }}
          initialParams={{ orgId, orgName }}
        />
        <Tab.Screen name="StoreOrders" component={YourOrdersScreen} options={{ title: "Orders" }} />
        {/* The centre "+" opens the seller module: hidden in a customer-only build (featureFlags.js). */}
        {SHOW_SELLER_ADMIN_VIEW ? (
          <Tab.Screen
            name="StoreAdd"
            component={Placeholder}
            options={({ navigation }) => ({
              title: "",
              // Scoped to this tab navigator's own org — see openVendorDashboard's own comment
              // (2026-09-30): an org_admin of this org who is ALSO a vendor of a different org must
              // land on THIS org's registration state, not the other org's dashboard.
              tabBarButton: () => (
                <CenterButton onPress={() => openVendorDashboard(navigation, orgId)} />
              ),
            })}
          />
        ) : null}
        {fashion ? (
          <Tab.Screen
            name="StoreContests"
            component={FashionContestsScreen}
            options={{
              title: "Fashion Contest",
              // Two of the five equal slots (Home, Orders, "+" are one each), so "+" sits exactly
              // in the middle of the bar and the long label has room. Always purple, as designed.
              tabBarItemStyle: { flex: 2 },
              tabBarLabel: ({ focused }) => (
                <Text style={[styles.contestLabel, focused && styles.contestLabelOn]} numberOfLines={1}>
                  Fashion Contest
                </Text>
              ),
              tabBarIcon: ({ focused }) => (
                <Icon name={focused ? "trophy" : "trophy-outline"} size={24} color={CONTEST_PURPLE} />
              ),
            }}
            initialParams={{ orgId, orgName, tab: true }}
          />
        ) : null}
        {!fashion ? (
          <Tab.Screen
            name="StoreWishlist"
            component={WishlistScreen}
            options={{ title: "Wishlist" }}
          />
        ) : null}
        {/* Profile tab: shown on every store, fashion included, when SHOW_PROFILE_TAB is true. */}
        {SHOW_PROFILE_TAB ? (
          <Tab.Screen
            name="StoreProfile"
            component={UserProfileScreen}
            options={{ title: "Profile" }}
          />
        ) : null}
      </Tab.Navigator>
      <LocationGate />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  contestLabel: { fontSize: 11, fontWeight: "600", color: CONTEST_PURPLE },
  contestLabelOn: { fontWeight: "700" },
  centerWrap: { flex: 1, alignItems: "center" },
  centerBtn: {
    top: -22,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#641E32",
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
    shadowColor: "#2B1A1F",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
});
