import React from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import Press from "./Press";
import { colors, spacing, radius } from "../../theme";
import { t } from "../../i18n";
import { dtDay } from "../../utils/time";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// "2026-08-27" -> local midnight Date. Field-by-field, not `new Date(iso)`, which reads a bare
// date as UTC and lands on the previous day in IST — the same trap groupSubEvents.js avoids.
const parseLocal = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

// An Utsav with a missing/bad end_date should not render thousands of tabs — this is a strip,
// not a calendar. A festival longer than this is not what the component is for.
const MAX_DAYS = 60;

// A horizontal ScrollView with no explicit height/style, nested in a vertical layout, cannot
// reliably auto-size its own cross-axis height from content alone (a well-known RN pitfall,
// worse on Android) — this was letting the strip's rendered height drift, pushing everything
// below it (both the data list and EmptyState) further down than it should sit. A fixed,
// deterministic height removes the ambiguity: chip content (~78) + the row's own vertical
// padding (spacing.s * 2 = 16), rounded up for breathing room.
const STRIP_HEIGHT = 112;

// Exported so the admin form's "Festival Day" picker (Day 1, Day 2...) can offer the same set
// of days this strip draws, without a second implementation of the date-range walk.
export function buildDays(startDate, endDate) {
  if (!startDate) return [];
  const start = parseLocal(startDate);
  const end = endDate ? parseLocal(endDate) : start;
  const days = [];
  const cur = new Date(start);
  let n = 1;
  while (cur <= end && days.length < MAX_DAYS) {
    days.push({ n, iso: dtDay(cur), date: new Date(cur) });
    cur.setDate(cur.getDate() + 1);
    n++;
  }
  return days;
}

// The mockup's "Day 1 / 25 / AUG / Today" strip: one chip per day of the Utsav, spanning
// start_date..end_date so a day with nothing on it yet still gets a tab — the admin needs a
// day to select before there is anything to list under it.
export default function DayTabs({ startDate, endDate, selected, onSelect, style }) {
  const days = buildDays(startDate, endDate);
  const todayIso = dtDay(new Date());

  if (!days.length) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.strip}
      contentContainerStyle={[styles.row, style]}
    >
      {days.map((day) => {
        const on = day.iso === selected;
        const isToday = day.iso === todayIso;
        return (
          <Press key={day.iso} scale={0.96} onPress={() => onSelect(day.iso)}>
            <View style={[styles.chip, on && styles.chipOn]}>
              <Text style={[styles.dayLabel, on && styles.textOn]}>{t("schedule.day", { n: day.n })}</Text>
              <Text style={[styles.date, on && styles.textOn]}>{String(day.date.getDate()).padStart(2, "0")}</Text>
              <Text style={[styles.month, on && styles.textOn]}>{MONTHS[day.date.getMonth()]}</Text>
              <View style={[styles.divider, on && styles.dividerOn]} />
              <Text style={[styles.weekday, on && styles.textOn]}>
                {isToday ? t("schedule.today") : WEEKDAYS[day.date.getDay()]}
              </Text>
            </View>
          </Press>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // alignItems: "flex-start" — without it the row's default "stretch" pulls every chip's
  // touchable wrapper down to fill the ScrollView's full cross-axis height (measured against
  // whatever space the screen has left below it), leaving each chip's visible bordered box
  // sitting in a much taller invisible hit area. That phantom height is what was pushing the
  // whole list below it down the screen, reading as "the schedule starts in the middle".
  // flexGrow: 0 keeps this fixed-height box from being stretched by a flex:1 sibling
  // (e.g. the vertical ScrollView below it) — only its own height should ever apply.
  strip: { height: STRIP_HEIGHT, flexGrow: 0, flexShrink: 0 },
  row: { flexDirection: "row", alignItems: "flex-start", paddingHorizontal: spacing.m, gap: spacing.s, paddingVertical: spacing.s },
  chip: {
    alignItems: "center",
    gap: 2,
    minWidth: 60,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.s,
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: colors.bg,
  },
  // Filled, not outlined (client mockup, 2026-09-12): the selected day should read as a
  // solid maroon tile, matching the boxed time chips it sits above in the timeline.
  chipOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  dayLabel: { fontSize: 10, fontWeight: "500", color: colors.textMuted },
  date: { fontSize: 18, fontWeight: "700", color: colors.ink },
  month: { fontSize: 11, fontWeight: "600", color: colors.textMuted },
  weekday: { fontSize: 11, color: colors.textMuted },
  textOn: { color: "#FFFFFF" },
  divider: { height: 1, width: "80%", backgroundColor: colors.hairline, marginVertical: 4 },
  dividerOn: { backgroundColor: "rgba(255,255,255,0.35)" },
});
