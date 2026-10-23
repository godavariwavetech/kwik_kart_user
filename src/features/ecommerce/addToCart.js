import { Alert } from "react-native";
import { addToCartThunk } from "../../store/slices/ecommerceSlice";
import { showToast } from "./toast";

// The cart holds one store's items at a time. If the server reports the cart belongs to another
// store, ask the user before replacing it. Resolves true when the item ended up in the cart.
export async function addToCartWithStoreCheck(dispatch, payload, newStoreName) {
  try {
    const res = await dispatch(addToCartThunk(payload)).unwrap();
    if (!res.conflict) return true;

    return await new Promise((resolve) => {
      Alert.alert(
        "Replace your cart?",
        `Your cart has items from ${res.currentVendorName || "another store"}. Adding items from ${
          newStoreName || "this store"
        } will remove them from your cart.`,
        [
          { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
          {
            text: "Replace cart",
            style: "destructive",
            onPress: async () => {
              try {
                await dispatch(addToCartThunk({ ...payload, replace: true })).unwrap();
                resolve(true);
              } catch (e) {
                showToast(typeof e === "string" ? e : e?.message || "Could not add to cart");
                resolve(false);
              }
            },
          },
        ],
        { cancelable: true, onDismiss: () => resolve(false) },
      );
    });
  } catch (e) {
    showToast(typeof e === "string" ? e : e?.message || "Could not add to cart");
    return false;
  }
}
