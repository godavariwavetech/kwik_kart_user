// Shared exhibition link with more than one Fashion Contest (2027-01): the person picks the contest
// they came for. A single contest never reaches this screen -- the link opens its details directly
// (RootNavigator, pendingInvite). Choosing a row opens that contest's details with joinFirst, so the
// normal public / private / invite-only membership flow runs from there.
import React from "react";
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Image, StatusBar } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Icon from "react-native-vector-icons/Ionicons";
import { ECOM } from "../../../palette";
import { resolveImage } from "../../../imageUrl";

const ACCESS_LABEL = { public: "Public", private: "Private", invite_only: "Invite only" };

export default function ExhibitionContestPickerScreen({ navigation, route }) {
  const { exhibition, contests = [], invalid = false, code } = route?.params || {};
  // Same destination as a single-contest link (openExhibitionContest in lib/inviteResolve.js).
  const open = (c) => navigation.replace("DiscoverContestDetail", { id: c.id, autoJoin: true, code });

  return (
    <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
      <StatusBar barStyle="dark-content" backgroundColor={ECOM.bg} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="Back">
          <Icon name="chevron-back" size={24} color={ECOM.ink} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>Fashion Contests</Text>
          <Text style={styles.title} numberOfLines={1}>{exhibition?.title || "Exhibition"}</Text>
        </View>
      </View>
      <FlatList
        data={contests}
        keyExtractor={(c) => String(c.id)}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Icon name="trophy-outline" size={36} color={ECOM.accentDark} />
            <Text style={styles.emptyTitle}>{invalid ? "Link not valid" : "No Fashion Contest yet"}</Text>
            <Text style={styles.emptyText}>
              {invalid ? "This exhibition link has expired or is no longer open. Ask the organiser for a new link." : "This exhibition has no open contest right now. Check back later."}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} activeOpacity={0.88} onPress={() => open(item)} accessibilityRole="button">
            {item.banner_image ? (
              <Image source={{ uri: resolveImage(item.banner_image) }} style={styles.thumb} />
            ) : (
              <View style={[styles.thumb, styles.thumbBlank]}><Icon name="trophy-outline" size={22} color={ECOM.primary} /></View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle} numberOfLines={2}>{item.title}</Text>
              <Text style={styles.cardSub}>{ACCESS_LABEL[item.access_type] || "Public"}</Text>
            </View>
            <Icon name="chevron-forward" size={18} color={ECOM.accentDark} />
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ECOM.bg },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  eyebrow: { fontSize: 12, color: ECOM.accentDark, fontWeight: "700" },
  title: { fontSize: 18, fontWeight: "800", color: ECOM.ink },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  card: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#FFFFFF", borderRadius: 16, padding: 12, borderWidth: 1, borderColor: ECOM.mint },
  thumb: { width: 56, height: 56, borderRadius: 12 },
  thumbBlank: { backgroundColor: ECOM.primarySoft, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontSize: 15, fontWeight: "800", color: ECOM.ink },
  cardSub: { fontSize: 12.5, color: ECOM.accentDark, marginTop: 2 },
  empty: { alignItems: "center", paddingTop: 60, gap: 8, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 16, fontWeight: "800", color: ECOM.ink },
  emptyText: { fontSize: 13, color: ECOM.accentDark, textAlign: "center" },
});
