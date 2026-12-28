import React from "react";
import { View, TouchableOpacity, StyleSheet } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { useSelector } from "react-redux";
import Icon from "react-native-vector-icons/Ionicons";
import EcommerceScreen from "../features/ecommerce/screens/user/EcommerceScreen";
import YourOrdersScreen from "../features/ecommerce/screens/user/YourOrdersScreen";
import WishlistScreen from "../features/ecommerce/screens/user/Wishlist";
import UserProfileScreen from "../features/ecommerce/screens/user/UserProfile";
import FashionContestsScreen from "../features/ecommerce/screens/user/FashionContestsScreen";
import { useIsFashionStore } from "../features/ecommerce/fashionStore";
import { openVendorDashboard } from "../features/ecommerce/vendorFlow";
import { SHOW_SELLER_ADMIN_VIEW, SHOW_PROFILE_TAB, STORE_ONLY_BUILD } from "../features/ecommerce/featureFlags";
import { useSupermartNotificationPrompt } from "../lib/push";
import { useSupermartLocation } from "../features/ecommerce/location";
import LocationGate from "../features/ecommerce/components/LocationGate";
import GlowTabBar from "../components/ui/GlowTabBar";

const Tab = createBottomTabNavigator();

// Placeholder route: the centre button never shows a screen. openVendorDashboard (shared with
// EventHubScreen's "Vendor Dashboard" switcher row) sends a returning applicant straight to
// their registration status (pending / rejected), an approved vendor to the Become a Vendor
// intro once ("Start Selling") and the vendor home directly after that. If the lookup fails the
// intro is the safe fallback (submitting there is still validated server-side).
const Placeholder = () => null;

// The centre "+": a rose button standing on the bar like the active tab's circle (burgundy plus).
function CenterButton({ onPress }) {
  return (
    <View style={styles.centerWrap} pointerEvents="box-none">
      <TouchableOpacity style={styles.centerBtn} activeOpacity={0.85} onPress={onPress} accessibilityRole="button" accessibilityLabel="Start selling">
        <Icon name="add" size={32} color="#641E32" />
      </TouchableOpacity>
    </View>
  );
}

// The store's tabs drawn with the shared glow bar. Presses go through the navigator the usual way
// (tabPress event, then navigate), so listeners and nested navigators behave as with the stock bar.
function StoreTabBar({ state, descriptors, navigation, orgId }) {
  const items = state.routes.map((r, i) => {
    const { options } = descriptors[r.key];
    if (r.name === "StoreAdd") {
      return { key: r.key, render: () => <CenterButton onPress={() => openVendorDashboard(navigation, orgId)} /> };
    }
    const icons = ICONS[r.name] || ["ellipse", "ellipse-outline"];
    return {
      key: r.key,
      label: options.title || r.name,
      icon: icons[0],
      inactiveIcon: icons[1],
      flex: r.name === "StoreContests" ? 2 : 1, // the long "Fashion Contest" label gets two slots, keeping "+" centred
    };
  });
  const activeKey = state.routes[state.index]?.key;
  return (
    <GlowTabBar
      items={items}
      activeKey={activeKey}
      onPress={(key) => {
        const r = state.routes.find((x) => x.key === key);
        const e = navigation.emit({ type: "tabPress", target: r.key, canPreventDefault: true });
        if (key !== activeKey && !e.defaultPrevented) navigation.navigate(r.name, r.params);
      }}
    />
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
  // STORE_ONLY_BUILD: no fashion-contest tab; the store is treated as a normal store (Wishlist tab stays).
  const fashionStore = useIsFashionStore(orgId);
  const fashion = STORE_ONLY_BUILD ? false : fashionStore;
  // Never answered for this store yet (first time ever, e.g. right after switching to it): show
  // nothing for that instant instead of the wrong set of tabs. The splash normally learns it first.
  if (fashion === undefined) return <View style={styles.root} />;
  return (
    <View style={styles.root}>
      <Tab.Navigator
        initialRouteName="StoreHome"
        tabBar={(props) => <StoreTabBar {...props} orgId={orgId} />}
        screenOptions={{ headerShown: false, animation: "shift" }}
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
            options={{ title: "Fashion Contest" }}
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
      {/* App Review build: location is asked for but never required (guideline 5.1.1 -- the app must
          stay usable when a permission is refused). Without it browsing shows no delivery badge and
          checkout goes by the delivery address (server utils/serviceability.js). */}
      {!STORE_ONLY_BUILD ? <LocationGate /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centerWrap: { flex: 1, alignItems: "center" },
  centerBtn: {
    top: -12,
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "#BD96A1",
    borderWidth: 4,
    borderColor: "#F4ECDF",
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
    shadowColor: "#2B1A1F",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
});
