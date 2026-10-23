import React from "react";
import { View, Text, Image, StyleSheet } from "react-native";
import Icon from "react-native-vector-icons/Ionicons";
import { colors, spacing, radius, type, elevation, serifBold } from "../../theme";
import ornament from "../../assets/home/prasadam-ornament.png";

// Shared "nothing here" state. `text` alone is the plain one-liner most lists use;
// add `icon` / `title` / `action` where the emptiness deserves an explanation rather
// than a shrug.
// NOTE: `icon` and `title` used to be silently dropped — MyPrasadamScreen passed only
// those two and rendered a completely blank box.
//
// Given a card of its own (client 2026-08-01). A ring and two lines of grey floating on an
// otherwise blank page read as a screen that had failed to load, not as a screen with
// nothing in it yet — and every module has one of these, so it was the same shrug ~29
// times. It is a plate now: a brass medallion, the app's own ornament under the title, and
// the copy inside a card that sits on the page like every other card does.
// No entrance animation (2026-09-15): Animated.View/entering here — stacked three deep, on
// the medallion, title and text — was the cause of a persistent layout bug where content below
// this component (whichever screen it sat in) got pushed further down than it should, because
// Reanimated's entering animation can leave the ScrollView's content-size measurement wrong.
// See DayTabs.jsx's STRIP_HEIGHT comment for the sibling half of the same class of bug.
// `accent` / `accentSoft` (2026-10-09): screens outside the temple theme (the ecommerce store,
// green — see features/ecommerce/palette.js) pass their own brand colour for the glyph, ring
// and ornament, and a pale tint of it for the disc. Omitted = the temple brass/cream as before.
export default function EmptyState({ icon, title, text, action, accent, accentSoft }) {
  return (
    <View style={styles.wrap}>
      <View style={[styles.card, accent && styles.cardPlain]}>
        {icon ? (
          // Two rings, not one: a hairline circle on cream had nothing to hold it to the
          // page. The outer ring is brass, the inner disc cream, so the glyph sits in
          // something rather than hovering inside an outline.
          <View style={[styles.medallion, accent && { borderColor: accent }]}>
            <View style={[styles.medallionInner, accentSoft && { backgroundColor: accentSoft }]}>
              <Icon name={icon} size={30} color={accent || colors.primary} />
            </View>
          </View>
        ) : null}

        {title ? (
          <View>
            <Text style={[styles.title, accent && styles.titlePlain]}>{title}</Text>
            {/* The brass divider the programme hero already uses — the one piece of
                ceremony the app owns, and the thing that stops this reading as a system
                message. */}
            <Image
              source={ornament}
              style={[styles.ornament, accent && { tintColor: accent }]}
              resizeMode="contain"
            />
          </View>
        ) : null}

        {text ? <Text style={styles.text}>{text}</Text> : null}

        {action ? <View style={styles.action}>{action}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.m, paddingTop: spacing.l, paddingBottom: spacing.m },
  // The card recipe, with the room an empty page can afford to give.
  card: {
    alignItems: "center",
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.l,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.xl,
    ...elevation.soft,
  },
  cardPlain: { backgroundColor: "#FFFFFF", borderColor: "#ECEEF2" },
  medallion: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 1,
    borderColor: colors.goldLight,
    alignItems: "center",
    justifyContent: "center",
  },
  medallionInner: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: colors.cream,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    ...serifBold,
    fontSize: type.h1,
    color: colors.ink,
    textAlign: "center",
    marginTop: spacing.m,
  },
  // With a brand accent the temple serif/maroon title reads as the wrong app — plain dark text.
  titlePlain: { fontFamily: undefined, fontWeight: "700", color: "#1A1A1A" },
  ornament: { width: 132, height: 11, tintColor: colors.gold, alignSelf: "center", marginTop: 10 },
  text: {
    color: colors.textMuted,
    fontSize: 13.5,
    textAlign: "center",
    lineHeight: 20,
    maxWidth: 290,
    marginTop: 10,
  },
  action: { marginTop: spacing.l },
});
