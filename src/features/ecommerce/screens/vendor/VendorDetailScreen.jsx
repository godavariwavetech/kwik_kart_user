import React, { useCallback, useState } from "react";
import { View, Text, Image, ScrollView, StyleSheet } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import Icon from "react-native-vector-icons/Ionicons";
import Screen from "../../../../components/ui/Screen";
import Press from "../../../../components/ui/Press";
import Button from "../../../../components/ui/Button";
import EmptyState from "../../../../components/ui/EmptyState";
import SegmentedTabs from "../../../../components/ui/SegmentedTabs";
import { FormHeader, TextField, NoteCard, form } from "../../../../components/ui/adminForm";
import { colors, spacing, radius, elevation } from "../../../../theme";
import { t } from "../../../../i18n";
import { showToast } from "../../toast";
import * as vendorsApi from "../../../../api/endpoints/vendors";
import StoreCloseSheet from "../../components/StoreCloseSheet";
import useStoreSwitch from "../../useStoreSwitch";
import { sellerClosedLine } from "../../storeStatus";

const STAT_COLORS = [colors.primary, "#469839", "#E22454", "#765FD0"];

// Lakh-short ₹ amounts, same convention as AdminDashboardScreen's fmtShort.
const fmtMoney = (n) => {
  const v = Number(n || 0);
  if (v >= 100000) return `₹${(v / 100000).toFixed(v % 100000 ? 2 : 0)}L`;
  return `₹${v.toLocaleString("en-IN")}`;
};

// "09:00:00" -> "9:00 AM"
const fmtTime = (hhmmss) => {
  if (!hhmmss) return null;
  const [hStr, mStr] = String(hhmmss).split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
};

const BANK_EMPTY = { account_holder: "", account_number: "", ifsc: "", upi_id: "" };

// Vendor detail: Overview (edit + active toggle), Bank (settlement account), Orders (analytics).
// Reached by tapping a card on VendorsListScreen. `vendor` arrives as a snapshot via route
// params and is refetched on every focus so an edit made from VendorForm shows up immediately.
export default function VendorDetailScreen({ navigation, route }) {
  const orgId = route.params?.orgId;
  const [vendor, setVendor] = useState(route.params?.vendor || null);
  const [tab, setTab] = useState("overview");
  const [stats, setStats] = useState(null);
  const [bank, setBank] = useState(null);
  const [bankForm, setBankForm] = useState(BANK_EMPTY);
  const [savingBank, setSavingBank] = useState(false);

  const vendorId = route.params?.vendor?.id;

  const reload = useCallback(() => {
    if (!vendorId) return;
    vendorsApi.get(vendorId).then((r) => setVendor(r.data.vendor)).catch((e) => showToast(e.message));
    vendorsApi.analytics(vendorId).then((r) => setStats(r.data)).catch(() => {});
    vendorsApi
      .bankGet(vendorId)
      .then((r) => {
        setBank(r.data.account);
        setBankForm((cur) => ({
          ...cur,
          account_holder: r.data.account?.account_holder || "",
          ifsc: r.data.account?.ifsc || "",
          upi_id: r.data.account?.upi_id || "",
        }));
      })
      .catch(() => {});
  }, [vendorId]);

  useFocusEffect(reload);

  const kycLabel = (status) =>
    status === 1 ? t("vendors.kycVerified") : status === 2 ? t("vendors.kycRejected") : t("vendors.kycPending");

  const approvalPill = () => {
    if (!vendor) return null;
    if (vendor.approval_status === 1) return { style: styles.pillPending, text: styles.pillPendingText, label: t("vendors.pendingApproval") };
    if (vendor.approval_status === 3) return { style: styles.pillBlocked, text: styles.pillBlockedText, label: t("vendors.rejected") };
    return vendor.status === 1
      ? { style: styles.pillActive, text: styles.pillActiveText, label: t("vendors.active") }
      : { style: styles.pillBlocked, text: styles.pillBlockedText, label: t("vendors.closed") };
  };

  // Closing asks when the store opens again (2026-11-30, StoreCloseSheet); opening is immediate.
  const store = useStoreSwitch(vendor, setVendor);

  const saveBank = async () => {
    const holder = bankForm.account_holder.trim();
    const number = bankForm.account_number.trim();
    if (!holder || !number) return showToast(t("auth.fillRequired"));
    setSavingBank(true);
    try {
      await vendorsApi.bankUpsert(vendor.id, {
        account_holder: holder,
        account_number: number,
        ifsc: bankForm.ifsc.trim() || null,
        upi_id: bankForm.upi_id.trim() || null,
      });
      showToast(t("vendors.bankSaved"));
      reload();
      setBankForm((cur) => ({ ...cur, account_number: "" }));
    } catch (e) {
      showToast(e.message);
    } finally {
      setSavingBank(false);
    }
  };

  if (!vendor) return null;
  const pill = approvalPill();

  return (
    <Screen padded={false}>
      <FormHeader title={vendor.business_name} subtitle={t("vendors.detailSubtitle")} />

      <SegmentedTabs
        style={styles.tabs}
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "overview", label: t("vendors.tabOverview") },
          { key: "bank", label: t("vendors.tabBank") },
          { key: "orders", label: t("vendors.tabOrders") },
        ]}
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {tab === "overview" ? (
          <>
            <View style={styles.card}>
              <View style={styles.who}>
                {vendor.image_url ? (
                  <Image source={{ uri: vendor.image_url }} style={styles.avatar} />
                ) : (
                  <View style={[styles.avatar, styles.avatarFallback]}>
                    <Icon name="storefront-outline" size={22} color={colors.primary} />
                  </View>
                )}
                <View style={styles.whoText}>
                  <Text style={styles.name}>{vendor.business_name}</Text>
                  {!!vendor.category && <Text style={styles.role}>{vendor.category}</Text>}
                </View>
                {pill ? (
                  <View style={[styles.pill, pill.style]}>
                    <Text style={pill.text}>{pill.label}</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.details}>
                {!!vendor.contact_name && (
                  <View style={styles.detailRow}>
                    <Icon name="person-outline" size={14} color="#7B7B7B" />
                    <Text style={styles.detailText}>{vendor.contact_name}</Text>
                  </View>
                )}
                <View style={styles.detailRow}>
                  <Icon name="call-outline" size={14} color="#7B7B7B" />
                  <Text style={styles.detailText}>{vendor.mobile}</Text>
                </View>
                {!!vendor.email && (
                  <View style={styles.detailRow}>
                    <Icon name="mail-outline" size={14} color="#7B7B7B" />
                    <Text style={styles.detailText}>{vendor.email}</Text>
                  </View>
                )}
                {!!vendor.address && (
                  <View style={styles.detailRow}>
                    <Icon name="location-outline" size={14} color="#7B7B7B" />
                    <Text style={styles.detailText}>
                      {vendor.address}
                      {vendor.city ? `, ${vendor.city}` : ""}
                    </Text>
                  </View>
                )}
                {(vendor.open_time || vendor.close_time) && (
                  <View style={styles.detailRow}>
                    <Icon name="time-outline" size={14} color="#7B7B7B" />
                    <Text style={styles.detailText}>
                      {fmtTime(vendor.open_time) || "—"} – {fmtTime(vendor.close_time) || "—"}
                    </Text>
                  </View>
                )}
                <View style={styles.detailRow}>
                  <Icon name="shield-checkmark-outline" size={14} color="#7B7B7B" />
                  <Text style={styles.detailText}>{kycLabel(vendor.kyc_status)}</Text>
                </View>
                {vendor.approval_status === 3 && !!vendor.rejection_reason && (
                  <View style={styles.detailRow}>
                    <Icon name="alert-circle-outline" size={14} color="#C23B3B" />
                    <Text style={styles.detailText}>{vendor.rejection_reason}</Text>
                  </View>
                )}
              </View>

              <Press
                style={styles.editRow}
                scale={0.96}
                onPress={() => navigation.navigate("VendorForm", { orgId, vendor })}
              >
                <Icon name="create-outline" size={16} color={colors.primary} />
                <Text style={styles.editText}>{t("common.edit")}</Text>
              </Press>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>{t("vendors.activeToggleTitle")}</Text>
              {vendor.approval_status === 2 ? (
                <>
                  <Press style={styles.toggleRow} scale={0.98} onPress={store.toggle}>
                    <Icon
                      name={store.isOpen ? "toggle" : "toggle-outline"}
                      size={22}
                      color={store.isOpen ? "#1E7B34" : "#C23B3B"}
                    />
                    <Text style={styles.toggleText}>
                      {t(store.isOpen ? "vendors.active" : "vendors.closed")}
                    </Text>
                    <Text style={styles.toggleHint}>{t("vendors.activeToggleHint")}</Text>
                  </Press>
                  {!store.isOpen ? (
                    <Press style={styles.closedRow} scale={0.98} onPress={store.editReopen}>
                      <Icon name="moon-outline" size={14} color="#C23B3B" />
                      <Text style={styles.closedText}>{sellerClosedLine(vendor.reopen_at)}</Text>
                      <Text style={styles.closedChange}>Change</Text>
                    </Press>
                  ) : null}
                </>
              ) : (
                <NoteCard title={t("vendors.activeToggleLockedTitle")} body={t("vendors.activeToggleLockedBody")} />
              )}
            </View>
          </>
        ) : null}

        {tab === "bank" ? (
          <View style={styles.card}>
            {bank ? (
              <View style={styles.bankSummary}>
                <Text style={styles.bankSummaryLine}>{t("vendors.bankOnFile", { number: bank.account_number_masked })}</Text>
                <View
                  style={[
                    styles.pill,
                    bank.verification_status === 1
                      ? styles.pillActive
                      : bank.verification_status === 2
                        ? styles.pillBlocked
                        : styles.pillPending,
                  ]}
                >
                  <Text
                    style={
                      bank.verification_status === 1
                        ? styles.pillActiveText
                        : bank.verification_status === 2
                          ? styles.pillBlockedText
                          : styles.pillPendingText
                    }
                  >
                    {t(
                      bank.verification_status === 1
                        ? "vendors.bankVerified"
                        : bank.verification_status === 2
                          ? "vendors.bankFailed"
                          : "vendors.bankPending",
                    )}
                  </Text>
                </View>
              </View>
            ) : null}

            <TextField
              label={t("vendors.bankHolder")}
              required
              value={bankForm.account_holder}
              onChangeText={(v) => setBankForm((cur) => ({ ...cur, account_holder: v }))}
              placeholder={t("vendors.bankHolderPh")}
              maxLength={150}
            />
            <TextField
              label={t("vendors.bankNumber")}
              required
              value={bankForm.account_number}
              onChangeText={(v) => setBankForm((cur) => ({ ...cur, account_number: v.replace(/[^0-9]/g, "") }))}
              placeholder={bank ? t("vendors.bankNumberPhExisting") : t("vendors.bankNumberPh")}
              keyboardType="number-pad"
              maxLength={20}
            />
            <TextField
              label={t("vendors.bankIfsc")}
              value={bankForm.ifsc}
              onChangeText={(v) => setBankForm((cur) => ({ ...cur, ifsc: v.toUpperCase() }))}
              placeholder={t("vendors.bankIfscPh")}
              autoCapitalize="characters"
              maxLength={15}
            />
            <TextField
              label={t("vendors.bankUpi")}
              value={bankForm.upi_id}
              onChangeText={(v) => setBankForm((cur) => ({ ...cur, upi_id: v }))}
              placeholder={t("vendors.bankUpiPh")}
              autoCapitalize="none"
              maxLength={100}
            />

            <NoteCard title={t("createEvent.noteTitle")} body={t("vendors.bankNote")} />

            <Button
              title={savingBank ? t("common.saving") : t("common.save")}
              onPress={saveBank}
              disabled={savingBank}
              style={form.cta}
            />
          </View>
        ) : null}

        {tab === "orders" ? (
          stats && stats.total_orders === 0 ? (
            <EmptyState icon="receipt-outline" title={t("vendors.ordersEmptyTitle")} text={t("vendors.ordersEmptyText")} />
          ) : (
            <View style={styles.statsRow}>
              {[
                { label: t("vendors.statTotal"), value: stats?.total_orders ?? "—", icon: "receipt-outline" },
                { label: t("vendors.statDelivered"), value: stats?.delivered ?? "—", icon: "checkmark-done-outline" },
                { label: t("vendors.statCancelled"), value: stats?.cancelled ?? "—", icon: "close-circle-outline" },
                { label: t("vendors.statRevenue"), value: fmtMoney(stats?.revenue), icon: "cash-outline" },
              ].map((s, i) => (
                <View key={s.label} style={styles.statCard}>
                  <View style={[styles.statDisc, { backgroundColor: STAT_COLORS[i] }]}>
                    <Icon name={s.icon} size={20} color="#FFFFFF" />
                  </View>
                  <Text style={styles.statValue} numberOfLines={1}>
                    {s.value}
                  </Text>
                  <Text style={styles.statLabel} numberOfLines={1}>
                    {s.label}
                  </Text>
                </View>
              ))}
            </View>
          )
        ) : null}
      </ScrollView>
      <StoreCloseSheet {...store.sheetProps} color="#1E7B34" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { marginHorizontal: 16 },
  scroll: { paddingHorizontal: 16, paddingBottom: 32, paddingTop: 4, gap: 12 },
  card: {
    backgroundColor: colors.bg,
    borderRadius: radius.m,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: 14,
    marginBottom: 12,
    gap: 10,
    ...elevation.soft,
  },
  who: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  avatarFallback: { backgroundColor: "#F3E7E8", alignItems: "center", justifyContent: "center" },
  whoText: { flex: 1 },
  name: { fontSize: 16, fontWeight: "700", color: colors.ink },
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
  detailText: { fontSize: 13, color: "#575757", flexShrink: 1 },
  editRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
    paddingTop: 10,
    marginTop: 2,
  },
  editText: { fontSize: 13, fontWeight: "600", color: colors.primary },
  sectionTitle: { fontSize: 14, fontWeight: "700", color: colors.ink },
  toggleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  toggleText: { fontSize: 14, fontWeight: "700", color: colors.text },
  toggleHint: { fontSize: 11, color: "#7B7B7B", flex: 1, textAlign: "right" },
  closedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
    backgroundColor: "#FBE7E7",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  closedText: { flex: 1, fontSize: 12, fontWeight: "600", color: "#C23B3B" },
  closedChange: { fontSize: 12, fontWeight: "700", color: "#1E7B34" },
  bankSummary: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  bankSummaryLine: { fontSize: 13, color: colors.text, fontWeight: "600" },
  statsRow: { flexDirection: "row", gap: 12 },
  statCard: {
    flex: 1,
    alignItems: "center",
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.s,
    paddingVertical: 8,
    paddingHorizontal: 6,
    gap: 4,
    ...elevation.soft,
  },
  statDisc: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  statValue: { fontSize: 14, fontWeight: "700", color: "#8A0F14" },
  statLabel: { fontSize: 10, color: "#444444" },
});
