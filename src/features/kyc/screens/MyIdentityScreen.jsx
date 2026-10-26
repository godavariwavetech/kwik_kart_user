import React, { useCallback, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import Icon from "react-native-vector-icons/Ionicons";
import Screen from "../../../components/ui/Screen";
import Button from "../../../components/ui/Button";
import Skeleton from "../../../components/ui/Skeleton";
import * as kycApi from "../../../api/endpoints/kyc";
import { colors, spacing, radius, elevation } from "../../../theme";
import { t } from "../../../i18n";
import { showToast, confirm } from "../../../utils/toast";

// Identity verification, reachable on purpose from Profile. Before this it could only be
// found by being stopped mid-donation or mid-event-creation, so nobody could check what they
// had already verified, let alone redo it.
//
// Same three states as the collecting account: loading holds the card's footprint, a passed
// verification is the whole screen, and the wizard only starts when asked for.

const DOC_LABEL = { 1: "kyc.docPan", 2: "kyc.docAadhaar", 4: "kyc.docBank" };

const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "";

function IdentityCard({ rec }) {
  return (
    <View style={styles.issued}>
      <View style={styles.issuedTop}>
        <Text style={styles.issuedEyebrow}>{t(DOC_LABEL[rec.doc_type] || "kyc.docPan")}</Text>
        <View style={styles.seal}>
          <Icon name="shield-checkmark" size={11} color={colors.gold} />
          <Text style={styles.sealText}>{t("kyc.verified")}</Text>
        </View>
      </View>
      <Text style={styles.issuedNumber}>{rec.doc_number_masked}</Text>
      <View style={styles.issuedRule} />
      <Text style={styles.issuedHolder} numberOfLines={1}>
        {(rec.name_on_doc || "").toUpperCase()}
      </Text>
      {rec.verified_at ? (
        <Text style={styles.issuedMeta}>{t("kyc.verifiedOn", { date: fmtDate(rec.verified_at) })}</Text>
      ) : null}
    </View>
  );
}

export default function MyIdentityScreen({ navigation }) {
  const [rec, setRec] = useState(undefined); // undefined = loading, null = none yet

  useFocusEffect(
    useCallback(() => {
      kycApi
        .getMine()
        .then((r) => setRec(r.data.kyc || null))
        .catch((e) => {
          showToast(e.message);
          setRec(null);
        });
    }, []),
  );

  const loading = rec === undefined;
  const verified = !!(rec && rec.status === kycApi.KYC_STATUS.VERIFIED);
  const pending = !!(rec && rec.status === kycApi.KYC_STATUS.PENDING);
  const failed = !!(rec && rec.status === kycApi.KYC_STATUS.FAILED);

  const startWizard = (replace) =>
    navigation.navigate("KycBasicDetails", { draft: { requireDoc: "pan", replace } });

  const change = async () => {
    if (
      !(await confirm({
        title: t("kyc.redoTitle"),
        message: t("kyc.redoMsg", { masked: rec.doc_number_masked }),
        confirmText: t("kyc.redoCta"),
        destructive: true,
      }))
    )
      return;
    startWizard(true);
  };

  return (
    <Screen title={t("kyc.identityTitle")} back>
      {loading ? (
        <View style={[styles.issued, styles.issuedLoading]}>
          <Skeleton style={styles.skelEyebrow} />
          <Skeleton style={styles.skelNumber} />
          <View style={styles.issuedRule} />
          <Skeleton style={styles.skelHolder} />
        </View>
      ) : null}

      {verified ? (
        <>
          <IdentityCard rec={rec} />
          <Button
            title={t("kyc.redoVerification")}
            variant="outline"
            onPress={change}
            style={styles.change}
          />
          <View style={styles.note}>
            <Icon name="information-circle-outline" size={15} color={colors.textMuted} />
            <Text style={styles.noteText}>{t("kyc.identityNote")}</Text>
          </View>
        </>
      ) : null}

      {/* Waiting on a person (Aadhaar) or on a check that did not pass — either way the next
          move differs, so they do not share a screen state. */}
      {pending ? (
        <View style={styles.plain}>
          <Icon name="hourglass-outline" size={30} color={colors.gold} />
          <Text style={styles.plainTitle}>{t("kyc.pendingTitle")}</Text>
          <Text style={styles.plainText}>{t("kyc.pendingText")}</Text>
        </View>
      ) : null}

      {failed ? (
        <View style={styles.plain}>
          <Icon name="alert-circle-outline" size={30} color={colors.danger} />
          <Text style={styles.plainTitle}>{t("kyc.failedTitle")}</Text>
          <Text style={styles.plainText}>{rec.remarks || t("kyc.failedText")}</Text>
          <Button title={t("kyc.tryAgain")} onPress={() => startWizard(false)} style={styles.change} />
        </View>
      ) : null}

      {!loading && !rec ? (
        <View style={styles.plain}>
          <Icon name="finger-print-outline" size={30} color={colors.primary} />
          <Text style={styles.plainTitle}>{t("kyc.noneTitle")}</Text>
          <Text style={styles.plainText}>{t("kyc.noneText")}</Text>
          <Button title={t("kyc.verifyNow")} onPress={() => startWizard(false)} style={styles.change} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  issued: {
    backgroundColor: colors.primary,
    borderRadius: radius.l,
    borderWidth: 1,
    borderColor: colors.gold,
    padding: spacing.m,
    marginBottom: spacing.m,
    ...elevation.soft,
  },
  issuedLoading: { backgroundColor: colors.skeleton, borderColor: colors.hairline },
  issuedTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  issuedEyebrow: { fontSize: 10, fontWeight: "700", letterSpacing: 1.2, color: colors.goldLight },
  seal: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderColor: colors.gold,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  sealText: { fontSize: 10, fontWeight: "700", color: colors.gold },
  issuedNumber: {
    fontSize: 24,
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: 2,
    marginTop: spacing.m,
  },
  issuedRule: { height: 1, backgroundColor: "rgba(255,255,255,0.18)", marginVertical: spacing.s },
  issuedHolder: { fontSize: 13, fontWeight: "600", color: colors.goldLight, letterSpacing: 0.5 },
  issuedMeta: { fontSize: 11, color: "rgba(255,255,255,0.62)", marginTop: 4 },
  skelEyebrow: { width: 120, height: 10, borderRadius: 4 },
  skelNumber: { width: "70%", height: 24, borderRadius: 6, marginTop: spacing.m },
  skelHolder: { width: "45%", height: 13, borderRadius: 4 },
  change: { marginBottom: spacing.m },
  note: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  noteText: { flex: 1, fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  plain: { alignItems: "center", gap: spacing.s, paddingTop: spacing.xl, paddingHorizontal: spacing.m },
  plainTitle: { fontSize: 16, fontWeight: "700", color: colors.ink, textAlign: "center" },
  plainText: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: "center",
    lineHeight: 19,
    marginBottom: spacing.m,
  },
});
