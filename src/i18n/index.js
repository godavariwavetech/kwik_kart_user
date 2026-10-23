import i18next from "i18next";
import en from "./en.json";

i18next.init({
  lng: "en",
  fallbackLng: "en",
  compatibilityJSON: "v4",
  resources: { en: { translation: en } },
  // Nothing here renders as HTML — RN <Text> shows the raw string — so i18next's default
  // escaping only turns interpolated names into entities ("Member &#x2F; Devotee").
  interpolation: { escapeValue: false },
});

export const t = (key, opts) => i18next.t(key, opts);
