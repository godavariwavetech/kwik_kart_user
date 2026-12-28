import { configureStore, combineReducers } from "@reduxjs/toolkit";
import { persistStore, persistReducer, createMigrate, createTransform } from "redux-persist";
import AsyncStorage from "@react-native-async-storage/async-storage";
import authReducer from "./slices/authSlice";
import ecommerceReducer from "./slices/ecommerceSlice";
import accessReducer from "./slices/accessSlice";
import tryAtHomeReducer, { migrateTryAtHomeV1 } from "./slices/tryAtHomeSlice";

const rootReducer = combineReducers({
  auth: authReducer,
  ecommerce: ecommerceReducer,
  // Try at Home cart (2026-11-11): its own key, never part of ecommerce.cart (see the slice).
  tryAtHome: tryAtHomeReducer,
  // Store staff permissions -- left out of the persist whitelist below on purpose (accessSlice).
  access: accessReducer,
});

// auth.status is saved along with the rest of auth. An app reload/kill while a request was in
// flight (status "loading") used to bring that back on every launch with no request behind it,
// leaving Login's button stuck on "Verifying..." forever. A restored "loading" is always stale.
const resetStaleAuthStatus = createTransform(
  null,
  (saved) => (saved && saved.status === "loading" ? { ...saved, status: "idle" } : saved),
  { whitelist: ["auth"] },
);

// The open contest is for this run of the app only: what is saved is always normal shopping, never a contest's cart.
const dropActiveContest = createTransform(
  (saved) => (saved && saved.activeContest
    ? { ...saved, activeContest: null, normalCartOrgId: null, cartOrgId: saved.normalCartOrgId, cartAddressId: null,
        cart: { items: [], itemsTotal: 0, vendors: [], deliveryTotal: 0, grandTotal: 0 } }
    : saved),
  null,
  { whitelist: ["ecommerce"] },
);

const persistConfig = {
  key: "root",
  storage: AsyncStorage,
  transforms: [resetStaleAuthStatus, dropActiveContest],
  // ecommerce is whitelisted so the chosen vendor survives a relaunch (mirrors
  // auth.activeEventId's persisted-selection pattern) — the cart half of that slice
  // persists along with it, but fetchCart() overwrites it with the server's copy on
  // every screen mount, so the stale cache is never shown for more than a render.
  // tryAtHome is local-only, so persisting is the only way it survives a restart. Adding it here
  // doesn't touch saved auth/ecommerce data -- an existing install just starts with an empty list.
  whitelist: ["auth", "ecommerce", "tryAtHome"],
  // v1 (2026-11-21): drops the static phase's mock Try & Buy lines; touches nothing else.
  version: 1,
  migrate: createMigrate({ 1: migrateTryAtHomeV1 }, { debug: false }),
};

export const store = configureStore({
  reducer: persistReducer(persistConfig, rootReducer),
  middleware: (getDefaultMiddleware) => getDefaultMiddleware({ serializableCheck: false }),
});

export const persistor = persistStore(store);
