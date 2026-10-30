import React, { useCallback, useState } from "react";
import { View, Text, Image, ScrollView, StyleSheet } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Icon from "react-native-vector-icons/Ionicons";
import Screen from "../../../../components/ui/Screen";
import Press from "../../../../components/ui/Press";
import Button from "../../../../components/ui/Button";
import { FormHeader, HeaderPill } from "../../../../components/ui/adminForm";
import { SkeletonCards } from "../../../../components/ui/Skeleton";
import EmptyState from "../../../../components/ui/EmptyState";
import { colors, spacing, radius, elevation } from "../../../../theme";
import { t } from "../../../../i18n";
import { showToast } from "../../toast";
import * as vendorsApi from "../../../../api/endpoints/vendors";

// The org-admin's Ecommerce Quick Actions tile opens this instead of the member-facing catalog,
// so the admin sees who's selling in their mart rather than shopping it. Add lands the vendor
// pending (2026-09-18) — approval stays in the Angular super-admin dashboard, no edit here yet.
export default function VendorsListScreen({ navigation, route }) {
  const orgId = route.params?.orgId;
  // The Add button is pinned outside the list, so it must clear the system nav bar itself
  // (same as ManagePrasadamScreen's footer).
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState(null);

  // useFocusEffect, not a mount-only effect — VendorForm's screen stays on the stack under this
  // one, so goBack() re-focuses this same instance without remounting it. A plain useEffect only
  // fired once and never picked up a vendor just added until the whole screen was torn down and
  // rebuilt later (e.g. leaving Ecommerce and re-entering it).
  const load = useCallback(() => {
    vendorsApi
      .list(orgId)
      .then((res) => setRows(res.data.vendors || []))
      .catch((e) => {
        setRows([]);
        showToast(e.message);
      });
  }, [orgId]);

  useFocusEffect(load);

  const kycLabel = (status) =>
    status === 1 ? t("vendors.kycVerified") : status === 2 ? t("vendors.kycRejected") : t("vendors.kycPending");

  // Approval status (Super Admin's call) takes over the pill while pending/rejected; once
  // approved, the pill reverts to the existing active/closed operational toggle -- status 2
  // here is the vendor's own Open/Closed switch (VendorDetailsScreen), not an admin block, so
  // the label says "Closed" rather than something that reads as punitive (2026-10-01 fix).
  const statusPill = (v) => {
    if (v.approval_status === 1) return { style: styles.pillPending, text: styles.pillPendingText, label: t("vendors.pendingApproval") };
    if (v.approval_status === 3) return { style: styles.pillBlocked, text: styles.pillBlockedText, label: t("vendors.rejected") };
    return v.status === 1
      ? { style: styles.pillActive, text: styles.pillActiveText, label: t("vendors.active") }
      : { style: styles.pillBlocked, text: styles.pillBlockedText, label: t("vendors.closed") };
  };

  return (
    <Screen padded={false}>
      <FormHeader
        title={t("vendors.title")}
        subtitle={t("vendors.subtitle")}
        right={
          <View style={styles.headerActions}>
            <HeaderPill
              icon="pricetag-outline"
              label={t("vendors.categories")}
              onPress={() => navigation.navigate("EcommerceCategories", { orgId })}
            />
            {/* Hidden for now (client, 2026-10-29).
            <HeaderPill
              icon="image-outline"
              label={t("vendors.banners")}
              onPress={() => navigation.navigate("EcommerceBanners", { orgId })}
            />
            */}
          </View>
        }
      />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {rows === null ? (
          <SkeletonCards rows={4} lines={2} art />
        ) : rows.length === 0 ? (
          <EmptyState icon="storefront-outline" title={t("vendors.empty")} text={t("vendors.emptySub")} />
        ) : (
          rows.map((v) => {
            const pill = statusPill(v);
            return (
              <Press
                key={v.id}
                style={styles.card}
                scale={0.98}
                onPress={() => navigation.navigate("VendorDetail", { vendor: v, orgId })}
              >
                <View style={styles.who}>
                  {v.image_url ? (
                    <Image source={{ uri: v.image_url }} style={styles.avatar} />
                  ) : (
                    <View style={[styles.avatar, styles.avatarFallback]}>
                      <Icon name="storefront-outline" size={18} color={colors.primary} />
                    </View>
                  )}
                  <View style={styles.whoText}>
                    <Text style={styles.name}>{v.business_name}</Text>
                    {!!v.category && <Text style={styles.role}>{v.category}</Text>}
                  </View>
                  <View style={[styles.pill, pill.style]}>
                    <Text style={pill.text}>{pill.label}</Text>
                  </View>
                </View>
                <View style={styles.details}>
                  {!!v.contact_name && (
                    <View style={styles.detailRow}>
                      <Icon name="person-outline" size={14} color="#7B7B7B" />
                      <Text style={styles.detailText}>{v.contact_name}</Text>
                    </View>
                  )}
                  <View style={styles.detailRow}>
                    <Icon name="call-outline" size={14} color="#7B7B7B" />
                    <Text style={styles.detailText}>{v.mobile}</Text>
                  </View>
                  {!!v.city && (
                    <View style={styles.detailRow}>
                      <Icon name="location-outline" size={14} color="#7B7B7B" />
                      <Text style={styles.detailText}>{v.city}</Text>
                    </View>
                  )}
                  <View style={styles.detailRow}>
                    <Icon name="shield-checkmark-outline" size={14} color="#7B7B7B" />
                    <Text style={styles.detailText}>{kycLabel(v.kyc_status)}</Text>
                  </View>
                  {v.approval_status === 3 && !!v.rejection_reason && (
                    <View style={styles.detailRow}>
                      <Icon name="alert-circle-outline" size={14} color="#C23B3B" />
                      <Text style={styles.detailText}>{v.rejection_reason}</Text>
                    </View>
                  )}
                </View>
              </Press>
            );
          })
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: spacing.s + insets.bottom }]}>
        <Button title={t("vendors.add")} onPress={() => navigation.navigate("VendorForm", { orgId })} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: "row", gap: 8 },
  scroll: { paddingHorizontal: 16, paddingBottom: 32, paddingTop: 4 },
  card: {
    backgroundColor: colors.bg,
    borderRadius: radius.m,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: 14,
    marginBottom: 12,
    ...elevation.soft,
  },
  who: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  avatarFallback: { backgroundColor: "#F3E7E8", alignItems: "center", justifyContent: "center" },
  whoText: { flex: 1 },
  name: { fontSize: 15, fontWeight: "700", color: colors.ink },
  role: { fontSize: 12, color: "#7B7B7B", marginTop: 2 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillActive: { backgroundColor: "#E6F4EA" },
  pillBlocked: { backgroundColor: "#FBE7E7" },
  pillPending: { backgroundColor: "#FFF1E0" },
  pillActiveText: { fontSize: 11, fontWeight: "700", color: "#1E7B34" },
  pillBlockedText: { fontSize: 11, fontWeight: "700", color: "#C23B3B" },
  pillPendingText: { fontSize: 11, fontWeight: "700", color: "#B45F06" },
  details: { gap: 6 },
  detailRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  detailText: { fontSize: 13, color: "#575757" },
  footer: {
    paddingHorizontal: spacing.m,
    paddingVertical: spacing.s,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
});
