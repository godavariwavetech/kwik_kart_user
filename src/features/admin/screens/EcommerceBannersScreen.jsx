import React, { useCallback, useState } from "react";
import { View, Text, Image, ScrollView, StyleSheet, Switch } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Icon from "react-native-vector-icons/Ionicons";
import Screen from "../../../components/ui/Screen";
import Press from "../../../components/ui/Press";
import Button from "../../../components/ui/Button";
import EmptyState from "../../../components/ui/EmptyState";
import { SkeletonCards } from "../../../components/ui/Skeleton";
import { FormHeader } from "../../../components/ui/adminForm";
import { colors, spacing, radius, elevation } from "../../../theme";
import { t } from "../../../i18n";
import { showToast, confirm } from "../../../utils/toast";
import * as bannersApi from "../../../api/endpoints/ecommerceBanners";

// Org-admin's banner list for their Ecommerce section, with the Active switch that decides
// whether shoppers see each one (the store reads only is_active = 1, same as ManageBanners.jsx).
// Same list+form split as EcommerceCategoriesScreen/ManageTeamsScreen.
export default function EcommerceBannersScreen({ navigation, route }) {
  const orgId = route.params?.orgId;
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState(null);

  const load = useCallback(() => {
    if (!orgId) return;
    setLoading(true);
    bannersApi
      .list(orgId)
      .then((r) => setRows(r.data.banners || []))
      .catch((e) => showToast(e.message))
      .finally(() => setLoading(false));
  }, [orgId]);

  useFocusEffect(load);

  const remove = async (banner) => {
    if (
      !(await confirm({
        title: t("ecommerceBanners.confirmDelete"),
        message: t("ecommerceBanners.confirmDeleteText"),
        confirmText: t("common.delete"),
        destructive: true,
      }))
    )
      return;
    try {
      await bannersApi.remove(banner.id);
      load();
    } catch (e) {
      showToast(e.message);
    }
  };

  // Optimistic: the switch moves at once and snaps back if the server refuses. Only is_active is
  // sent, so the image and title are untouched.
  const toggleActive = async (banner) => {
    const next = banner.is_active ? 0 : 1;
    setTogglingId(banner.id);
    setRows((prev) => prev.map((b) => (b.id === banner.id ? { ...b, is_active: next } : b)));
    try {
      await bannersApi.update(banner.id, { is_active: !!next });
      showToast(next ? t("ecommerceBanners.nowActive") : t("ecommerceBanners.nowInactive"));
    } catch (e) {
      setRows((prev) => prev.map((b) => (b.id === banner.id ? { ...b, is_active: banner.is_active } : b)));
      showToast(e.message);
    } finally {
      setTogglingId(null);
    }
  };

  const openForm = (banner) => navigation.navigate("EcommerceBannerForm", { orgId, banner });

  return (
    <Screen padded={false} edges={["top"]}>
      <FormHeader title={t("ecommerceBanners.title")} subtitle={t("ecommerceBanners.subtitle")} />

      <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        {loading && !rows.length ? (
          <SkeletonCards rows={2} lines={2} art />
        ) : rows.length === 0 ? (
          <EmptyState
            icon="image-outline"
            title={t("ecommerceBanners.emptyTitle")}
            text={t("ecommerceBanners.emptyText")}
          />
        ) : (
          rows.map((banner) => (
            <View key={banner.id} style={styles.card}>
              <Image
                source={{ uri: banner.banner_image }}
                style={[styles.thumb, !banner.is_active && styles.thumbInactive]}
              />
              <View style={styles.body}>
                <View style={styles.titleRow}>
                  <View style={styles.titleCol}>
                    <Text style={styles.name} numberOfLines={1}>
                      {banner.title || t("ecommerceBanners.untitled")}
                    </Text>
                    <View style={[styles.badge, banner.is_active ? styles.badgeOn : styles.badgeOff]}>
                      <Text style={[styles.badgeText, { color: banner.is_active ? colors.success : colors.danger }]}>
                        {banner.is_active ? t("ecommerceBanners.active") : t("ecommerceBanners.inactive")}
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={!!banner.is_active}
                    onValueChange={() => toggleActive(banner)}
                    disabled={togglingId === banner.id}
                    trackColor={{ false: "#E0E0E0", true: "#BBF7D0" }}
                    thumbColor={banner.is_active ? colors.success : "#9E9E9E"}
                  />
                </View>
                <View style={styles.actions}>
                  <Press style={styles.action} scale={0.96} borderless onPress={() => openForm(banner)}>
                    <Icon name="create-outline" size={16} color={colors.primary} />
                    <Text style={styles.actionText}>{t("common.edit")}</Text>
                  </Press>
                  <Press style={styles.action} scale={0.96} borderless onPress={() => remove(banner)}>
                    <Icon name="trash-outline" size={16} color={colors.danger} />
                    <Text style={[styles.actionText, { color: colors.danger }]}>{t("common.delete")}</Text>
                  </Press>
                </View>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.s }]}>
        <Button title={t("ecommerceBanners.add")} onPress={() => openForm(null)} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.m, gap: spacing.m },
  card: {
    backgroundColor: colors.bg,
    borderRadius: radius.m,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: spacing.m,
    gap: spacing.s,
    ...elevation.soft,
  },
  thumb: { width: "100%", height: 120, borderRadius: radius.s, backgroundColor: colors.hairline },
  thumbInactive: { opacity: 0.45 },
  body: { gap: spacing.s },
  titleRow: { flexDirection: "row", alignItems: "center", gap: spacing.s },
  titleCol: { flex: 1, gap: 6 },
  name: { fontSize: 15, fontWeight: "700", color: colors.text },
  badge: { alignSelf: "flex-start", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  badgeOn: { backgroundColor: "#EAF7EB" },
  badgeOff: { backgroundColor: "#FEECEC" },
  badgeText: { fontSize: 11, fontWeight: "700" },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.m,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
    paddingTop: spacing.s,
  },
  action: { flexDirection: "row", alignItems: "center", gap: 6 },
  actionText: { fontSize: 13, fontWeight: "600", color: colors.primary },
  footer: {
    paddingHorizontal: spacing.m,
    paddingTop: spacing.s,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
    backgroundColor: colors.bg,
  },
});
