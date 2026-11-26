// App-wide Inter font (2026-11-25). Imported FIRST in index.js, before any screen loads.
//
// Font files: assets/fonts/Inter-{Regular,Medium,SemiBold,Bold,ExtraBold}.ttf, copied to
// android/app/src/main/assets/fonts and registered in the iOS project (Info.plist UIAppFonts).
//
// Why a wrapper instead of a theme value: the app has hundreds of <Text> with only a fontWeight
// and no fontFamily, and a custom font needs one file per weight. On Android a custom family plus
// fontWeight:"700" would look for "Inter-Bold_bold.ttf", miss, and fall back to the system bold
// font, so the weight is turned into the matching family ("Inter-Bold") and fontWeight is removed.
// A text that sets its own fontFamily (monospace, Menlo, ...) or is italic is left untouched.
import React from 'react';
import { StyleSheet } from 'react-native';

const FAMILY = {
  regular: 'Inter-Regular',
  medium: 'Inter-Medium',
  semibold: 'Inter-SemiBold',
  bold: 'Inter-Bold',
  extrabold: 'Inter-ExtraBold',
};

function familyFor(weight) {
  switch (String(weight == null ? '400' : weight)) {
    case '500':
      return FAMILY.medium;
    case '600':
      return FAMILY.semibold;
    case '700':
    case 'bold':
      return FAMILY.bold;
    case '800':
    case '900':
      return FAMILY.extrabold;
    default:
      return FAMILY.regular; // 'normal', 100-400, unset
  }
}

const cache = new WeakMap(); // style object/array -> resolved style (styles are mostly static)

export function withInter(style) {
  const key = style && typeof style === 'object' ? style : null;
  if (key && cache.has(key)) return cache.get(key);
  const flat = StyleSheet.flatten(style) || {};
  let out;
  if (flat.fontFamily || flat.fontStyle === 'italic') {
    out = style; // explicit font (monospace, ...) or italic: not ours to change
  } else {
    out = { ...flat, fontFamily: familyFor(flat.fontWeight), fontWeight: undefined };
  }
  if (key) cache.set(key, out);
  return out;
}

function patch(load, wrapName) {
  const mod = load();
  const Original = mod.default;
  if (!Original || Original.__inter) return;
  function Wrapped(props) {
    return React.createElement(Original, { ...props, style: withInter(props.style) });
  }
  Object.assign(Wrapped, Original); // statics (TextInput.State, ...)
  Wrapped.displayName = wrapName;
  Wrapped.__inter = true;
  // react-native's index reads `.default` on every access, so this reaches `import { Text }`.
  mod.default = Wrapped;
}

patch(() => require('react-native/Libraries/Text/Text'), 'Text');
patch(() => require('react-native/Libraries/Components/TextInput/TextInput'), 'TextInput');
