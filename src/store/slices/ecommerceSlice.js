import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import * as ecommerceApi from "../../api/endpoints/ecommerce";

// One cart per org (client, 2026-09-29). Screens that know the org being browsed pass it
// (fetchCart(orgId)), which also makes it the current cartOrgId; every other cart call — the
// refetches after add/update/remove, clear, checkout — reuses that stored cartOrgId.
// The buyer's location as API params ({ lat, lng }), or undefined when unknown. Used by every
// call whose response carries delivery serviceability (2026-10-03).
export const locationParams = (state) => {
  const loc = state.ecommerce.userLocation;
  return loc && loc.lat != null && loc.lng != null ? { lat: loc.lat, lng: loc.lng } : undefined;
};

export const fetchCart = createAsyncThunk("ecommerce/fetchCart", async (orgId, { getState, rejectWithValue }) => {
  try {
    const st = getState();
    // Checkout judges serviceability against its chosen delivery address; elsewhere the browsing
    // location.
    const extra = st.ecommerce.cartAddressId ? { address_id: st.ecommerce.cartAddressId } : locationParams(st);
    const res = await ecommerceApi.getCart(orgId ?? st.ecommerce.cartOrgId ?? undefined, extra);
    return res.data; // { items, items_total }
  } catch (e) {
    return rejectWithValue(e.message);
  }
});

// Resolves to { conflict:true, currentVendorName } instead of throwing on a 409 (cart belongs to
// another store) so the caller can ask the user before replacing it.
export const addToCartThunk = createAsyncThunk(
  "ecommerce/addToCart",
  async (payload, { dispatch, getState, rejectWithValue }) => {
    try {
      // With the buyer's location the server refuses an item it can't deliver there.
      await ecommerceApi.addToCart({ ...payload, ...(locationParams(getState()) || {}) });
      await dispatch(fetchCart());
      return { conflict: false };
    } catch (e) {
      if (e.status === 409) return { conflict: true, ...e.payload };
      return rejectWithValue(e.message);
    }
  },
);

export const updateCartItemThunk = createAsyncThunk(
  "ecommerce/updateCartItem",
  async ({ itemId, qty }, { dispatch, rejectWithValue }) => {
    try {
      await ecommerceApi.updateCartItem(itemId, qty);
      await dispatch(fetchCart());
    } catch (e) {
      // Refused (e.g. "Only 5 items are available in stock.", 2026-10-09): refresh so the cart
      // shows the server's current stock rather than whatever this device last saw.
      dispatch(fetchCart());
      return rejectWithValue(e.message);
    }
  },
);

export const removeCartItemThunk = createAsyncThunk(
  "ecommerce/removeCartItem",
  async (itemId, { dispatch, rejectWithValue }) => {
    try {
      await ecommerceApi.deleteCartItem(itemId);
      await dispatch(fetchCart());
    } catch (e) {
      return rejectWithValue(e.message);
    }
  },
);

export const clearCartThunk = createAsyncThunk(
  "ecommerce/clearCart",
  async (_, { dispatch, getState, rejectWithValue }) => {
    try {
      await ecommerceApi.clearCart(getState().ecommerce.cartOrgId ?? undefined);
      await dispatch(fetchCart());
    } catch (e) {
      return rejectWithValue(e.message);
    }
  },
);

const initialState = {
  selectedCategoryId: null,
  selectedCategoryName: null,
  // vendors: the per-vendor split checkout will create (multi-vendor cart, 2026-09-29) — each
  // vendor's item count, subtotal and own delivery charge, straight from GET /ecommerce/cart.
  cart: { items: [], itemsTotal: 0, vendors: [], deliveryTotal: 0, grandTotal: 0 },
  cartOrgId: null, // the org whose cart `cart` holds
  cartStatus: "idle",
  // Delivery serviceability (2026-10-03). userLocation: where the buyer is browsing from --
  // { lat, lng, source: 'gps' | 'address', label } or null (unknown); refreshed each time Super
  // Mart opens (features/ecommerce/location.js). cartAddressId: set by Checkout so the cart's
  // per-item serviceability is judged against the chosen delivery address.
  userLocation: null,
  // 'idle' | 'locating' | 'ready', or why there is no location (2026-10-05, these make
  // LocationGate block the store): 'denied' (permission refused, can ask again), 'blocked'
  // ("Don't ask again" -- only Settings can grant it), 'gps_off' (device location switched off),
  // 'unavailable' (permission + GPS fine but no fix and no pinned saved address).
  locationStatus: "idle",
  cartAddressId: null,
  // address_location_missing from GET /ecommerce/cart (that address has no map pin).
  cartAddressLocationMissing: false,
};

const ecommerceSlice = createSlice({
  name: "ecommerce",
  initialState,
  reducers: {
    selectCategory(state, action) {
      const { categoryId, categoryName } = action.payload;
      state.selectedCategoryId = categoryId;
      state.selectedCategoryName = categoryName;
    },
    setLocationStatus(state, action) {
      state.locationStatus = action.payload;
    },
    setUserLocation(state, action) {
      state.userLocation = action.payload;
      state.locationStatus = action.payload ? "ready" : "unavailable";
    },
    setCartAddressId(state, action) {
      state.cartAddressId = action.payload || null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCart.pending, (s, a) => {
        s.cartStatus = "loading";
        // Set on pending, not fulfilled, so calls made while this one is in flight already
        // target the new org.
        if (a.meta.arg != null && a.meta.arg !== s.cartOrgId) {
          s.cartOrgId = a.meta.arg;
          s.cart = { items: [], itemsTotal: 0, vendors: [], deliveryTotal: 0, grandTotal: 0 }; // never show the previous org's cart meanwhile
        }
      })
      .addCase(fetchCart.fulfilled, (s, a) => {
        s.cartStatus = "succeeded";
        s.cart = {
          items: a.payload.items || [],
          itemsTotal: a.payload.items_total || 0,
          vendors: a.payload.vendors || [],
          deliveryTotal: a.payload.delivery_total || 0,
          grandTotal: a.payload.grand_total ?? a.payload.items_total ?? 0,
        };
        s.cartAddressLocationMissing = !!a.payload.address_location_missing;
      })
      .addCase(fetchCart.rejected, (s) => {
        s.cartStatus = "failed";
      });
  },
});

export const { selectCategory, setLocationStatus, setUserLocation, setCartAddressId } = ecommerceSlice.actions;
export default ecommerceSlice.reducer;
