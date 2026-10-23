import React from "react";
import { StatusBar, Text, TextInput } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Provider } from "react-redux";
import { PersistGate } from "redux-persist/integration/react";
import "./i18n";
import { store, persistor } from "./store";
import RootNavigator from "./navigation/RootNavigator";
import OverlayHost from "./components/ui/Overlays";
import { colors } from "./theme";

// Strict Figma parity (user mandate): the OS font-scale setting must not reflow text —
// a string that is two lines in the design stays two lines on every device.
Text.defaultProps = { ...(Text.defaultProps || {}), allowFontScaling: false };
// selectionColor/cursorColor app-wide (2026-07-25): nothing set these, so the caret and the
// text-selection handles were Android's default blue in every field — the one bit of stock
// Material left inside our own inputs. Set here rather than per-input so a new screen can't
// miss it.
TextInput.defaultProps = {
  ...(TextInput.defaultProps || {}),
  allowFontScaling: false,
  selectionColor: colors.primary,
  cursorColor: colors.primary,
};

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Provider store={store}>
        <PersistGate loading={null} persistor={persistor}>
          <SafeAreaProvider>
            {/* Translucent + transparent: the app paints under the status bar on every
                Android version, so the bar always matches the screen behind it —
                StatusBar backgroundColor is ignored on Android 15+ edge-to-edge. */}
            <StatusBar translucent backgroundColor="transparent" barStyle="dark-content" />
            <RootNavigator />
            {/* Sibling of the navigator so toasts and confirms sit above every screen,
                including transparentModal routes, without needing an RN <Modal>. */}
            <OverlayHost />
          </SafeAreaProvider>
        </PersistGate>
      </Provider>
    </GestureHandlerRootView>
  );
}
