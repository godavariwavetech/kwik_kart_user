import React, { useCallback, useState } from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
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
import * as categoriesApi from "../../../api/endpoints/ecommerceCategories";

// Org-admin's own category list for their Ecommerce module — feeds the dropdown on
// VendorFormScreen's category field. Same list+form split as ManageTeamsScreen, minus the
// member sub-flow (a category is just a name).
export default function EcommerceCategoriesScreen({ navigation, route }) {
  const orgId = route.params?.orgId;
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    if (!orgId) return;
    setLoading(true);
    categoriesApi
      .list(orgId)
      .then((r) => setRows(r.data.categories || []))
      .catch((e) => showToast(e.message))
      .finally(() => setLoading(false));
  }, [orgId]);

  useFocusEffect(load);

  const remove = async (category) => {
    if (
      !(await confirm({
        title: t("ecommerceCategories.confirmDelete"),
        message: t("ecommerceCategories.confirmDeleteText"),
        confirmText: t("common.delete"),
        destructive: true,
      }))
    )
      return;
    try {
      await categoriesApi.remove(category.id);
      load();
    } catch (e) {
      showToast(e.message);
    }
  };

  const openForm = (category) => navigation.navigate("EcommerceCategoryForm", { orgId, category });

  return (
    <Screen padded={false} edges={["top"]}>
      <FormHeader title={t("ecommerceCategories.title")} subtitle={t("ecommerceCategories.subtitle")} />

      <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        {loading && !rows.length ? (
          <SkeletonCards rows={3} lines={1} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon="pricetag-outline"
            title={t("ecommerceCategories.emptyTitle")}
            text={t("ecommerceCategories.emptyText")}
          />
        ) : (
          rows.map((category) => (
            <View key={category.id} style={styles.card}>
              <Text style={styles.name}>{category.name}</Text>
              <View style={styles.actions}>
                <Press style={styles.action} scale={0.96} borderless onPress={() => openForm(category)}>
                  <Icon name="create-outline" size={16} color={colors.primary} />
                  <Text style={styles.actionText}>{t("common.edit")}</Text>
                </Press>
                <Press style={styles.action} scale={0.96} borderless onPress={() => remove(category)}>
                  <Icon name="trash-outline" size={16} color={colors.danger} />
                  <Text style={[styles.actionText, { color: colors.danger }]}>{t("common.delete")}</Text>
                </Press>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.s }]}>
        <Button title={t("ecommerceCategories.add")} onPress={() => openForm(null)} />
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
  name: { fontSize: 15, fontWeight: "700", color: colors.text },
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
