import React, { useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useSelector } from "react-redux";
import Icon from "react-native-vector-icons/Ionicons";
import Screen from "../../../components/ui/Screen";
import FormScreen from "../../../components/ui/FormScreen";
import Button from "../../../components/ui/Button";
import Press from "../../../components/ui/Press";
import SectionHeading from "../../../components/ui/SectionHeading";
import { FooterBar } from "../../onboarding/components/createEventUi";
import { KycHeader, HeaderPill, NoteCard, ReviewRow, kycCardStyle } from "../components/kycUi";
import * as kycApi from "../../../api/endpoints/kyc";
import { colors, spacing, radius } from "../../../theme";
import { t } from "../../../i18n";
import { showToast } from "../../../utils/toast";
import { finishFlow } from "../../../utils/nav";

// Mask locally for display only. The server masks independently before storing — this is
// so the review screen never shows the full number back on a shoulder-surfable screen.
const maskId = (s) => (s && s.length > 4 ? "X".repeat(s.length - 4) + s.slice(-4) : s || "");

export default function KycReviewScreen({ navigation, route }) {
  const draft = route.params?.draft || {};
  const user = useSelector((s) => s.auth.user) || {};
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!agreed) return showToast(t("kyc.confirmRequired"));
    if (busy) return;
    setBusy(true);
    try {
      // Proof first: submit needs a file_ref, and uploading inside the submit call would
      // mean re-uploading the image on every retry.
      const documents = [];
      if (draft.proof) {
        const up = await kycApi.uploadDocument(draft.proof, 1);
        documents.push({ file_ref: up.data.file_ref, doc_side: 1 });
      }
      const res = await kycApi.submit({
        name_on_doc: draft.name,
        email: draft.email || null,
        admin_role: draft.role || null,
        doc_type: draft.docType,
        doc_number: draft.docNumber,
        documents,
        // Set only when the wizard was started from Identity to redo a passed verification.
        // Without it the server refuses to overwrite one, which is what keeps a gate from
        // silently replacing it.
        replace: draft.replace === true,
      });
      // replace() only swapped this screen, so the wizard steps stayed below and back
      // walked into an already-submitted identity form. "Try again" replaces the status
      // screen with a fresh step 1, so nothing here depends on those routes surviving.
      finishFlow(navigation, "KycSubmitted", {
        from: ["KycBasicDetails", "OrgBankKyc"],
        params: {
          status: res.data.status,
          kycId: res.data.kyc_id,
          // Where "Try again" goes if the check comes back failed — back to the top of the
          // wizard with the draft, so nothing has to be retyped.
          retryTo: "KycBasicDetails",
          retryParams: { draft },
        },
      });
    } catch (e) {
      // A 409 means a submission already exists — send them to the status screen rather
      // than leaving them stuck on a button that will never work. The axios interceptor
      // hangs the response body off `payload`, so the ids live at payload.data.
      const existing = e.payload?.data;
      if (e.status === 409 && existing?.kyc_id) {
        return finishFlow(navigation, "KycSubmitted", {
          from: ["KycBasicDetails", "OrgBankKyc"],
          params: {
            status: existing.status,
            kycId: existing.kyc_id,
            retryTo: "KycBasicDetails",
            retryParams: { draft },
          },
        });
      }
      showToast(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen padded={false}>
      <KycHeader
        title={t("kyc.reviewTitle")}
        step={t("kyc.stepOf", { n: 3 })}
        right={<HeaderPill label={t("kyc.saveDraft")} onPress={() => showToast(t("kyc.draftSoon"))} />}
      />
      <FormScreen style={styles.page}>
        <NoteCard
          icon="alert-circle"
          tone="warn"
          title={t("kyc.almostTitle")}
          body={t("kyc.almostBody")}
        />

        <SectionHeading title={t("kyc.yourDetails")} style={styles.head} />
        <View style={styles.card}>
          <ReviewRow
            icon="person-outline"
            label={t("kyc.fullName")}
            value={draft.name}
            onPress={() => navigation.navigate("KycBasicDetails", { draft })}
          />
          <ReviewRow icon="call-outline" label={t("kyc.mobile")} value={`+91 ${user.mobile}`} />
          <ReviewRow
            icon="mail-outline"
            label={t("kyc.email")}
            value={draft.email}
            onPress={() => navigation.navigate("KycBasicDetails", { draft })}
          />
          <ReviewRow
            icon="people-outline"
            label={t("kyc.adminRole")}
            value={draft.role}
            onPress={() => navigation.navigate("KycBasicDetails", { draft })}
          />
        </View>

        <SectionHeading title={t("kyc.identityTitle")} style={styles.head} />
        <View style={styles.card}>
          <ReviewRow
            icon="card-outline"
            label={t("kyc.idType")}
            value={draft.docTypeLabel}
            onPress={() => navigation.goBack()}
          />
          <ReviewRow icon="keypad-outline" label={t("kyc.idNumber")} value={maskId(draft.docNumber)} />
          <ReviewRow
            icon="document-outline"
            label={t("kyc.idProof")}
            value={draft.proof ? t("kyc.proofAttached") : t("kyc.proofNone")}
            onPress={() => navigation.goBack()}
          />
        </View>

        <Press style={styles.agreeRow} scale={0.99} onPress={() => setAgreed((v) => !v)}>
          <Icon
            name={agreed ? "checkbox" : "square-outline"}
            size={20}
            color={agreed ? colors.primary : "#77736D"}
          />
          <Text style={styles.agreeText}>{t("kyc.confirmLabel")}</Text>
        </Press>
      </FormScreen>
      <FooterBar>
        <Button
          title={t("kyc.submitCta")}
          onPress={submit}
          loading={busy}
          disabled={!agreed}
          style={styles.cta}
        />
        <View style={styles.footNote}>
          <Icon name="shield-checkmark" size={13} color={colors.primary} />
          <Text style={styles.footNoteText}>{t("kyc.secureFooter")}</Text>
        </View>
      </FooterBar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: spacing.m, paddingBottom: spacing.m },
  head: { marginTop: spacing.l },
  card: kycCardStyle,
  agreeRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: spacing.l },
  agreeText: { flex: 1, fontSize: 13, color: "#77736D", lineHeight: 18 },
  cta: { borderRadius: radius.s },
  footNote: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 8 },
  footNoteText: { fontSize: 11, color: "#77736D", textAlign: "center" },
});
