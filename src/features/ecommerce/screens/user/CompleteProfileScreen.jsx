import React, { useState } from "react";
import { View, Text, StyleSheet, TextInput, Image, ActivityIndicator } from "react-native";
import Animated, { FadeIn, FadeInUp } from "react-native-reanimated";
import Icon from "react-native-vector-icons/Ionicons";
import MaterialCommunityIcons from "react-native-vector-icons/MaterialCommunityIcons";
import { useDispatch, useSelector } from "react-redux";
import { useNavigation } from "@react-navigation/native";
import Screen from "../../../../components/ui/Screen";
import Press from "../../../../components/ui/Press";
import Button from "../../../../components/ui/Button";
import FormScreen from "../../../../components/ui/FormScreen";
// Green variant, not the shared help-headphone-icon.svg (that one's maroon, still used by
// the Temple/Utsav CompleteProfileScreen and OtpVerifyScreen).
import HelpIcon from "../../../../assets/help-headphone-icon-green.svg";
import { spacing, radius, elevation, motion } from "../../../../theme";
import { ECOM } from "../../palette";
import { t } from "../../../../i18n";
import { showToast } from "../../toast";
import { completeProfile } from "../../../../store/slices/authSlice";
import { pickAndUploadPhoto } from "../../../../utils/profilePhoto";

// Super Mart-themed replica of features/auth/screens/CompleteProfileScreen.jsx (2026-09-30) --
// same form/logic (name/mobile/email, photo picker, completeProfile thunk), recolored green
// instead of maroon and re-branded, since a Super Mart account should not see Utsav/temple
// branding on its very first screen after OTP. Wired into RootNavigator's "CompleteProfile"
// route in place of the original, which is commented out there (not deleted) rather than
// removed, in case a Temple/Utsav-only build still needs it back.
const COLORS = {
  primaryGreen: ECOM.primary,
  greenSoft: "#F4EDE4",
  textDark: "#641E32",
  textLight: "#7D6F70",
  background: "#FFFFFF",
  border: "#EADFD0",
};

export default function CompleteProfileScreen() {
  const dispatch = useDispatch();
  const navigation = useNavigation();
  const status = useSelector((s) => s.auth.status);
  const user = useSelector((s) => s.auth.user) || {};
  const mobile = user.mobile || "";
  const photo = user.profile_image;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [uploading, setUploading] = useState(false);

  const pickPhoto = async () => {
    setUploading(true);
    try {
      await pickAndUploadPhoto(dispatch);
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    if (!name.trim()) return showToast(t("auth.fillRequired"));
    const fields = { name: name.trim() };
    if (email.trim()) fields.email = email.trim();
    const action = await dispatch(completeProfile(fields));
    if (action.meta.requestStatus === "rejected") showToast(action.payload);
    // On success user.is_profile_complete=1 -> RootNavigator's homeRoute picks the landing
    // (MartHome/JoinSupermart for a new account with no org/event yet).
  };

  return (
    <Screen padded={false} bg={COLORS.background}>
      <FormScreen style={styles.page}>
        <View style={styles.headerRow}>
          {navigation.canGoBack() ? (
            <Press
              onPress={() => navigation.goBack()}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              borderless
              scale={0.9}
            >
              <Icon name="arrow-back" size={22} color="#2B1A1F" />
            </Press>
          ) : (
            <View />
          )}
          {/* Figma 2482:9726 parity — visual only; no help destination defined yet. */}
          <View style={styles.helpPill}>
            <HelpIcon width={16} height={16} />
            <Text style={styles.helpText}>{t("auth.help")}</Text>
          </View>
        </View>

        <Animated.View entering={FadeIn.duration(motion.slow)} style={styles.header}>
          <View style={styles.logoBadge}>
            <MaterialCommunityIcons name="cart" size={40} color={COLORS.primaryGreen} />
          </View>
          <Text style={styles.title}>Welcome to Kwik Kart</Text>
          <Text style={styles.subtitle}>Enter your details to complete your profile.</Text>
        </Animated.View>

        <Press style={styles.avatar} onPress={pickPhoto} disabled={uploading} scale={0.94}>
          {photo ? (
            <Image source={{ uri: photo }} style={styles.avatarPhoto} />
          ) : (
            <Icon name="person" size={44} color="#B3A6A1" />
          )}
          <View style={styles.cameraBadge}>
            {uploading ? (
              <ActivityIndicator size="small" color={COLORS.primaryGreen} />
            ) : (
              <Icon name="camera" size={18} color={COLORS.primaryGreen} />
            )}
          </View>
        </Press>

        <Animated.View
          entering={FadeInUp.delay(motion.fast).duration(motion.slow)}
          style={styles.form}
        >
          <View style={styles.field}>
            <Text style={styles.label}>{t("auth.name")}</Text>
            <View style={styles.inputBox}>
              <Icon name="person-outline" size={16} color={COLORS.textLight} />
              <TextInput
                style={styles.input}
                placeholder={t("auth.namePlaceholder")}
                placeholderTextColor="#7D6F70"
                value={name}
                onChangeText={setName}
              />
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>{t("auth.mobileDefaultLabel")}</Text>
            <View style={[styles.inputBox, styles.readonlyBox]}>
              <Icon name="call-outline" size={16} color={COLORS.textLight} />
              <TextInput
                style={[styles.input, styles.readonlyInput]}
                value={mobile ? `+91 ${mobile}` : ""}
                editable={false}
              />
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>{t("auth.email")}</Text>
            <View style={styles.inputBox}>
              <Icon name="mail-outline" size={16} color={COLORS.textLight} />
              <TextInput
                style={styles.input}
                placeholder={t("auth.emailPlaceholder")}
                placeholderTextColor="#7D6F70"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>
          </View>
        </Animated.View>

        <Button
          title={t("auth.continue")}
          onPress={submit}
          loading={status === "loading"}
          style={styles.cta}
        />
      </FormScreen>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: COLORS.background, padding: spacing.m },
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
    borderColor: COLORS.primaryGreen,
    backgroundColor: COLORS.greenSoft,
  },
  helpText: { fontSize: 12, fontWeight: "500", color: "#2B1A1F" },
  header: { alignItems: "center", gap: spacing.s, marginBottom: spacing.l },
  logoBadge: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: COLORS.greenSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  title: { fontSize: 24, fontWeight: "700", color: "#2B1A1F", textAlign: "center" },
  subtitle: { fontSize: 14, color: COLORS.textLight, textAlign: "center" },
  avatar: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: COLORS.greenSoft,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: spacing.l,
    overflow: "hidden",
    ...elevation.soft,
  },
  avatarPhoto: { width: "100%", height: "100%" },
  cameraBadge: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 30,
    backgroundColor: "#FFFFFFDD",
    alignItems: "center",
    justifyContent: "center",
  },
  form: { width: "100%" },
  field: { marginBottom: spacing.m },
  label: { fontSize: 14, fontWeight: "700", color: COLORS.textDark, marginBottom: spacing.s },
  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: radius.m,
    paddingHorizontal: 12,
    backgroundColor: COLORS.background,
  },
  input: { flex: 1, fontSize: 14, color: COLORS.textDark, paddingVertical: 14 },
  readonlyBox: { backgroundColor: "#F9F3EA" },
  readonlyInput: { color: "#7D6F70" },
  cta: { marginTop: "auto", backgroundColor: COLORS.primaryGreen },
});
