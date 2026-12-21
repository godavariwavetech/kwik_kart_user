import React, { useEffect, useRef, useState } from "react";
import { View, Text, FlatList, TextInput, StyleSheet } from "react-native";
import Screen from "../../../components/ui/Screen";
import Press from "../../../components/ui/Press";
import EmptyState from "../../../components/ui/EmptyState";
import { SkeletonCards, SkeletonHeading } from "../../../components/ui/Skeleton";
import OrgCard, { ORG_TYPES } from "../components/OrgCard";
import { colors, spacing, type, radius } from "../../../theme";
import { t } from "../../../i18n";
import { showToast } from "../../../utils/toast";
import * as orgsApi from "../../../api/endpoints/orgs";

const LIMIT = 20;

export default function OrgSearchScreen({ navigation, route }) {
  const [q, setQ] = useState("");
  const [focused, setFocused] = useState(false);
  // Pre-selected by callers scoped to one org type (e.g. SwitchOrganization's mart-only
  // "Join Another Organization"/"Explore Nearby Stores" tiles) — still a normal, changeable
  // chip once here, not a hard lock.
  const [orgType, setOrgType] = useState(route?.params?.orgType ?? null);
  // null while the (debounced) search is in flight — otherwise every keystroke flashed
  // "No results" before the response came back.
  const [orgs, setOrgs] = useState(null);
  const [page, setPage] = useState(1);
  const [done, setDone] = useState(false);
  const debounce = useRef(null);

  const fetchPage = async (nextPage, reset) => {
    if (reset) setOrgs(null);
    try {
      const params = { page: nextPage, limit: LIMIT };
      if (q.trim()) params.q = q.trim();
      if (orgType) params.org_type = orgType;
      const res = await orgsApi.searchOrgs(params);
      const rows = res.data.orgs;
      setOrgs(reset ? rows : (prev) => [...(prev || []), ...rows]);
      setPage(nextPage);
      setDone(rows.length < LIMIT);
    } catch (e) {
      showToast(e.message);
      setOrgs((prev) => prev || []);
    }
  };

  useEffect(() => {
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => fetchPage(1, true), 400);
    return () => clearTimeout(debounce.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, orgType]);

  return (
    <Screen title={t("orgs.searchTitle")} back padded={false}>
      <View style={{ paddingHorizontal: spacing.m }}>
        <TextInput
          style={[styles.input, focused && styles.inputFocused]}
          placeholder={t("home.searchPlaceholder")}
          placeholderTextColor={colors.textMuted}
          value={q}
          onChangeText={setQ}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoFocus
        />
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={Object.entries(ORG_TYPES)}
          keyExtractor={([k]) => k}
          style={{ marginBottom: spacing.m, flexGrow: 0 }}
          renderItem={({ item: [value, label] }) => {
            const v = Number(value);
            const on = orgType === v;
            return (
              <Press
                style={[styles.chip, on && styles.chipOn]}
                scale={0.94}
                onPress={() => setOrgType(on ? null : v)}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
              </Press>
            );
          }}
        />
      </View>
      <FlatList
        data={orgs}
        keyExtractor={(o) => String(o.id)}
        contentContainerStyle={{ paddingHorizontal: spacing.m }}
        renderItem={({ item, index }) => (
          <OrgCard
            org={item}
            index={index}
            onPress={() => navigation.navigate("OrgDetails", { orgId: item.id })}
          />
        )}
        onEndReached={() => !done && fetchPage(page + 1, false)}
        onEndReachedThreshold={0.4}
        ListEmptyComponent={
          orgs === null ? (
            <>
              <SkeletonHeading />
              <SkeletonCards rows={5} lines={2} art actions={false} style={styles.loaderList} />
            </>
          ) : (
            <EmptyState text={t("orgs.noResults")} />
          )
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  // The skeleton heading above already provides the gap SkeletonList would add.
  loaderList: { paddingTop: 0 },
  input: {
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.s,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: type.body,
    color: colors.text,
    marginBottom: spacing.m,
  },
  inputFocused: { borderColor: colors.primary },
  chip: {
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginRight: spacing.s,
    overflow: "hidden",
  },
  chipOn: { borderColor: colors.primary, backgroundColor: "#F4ECDD" },
  chipText: { color: colors.text, fontSize: type.small },
  chipTextOn: { color: colors.primary, fontWeight: "600" },
});
