import React, { useCallback, useState } from "react";
import {
  ScrollView,
  View,
  Text,
  Image,
  FlatList,
  Linking,
  StyleSheet,
} from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { useFocusEffect } from "@react-navigation/native";
import { useDispatch, useSelector } from "react-redux";
import Icon from "react-native-vector-icons/Ionicons";
import CurvedScreenHeader from "../../../components/ui/CurvedScreenHeader";
import Skeleton, { SkeletonList } from "../../../components/ui/Skeleton";
import Button from "../../../components/ui/Button";
import Press from "../../../components/ui/Press";
import SectionHeading from "../../../components/ui/SectionHeading";
import { ORG_TYPES } from "../components/OrgCard";
import { colors, spacing, type, radius, elevation } from "../../../theme";
import { t } from "../../../i18n";
import { showToast, confirm } from "../../../utils/toast";
import * as orgsApi from "../../../api/endpoints/orgs";
import * as eventsApi from "../../../api/endpoints/events";
import { clearActiveEvent, setActiveOrg } from "../../../store/slices/authSlice";
import { EVENTS_ENABLED, MART_ORG_TYPE } from "../../../config/config";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function OrgDetailsScreen({ route, navigation }) {
  const { orgId } = route.params;
  const dispatch = useDispatch();
  const activeEventId = useSelector((s) => s.auth.activeEventId);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await orgsApi.getOrg(orgId);
      setData(res.data);
    } catch (e) {
      showToast(e.message);
    }
  }, [orgId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!data) {
    return (
      <View style={styles.root}>
        {/* Name is not known until the fetch lands — back arrow only. */}
        <CurvedScreenHeader title="" />
        <View style={styles.loading}>
          <Skeleton width="100%" height={120} radius={12} />
          <SkeletonList rows={3} height={56} />
        </View>
      </View>
    );
  }
  const { org, timings, gallery, daily_darshan, member_count, membership, is_saved } = data;
  const mStatus = membership?.status; // 1 pending, 2 member

  const act = async (fn, refresh = true) => {
    setBusy(true);
    try {
      await fn();
      if (refresh) await load();
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(false);
    }
  };

  // A direct join (join_type 1) into a Super Mart org completes the mart onboarding flow —
  // hand off to the success screen and make it the active mart, same as CreateYourStore does
  // on its own success path. A request-to-join (pending approval) or a non-mart org falls
  // back to the plain reload every other membership action here uses.
  const join = async () => {
    setBusy(true);
    try {
      await orgsApi.joinOrg(orgId);
      if (org.org_type === MART_ORG_TYPE && org.join_type === 1) {
        dispatch(setActiveOrg(orgId));
        navigation.replace("SuccessFullyJoined", { org });
        return;
      }
      await load();
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(false);
    }
  };

  // Leaving drops the user out of the org's events server-side, so an active event
  // belonging to this org is no longer theirs to sit in. Clear it here rather than
  // waiting for the hub's next fetch to fail — otherwise Home still renders the org
  // they just left until something forces a refresh.
  const leave = () =>
    act(async () => {
      await orgsApi.leaveOrg(orgId);
      if (!activeEventId) return;
      const mine = await eventsApi.myEvents();
      const stillMine = (mine.data || []).some((e) => e.id === activeEventId);
      if (!stillMine) dispatch(clearActiveEvent());
    });

  const joinLabel = org.join_type === 1 ? t("orgs.join") : t("orgs.requestToJoin");
  // Leaving is destructive, so it reads as a quiet bordered button rather than a filled
  // maroon CTA — the filled treatment is reserved for joining.
  const membershipAction =
    mStatus === 2 ? (
      <Button
        title={t("orgs.leave")}
        variant="outline"
        loading={busy}
        style={styles.leaveBtn}
        textStyle={styles.leaveLabel}
        onPress={async () => {
          if (await confirm({
            message: t("orgs.leaveConfirm"),
            confirmText: t("orgs.leave"),
            destructive: true,
          })) leave();
        }}
      />
    ) : mStatus === 1 ? (
      <Button
        title={t("orgs.cancelRequest")}
        variant="outline"
        loading={busy}
        style={styles.leaveBtn}
        textStyle={styles.leaveLabel}
        onPress={() => act(() => orgsApi.leaveOrg(orgId))}
      />
    ) : (
      <Button title={joinLabel} loading={busy} onPress={join} />
    );

  return (
    <View style={styles.root}>
      <CurvedScreenHeader title={org.org_name} />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {org.banner_image ? <Image source={{ uri: org.banner_image }} style={styles.banner} /> : null}
        <View style={styles.card}>
          <View style={styles.identityRow}>
            <View style={styles.logo}>
              <Text style={styles.initial}>{(org.org_name || "?").charAt(0).toUpperCase()}</Text>
            </View>
            <View style={styles.identityText}>
              <Text style={styles.orgName} numberOfLines={2}>
                {org.org_name}
              </Text>
              <Text style={styles.meta}>
                {ORG_TYPES[org.org_type]} · {t("orgs.members", { count: member_count })}
              </Text>
              <View style={styles.chipRow}>
                {mStatus === 2 ? (
                  <View style={styles.chip}>
                    <Text style={styles.chipText}>{t("orgs.member")}</Text>
                  </View>
                ) : null}
                {org.is_verified ? (
                  <View style={styles.chipVerified}>
                    <Icon name="checkmark-circle" size={12} color={colors.success} />
                    <Text style={styles.chipVerifiedText}>{t("orgs.verified")}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>
          <View style={styles.actions}>
            <View style={{ flex: 1 }}>{membershipAction}</View>
            <Press
              style={styles.saveBtn}
              scale={0.9}
              onPress={() => act(() => (is_saved ? orgsApi.unsaveOrg(orgId) : orgsApi.saveOrg(orgId)))}
            >
              {/* Keyed on is_saved so the icon remounts and pops each time it flips —
                  saving an org should feel like something happened. */}
              <Animated.View key={String(is_saved)} entering={ZoomIn.springify().damping(10)}>
                <Icon name={is_saved ? "heart" : "heart-outline"} size={22} color={colors.primary} />
              </Animated.View>
            </Press>
          </View>
        </View>

        <View style={styles.sections}>
          {EVENTS_ENABLED && (
            <Press
              style={styles.eventsRow}
              scale={0.98}
              onPress={() => navigation.navigate("OrgEvents", { orgId, orgName: org.org_name })}
            >
              <Icon name="calendar" size={20} color={colors.primary} />
              <Text style={styles.eventsText}>{t("orgs.events")}</Text>
              <Icon name="chevron-forward" size={18} color={colors.textMuted} />
            </Press>
          )}
          {org.about ? (
            <View>
              <SectionHeading title={t("orgs.about")} style={styles.sectionHead} />
              <Text style={styles.body}>{org.about}</Text>
            </View>
          ) : null}
          {timings.length > 0 && (
            <View>
              <SectionHeading title={t("orgs.timings")} style={styles.sectionHead} />
              {timings.map((tm, i) => (
                <Text key={String(i)} style={styles.body}>
                  {tm.label || (tm.day_of_week != null ? DAYS[tm.day_of_week] : "")} · {tm.open_time}–{tm.close_time}
                </Text>
              ))}
            </View>
          )}
          {daily_darshan.length > 0 && (
            <View>
              <SectionHeading title={t("orgs.dailyDarshan")} style={styles.sectionHead} />
              <FlatList
                horizontal
                showsHorizontalScrollIndicator={false}
                data={daily_darshan}
                keyExtractor={(item, i) => String(i)}
                renderItem={({ item }) => (
                  <Image source={{ uri: item.thumbnail_url || item.media_url }} style={styles.thumb} />
                )}
              />
            </View>
          )}
          {gallery.length > 0 && (
            <View>
              <SectionHeading title={t("orgs.gallery")} style={styles.sectionHead} />
              <FlatList
                horizontal
                showsHorizontalScrollIndicator={false}
                data={gallery}
                keyExtractor={(item, i) => String(i)}
                renderItem={({ item }) => (
                  <Image source={{ uri: item.thumbnail_url || item.media_url }} style={styles.thumb} />
                )}
              />
            </View>
          )}
          {(org.contact_number || org.contact_email || org.address) && (
            <View>
              <SectionHeading title={t("orgs.contact")} style={styles.sectionHead} />
              {org.address ? <Text style={styles.body}>{org.address}</Text> : null}
              {org.contact_number ? (
                <Text style={styles.link} onPress={() => Linking.openURL(`tel:${org.contact_number}`)}>
                  {org.contact_number}
                </Text>
              ) : null}
              {org.contact_email ? (
                <Text style={styles.link} onPress={() => Linking.openURL(`mailto:${org.contact_email}`)}>
                  {org.contact_email}
                </Text>
              ) : null}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.cream },
  loading: { padding: spacing.m, gap: spacing.m },
  scroll: { paddingBottom: spacing.l },
  banner: { width: "100%", height: 160, backgroundColor: colors.border },

  card: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EFE9E0",
    borderRadius: radius.l,
    margin: spacing.m,
    padding: spacing.m,
    gap: spacing.m,
    ...elevation.soft,
  },
  identityRow: { flexDirection: "row", gap: spacing.m, alignItems: "center" },
  logo: {
    width: 56,
    height: 56,
    borderRadius: radius.m,
    backgroundColor: "#F3E7E8",
    alignItems: "center",
    justifyContent: "center",
  },
  initial: { fontSize: 24, fontWeight: "700", color: colors.primary },
  identityText: { flex: 1, gap: 3 },
  orgName: { fontSize: type.title, fontWeight: "700", color: colors.text },
  meta: { fontSize: type.small, color: colors.textMuted },
  chipRow: { flexDirection: "row", gap: spacing.s, marginTop: 4, flexWrap: "wrap" },
  chip: { backgroundColor: "#F3E7E8", borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  chipText: { fontSize: 10, fontWeight: "700", color: colors.primary },
  chipVerified: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#E7F3E9",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  chipVerifiedText: { fontSize: 10, fontWeight: "700", color: colors.success },

  actions: { flexDirection: "row", alignItems: "center", gap: spacing.m },
  leaveBtn: { borderColor: "#D6C9C9", backgroundColor: "#FFFFFF" },
  leaveLabel: { color: colors.textMuted },
  saveBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.m,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#EFE9E0",
    alignItems: "center",
    justifyContent: "center",
  },

  sections: { paddingHorizontal: spacing.m },
  eventsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.s,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EFE9E0",
    borderRadius: radius.m,
    padding: spacing.m,
    overflow: "hidden",
    ...elevation.soft,
  },
  eventsText: { flex: 1, fontSize: type.body, fontWeight: "600", color: colors.text },
  sectionHead: { marginTop: spacing.l },
  body: { fontSize: type.body, color: colors.text, lineHeight: 22 },
  link: { fontSize: type.body, color: colors.primary, marginTop: spacing.xs },
  thumb: { width: 120, height: 90, borderRadius: radius.s, marginRight: spacing.s, backgroundColor: colors.border },
});
