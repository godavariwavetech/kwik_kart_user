import React from "react";
import { StyleSheet } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import Icon from "react-native-vector-icons/Ionicons";
import EcommerceAdminHomeScreen from "../features/ecommerce/screens/admin/Home";
import EcommerceAdminVendorsScreen from "../features/ecommerce/screens/admin/Vendors";
import { ECOM } from "../features/ecommerce/palette";
import { useSupermartNotificationPrompt } from "../lib/push";
import useStoreAccess from "../hooks/useStoreAccess";

const Tab = createBottomTabNavigator();

const ICONS = {
  StoreAdminHome: ["home", "home-outline"],
  StoreAdminVendors: ["storefront", "storefront-outline"],
};

// Org-admin side of the ecommerce module (opened by the AdminDashboard "Ecommerce" quick
// action, see StoreUserTabNavigator for the member-facing counterpart). Both tabs need orgId,
// which only ever arrives as a route param on this navigator itself (AdminDashboardScreen ->
// navigate("EcommerceAdmin", { orgId })) — React Navigation does not forward it to children
// automatically, so it's threaded through initialParams on each Tab.Screen below.
export default function StoreAdminTabNavigator({ route }) {
  useSupermartNotificationPrompt();
  const orgId = route.params?.orgId;
  const { canView } = useStoreAccess(orgId);

  return (
    <Tab.Navigator
      initialRouteName="StoreAdminHome"
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: ECOM.primary,
        tabBarInactiveTintColor: "#9A8E8F",
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
        tabBarStyle: styles.tabBar,
        tabBarIcon: ({ focused, color, size }) =>
          ICONS[route.name] ? (
            <Icon name={ICONS[route.name][focused ? 0 : 1]} size={size} color={color} />
          ) : null,
      })}
    >
      <Tab.Screen
        name="StoreAdminHome"
        component={EcommerceAdminHomeScreen}
        initialParams={{ orgId }}
        options={{ title: "Home" }}
      />
      {/* Staff see the Sellers tab only with Sellers > View (2026-11-02). */}
      {canView("sellers") ? (
        <Tab.Screen
          name="StoreAdminVendors"
          component={EcommerceAdminVendorsScreen}
          initialParams={{ orgId }}
          options={{ title: "Sellers" }}
        />
      ) : null}
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: "#FFFFFF",
    borderTopColor: "#EADFD0",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
});
