import React, { useState } from "react";
import { View, Text, Image, StyleSheet } from "react-native";
import Icon from "react-native-vector-icons/Ionicons";
import { launchImageLibrary, launchCamera } from "react-native-image-picker";
import Screen from "../../../components/ui/Screen";
import FormScreen from "../../../components/ui/FormScreen";
import Button from "../../../components/ui/Button";
import Input from "../../../components/ui/Input";
import Press from "../../../components/ui/Press";
import { FooterBar } from "../../onboarding/components/createEventUi";
import { PickerField } from "../../../components/ui/adminForm";
import { KycHeader, HeaderPill, FieldLabel, NoteCard } from "../components/kycUi";
import { DOC_TYPE } from "../../../api/endpoints/kyc";
import { colors, spacing, radius } from "../../../theme";
import { t } from "../../../i18n";
import { showToast } from "../../../utils/toast";

// Figma KYC step 2 of 3.
//
// Only PAN and Aadhaar ship: RechargKit has a verified endpoint for PAN only, and the
// other four ID types in kyc_records_t have no documented vendor call yet. Aadhaar is
// accepted and routed to human review server-side — see the KYC design doc.
const ID_TYPES = [
  { label: "PAN Card", value: DOC_TYPE.PAN, re: /^[A-Z]{5}[0-9]{4}[A-Z]$/, ph: "ABCDE1234F" },
  { label: "Aadhaar Card", value: DOC_TYPE.AADHAAR, re: /^[0-9]{12}$/, ph: "XXXX XXXX 4567" },
];

export default function KycIdentityScreen({ navigation, route }) {
  const draft = route.params?.draft || {};
  // The donor ₹10k gate (KYC trigger 2) requires PAN specifically — Aadhaar wouldn't lift
  // it — so that entry passes requireDoc:"pan" and the picker offers PAN only.
  const types = draft.requireDoc === "pan" ? ID_TYPES.filter((x) => x.value === DOC_TYPE.PAN) : ID_TYPES;
  const [typeLabel, setTypeLabel] = useState(draft.docTypeLabel || types[0].label);
  const [number, setNumber] = useState(draft.docNumber || "");
  const [proof, setProof] = useState(draft.proof || null);

  const idType = types.find((x) => x.label === typeLabel) || types[0];

  const take = async (fn) => {
    const r = await fn({ mediaType: "photo", maxWidth: 1600, maxHeight: 1600, includeBase64: true });
    if (r?.errorCode) return showToast(t("kyc.pickFailed"));
    const a = r?.assets?.[0];
    if (a?.base64) setProof(`data:${a.type || "image/jpeg"};base64,${a.base64}`);
  };

  const next = () => {
    const clean = number.replace(/\s+/g, "").toUpperCase();
    if (!idType.re.test(clean)) return showToast(t("kyc.idInvalid", { type: idType.label }));
    // Aadhaar is decided by a person, so it cannot go forward without a picture of the
    // card. PAN is verified from the number alone, so its proof is optional.
    if (idType.value === DOC_TYPE.AADHAAR && !proof) return showToast(t("kyc.proofRequired"));
    navigation.navigate("KycReview", {
      draft: {
        ...draft,
        docType: idType.value,
        docTypeLabel: idType.label,
        docNumber: clean,
        proof,
      },
    });
  };

  return (
    <Screen padded={false}>
      <KycHeader
        title={t("kyc.identityTitle")}
        step={t("kyc.stepOf", { n: 2 })}
        right={<HeaderPill label={t("kyc.saveDraft")} onPress={() => showToast(t("kyc.draftSoon"))} />}
      />
      <FormScreen style={styles.page}>
        <FieldLabel required>{t("kyc.idType")}</FieldLabel>
        <PickerField
          value={typeLabel}
          placeholder={t("kyc.idType")}
          options={types.map((x) => x.label)}
          onSelect={(v) => {
            setTypeLabel(v);
            setNumber("");
          }}
          icon="card-outline"
        />
        <View style={styles.gap} />

        <Input
          label={t("kyc.idNumber")}
          icon="keypad-outline"
          placeholder={idType.ph}
          value={number}
          onChangeText={setNumber}
          autoCapitalize="characters"
          keyboardType={idType.value === DOC_TYPE.AADHAAR ? "number-pad" : "default"}
        />
        <Text style={styles.helper}>{t("kyc.idNumberHelp")}</Text>

        <FieldLabel required={idType.value === DOC_TYPE.AADHAAR}>{t("kyc.uploadProof")}</FieldLabel>
        <Press style={styles.dropBox} scale={0.98} onPress={() => take(launchImageLibrary)}>
          {proof ? (
            <Image source={{ uri: proof }} style={styles.proof} resizeMode="cover" />
          ) : (
            <>
              <View style={styles.dropIcon}>
                <Icon name="cloud-upload-outline" size={20} color={colors.primary} />
              </View>
              <Text style={styles.dropCta}>{t("kyc.uploadProof")}</Text>
              <Text style={styles.dropMeta}>{t("kyc.proofMeta")}</Text>
            </>
          )}
        </Press>

        <View style={styles.pickRow}>
          <Press style={styles.pickBtn} scale={0.96} onPress={() => take(launchCamera)}>
            <Icon name="camera-outline" size={16} color={colors.primary} />
            <Text style={styles.pickText}>{t("kyc.takePhoto")}</Text>
          </Press>
          <Press style={styles.pickBtn} scale={0.96} onPress={() => take(launchImageLibrary)}>
            <Icon name="images-outline" size={16} color={colors.primary} />
            <Text style={styles.pickText}>{t("kyc.fromGallery")}</Text>
          </Press>
        </View>

        <NoteCard icon="shield-checkmark" title={t("kyc.secureTitle")} body={t("kyc.secureBody")} />
      </FormScreen>
      <FooterBar>
        <Button title={t("kyc.continue")} onPress={next} style={styles.cta} />
      </FooterBar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: spacing.m, paddingBottom: spacing.m },
  gap: { height: spacing.m },
  helper: { fontSize: 11, color: "#7B7B7B", marginTop: -6, marginBottom: spacing.m },
  dropBox: {
    borderWidth: 1,
    borderColor: colors.hairline,
    borderStyle: "dashed",
    borderRadius: radius.m,
    paddingVertical: spacing.l,
    alignItems: "center",
    gap: 6,
    overflow: "hidden",
  },
  proof: { width: "100%", height: 132, borderRadius: radius.s },
  dropIcon: { backgroundColor: "#FFF5F5", borderRadius: radius.pill, padding: 9 },
  dropCta: { fontSize: 13, fontWeight: "600", color: colors.primary },
  dropMeta: { fontSize: 11, color: "#7B7B7B" },
  pickRow: { flexDirection: "row", gap: 10, marginTop: 10, marginBottom: spacing.m },
  pickBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.s,
    paddingVertical: 11,
    overflow: "hidden",
  },
  pickText: { fontSize: 13, fontWeight: "500", color: colors.ink },
  cta: { borderRadius: radius.s },
});
