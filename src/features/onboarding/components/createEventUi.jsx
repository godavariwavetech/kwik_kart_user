import React from "react";
import { View, Text, Image, StyleSheet, useWindowDimensions } from "react-native";
import { useNavigation } from "@react-navigation/native";
import Icon from "react-native-vector-icons/Ionicons";
import Press from "../../../components/ui/Press";
import { colors, spacing, radius, elevation } from "../../../theme";
import { t } from "../../../i18n";
import PrefsArrowLeftIcon from "../../../assets/prefs-arrow-left.svg";
import RoleCheckSelectedIcon from "../../../assets/role-check-vector.svg";
import RoleRadioEmptyIcon from "../../../assets/role-radio-empty.svg";

// prefs-temple.png placement, lifted verbatim from ChoosePreferencesScreen (Figma frame
// 2430:1190): 200.23x133.49 flush to the frame's right edge, y offset -12.12 from the title
// row, all scaled by width/393. right:-spacing.m cancels the scroll's fixed horizontal padding.
const TEMPLE_W = 200.23;
const TEMPLE_H = 133.49;
const TEMPLE_TOP = -12.12;

// Shared pieces of the admin Create Event flow (Figma section 2465:4757).

// White header: maroon back arrow + "Create Event / Admin Panel" + optional
// Save Draft pill (2465:4839).
export function AdminHeader({ onSaveDraft }) {
  const navigation = useNavigation();
  return (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        <Press
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          borderless
          scale={0.85}
        >
          <Icon name="arrow-back" size={22} color="#B3402F" />
        </Press>
        <View>
          <Text style={styles.headerTitle}>{t("createEvent.title")}</Text>
          <Text style={styles.headerSubtitle}>{t("createEvent.subtitle")}</Text>
        </View>
      </View>
      {onSaveDraft ? (
        <Press style={styles.draftPill} scale={0.94} onPress={onSaveDraft}>
          <Icon name="calendar-outline" size={16} color={colors.primary} />
          <Text style={styles.draftPillText}>{t("createEvent.saveDraft")}</Text>
        </Press>
      ) : null}
    </View>
  );
}

// Bordered info row with the pink clock badge (component 2465:3095/3244): label,
// bold/medium value, optional sub line, calendar or chevron trailing icon.
export function InfoRow({ label, required, value, placeholder, sub, right = "calendar", bold, onPress }) {
  const body = (
    <View style={styles.row}>
      <View style={styles.rowBadge}>
        <Icon name="time-outline" size={24} color={colors.primary} />
      </View>
      <View style={styles.rowBody}>
        <Text style={styles.rowLabel}>
          {label}
          {required ? <Text style={styles.req}> *</Text> : null}
        </Text>
        <Text style={[styles.rowValue, bold && styles.rowValueBold, !value && styles.rowPlaceholder]}>
          {value || placeholder}
        </Text>
        {sub ? <Text style={styles.rowSub}>{sub}</Text> : null}
      </View>
      {right === "calendar" ? (
        <Icon name="calendar-outline" size={20} color="#2B1A1F" />
      ) : right === "chevron" ? (
        <Icon name="chevron-forward" size={16} color="#2B1A1F" />
      ) : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Press onPress={onPress} scale={0.98}>
      {body}
    </Press>
  );
}

// Sticky white footer with the -4px drop shadow (2465:4762). `style` is an optional override
// merged over the default (e.g. a screen that needs paddingBottom to clear the device's home
// indicator/gesture bar via useSafeAreaInsets) -- existing callers passing nothing are
// unaffected.
export function FooterBar({ children, style }) {
  return <View style={[styles.footer, style]}>{children}</View>;
}

// Illustrated header for the org KYC-routing steps (Figma 2573:4763 / 2573:4960): back
// arrow, then a left-aligned title/subtitle with the temple decoration bleeding off the
// right edge behind it. Same treatment as ChoosePreferencesScreen so the two flows read
// as one family. No Skip pill — unlike role preference, these steps set the KYC path, so
// the choice is required (Continue stays disabled until one is picked).
export function PreferenceHeader({ title, subtitle }) {
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const scale = width / 393;
  return (
    <>
      <View style={styles.prefTopRow}>
        <Press
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          borderless
          scale={0.85}
        >
          <PrefsArrowLeftIcon width={24} height={24} />
        </Press>
      </View>
      <View style={styles.prefTitleRow}>
        <View style={styles.prefTitleWrap}>
          <Text style={styles.prefTitle}>{title}</Text>
          <Text style={styles.prefSubtitle}>{subtitle}</Text>
        </View>
        <Image
          source={require("../../../assets/prefs-temple.png")}
          style={[
            styles.prefTemple,
            { width: TEMPLE_W * scale, height: TEMPLE_H * scale, top: TEMPLE_TOP * scale },
          ]}
          resizeMode="contain"
        />
      </View>
    </>
  );
}

// Icon-led selectable card (Figma 2573:4917 / 2573:4977): rounded icon tile, title +
// subtitle, radio/check on the right. Selected lifts to a peach fill with a maroon border
// and title. Icon glyph is an Ionicon in the primary colour — the same in-tile idiom
// ChoosePreferencesScreen already uses for its role cards.
export function ChoiceCard({ selected, icon, title, subtitle, onPress }) {
  return (
    <Press scale={0.98} onPress={onPress}>
      {/* The selected fill lives on this plain View, never on the Press: reanimated owns
          the Press's style prop and a conditional put there keeps a stale value. */}
      <View style={[styles.choiceCard, selected && styles.choiceCardOn]}>
        <View style={[styles.choiceTile, selected ? styles.choiceTileOn : styles.choiceTileOff]}>
          <Icon name={icon} size={26} color={colors.primary} />
        </View>
        <View style={styles.choiceText}>
          <Text style={[styles.choiceTitle, selected && styles.choiceTitleOn]}>{title}</Text>
          {subtitle ? <Text style={styles.choiceSub}>{subtitle}</Text> : null}
        </View>
        {selected ? (
          <RoleCheckSelectedIcon width={20} height={20} />
        ) : (
          <RoleRadioEmptyIcon width={18} height={18} />
        )}
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 12 },
  headerTitle: { fontSize: 16, fontWeight: "700", color: "#B3402F" },
  headerSubtitle: { fontSize: 12, color: "#2B1A1F", marginTop: 2 },
  draftPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.s,
    paddingHorizontal: 10,
    paddingVertical: 6,
    overflow: "hidden",
  },
  draftPillText: { fontSize: 12, fontWeight: "500", color: colors.primary },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.s,
    padding: 8,
    backgroundColor: colors.bg,
    ...elevation.soft,
  },
  rowBadge: { backgroundColor: "#F8E9E6", borderRadius: 9.5, padding: 7 },
  rowBody: { flex: 1, gap: 3 },
  rowLabel: { fontSize: 12, color: "#7D6F70" },
  req: { color: colors.primary },
  rowValue: { fontSize: 14, fontWeight: "500", color: "#2B1A1F" },
  rowValueBold: { fontWeight: "700" },
  rowPlaceholder: { color: "#7D6F70", fontWeight: "400" },
  rowSub: { fontSize: 12, color: "#7D6F70" },
  prefTopRow: { flexDirection: "row", alignItems: "center" },
  prefTitleRow: { position: "relative", marginTop: 20 },
  prefTitleWrap: { gap: 8, maxWidth: 246 },
  prefTitle: { fontSize: 20, fontWeight: "700", color: "#2B1A1F" },
  prefSubtitle: { fontSize: 14, color: "#7D6F70" },
  prefTemple: { position: "absolute", right: -spacing.m, zIndex: -1 },
  // Outlined in both states (2026-08-01): only the border colour and the fill change, so
  // the card keeps its shape when picked instead of gaining one.
  choiceCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.m,
    padding: 12,
    backgroundColor: colors.bg,
    ...elevation.soft,
  },
  choiceCardOn: { borderColor: colors.primary, backgroundColor: colors.cream },
  choiceTile: { width: 54, height: 54, borderRadius: 27, alignItems: "center", justifyContent: "center" },
  choiceTileOff: { backgroundColor: colors.cream },
  choiceTileOn: { backgroundColor: colors.bg },
  choiceText: { flex: 1, gap: 4 },
  choiceTitle: { fontSize: 16, fontWeight: "400", color: "#2B1A1F" },
  choiceTitleOn: { color: colors.primary, fontWeight: "600" },
  choiceSub: { fontSize: 12, color: "#7D6F70", lineHeight: 16 },
  footer: {
    backgroundColor: colors.bg,
    paddingHorizontal: 24,
    paddingTop: 10,
    paddingBottom: 10,
    // Not an elevation token: this shadow points UP so the footer separates from the
    // content scrolling beneath it, and the tokens are all downward.
    shadowColor: "#2B1A1F",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 12,
  },
});
