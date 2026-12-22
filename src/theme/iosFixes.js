// iOS-only layout fixes (2026-12-22, ios-deploy branch). Imported in index.js after ./inter, and a
// no-op everywhere but iOS, so Android renders exactly as before.
//
// Same technique as ./inter.js: patch the react-native module in place before any screen loads, so
// the hundreds of existing call sites keep working without being edited.
import React from 'react';
import { Platform, KeyboardAvoidingView } from 'react-native';

if (Platform.OS === 'ios') {
  // ---------------------------------------------------------------------------------------------
  // 1. Shadows. The screens were designed on Android, where `elevation` draws the shadow. iOS ignores
  //    `elevation` completely, so cards, buttons and toasts come out flat. For every style created
  //    with StyleSheet.create that has an elevation but no shadow* of its own, add the iOS shadow
  //    that looks closest. A style that already sets shadow* is left alone. (Inline style objects
  //    that are not passed through StyleSheet.create are not covered.)
  // ---------------------------------------------------------------------------------------------
  try {
    const StyleSheet = require('react-native/Libraries/StyleSheet/StyleSheet').default;
    const create = StyleSheet.create.bind(StyleSheet);
    const hasShadow = (s) =>
      s.shadowColor != null || s.shadowOpacity != null || s.shadowRadius != null || s.shadowOffset != null;
    const withShadow = (s) => {
      const e = s && typeof s === 'object' ? s.elevation : 0;
      if (!(e > 0) || hasShadow(s)) return s;
      return {
        ...s,
        shadowColor: '#000000',
        shadowOpacity: Math.min(0.3, 0.1 + e * 0.015),
        shadowRadius: Math.max(2, e * 0.8),
        shadowOffset: { width: 0, height: Math.max(1, Math.round(e / 2)) },
      };
    };
    StyleSheet.create = (styles) => {
      const out = {};
      Object.keys(styles || {}).forEach((k) => {
        out[k] = withShadow(styles[k]);
      });
      return create(out);
    };
  } catch (e) {
    console.warn('[iosFixes] shadows not patched:', e?.message);
  }

  // ---------------------------------------------------------------------------------------------
  // 2. Keyboard over a Modal. Android's `adjustResize` (AndroidManifest) shrinks the window, so an
  //    input inside a Modal stays visible. iOS does nothing, and the keyboard covers a bottom sheet
  //    or dialog with a TextInput. Every Modal's content gets a KeyboardAvoidingView on iOS; with
  //    the keyboard closed it adds nothing, and a Modal that already has its own is not
  //    double-padded (its frame has already moved above the keyboard).
  // ---------------------------------------------------------------------------------------------
  try {
    const mod = require('react-native/Libraries/Modal/Modal');
    const Original = mod.default;
    if (Original && !Original.__kbAvoid) {
      const KeyboardModal = React.forwardRef((props, ref) =>
        React.createElement(
          Original,
          { ...props, ref },
          props.children
            ? React.createElement(
                KeyboardAvoidingView,
                { style: { flex: 1 }, behavior: 'padding', pointerEvents: 'box-none' },
                props.children,
              )
            : null,
        ),
      );
      Object.assign(KeyboardModal, Original);
      KeyboardModal.displayName = 'Modal';
      KeyboardModal.__kbAvoid = true;
      mod.default = KeyboardModal;
    }
  } catch (e) {
    console.warn('[iosFixes] Modal not patched:', e?.message);
  }
}
