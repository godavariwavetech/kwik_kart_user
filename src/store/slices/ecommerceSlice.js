import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import * as ecommerceApi from "../../api/endpoints/ecommerce";

// One cart per org (client, 2026-09-29). Screens that know the org being browsed pass it
// (fetchCart(orgId)), which also makes it the current cartOrgId; every other cart call — the
// refetches after add/update/remove, clear, checkout — reuses that stored cartOrgId.
export const fetchCart = createAsyncThunk("ecommerce/fetchCart", async (orgId, { getState, rejectWithValue }) => {
  try {
    const st = getState();
    const contestId = st.ecommerce.activeContest?.id || 0;
    // Delivery is judged only against Checkout's chosen delivery address (2026-10-24) -- never the
    // browsing location, so nothing is marked undeliverable before an address is picked.
    const extra = {
      ...(st.ecommerce.cartAddressId ? { address_id: st.ecommerce.cartAddressId } : {}),
      ...(contestId ? { contest_id: contestId } : {}),
    };
    const res = await ecommerceApi.getCart(orgId ?? st.ecommerce.cartOrgId ?? undefined, extra);
    return { ...res.data, contestId }; // { items, items_total } + whose cart it is
  } catch (e) {
    return rejectWithValue(e.message);
  }
});

// Resolves to { conflict:true, currentVendorName } instead of throwing on a 409 (cart belongs to
// another store) so the caller can ask the user before replacing it.
export const addToCartThunk = createAsyncThunk(
  "ecommerce/addToCart",
  // cart_org_id (not sent to the server): the product's store. Its cart is the one the item went into, so it is the one
  // opened next -- without it the cart of the store browsed last would show, without the item.
  async ({ cart_org_id: cartOrgId, ...payload }, { dispatch, rejectWithValue }) => {
    try {
      // No location sent: adding is never refused for delivery -- Checkout's address decides.
      await ecommerceApi.addToCart(payload);
      await dispatch(fetchCart(cartOrgId || undefined));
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
  // The store-created contest the shopper is inside: { id, orgId, title }, or null = normal shopping. The one source of
  // truth for contest scoping: api/axios.js sends its id with every cart, wishlist and order request, so a contest has
  // its own. Set by the contest screen, cleared on Exit; never saved to the phone (store/index.js), so a restart always
  // opens normal shopping.
  activeContest: null,
  normalCartOrgId: null, // cartOrgId to go back to when the contest is left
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

// By name, as tryAtHomeSlice does: importing authSlice here would pull the whole API client in.
const LEAVES_CONTEST = ["logout", "verifyOtp/fulfilled", "setActiveOrg", "setActiveOrgJustCreated", "enterVisitorMode", "clearActiveOrg"].map((n) => `auth/${n}`);
const EMPTY_CART = { items: [], itemsTotal: 0, vendors: [], deliveryTotal: 0, grandTotal: 0 };
// Out of the contest: its cart is dropped from memory and the normal one is read again when next opened.
const leaveContest = (s) => {
  if (!s.activeContest) return;
  s.activeContest = null;
  s.cart = { ...EMPTY_CART };
  s.cartOrgId = s.normalCartOrgId;
  s.normalCartOrgId = null;
  s.cartAddressId = null;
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
    enterContest(state, action) {
      const { id, orgId, title } = action.payload;
      if (state.activeContest?.id === id && state.activeContest?.orgId === orgId) return;
      if (!state.activeContest) state.normalCartOrgId = state.cartOrgId;
      state.activeContest = { id, orgId, title: title || null };
      state.cart = { ...EMPTY_CART }; // never show the previous context's cart meanwhile
      state.cartOrgId = orgId;
    },
    // payload: the contest being left. Ignored when another one has been entered since.
    exitContest(state, action) {
      if (state.activeContest && state.activeContest.id === action.payload) leaveContest(state);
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
        // A late answer for a contest since left (or for the normal cart after entering one).
        if ((a.payload.contestId || 0) !== (s.activeContest?.id || 0)) return;
        s.cartStatus = "succeeded";
        s.cart = {
          items: a.payload.items || [],
          itemsTotal: a.payload.items_total || 0,
          vendors: a.payload.vendors || [],
          deliveryTotal: a.payload.delivery_total || 0,
          grandTotal: a.payload.grand_total ?? a.payload.items_total ?? 0,
          tryBuySlots: a.payload.try_buy_slots, // false = the store has no Try & Buy slots (CartTypeSwitch)
        };
        s.cartAddressLocationMissing = !!a.payload.address_location_missing;
      })
      .addCase(fetchCart.rejected, (s) => {
        s.cartStatus = "failed";
      })
      // Switching store, or a different account: no contest is open any more.
      .addMatcher(
        (a) => LEAVES_CONTEST.includes(a.type),
        leaveContest,
      );
  },
});

// The store whose cart / orders / wishlist are on screen: the contest's while inside one, else the active store.
export const selectShopOrgId = (s) => s.ecommerce.activeContest?.orgId ?? s.auth.activeOrgId;
export const selectActiveContestId = (s) => s.ecommerce.activeContest?.id || 0;

export const { selectCategory, setLocationStatus, setUserLocation, setCartAddressId, enterContest, exitContest } = ecommerceSlice.actions;
export default ecommerceSlice.reducer;
