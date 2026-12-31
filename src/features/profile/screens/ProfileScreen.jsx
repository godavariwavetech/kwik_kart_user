import React, { useEffect, useState } from "react";
import { View, Text, Image, ScrollView, StyleSheet } from "react-native";
import Icon from "react-native-vector-icons/Ionicons";
import { useDispatch, useSelector } from "react-redux";
import CurvedScreenHeader from "../../../components/ui/CurvedScreenHeader";
import Press from "../../../components/ui/Press";
import Button from "../../../components/ui/Button";
import Input from "../../../components/ui/Input";
import { colors, spacing, type, radius, elevation } from "../../../theme";
import { t } from "../../../i18n";
import { showToast, confirm } from "../../../utils/toast";
import { updateProfile, fetchMe, logout } from "../../../store/slices/authSlice";
import { unregisterPush } from '../../../lib/push';
import { pickAndUploadPhoto } from "../../../utils/profilePhoto";

export default function ProfileScreen({ navigation }) {
  const dispatch = useDispatch();
  const user = useSelector((s) => s.auth.user) || {};
  const status = useSelector((s) => s.auth.status);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    dispatch(fetchMe());
  }, [dispatch]);

  const startEdit = () => {
    setName(user.name || "");
    setEmail(user.email || "");
    setEditing(true);
  };

  const save = async () => {
    if (!name.trim()) {
      return showToast(t("auth.fillRequired"));
    }
    const fields = { name: name.trim() };
    if (email.trim()) fields.email = email.trim();
    const action = await dispatch(updateProfile(fields));
    if (action.meta.requestStatus === "rejected") return showToast(action.payload);
    setEditing(false);
  };

  const confirmLogout = async () => {
    if (await confirm({
      message: t("auth.logoutConfirm"),
      confirmText: t("auth.logout"),
      destructive: true,
    })) {
      await unregisterPush();
      dispatch(logout());
    }
  };

  return (
    <View style={styles.root}>
      <CurvedScreenHeader title={t("profile.title")} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Press style={styles.avatar} onPress={() => pickAndUploadPhoto(dispatch)}>
          {user.profile_image ? (
            <Image source={{ uri: user.profile_image }} style={styles.avatarPhoto} />
          ) : (
            <Text style={styles.avatarText}>{(user.name || "?").charAt(0).toUpperCase()}</Text>
          )}
          <View style={styles.cameraBadge}>
            <Icon name="camera" size={14} color={colors.primary} />
          </View>
        </Press>
        {editing ? (
          <View>
            <Input label={t("auth.name")} value={name} onChangeText={setName} />
            <Input
              label={t("auth.email")}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <Button title={t("common.save")} onPress={save} loading={status === "loading"} />
            <Press onPress={() => setEditing(false)}>
              <Text style={styles.cancel}>{t("common.cancel")}</Text>
            </Press>
          </View>
        ) : (
          <View>
            <View style={styles.card}>
              <Row label={t("auth.name")} value={user.name} />
              <Row label={t("auth.mobileLabel")} value={user.mobile} />
              <Row label={t("auth.email")} value={user.email} last />
            </View>
            <Button
              title={t("profile.edit")}
              variant="outline"
              onPress={startEdit}
              style={styles.edit}
            />
            {/* Saved devotees for pooja booking live here rather than inside the booking
                flow, so they can be managed without starting a booking. */}
            <Press style={styles.linkRow} onPress={() => navigation.navigate("MyIdentity")}>
              <Icon name="finger-print-outline" size={18} color={colors.primary} />
              <Text style={styles.linkText}>{t("kyc.identityTitle")}</Text>
              <Icon name="chevron-forward" size={18} color={colors.textMuted} />
            </Press>
            <Press style={styles.logout} onPress={confirmLogout}>
              <Icon name="log-out-outline" size={18} color={colors.danger} />
              <Text style={styles.logoutText}>{t("auth.logout")}</Text>
            </Press>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function Row({ label, value, last }) {
  if (!value) return null;
  return (
    <View style={[styles.row, last && styles.rowLast]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.cream },
  scroll: { padding: spacing.m, paddingTop: spacing.l },
  card: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#F1E3E7",
    borderRadius: radius.l,
    paddingHorizontal: spacing.m,
    ...elevation.soft,
  },
  edit: { marginTop: spacing.l },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: spacing.l,
    overflow: "hidden",
  },
  avatarText: { fontSize: 36, fontWeight: "700", color: "#FFFFFF" },
  avatarPhoto: { width: "100%", height: "100%" },
  cameraBadge: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 24,
    backgroundColor: "#FFFFFFDD",
    alignItems: "center",
    justifyContent: "center",
  },
  row: { flexDirection: "row", justifyContent: "space-between", gap: spacing.m, paddingVertical: spacing.m - 2, borderBottomWidth: 1, borderBottomColor: "#F1E3E7" },
  rowLast: { borderBottomWidth: 0 },
  rowLabel: { color: colors.textMuted, fontSize: type.body },
  rowValue: { color: colors.text, fontSize: type.body, fontWeight: "600", flexShrink: 1, textAlign: "right" },
  cancel: { color: colors.textMuted, textAlign: "center", marginTop: spacing.m, fontSize: type.body },
  // Log out is a quiet text action, not a filled danger button — a full-width scarlet
  // slab fought the maroon theme and read as the screen's primary action.
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s,
    marginTop: spacing.m,
    paddingVertical: 14,
    paddingHorizontal: spacing.m,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
    borderRadius: radius.m,
  },
  linkText: { flex: 1, fontSize: type.body, fontWeight: "600", color: colors.ink },
  logout: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.s,
    marginTop: spacing.m,
    paddingVertical: 12,
  },
  logoutText: { color: colors.danger, fontSize: type.body, fontWeight: "700" },
});
