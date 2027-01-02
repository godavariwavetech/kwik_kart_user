// Shown after a vote cast from a shared voting link (2027-01). Celebrates the vote, then invites the
// person into the contest they just saw. The CTA opens that exact contest: the Discover contest screen
// for an exhibition contest (it carries the public / private / invite-only steps), the store's Fashion
// Contest screen otherwise.
import React, { useEffect, useRef } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Animated, Easing, StatusBar } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CommonActions } from "@react-navigation/native";
import Icon from "react-native-vector-icons/Ionicons";
import { ECOM } from "../../palette";

const CONFETTI = [
  { x: -120, y: -150, color: "#BD96A1", delay: 0 },
  { x: -70, y: -190, color: "#D8B77A", delay: 90 },
  { x: -10, y: -210, color: "#641E32", delay: 180 },
  { x: 60, y: -185, color: "#8C5A69", delay: 60 },
  { x: 120, y: -150, color: "#D8B77A", delay: 140 },
  { x: -150, y: -70, color: "#8C5A69", delay: 220 },
  { x: 150, y: -60, color: "#BD96A1", delay: 30 },
  { x: -95, y: -30, color: "#D8B77A", delay: 260 },
  { x: 100, y: -25, color: "#641E32", delay: 120 },
];

export default function ContestVoteSuccessScreen({ navigation, route }) {
  const { contestId, orgId, exhibitionId, contestTitle, storeName, votes } = route?.params || {};

  const badge = useRef(new Animated.Value(0)).current;       // check badge scale
  const fade = useRef(new Animated.Value(0)).current;        // text + buttons
  const pieces = useRef(CONFETTI.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    Animated.spring(badge, { toValue: 1, friction: 5, tension: 70, useNativeDriver: true }).start();
    Animated.timing(fade, { toValue: 1, duration: 450, delay: 350, useNativeDriver: true }).start();
    // Confetti bursts out once, then rests at its end position.
    Animated.stagger(40, pieces.map((v, i) => Animated.timing(v, {
      toValue: 1, duration: 900, delay: CONFETTI[i].delay, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    }))).start();
  }, [badge, fade, pieces]);

  const participate = () => {
    if (!contestId) return navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: "Ecommerce" }] }));
    if (exhibitionId) return navigation.replace("DiscoverContestDetail", { id: contestId, autoJoin: true });
    navigation.replace("UserFashionContestDetail", { orgId, id: contestId, joinFirst: true });
  };
  const notNow = () => {
    if (exhibitionId) return navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: "ExhibitionHome", params: { exhibitionId } }] }));
    navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: "Ecommerce" }] }));
  };

  return (
    <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
      <StatusBar barStyle="dark-content" backgroundColor={ECOM.bg} />
      <View style={styles.center}>
        <View style={styles.burst}>
          {CONFETTI.map((p, i) => (
            <Animated.View
              key={i}
              style={[styles.piece, { backgroundColor: p.color, opacity: pieces[i], transform: [
                { translateX: pieces[i].interpolate({ inputRange: [0, 1], outputRange: [0, p.x] }) },
                { translateY: pieces[i].interpolate({ inputRange: [0, 1], outputRange: [0, p.y] }) },
                { rotate: pieces[i].interpolate({ inputRange: [0, 1], outputRange: ["0deg", "220deg"] }) },
              ] }]}
            />
          ))}
          <Animated.View style={[styles.badge, { transform: [{ scale: badge }] }]}>
            <Icon name="checkmark" size={56} color="#FFFFFF" />
          </Animated.View>
        </View>

        <Animated.View style={[styles.textBlock, { opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>
          <Text style={styles.title}>Vote Submitted Successfully!</Text>
          {contestTitle ? <Text style={styles.contest} numberOfLines={2}>{contestTitle}</Text> : null}
          {storeName ? <Text style={styles.sub}>{storeName}{votes ? ` · ${votes} vote${votes === 1 ? "" : "s"} so far` : ""}</Text> : null}
          <Text style={styles.ask}>Want to participate in this contest and win exciting prizes?</Text>
        </Animated.View>
      </View>

      <Animated.View style={[styles.actions, { opacity: fade }]}>
        <TouchableOpacity style={styles.cta} activeOpacity={0.88} onPress={participate} accessibilityRole="button">
          <Icon name="trophy-outline" size={18} color="#FFFFFF" />
          <Text style={styles.ctaText}>Participate in Contest</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={notNow} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button">
          <Text style={styles.later}>Not now</Text>
        </TouchableOpacity>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ECOM.bg, justifyContent: "space-between" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28 },
  burst: { width: 220, height: 220, alignItems: "center", justifyContent: "center" },
  piece: { position: "absolute", width: 10, height: 14, borderRadius: 3 },
  badge: { width: 120, height: 120, borderRadius: 60, backgroundColor: ECOM.primary, alignItems: "center", justifyContent: "center", shadowColor: ECOM.primary, shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  textBlock: { alignItems: "center", marginTop: 12, gap: 8 },
  title: { fontSize: 24, fontWeight: "800", color: ECOM.ink, textAlign: "center" },
  contest: { fontSize: 16, fontWeight: "700", color: ECOM.primary, textAlign: "center" },
  sub: { fontSize: 13.5, color: ECOM.accentDark, textAlign: "center" },
  ask: { fontSize: 15, color: ECOM.ink, textAlign: "center", marginTop: 10, lineHeight: 21 },
  actions: { paddingHorizontal: 24, paddingBottom: 16, gap: 14, alignItems: "center" },
  cta: { width: "100%", height: 52, borderRadius: 16, backgroundColor: ECOM.primary, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  ctaText: { color: "#FFFFFF", fontSize: 16, fontWeight: "800" },
  later: { fontSize: 14, color: ECOM.accentDark, fontWeight: "700" },
});
