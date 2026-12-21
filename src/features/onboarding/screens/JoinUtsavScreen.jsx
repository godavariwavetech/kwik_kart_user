import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  StyleSheet,
  Platform,
  PermissionsAndroid,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDispatch } from "react-redux";
import Button from "../../../components/ui/Button";
import Press from "../../../components/ui/Press";
import JoinPeopleIcon from "../../../assets/join-people-icon.svg";
import JoinHashIcon from "../../../assets/join-hash-icon.svg";
import ScanQrIcon from "../../../assets/welcome-join-qr-icon.svg";
import { colors, spacing, radius } from "../../../theme";
import { t } from "../../../i18n";
import { showToast } from "../../../utils/toast";
import { setActiveEvent } from "../../../store/slices/authSlice";
import * as eventsApi from "../../../api/endpoints/events";
import * as rolesApi from "../../../api/endpoints/roles";

// Figma frame 2430:3684 "Join an UTSAVZ" (see docs/design/v1/join-context.md): the Welcome
// screen dimmed behind a scrim with this bottom sheet overlaid. Rendered as a
// transparentModal route (slide_from_bottom, see RootNavigator) so Welcome stays visible
// behind the scrim; tapping the scrim dismisses. Keyboard: transparentModal windows do
// NOT resize with adjustResize on Android, so KeyboardAvoidingView (behavior "padding")
// lifts the bottom-anchored sheet above the keyboard on both platforms.
export const normalizeCode = (raw) =>
  String(raw ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 10);

export default function JoinUtsavScreen({ navigation, route }) {
  const dispatch = useDispatch();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const autoSubmitted = useRef(null);

  const join = async (value) => {
    const c = value ?? code;
    if (!c) return showToast(t("onboarding.enterCode"));
    if (busy) return;
    setBusy(true);
    try {
      // A role invite code makes you an org member with an elevated role; try it first and
      // fall back to the event join code (which also joins a specific event). A 404 just
      // means "not a role code" — any other error is real and surfaces.
      let roleRes;
      try {
        roleRes = await rolesApi.redeem(c);
      } catch (e) {
        if (e.status !== 404) throw e;
      }
      if (roleRes) {
        const { org_name, role_name, membership_status, event } = roleRes.data;
        showToast(
          membership_status === 2
            ? t("roles.joinedAs", { org: org_name, role: role_name })
            : t("roles.pendingApproval", { role: role_name }),
        );
        // Redeeming a role code joins the org's event too, so land in that hub as a Devotee —
        // going back to Welcome made a successful redeem look like it had failed. The elevated
        // role adds management on top later, and may still be pending approval. Straight to the
        // hub rather than via ChoosePreferences: a preference pick there would raise a SECOND
        // role request on top of the one this code just created.
        if (event) {
          dispatch(setActiveEvent(event.id));
          return;
        }
        return navigation.goBack();
      }
      const res = await eventsApi.joinByCode(c);
      navigation.navigate("ChoosePreferences", { event: res.data.event });
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(false);
    }
  };

  // A code scanned on ScanCodeScreen comes back via route.params.scanned (popTo/merge) —
  // fill the input and auto-submit once per scanned value.
  useEffect(() => {
    const scanned = route?.params?.scanned;
    if (scanned && autoSubmitted.current !== scanned) {
      autoSubmitted.current = scanned;
      setCode(scanned);
      join(scanned);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params?.scanned]);

  const openScanner = async () => {
    if (Platform.OS === "android") {
      const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        showToast(t("onboarding.cameraDenied"));
        return;
      }
    }
    navigation.navigate("ScanCode");
  };

  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={styles.backdrop} behavior="padding">
      <Pressable style={styles.scrim} onPress={() => navigation.goBack()} />
      <View style={[styles.sheet, { paddingBottom: spacing.l + insets.bottom }]}>
        <View style={styles.handle} />

        <View style={styles.introGroup}>
          <View style={styles.badge}>
            <JoinPeopleIcon width={32} height={32} />
          </View>
          <View style={styles.textGroup}>
            <Text style={styles.title}>{t("onboarding.joinSheetTitle")}</Text>
            <Text style={styles.subtitle}>{t("onboarding.joinSheetSubtitle")}</Text>
          </View>
        </View>

        <View style={styles.formGroup}>
          <View style={styles.inputRow}>
            <JoinHashIcon width={30.685} height={32} />
            <TextInput
              style={styles.input}
              placeholder={t("onboarding.codePlaceholder")}
              placeholderTextColor="#77736D"
              autoCapitalize="characters"
              value={code}
              onChangeText={(v) => setCode(normalizeCode(v))}
            />
          </View>
          <Button
            title={t("onboarding.joinCta")}
            onPress={() => join()}
            loading={busy}
            style={styles.joinBtn}
            textStyle={styles.joinBtnLabel}
          />
        </View>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>{t("onboarding.or")}</Text>
          <View style={styles.dividerLine} />
        </View>

        <Press style={styles.scanBtn} scale={0.97} onPress={openScanner}>
          <View style={styles.scanBadge}>
            <ScanQrIcon width={16.941} height={16.942} />
          </View>
          <Text style={styles.scanText}>{t("onboarding.scanCta")}</Text>
        </Press>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  scrim: { flex: 1 },
  sheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 10,
    paddingHorizontal: spacing.m,
    gap: 20,
  },
  handle: {
    alignSelf: "center",
    width: 64,
    height: 4,
    backgroundColor: "#77736D",
    borderRadius: 2.5,
  },
  introGroup: { alignItems: "center", gap: 12 },
  badge: {
    backgroundColor: "#F8E9E6",
    borderRadius: 32,
    padding: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  textGroup: { gap: 4, alignItems: "center" },
  title: { fontSize: 24, fontWeight: "700", color: "#262522", textAlign: "center" },
  subtitle: { fontSize: 14, color: "#77736D", textAlign: "center" },
  formGroup: { gap: 16 },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    borderWidth: 0.5,
    borderColor: colors.primary,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.bg,
  },
  input: { flex: 1, fontSize: 14, color: "#262522" },
  joinBtn: { borderRadius: radius.m, paddingVertical: 10, paddingHorizontal: 12 },
  joinBtnLabel: { fontSize: 16, fontWeight: "700" },
  dividerRow: { flexDirection: "row", alignItems: "center", gap: 16 },
  dividerLine: { flex: 1, height: 1, backgroundColor: "#EAE3D8" },
  dividerText: { fontSize: 14, color: "#A8A39B" },
  scanBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    borderWidth: 0.5,
    borderColor: colors.primary,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.bg,
  },
  scanBadge: {
    backgroundColor: "#F8E9E6",
    borderRadius: 15.059,
    padding: 7.529,
    alignItems: "center",
    justifyContent: "center",
  },
  scanText: { fontSize: 14, fontWeight: "600", color: colors.primary },
});
