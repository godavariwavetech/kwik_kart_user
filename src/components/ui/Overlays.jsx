import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, ToastAndroid, Platform } from "react-native";
import Animated, { FadeInDown, FadeInUp, FadeOutUp, FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Press from "./Press";
import { colors, radius, elevation, motion } from "../../theme";
import { t } from "../../i18n";

// App-themed toast + confirm dialog, replacing Android's grey system toast and the black
// system Alert (2026-07-25). Both were the only surfaces in the app still wearing the OS's
// clothes instead of ours.
//
// Imperative on purpose: `showToast(msg)` is called from ~160 places and `confirm()` reads
// like Alert.alert did, so nothing at the call sites had to change. A single host registers
// itself here on mount; the module-level functions just poke it.
//
// Rendered as an absolutely-positioned sibling of the navigator rather than an RN <Modal>:
// Modal on Android has the keyboard/backdrop quirks this codebase already routes around, and
// a root-level overlay needs none of that.

let host = null;

// `opts.backgroundColor` overrides the ink pill for screens outside the maroon theme
// (e.g. the green Super Mart login).
export function showToast(msg, opts) {
  const text = String(msg ?? "");
  if (!text) return;
  // Falls back to the system toast if the host isn't mounted (e.g. under test) so a message
  // is never silently swallowed.
  if (host) host.toast(text, opts);
  else if (Platform.OS === "android") ToastAndroid.show(text, ToastAndroid.SHORT);
}

// confirm({ title, message, confirmText, cancelText, destructive, stacked }) -> Promise<boolean>
//
// `stacked` is the Figma auction-modal shape (2703:14401): a centred title over centred body,
// then the two buttons FULL WIDTH one above the other, confirm on top. Opt-in per call because
// ~260 call sites use the default side-by-side dialog and none of them should move.
export function confirm(opts = {}) {
  if (!host) return Promise.resolve(false);
  return host.confirm(opts);
}

const TOAST_MS = 2600;

export default function OverlayHost() {
  const insets = useSafeAreaInsets();
  const [toastMsg, setToastMsg] = useState(null);
  const [dialog, setDialog] = useState(null);
  const timer = useRef(null);
  const resolver = useRef(null);

  const toast = useCallback((text, opts) => {
    clearTimeout(timer.current);
    setToastMsg({ text, backgroundColor: opts?.backgroundColor });
    timer.current = setTimeout(() => setToastMsg(null), TOAST_MS);
  }, []);

  const askConfirm = useCallback(
    (opts) =>
      new Promise((resolve) => {
        resolver.current = resolve;
        setDialog(opts);
      }),
    [],
  );

  useEffect(() => {
    host = { toast, confirm: askConfirm };
    return () => {
      host = null;
      clearTimeout(timer.current);
    };
  }, [toast, askConfirm]);

  const answer = (value) => {
    setDialog(null);
    const r = resolver.current;
    resolver.current = null;
    // Resolve only after the scrim's FadeOut exit animation has finished. Resolving at once
    // let callers navigate (e.g. Try & Buy "View orders") while Reanimated was still detaching
    // the exiting view, which crashed Android with "SafeAreaProvider contains null child".
    setTimeout(() => r?.(value), motion.fast + 50);
  };

  return (
    // box-none so taps pass straight through to the app whenever nothing is showing.
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {dialog ? (
        <Animated.View
          entering={FadeIn.duration(motion.fast)}
          exiting={FadeOut.duration(motion.fast)}
          style={[styles.scrim, dialog.stacked && styles.scrimStacked]}
        >
          {/* Tapping the scrim cancels, like the system dialog did — except when blocking
              (forced app update), where there is nothing to cancel to. */}
          {dialog.blocking ? null : (
            <Press style={StyleSheet.absoluteFill} borderless onPress={() => answer(false)} />
          )}
          <Animated.View
            entering={FadeInDown.duration(motion.base)}
            style={[styles.dialog, dialog.stacked && styles.dialogStacked]}
          >
            {dialog.title ? (
              <Text style={[styles.dialogTitle, dialog.stacked && styles.dialogTitleStacked]}>
                {dialog.title}
              </Text>
            ) : null}
            {dialog.message ? (
              <Text style={[styles.dialogMsg, dialog.stacked && styles.dialogMsgStacked]}>
                {dialog.message}
              </Text>
            ) : null}
            {/* DOM order stays cancel-then-confirm for every variant. Stacked gets the board's
                confirm-on-top by laying the column out in reverse, so the default side-by-side
                row that ~260 call sites rely on keeps cancel left / confirm right untouched. */}
            <View style={[styles.dialogActions, dialog.stacked && styles.dialogActionsStacked]}>
              {dialog.blocking ? null : (
                <Press
                  style={[
                    styles.cancelBtn,
                    dialog.stacked && styles.btnStacked,
                    dialog.stacked && styles.cancelStacked,
                  ]}
                  scale={0.96}
                  onPress={() => answer(false)}
                  testID="dialog-cancel"
                >
                  <Text
                    style={[
                      styles.cancelText,
                      dialog.stacked && styles.btnTextStacked,
                      dialog.stacked && styles.cancelTextStacked,
                    ]}
                  >
                    {dialog.cancelText || t("common.cancel")}
                  </Text>
                </Press>
              )}
              <Press
                style={[
                  styles.confirmBtn,
                  // accentColor lets a module recolor the confirm button away from the app-wide
                  // maroon (colors.primary above) without a style prop at every call site -- see
                  // features/ecommerce/toast.js's wrapper, which defaults every ecommerce confirm()
                  // to ECOM green this way (2026-10-01). destructive still wins over it: a
                  // "Reject"/"Delete" action reads as dangerous everywhere, not module-colored.
                  dialog.accentColor && { backgroundColor: dialog.accentColor },
                  dialog.destructive && styles.confirmDanger,
                  dialog.stacked && styles.btnStacked,
                ]}
                scale={0.96}
                onPress={() => answer(true)}
                testID="dialog-confirm"
              >
                <Text style={[styles.confirmText, dialog.stacked && styles.btnTextStacked]}>
                  {dialog.confirmText || t("common.ok")}
                </Text>
              </Press>
            </View>
          </Animated.View>
        </Animated.View>
      ) : null}

      {/* TOP, not bottom (user, 2026-08-14). At the bottom it landed in the busiest strip of
          the screen — under the gesture bar, behind FooterBar CTAs, beside the compose FAB —
          and was missed outright. The top edge is empty on every screen and is where the eye
          already is after tapping something. Drops in from above and leaves the same way. */}
      {toastMsg ? (
        <Animated.View
          entering={FadeInUp.duration(motion.base)}
          exiting={FadeOutUp.duration(motion.fast)}
          style={[
            styles.toast,
            { top: insets.top + 10 },
            toastMsg.backgroundColor && { backgroundColor: toastMsg.backgroundColor },
          ]}
          pointerEvents="none"
        >
          <Text style={styles.toastText}>{toastMsg.text}</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(28,6,10,0.45)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  dialog: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: colors.bg,
    borderRadius: radius.l,
    padding: 20,
    gap: 8,
    ...elevation.low,
  },
  dialogTitle: { fontSize: 17, fontWeight: "700", color: colors.ink },
  dialogMsg: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  dialogActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 12,
  },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: radius.pill },
  cancelText: { fontSize: 14, fontWeight: "600", color: colors.textMuted },
  confirmBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  confirmDanger: { backgroundColor: colors.danger },
  confirmText: { fontSize: 14, fontWeight: "700", color: "#FFFFFF" },

  // ---- `stacked`: the Figma auction modal (2703:14401). Every value below is off that node,
  // and it applies ONLY when a caller opts in, so the default dialog above is untouched.
  // BOARD WINS here as it does across features/auctions/ (user, 2026-08-06): a black title and a
  // pure-black scrim are not the app's ink/maroon, but they are what the board draws.
  scrimStacked: {
    backgroundColor: "rgba(0,0,0,0.5)", // BOARD 2703:14389
    paddingHorizontal: 16, // 393 artboard - 361 dialog, halved
  },
  dialogStacked: {
    maxWidth: 361, // BOARD: the dialog is a fixed 361 wide
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 16,
    // BOARD nests a title+body block (gap 14) inside the dialog (gap 24). This column is flat,
    // so it carries the inner 14 and the button block makes up the difference with a marginTop.
    // A single 24 here pushed title -> body 10 too far apart.
    gap: 14,
    alignItems: "center",
  },
  dialogTitleStacked: { fontSize: 20, color: "#2B1A1F", textAlign: "center", width: "100%" },
  // BOARD: 14 regular #848484, centred, on a 17 line. The default dialog sets lineHeight 20,
  // which on three lines alone put the modal 18 over the drawn height.
  dialogMsgStacked: {
    fontSize: 14,
    lineHeight: 17,
    color: "#7D6F70",
    textAlign: "center",
    width: "100%",
  },
  // column-REVERSE so the confirm button sits on top without reordering the JSX.
  dialogActionsStacked: {
    flexDirection: "column-reverse",
    justifyContent: "flex-start",
    gap: 9,
    marginTop: 10, // + the column's own 14 = the board's 24 under the text block
    width: "100%",
  },
  btnStacked: {
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  cancelStacked: { backgroundColor: "#EEE4D6" }, // BOARD 2703:14406 — a grey slab, not a bare link
  // lineHeight pinned so the button is the board's 33 (py8 + 17) rather than whatever Roboto's
  // natural 14px line box makes it.
  btnTextStacked: { fontSize: 14, lineHeight: 17, fontWeight: "500" },
  cancelTextStacked: { color: "#2B1A1F" },
  // Dark maroon pill rather than the OS's grey slab — reads as ours, and stays legible over
  // both the cream body and the maroon headers.
  toast: {
    position: "absolute",
    left: 16,
    right: 16,
    backgroundColor: colors.ink,
    borderRadius: radius.m,
    paddingHorizontal: 16,
    paddingVertical: 13,
    // A faint gold rim. Now that it sits at the top it can land ON the maroon curved header,
    // and ink (#3B0A0F) over primary (#870B18) is two dark maroons with nothing between them.
    // The rim gives it an edge on any background without turning it into a second colour.
    borderWidth: 1,
    borderColor: "rgba(189, 150, 161, 0.30)",
    // `high`, not `low`: this floats above every screen, and the recipe reserves the shallow
    // shades for content cards. It needs to read as detached, not as part of the page.
    ...elevation.high,
  },
  toastText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#FFFFFF",
    textAlign: "center",
    lineHeight: 19,
  },
});
