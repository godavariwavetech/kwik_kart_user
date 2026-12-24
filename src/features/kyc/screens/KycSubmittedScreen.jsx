import React, { useCallback, useState } from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { useFocusEffect } from "@react-navigation/native";
import Icon from "react-native-vector-icons/Ionicons";
import Screen from "../../../components/ui/Screen";
import Button from "../../../components/ui/Button";
import { FooterBar } from "../../onboarding/components/createEventUi";
import { KycHeader } from "../components/kycUi";
import * as kycApi from "../../../api/endpoints/kyc";
import { KYC_STATUS } from "../../../api/endpoints/kyc";
import { colors, spacing, radius, elevation } from "../../../theme";
import { t } from "../../../i18n";
import { finishFlow } from "../../../utils/nav";

// Everything on this screen is derived from one row here — tone, glyph, how far the rail is
// lit, and which copy keys are read. The badge used to be hardcoded green, so a failed
// verification was announced with a green tick above red text (fixed 2026-07-25).
// `reached` counts steps that have actually happened: pending has been submitted but nobody
// is looking at it yet, so it lights one, not two.
const VIEW = {
  [KYC_STATUS.PENDING]: { reached: 1, tone: "#8C5A69", key: "pending", icon: "hourglass-outline" },
  [KYC_STATUS.MANUAL]: { reached: 2, tone: "#8C5A69", key: "review", icon: "search" },
  [KYC_STATUS.VERIFIED]: { reached: 3, tone: colors.success, key: "verified", icon: "checkmark" },
  [KYC_STATUS.FAILED]: { reached: 1, tone: colors.danger, key: "failed", icon: "close" },
};

export default function KycSubmittedScreen({ navigation, route }) {
  const [status, setStatus] = useState(route.params?.status ?? KYC_STATUS.PENDING);
  const [checking, setChecking] = useState(false);
  const retryTo = route.params?.retryTo;

  // Re-reads on focus so Track Status reflects a decision made since the submission —
  // the record can move without the app doing anything.
  const refresh = useCallback(async () => {
    setChecking(true);
    try {
      const res = await kycApi.getMine();
      if (res.data?.kyc) setStatus(res.data.kyc.status);
    } catch {
      /* keep whatever the submit call told us */
    } finally {
      setChecking(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const view = VIEW[status] || VIEW[KYC_STATUS.PENDING];
  const verified = status === KYC_STATUS.VERIFIED;
  const failed = status === KYC_STATUS.FAILED;
  const waiting = !verified && !failed;
  // replace() swapped only this screen, so the wizard steps that led here stayed underneath
  // and back walked straight into a submitted identity form (2026-08-01).
  const dashboard = () =>
    finishFlow(navigation, "AdminDashboard", {
      from: ["KycBasicDetails", "OrgBankKyc", "KycSubmitted"],
    });

  const steps = [
    { icon: "document-text", title: t("kyc.stepSubmitted"), body: t("kyc.stepSubmittedBody") },
    { icon: "search", title: t("kyc.stepReview"), body: t("kyc.stepReviewBody") },
    { icon: "checkmark-circle", title: t("kyc.stepApproval"), body: t("kyc.stepApprovalBody") },
  ];

  return (
    <Screen padded={false}>
      <KycHeader title={t("kyc.kycStatus")} step={t("kyc.statusHeaderSub")} />
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <Animated.View
          entering={ZoomIn.springify().damping(12)}
          style={[styles.halo, { backgroundColor: view.tone + "14" }]}
        >
          <View style={[styles.badge, { backgroundColor: view.tone }]}>
            <Icon name={view.icon} size={38} color="#FFFFFF" />
          </View>
        </Animated.View>
        <Text style={[styles.title, { color: view.tone }]}>{t(`kyc.head_${view.key}`)}</Text>
        <Text style={styles.subtitle}>{t(`kyc.sub_${view.key}`)}</Text>

        {/* The 24–48h promise belongs to a queue. Saying it on a failed check contradicts
            the hint right below it, which tells them to fix the details and resubmit. */}
        {waiting ? (
          <View style={styles.slaCard}>
            <Icon name="time-outline" size={18} color={colors.primary} />
            <Text style={styles.slaText}>
              {t("kyc.slaPrefix")} <Text style={styles.slaBold}>{t("kyc.slaWindow")}</Text>
            </Text>
          </View>
        ) : null}

        <View style={styles.statusCard}>
          <Text style={styles.statusLabel}>{t("kyc.currentStatus")}</Text>
          <View style={styles.statusRow}>
            <Icon name={view.icon === "close" ? "alert-circle" : view.icon} size={18} color={view.tone} />
            <View style={styles.statusBody}>
              <Text style={[styles.statusValue, { color: view.tone }]}>
                {t(`kyc.status_${view.key}`)}
              </Text>
              <Text style={styles.statusHint}>{t(`kyc.hint_${view.key}`)}</Text>
            </View>
          </View>
        </View>

        <Text style={styles.nextTitle}>{t("kyc.whatNext")}</Text>
        {/* Vertical rail, not three columns: the horizontal version squeezed each step's
            copy to 10px across a third of the screen. The connector is a flexed child of
            the rail column, so it stretches to whatever the row's text height turns out
            to be — no absolute positioning to keep in sync. */}
        <View style={styles.rail}>
          {steps.map((s, i) => {
            const lit = i < view.reached;
            const last = i === steps.length - 1;
            return (
              <View key={s.title} style={[styles.railRow, last && styles.railRowLast]}>
                <View style={styles.railGutter}>
                  <View style={[styles.dot, !lit && styles.dotOff]}>
                    <Icon name={s.icon} size={17} color={lit ? "#FFFFFF" : "#B3A6A1"} />
                  </View>
                  {!last ? <View style={[styles.connector, lit && styles.connectorLit]} /> : null}
                </View>
                <View style={styles.railBody}>
                  <Text style={[styles.stepTitle, !lit && styles.stepTitleOff]}>{s.title}</Text>
                  <Text style={styles.stepBody}>{s.body}</Text>
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
      <FooterBar>
        {verified ? (
          <Button title={t("kyc.goDashboard")} onPress={dashboard} style={styles.cta} />
        ) : (
          <>
            {/* A failed check has nothing to track — the only useful action is to fix it. */}
            {failed && retryTo ? (
              <Button
                title={t("kyc.tryAgain")}
                onPress={() => navigation.replace(retryTo, route.params?.retryParams || {})}
                style={styles.cta}
              />
            ) : (
              <Button
                title={t("kyc.trackStatus")}
                onPress={refresh}
                loading={checking}
                style={styles.cta}
              />
            )}
            <Button
              title={t("kyc.goDashboard")}
              variant="outline"
              onPress={dashboard}
              style={[styles.cta, styles.secondary]}
            />
          </>
        )}
        <View style={styles.footNote}>
          <Icon name="shield-checkmark" size={13} color={colors.primary} />
          <Text style={styles.footNoteText}>{t("kyc.secureFooter")}</Text>
        </View>
      </FooterBar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.m, paddingBottom: spacing.l, alignItems: "center" },
  halo: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.s,
  },
  badge: {
    width: 70,
    height: 70,
    borderRadius: 35,
    alignItems: "center",
    justifyContent: "center",
    ...elevation.mid,
  },
  title: { fontSize: 18, fontWeight: "700", marginTop: 14 },
  subtitle: { fontSize: 13, color: "#7D6F70", textAlign: "center", marginTop: 6 },

  slaCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    alignSelf: "stretch",
    backgroundColor: "#F8E9E6",
    borderWidth: 1,
    borderColor: "#F8E9E6",
    borderRadius: radius.m,
    padding: 12,
    marginTop: spacing.l,
  },
  slaText: { flex: 1, fontSize: 13, color: "#7D6F70", lineHeight: 18 },
  slaBold: { fontWeight: "700", color: colors.ink },

  statusCard: {
    alignSelf: "stretch",
    backgroundColor: colors.cream,
    borderRadius: radius.m,
    padding: 12,
    gap: 8,
    marginTop: spacing.m,
  },
  statusLabel: { fontSize: 12, fontWeight: "600", color: colors.ink },
  statusRow: { flexDirection: "row", gap: 10 },
  statusBody: { flex: 1, gap: 2 },
  statusValue: { fontSize: 14, fontWeight: "700" },
  statusHint: { fontSize: 12, color: "#7D6F70", lineHeight: 17 },

  nextTitle: {
    alignSelf: "flex-start",
    fontSize: 13,
    fontWeight: "600",
    color: colors.ink,
    marginTop: spacing.l,
  },
  rail: { alignSelf: "stretch", marginTop: 14 },
  railRow: { flexDirection: "row", gap: 12, paddingBottom: 18 },
  railRowLast: { paddingBottom: 0 },
  railGutter: { width: 36, alignItems: "center" },
  dot: {
    width: 36,
    height: 36,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  dotOff: { backgroundColor: "#EADFD0" },
  connector: { flex: 1, width: 2, backgroundColor: "#EADFD0", marginTop: 4, borderRadius: 1 },
  connectorLit: { backgroundColor: colors.goldLight },
  railBody: { flex: 1, paddingTop: 4, gap: 3 },
  stepTitle: { fontSize: 14, fontWeight: "700", color: colors.ink },
  stepTitleOff: { color: "#7D6F70" },
  stepBody: { fontSize: 12, color: "#7D6F70", lineHeight: 17 },

  cta: { borderRadius: radius.s },
  secondary: { marginTop: 8 },
  footNote: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 8,
  },
  footNoteText: { fontSize: 11, color: "#7D6F70", textAlign: "center" },
});
