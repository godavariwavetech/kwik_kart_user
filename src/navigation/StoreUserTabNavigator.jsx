import React from "react";
import { View, StyleSheet } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { useSelector } from "react-redux";
import Icon from "react-native-vector-icons/Ionicons";
import EcommerceScreen from "../features/ecommerce/screens/user/EcommerceScreen";
import YourOrdersScreen from "../features/ecommerce/screens/user/YourOrdersScreen";
import WishlistScreen from "../features/ecommerce/screens/user/Wishlist";
import UserProfileScreen from "../features/ecommerce/screens/user/UserProfile";
import { ECOM } from "../features/ecommerce/palette";
import { useSupermartLocation } from "../features/ecommerce/location";

const Tab = createBottomTabNavigator();

const ICONS = {
  StoreHome: ["home", "home-outline"],
  StoreOrders: ["receipt", "receipt-outline"],
  StoreWishlist: ["heart", "heart-outline"],
  StoreProfile: ["person", "person-outline"],
};

// Shopper storefront. Stack screens the tabs push (categories, product detail, checkout, order
// details) live in RootNavigator and are reached by bubbling up, so the tab bar hides while
// those are open.
export default function StoreUserTabNavigator() {
  useSupermartLocation();
  const orgId = useSelector((s) => s.auth.activeOrgId);
  return (
    <View style={styles.root}>
      <Tab.Navigator
        initialRouteName="StoreHome"
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: ECOM.accent,
          tabBarInactiveTintColor: "#8A8A8A",
          tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
          tabBarStyle: {
            backgroundColor: "#FFFFFF",
            borderTopColor: "#EAEAEA",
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
          initialParams={{ orgId }}
        />
        <Tab.Screen name="StoreOrders" component={YourOrdersScreen} options={{ title: "Orders" }} />
        <Tab.Screen
          name="StoreWishlist"
          component={WishlistScreen}
          options={{ title: "Wishlist" }}
        />
        <Tab.Screen
          name="StoreProfile"
          component={UserProfileScreen}
          options={{ title: "Profile" }}
        />
      </Tab.Navigator>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
