import React, { useEffect, useState } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useSelector } from "react-redux";
import SplashScreen from "../features/ecommerce/screens/user/Splashscreen";
import LoginScreen from "../features/ecommerce/screens/user/Login";
import StoreUserTabNavigator from "./StoreUserTabNavigator";
import BulkOrdersScreen from "../features/ecommerce/screens/user/BulkOrdersScreen";
import SearchScreen from "../features/ecommerce/screens/user/SearchScreen";
import CategoryProductsScreen from "../features/ecommerce/screens/user/CategoryProductsScreen";
import ProductDetailScreen from "../features/ecommerce/screens/user/ProductDetailScreen";
import CheckoutScreen from "../features/ecommerce/screens/user/CheckoutScreen";
import YourOrdersScreen from "../features/ecommerce/screens/user/YourOrdersScreen";
import OrderDetailsScreen from "../features/ecommerce/screens/user/OrderDetailsScreen";
import AddressListScreen from "../features/ecommerce/screens/user/AddressListScreen";
import AddressFormScreen from "../features/ecommerce/screens/user/AddressFormScreen";
import MapSelectionScreen from "../features/ecommerce/screens/user/MapSelectionScreen";
import WishlistScreen from "../features/ecommerce/screens/user/Wishlist";
import InfoScreen from "../features/ecommerce/screens/user/InfoScreen";
import EditProfileScreen from "../features/ecommerce/screens/user/EditProfileScreen";

const Stack = createNativeStackNavigator();

// Static build: no backend, so there is no landing to resolve -- the splash shows for a fixed
// moment, then Login until the (mock) OTP succeeds, then the store.
export default function RootNavigator() {
  const token = useSelector((s) => s.auth.token);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setBooting(false), 1200);
    return () => clearTimeout(timer);
  }, []);

  return (
    <NavigationContainer key={token ? "authed" : "anon"}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {booting ? (
          <Stack.Screen name="Splash" component={SplashScreen} />
        ) : !token ? (
          <Stack.Group>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Info" component={InfoScreen} />
          </Stack.Group>
        ) : (
          <Stack.Group>
            <Stack.Screen name="Ecommerce" component={StoreUserTabNavigator} />
            <Stack.Screen name="EcommerceBulkOrders" component={BulkOrdersScreen} />
            <Stack.Screen name="EcommerceSearch" component={SearchScreen} />
            <Stack.Screen name="EcommerceCategory" component={CategoryProductsScreen} />
            <Stack.Screen name="EcommerceProductDetail" component={ProductDetailScreen} />
            <Stack.Screen name="EcommerceCheckout" component={CheckoutScreen} />
            <Stack.Screen name="EcommerceYourOrders" component={YourOrdersScreen} />
            <Stack.Screen name="EcommerceOrderDetails" component={OrderDetailsScreen} />
            <Stack.Screen name="EcommerceAddresses" component={AddressListScreen} />
            <Stack.Screen name="EcommerceWishlist" component={WishlistScreen} />
            <Stack.Screen name="EcommerceAddressForm" component={AddressFormScreen} />
            <Stack.Screen name="EcommerceMapSelection" component={MapSelectionScreen} />
            <Stack.Screen name="Info" component={InfoScreen} />
            <Stack.Screen name="EditProfile" component={EditProfileScreen} />
          </Stack.Group>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
