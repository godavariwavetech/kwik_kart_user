import React, { useEffect, useRef, useState } from "react";
import { View, Text, Image, StyleSheet, useWindowDimensions } from "react-native";
import Animated, { FadeIn, FadeInUp } from "react-native-reanimated";
import { useDispatch, useSelector } from "react-redux";
import { useNavigation } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Icon from "react-native-vector-icons/Ionicons";
import Screen from "../../../components/ui/Screen";
import Press from "../../../components/ui/Press";
import CodeInput from "../../../components/ui/CodeInput";
import HelpIcon from "../../../assets/help-headphone-icon.svg";
import Button from "../../../components/ui/Button";
import FormScreen from "../../../components/ui/FormScreen";
import AuthBackground from "../../../components/ui/AuthBackground";
import { colors, spacing, radius, elevation, motion } from "../../../theme";
import { t } from "../../../i18n";
import { showToast } from "../../../utils/toast";
import * as authApi from "../../../api/endpoints/auth";
import { verifyOtp } from "../../../store/slices/authSlice";

const RESEND_SECONDS = 30;
// ⚠️ Figma 2430:1159 draws SIX cells and says "Enter 6-digit OTP", but the backend issues
// a 4-digit code (`crypto.randomInt(1000, 10000)`) and rejects anything else
// (`/^\d{4}$/` in authCtrl.verifyOtp), so six boxes could never be filled or verified.
// Four was also an explicit past call by the user over the same design. Changing this is a
// backend change first — see the note in DB_CHANGELOG / handoff before touching it.
const OTP_LENGTH = 4;

// Peach panel behind the header and intro (Figma 2515:6109): 377.5 of the 852-tall frame.
const PANEL_RATIO = 377.5 / 852;

const mmss = (s) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export default function OtpVerifyScreen({ route }) {
  const { mobile } = route.params;
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const navigation = useNavigation();
  const status = useSelector((s) => s.auth.status);
  const [otp, setOtp] = useState("");
  const [wait, setWait] = useState(RESEND_SECONDS);
  const timer = useRef(null);

  useEffect(() => {
    timer.current = setInterval(() => setWait((w) => (w > 0 ? w - 1 : 0)), 1000);
    let stop;
    // Optional SMS auto-read; works only when the SMS contains the app hash.
    import("react-native-otp-verify")
      .then((otpVerify) => {
        otpVerify
          .getOtp()
          .then(() => {
            stop = otpVerify;
            otpVerify.addListener((message) => {
              const match = /(\d{4})/.exec(message || "");
              if (match) setOtp(match[1]);
            });
          })
          .catch(() => {});
      })
      .catch(() => {});
    return () => {
      clearInterval(timer.current);
      if (stop) stop.removeListener();
    };
  }, []);

  const verify = async () => {
    if (!/^\d{4}$/.test(otp)) return showToast(t("auth.invalidOtp"));
    const action = await dispatch(verifyOtp({ mobile, otp }));
    if (action.meta.requestStatus === "rejected") showToast(action.payload);
    // On success RootNavigator swaps automatically (token in store).
  };

  const resend = async () => {
    try {
      await authApi.sendOtp(mobile);
      setWait(RESEND_SECONDS);
      showToast(t("auth.otpSentTo", { mobile }));
    } catch (e) {
      showToast(e.message);
    }
  };

  return (
    // Top edge dropped so the art and peach panel run under the status bar as the design
    // does; the header row takes the top inset itself. Bottom edge kept for the nav bar.
    <Screen padded={false} edges={["bottom"]}>
      {/* Same art as Login (Figma 2515:6107), with the peach panel over its top half so
          the header and intro keep their contrast. */}
      <AuthBackground />
      <View style={[styles.topPanel, { height: height * PANEL_RATIO }]} pointerEvents="none" />
      <FormScreen style={styles.page}>
        <View style={[styles.headerRow, { paddingTop: insets.top + 19 }]}>
          <Press
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            borderless
            scale={0.9}
          >
            <Icon name="arrow-back" size={22} color="#2B1A1F" />
          </Press>
          {/* Figma 2430:1165 — visual only; no help destination defined yet. */}
          <View style={styles.helpPill}>
            <HelpIcon width={16} height={16} />
            <Text style={styles.helpText}>{t("auth.help")}</Text>
          </View>
        </View>

        <Animated.View entering={FadeIn.duration(motion.slow)} style={styles.introRow}>
          <View style={styles.introText}>
            <Text style={styles.title}>{t("auth.otpTitle")}</Text>
            <Text style={styles.hint}>
              {t("auth.otpSentPrefix")} <Text style={styles.mobileBold}>+91 {mobile}</Text>{" "}
              <Text style={styles.changeLink} onPress={() => navigation.goBack()}>
                {t("auth.change")}
              </Text>
            </Text>
          </View>
          <Image
            source={require("../../../assets/otp-phone.png")}
            style={styles.phoneIllustration}
            resizeMode="contain"
          />
        </Animated.View>

        <Animated.View entering={FadeInUp.delay(motion.fast).duration(motion.slow)} style={styles.card}>
          <Text style={styles.cardLabel}>{t("auth.otpCardLabel")}</Text>

          {/* The row and the hidden input live in `CodeInput` since 2026-08-10 — the auction
              group-code screen needed the same interaction. The cells below stay this screen's. */}
          <CodeInput
            length={OTP_LENGTH}
            value={otp}
            onChange={setOtp}
            sanitize={(v) => v.replace(/\D/g, "")}
            keyboardType="number-pad"
            style={styles.otpRow}
            renderCell={({ index, char, filled, active }) => (
              <View
                key={index}
                style={[styles.otpCell, filled && styles.otpCellFilled, active && styles.otpCellActive]}
              >
                <Text style={styles.otpDigit}>{char}</Text>
              </View>
            )}
          />

          <Text style={styles.resend}>
            {wait > 0 ? (
              <>
                <Text style={styles.resendPrefix}>{t("auth.resendPrefix")}</Text>
                <Text style={styles.resendCount}>{mmss(wait)}</Text>
              </>
            ) : (
              <Text style={styles.resendCount} onPress={resend}>
                {t("auth.resend")}
              </Text>
            )}
          </Text>

          <Button
            title={t("auth.verify")}
            onPress={verify}
            loading={status === "loading"}
            style={styles.verifyBtn}
          />
        </Animated.View>
      </FormScreen>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Metrics from Figma frame 2430:1159 (header 2430:1163, intro 2430:1168, card 2430:1177).
  page: { backgroundColor: "transparent", paddingHorizontal: spacing.m, paddingBottom: spacing.m },
  topPanel: { position: "absolute", top: 0, left: 0, right: 0, backgroundColor: "#F6EBD6" },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.l,
  },
  helpPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.l,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: "#F6EBD6",
  },
  helpText: { fontSize: 12, fontWeight: "500", color: "#2B1A1F" },
  introRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginHorizontal: 17,
  },
  introText: { flex: 1, marginRight: 29, gap: 14 },
  title: { fontSize: 24, fontWeight: "700", color: "#2B1A1F" },
  hint: { fontSize: 14, color: "#7D6F70", lineHeight: 22 },
  mobileBold: { color: "#2B1A1F", fontWeight: "700" },
  changeLink: { color: colors.primary, fontWeight: "500" },
  phoneIllustration: { width: 98, height: 151 },
  card: {
    marginTop: 29,
    backgroundColor: colors.bg,
    borderRadius: radius.l,
    padding: spacing.m,
    gap: 32,
    alignItems: "center",
    ...elevation.high,
  },
  cardLabel: { fontSize: 14, fontWeight: "500", color: "#2B1A1F" },
  otpRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: "100%",
    paddingHorizontal: spacing.s,
    position: "relative",
  },
  // Wider than Figma's 40px (user request) — 4 cells instead of the design's 6.
  otpCell: {
    width: 55,
    height: 52,
    borderRadius: radius.s,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg,
  },
  // A typed digit tints its cell so progress is visible at a glance; the cell awaiting
  // input gets the maroon border and lifts, so the caret position is unmistakable.
  otpCellFilled: { borderColor: colors.primary, backgroundColor: colors.cream },
  otpCellActive: { borderColor: colors.primary, ...elevation.low },
  otpDigit: { fontSize: 20, fontWeight: "600", color: "#2B1A1F" },
  // The hidden input moved into `CodeInput` (2026-08-10); its 52 height is that component's
  // `cellHeight` default, which is this screen's cell height.
  verifyBtn: { alignSelf: "stretch" },
  resend: { fontSize: 14, textAlign: "center" },
  resendPrefix: { color: "#7D6F70" },
  resendCount: { color: colors.primary, fontWeight: "600" },
});
