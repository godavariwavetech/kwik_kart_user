import React, { useState } from "react";
import { View, Text, Image, StyleSheet } from "react-native";
import { useSelector } from "react-redux";
import Icon from "react-native-vector-icons/Ionicons";
import { launchImageLibrary } from "react-native-image-picker";
import Screen from "../../../components/ui/Screen";
import FormScreen from "../../../components/ui/FormScreen";
import Button from "../../../components/ui/Button";
import Input from "../../../components/ui/Input";
import Press from "../../../components/ui/Press";
import { FooterBar } from "../../onboarding/components/createEventUi";
import { PickerField } from "../../../components/ui/adminForm";
import { KycHeader, HeaderPill, FieldLabel } from "../components/kycUi";
import { colors, spacing, radius } from "../../../theme";
import { t } from "../../../i18n";
import { showToast } from "../../../utils/toast";

// Figma KYC step 1 of 3. The roles match the FRD's organiser roles; the value is stored
// with the submission for the reviewer's context, not used for permissions (those come
// from roles_t / org_members_t).
export const ADMIN_ROLES = [
  "Temple Admin",
  "Society Admin",
  "Trust Admin",
  "Club Admin",
  "Committee Member",
];

export default function KycBasicDetailsScreen({ navigation, route }) {
  const user = useSelector((s) => s.auth.user) || {};
  const draft = route.params?.draft || {};

  const [photo, setPhoto] = useState(draft.photo || user.profile_image || null);
  const [name, setName] = useState(draft.name ?? user.name ?? "");
  const [email, setEmail] = useState(draft.email ?? user.email ?? "");
  const [role, setRole] = useState(draft.role || ADMIN_ROLES[0]);

  const pickPhoto = async () => {
    const r = await launchImageLibrary({
      mediaType: "photo",
      maxWidth: 1080,
      maxHeight: 1080,
      includeBase64: true,
    });
    const a = r?.assets?.[0];
    if (a?.base64) setPhoto(`data:${a.type || "image/jpeg"};base64,${a.base64}`);
  };

  const next = () => {
    if (!name.trim()) return showToast(t("kyc.nameRequired"));
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      return showToast(t("kyc.emailInvalid"));
    }
    navigation.navigate("KycIdentity", {
      draft: { ...draft, photo, name: name.trim(), email: email.trim(), role },
    });
  };

  return (
    <Screen padded={false}>
      <KycHeader
        title={t("kyc.basicTitle")}
        step={t("kyc.stepOf", { n: 1 })}
        right={<HeaderPill label={t("kyc.saveDraft")} onPress={() => showToast(t("kyc.draftSoon"))} />}
      />
      <FormScreen style={styles.page}>
        <FieldLabel>{t("kyc.profilePhoto")}</FieldLabel>
        <Press style={styles.photoBox} scale={0.98} onPress={pickPhoto}>
          {photo ? (
            <Image source={{ uri: photo }} style={styles.photo} resizeMode="cover" />
          ) : (
            <>
              <View style={styles.photoIcon}>
                <Icon name="cloud-upload-outline" size={20} color={colors.primary} />
              </View>
              <Text style={styles.photoCta}>{t("kyc.uploadPhoto")}</Text>
              <Text style={styles.photoMeta}>{t("kyc.photoMeta")}</Text>
            </>
          )}
        </Press>

        <Input
          label={t("kyc.fullName")}
          icon="person-outline"
          placeholder={t("kyc.fullNamePh")}
          value={name}
          onChangeText={setName}
        />

        {/* Display-only: the number already passed OTP at sign-in, so it is the one thing
            on this screen we can treat as proven. */}
        <FieldLabel required>{t("kyc.mobile")}</FieldLabel>
        <View style={styles.lockedRow}>
          <Icon name="call-outline" size={16} color="#2B1A1F" />
          <Text style={styles.lockedValue}>+91 {user.mobile}</Text>
          <View style={styles.verifiedPill}>
            <Icon name="checkmark-circle" size={13} color={colors.success} />
            <Text style={styles.verifiedText}>{t("kyc.verified")}</Text>
          </View>
        </View>
        <Text style={styles.helper}>{t("kyc.mobileLocked")}</Text>

        <Input
          label={t("kyc.email")}
          icon="mail-outline"
          placeholder={t("kyc.emailPh")}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
        />

        <FieldLabel required>{t("kyc.adminRole")}</FieldLabel>
        <PickerField
          value={role}
          placeholder={t("kyc.adminRolePh")}
          options={ADMIN_ROLES}
          onSelect={setRole}
          icon="people-outline"
        />
        <Text style={styles.helper}>{t("kyc.adminRoleHelp")}</Text>
      </FormScreen>
      <FooterBar>
        <Button title={t("kyc.continue")} onPress={next} style={styles.cta} />
      </FooterBar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: spacing.m, paddingBottom: spacing.m },
  photoBox: {
    borderWidth: 1,
    borderColor: colors.hairline,
    borderStyle: "dashed",
    borderRadius: radius.m,
    paddingVertical: spacing.l,
    alignItems: "center",
    gap: 6,
    marginBottom: spacing.m,
    overflow: "hidden",
  },
  photo: { width: 96, height: 96, borderRadius: radius.m },
  photoIcon: { backgroundColor: "#F8E9E6", borderRadius: radius.pill, padding: 9 },
  photoCta: { fontSize: 13, fontWeight: "600", color: colors.primary },
  photoMeta: { fontSize: 11, color: "#7D6F70" },

  lockedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.m,
    paddingHorizontal: 12,
    paddingVertical: 14,
    backgroundColor: colors.cream,
  },
  lockedValue: { flex: 1, fontSize: 14, color: "#7D6F70" },
  verifiedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#EAF1EA",
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  verifiedText: { fontSize: 11, fontWeight: "700", color: colors.success },
  helper: { fontSize: 11, color: "#7D6F70", marginTop: 6, marginBottom: spacing.m },
  cta: { borderRadius: radius.s },
});
