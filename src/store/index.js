import { configureStore, combineReducers } from "@reduxjs/toolkit";
import { persistStore, persistReducer } from "redux-persist";
import AsyncStorage from "@react-native-async-storage/async-storage";
import authReducer from "./slices/authSlice";
import ecommerceReducer from "./slices/ecommerceSlice";
import accessReducer from "./slices/accessSlice";

const rootReducer = combineReducers({
  auth: authReducer,
  ecommerce: ecommerceReducer,
  // Store staff permissions -- left out of the persist whitelist below on purpose (accessSlice).
  access: accessReducer,
});

const persistConfig = {
  key: "root",
  storage: AsyncStorage,
  // ecommerce is whitelisted so the chosen vendor survives a relaunch (mirrors
  // auth.activeEventId's persisted-selection pattern) — the cart half of that slice
  // persists along with it, but fetchCart() overwrites it with the server's copy on
  // every screen mount, so the stale cache is never shown for more than a render.
  whitelist: ["auth", "ecommerce"],
};

export const store = configureStore({
  reducer: persistReducer(persistConfig, rootReducer),
  middleware: (getDefaultMiddleware) => getDefaultMiddleware({ serializableCheck: false }),
});

export const persistor = persistStore(store);
