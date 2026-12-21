import React, { useState } from "react";
import { View, Text, TextInput, Image, Pressable, Modal, ScrollView, StyleSheet } from "react-native";
import { useNavigation } from "@react-navigation/native";
import Icon from "react-native-vector-icons/Ionicons";
import Press from "./Press";
import { colors, radius, elevation, serifBold } from "../../theme";

// The admin form language, lifted from Add Pooja (client rule 2026-07-30: "admin forms follow
// Add Pooja"). It used to live in features/poojas/components/poojaUi.jsx with the rest of the
// chrome inline in CreatePoojaScreen, so every other admin screen was written in devotee
// clothes instead — a maroon CurvedScreenHeader over a popup form. One definition here, so
// they cannot drift apart again.
//
// The palette is deliberately literal (#d6d6d6, #7b7b7b, #1f1f1f…), not theme tokens: these
// are the Figma admin neutrals, the same call the seva and prasadam polish passes made. Only
// the brand maroon comes from the theme.
//
// Narrowed 2026-08-03: that still holds for FIELD chrome — input boxes, labels, hints, helper
// text keep their literal neutrals. It does NOT hold for anything the premium card recipe
// covers (2026-08-01, client-signed-off): a card is colors.bg + colors.hairline +
// elevation.soft, and a chosen chip is cream-filled with a maroon rule. The recipe named
// #C2C2C2/#D6D6D6 as the greys it replaced, so a card border here follows the theme.

// Back arrow + maroon title + subtitle + optional right node. `accentColor` is opt-in --
// every existing caller keeps the maroon "admin forms follow Add Pooja" look; only a screen
// that belongs to its own sub-brand (e.g. the vendor portal's green) passes one.
export function FormHeader({ title, subtitle, right, accentColor = "#B3402F" }) {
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
          <Icon name="arrow-back" size={22} color={accentColor} />
        </Press>
        <View style={styles.headerTextCol}>
          <Text style={[styles.headerTitle, { color: accentColor }]}>{title}</Text>
          {subtitle ? (
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      {right || null}
    </View>
  );
}

// The header's right-hand action (what CurvedScreenHeader called a `pill`).
export function HeaderPill({ icon, label, onPress }) {
  return (
    <Press style={styles.pill} scale={0.94} onPress={onPress}>
      <Icon name={icon} size={14} color={colors.primary} />
      <Text style={styles.pillText}>{label}</Text>
    </Press>
  );
}

// Bordered white block that groups related fields — the unit an admin form is built from.
export function SectionCard({ title, children, style }) {
  return (
    <View style={[styles.sectionCard, style]}>
      {title ? <Text style={styles.sectionTitle}>{title}</Text> : null}
      {children}
    </View>
  );
}

// `hint` is the auction boards' label-over-explainer pair (2707:16146 / 16167 / 16174): a 12
// grey line 8 under the label, 12 above the control. Opt-in — `Hint` stays what it is, a line
// that pulls UP under a field it explains, which is the opposite margin.
export function FieldLabel({ children, required, hint, small }) {
  return (
    <>
      <Text style={[styles.fieldLabel, hint && styles.fieldLabelPaired, small && styles.fieldLabelSm]}>
        {children}
        {required ? <Text style={styles.req}> *</Text> : null}
      </Text>
      {hint ? <Text style={styles.labelHint}>{hint}</Text> : null}
    </>
  );
}

// Label + bordered input. `prefix` carries the rupee sign on money fields.
export function TextField({
  label,
  required,
  hint,
  compact,
  prefix,
  prefixIcon,
  multiline,
  counter,
  counterInside,
  style,
  ...props
}) {
  // `counter` turns maxLength from a silent wall into the design's "0/500": a long description
  // that simply stops accepting characters reads as the keyboard breaking.
  // `counterInside` is the auction boards' placement (2707:16051) — the count sits at the
  // bottom-left INSIDE the box rather than under its right corner. Opt-in, so the ~36 screens
  // already using `counter` are untouched.
  const limit = props.maxLength;
  const used = String(props.value || "").length;
  const inside = counterInside && limit;
  return (
    <View style={style}>
      {label ? (
        <FieldLabel required={required} hint={hint} small={compact}>
          {label}
        </FieldLabel>
      ) : null}
      <View
        style={[
          styles.inputBox,
          multiline && styles.inputBoxTall,
          inside && styles.inputBoxCol,
          compact && styles.inputBoxSm,
        ]}
      >
        {prefixIcon ? <Icon name={prefixIcon} size={16} color={colors.primary} /> : null}
        {prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}
        <TextInput
          // `inputMultiline` is skipped when the counter is inside: its `minHeight: 64` is a
          // FLOOR that an explicit `height: 41` cannot lower, so the two together silently
          // resolved to 64 and the box measured 93 against the board's 82.
          style={[
            styles.input,
            multiline && !inside && styles.inputMultiline,
            inside && styles.inputCounterBox,
            compact && styles.inputSm,
          ]}
          placeholderTextColor="#7D6F70"
          multiline={multiline}
          {...props}
        />
        {inside ? (
          <Text style={[styles.counterInside, used >= limit && styles.counterFull]}>
            {used}/{limit}
          </Text>
        ) : null}
      </View>
      {counter && !inside && limit ? (
        <Text style={[styles.counter, used >= limit && styles.counterFull]}>
          {used}/{limit}
        </Text>
      ) : null}
    </View>
  );
}

// Tappable box standing in for a value chosen elsewhere — a native date/time dialog, mostly.
// `onClear` adds the little x, for the fields where "no value" is a real answer.
export function SelectField({
  label,
  required,
  value,
  placeholder,
  icon = "calendar-outline",
  onPress,
  onClear,
  style,
}) {
  return (
    <View style={style}>
      {label ? <FieldLabel required={required}>{label}</FieldLabel> : null}
      <View style={styles.selectRow}>
        <Press style={[styles.selectBox, styles.selectGrow]} scale={0.99} onPress={onPress}>
          <Icon name={icon} size={16} color={colors.primary} />
          <Text style={[styles.selectText, !value && styles.selectPlaceholder]} numberOfLines={1}>
            {value || placeholder}
          </Text>
        </Press>
        {onClear && value ? (
          <Press style={styles.clear} scale={0.9} borderless onPress={onClear}>
            <Icon name="close-circle" size={18} color="#7D6F70" />
          </Press>
        ) : null}
      </View>
    </View>
  );
}

// Bordered select box that opens a centered option list (the design's dropdowns).
// `accentColor` is opt-in, same convention as FormHeader/NoteCard above -- every existing
// caller keeps colors.primary.
export function PickerField({
  value,
  placeholder,
  options,
  onSelect,
  compact,
  pill,
  label,
  required,
  style,
  icon = "calendar-outline",
  accentColor = colors.primary,
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={style}>
      {label ? (
        <FieldLabel required={required} small={compact}>
          {label}
        </FieldLabel>
      ) : null}
      <Press
        style={[
          styles.selectBox,
          open && { borderColor: accentColor },
          compact && styles.selectBoxSm,
          pill && styles.selectBoxPill,
        ]}
        scale={0.99}
        onPress={() => setOpen(true)}
      >
        {/* `icon={null}` drops the leading glyph — the settings pill is value + chevron only. */}
        {icon ? <Icon name={icon} size={16} color={accentColor} /> : null}
        <Text
          style={[
            styles.selectText,
            !value && styles.selectPlaceholder,
            compact && styles.selectTextSm,
            pill && styles.selectTextPill,
          ]}
          numberOfLines={1}
        >
          {value || placeholder}
        </Text>
        <Icon name="chevron-down" size={16} color="#2B1A1F" />
      </Press>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        {/* Plain Pressable: a dismiss scrim should not react to touch. */}
        <Pressable style={styles.scrim} onPress={() => setOpen(false)}>
          {/* Scrolls and is capped: the sheet used to lay every option out at full height, which
              was invisible while callers passed 4-6 durations but ran a 40-year list off both
              edges of the screen with no way to reach the ends (2707:18195). Fixed here rather
              than in the caller — any long list breaks it identically. */}
          <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetBody}>
            {options.map((opt) => (
              <Press
                key={opt}
                style={styles.optRow}
                scale={1}
                onPress={() => {
                  setOpen(false);
                  onSelect(opt);
                }}
              >
                <Text style={styles.optText}>{opt}</Text>
                {value === opt ? <Icon name="checkmark" size={18} color={accentColor} /> : null}
              </Press>
            ))}
          </ScrollView>
        </Pressable>
      </Modal>
    </View>
  );
}

// Single-choice chips, for a short fixed list that reads better open than behind a dropdown.
export function ChipRow({ options, value, onSelect }) {
  return (
    <View style={styles.chips}>
      {options.map((opt) => {
        const on = value === opt;
        return (
          <Press key={opt} scale={0.97} onPress={() => onSelect(on ? "" : opt)}>
            {/* Chosen fill on a plain View, not on the Press: reanimated owns the Press's
                style prop, and a conditional there can hold a stale value — the bug that
                left ₹1,001 highlighted after ₹101 was tapped (2026-08-01). */}
            <View style={[styles.chip, on && styles.chipOn]}>
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{opt}</Text>
            </View>
          </Press>
        );
      })}
    </View>
  );
}

// Dashed photo row. The app sends images as base64 data URIs and middleware/media.js swaps
// them for S3 URLs, so every caller just hands over the uri it is holding.
export function ImageField({ label, uri, cta, meta, onPress }) {
  return (
    <>
      {label ? <FieldLabel>{label}</FieldLabel> : null}
      <Press style={styles.imageBox} scale={0.98} onPress={onPress}>
        {uri ? (
          <Image source={{ uri }} style={styles.imageThumb} />
        ) : (
          <Icon name="image-outline" size={22} color={colors.primary} />
        )}
        <View style={styles.imageTextCol}>
          <Text style={styles.imageCta}>{cta}</Text>
          {meta ? <Text style={styles.imageMeta}>{meta}</Text> : null}
        </View>
      </Press>
    </>
  );
}

// Vertical upload tile — the auction boards' shape (Figma 2707:16055 / 2707:16150). Not the
// same control as `ImageField` above: that one is a horizontal dashed row with the CTA beside
// the thumbnail, this one is a bordered box with the icon chip centred over a stacked CTA and
// its size hints. Two or three sit side by side in a row, each `flex: 1`.
// `style` lets a caller swap the default `flex: 1` for a fixed basis, which is what a WRAPPING
// grid of tiles needs (step 2, 2707:16149 — three across, up to five). Two side by side still
// pass nothing.
export function UploadTile({ uri, cta, hints, onPress, style, fill }) {
  // `fill` is for a grid of photos (step 2): the picked image IS the tile, so the 32 chip-sized
  // thumbnail and the CTA under it both go. Step 1's banner/thumbnail pair keeps the small
  // preview — there the label still says which of the two slots it is.
  if (uri && fill) {
    return (
      <Press style={[styles.tile, styles.tileFilled, style]} scale={0.98} onPress={onPress}>
        <Image source={{ uri }} style={styles.tileFill} />
      </Press>
    );
  }
  return (
    <Press style={[styles.tile, style]} scale={0.98} onPress={onPress}>
      {uri ? (
        <Image source={{ uri }} style={styles.tileThumb} />
      ) : (
        <View style={styles.tileChip}>
          <Icon name="cloud-upload-outline" size={16} color={colors.primary} />
        </View>
      )}
      <View style={styles.tileTextCol}>
        <Text style={styles.tileCta} numberOfLines={1}>
          {cta}
        </Text>
        {(hints || []).map((h) => (
          <Text key={h} style={styles.tileHint}>
            {h}
          </Text>
        ))}
      </View>
    </Press>
  );
}

// Bordered group that holds several fields as one unit (Figma 2707:16712). Distinct from
// `SectionCard`: no title, no shadow, a plain #d6d6d6 rule, and the board's 12 padding — it is
// a fieldset, not a card sitting on the page.
export function FieldCard({ children, style }) {
  return <View style={[styles.fieldCard, style]}>{children}</View>;
}

// A date pill beside a time pill under one label (Figma 2707:16654). The label inside a
// `FieldCard` is 12, not the 14 a standalone field label uses — the board draws it smaller
// because the card already groups them.
export function DateTimeField({ label, required, date, time, datePlaceholder, timePlaceholder, onDate, onTime }) {
  return (
    <View style={styles.dtBlock}>
      <Text style={styles.dtLabel}>
        {label}
        {required ? <Text style={styles.req}> *</Text> : null}
      </Text>
      <View style={styles.dtRow}>
        <Press style={styles.dtPillPress} scale={0.98} onPress={onDate}>
          <View style={styles.dtPill}>
            <Icon name="calendar-outline" size={16} color={colors.primary} />
            <Text style={[styles.dtText, !date && styles.dtPlaceholder]} numberOfLines={1}>
              {date || datePlaceholder}
            </Text>
          </View>
        </Press>
        <Press style={styles.dtPillPress} scale={0.98} onPress={onTime}>
          <View style={styles.dtPill}>
            <Icon name="time-outline" size={16} color={colors.primary} />
            <Text style={[styles.dtText, !time && styles.dtPlaceholder]} numberOfLines={1}>
              {time || timePlaceholder}
            </Text>
          </View>
        </Press>
      </View>
    </View>
  );
}

// Checkbox + label + hint. The hint carries what the box actually means, since a tick on its
// own rarely says what it does to a devotee.
export function CheckRow({ checked, label, hint, onPress }) {
  return (
    <Press style={styles.checkRow} scale={1} onPress={onPress}>
      <View style={[styles.checkbox, checked && styles.checkboxOn]}>
        {checked ? <Icon name="checkmark" size={14} color="#FFFFFF" /> : null}
      </View>
      <View style={styles.checkBody}>
        <Text style={styles.checkLabel}>{label}</Text>
        {hint ? <Text style={styles.checkHint}>{hint}</Text> : null}
      </View>
    </Press>
  );
}

// Wizard step marker: a tinted round glyph beside the step's name and what it asks for
// (Figma 2707:16134). Sits under the screen header, above the fields.
export function StepBand({ icon, tint, title, subtitle }) {
  return (
    <View style={styles.stepBand}>
      <View style={[styles.stepChip, tint ? { backgroundColor: tint } : null]}>
        <Icon name={icon} size={24} color={colors.primary} />
      </View>
      <View style={styles.stepText}>
        <Text style={styles.stepTitle}>{title}</Text>
        <Text style={styles.stepSub}>{subtitle}</Text>
      </View>
    </View>
  );
}

// Small grey line under a field — what it means, or why it is locked.
export function Hint({ children }) {
  return <Text style={styles.hint}>{children}</Text>;
}

// Yellow note strip. `icon`/`accentColor`/`badgeBg` are opt-in overrides -- every existing
// caller keeps the orange "pending" look; only a screen that wants a different tone (e.g. a
// vendor-portal green "here's what to do next" note, not a warning) passes them.
export function NoteCard({ title, body, icon = "time-outline", accentColor = "#BD96A1", badgeBg = "#F1E3E7" }) {
  return (
    <View style={styles.note}>
      <View style={[styles.noteBadge, { backgroundColor: badgeBg }]}>
        <Icon name={icon} size={20} color={accentColor} />
      </View>
      <View style={styles.noteBody}>
        <Text style={[styles.noteTitle, { color: accentColor }]}>{title}</Text>
        <Text style={styles.noteText}>{body}</Text>
      </View>
    </View>
  );
}

// Layout bits a form screen composes with: the scroll padding, and the two-column row that
// pairs short fields. Exported rather than re-declared per screen.
export const form = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 },
  row2: { flexDirection: "row", gap: 12 },
  col: { flex: 1 },
  cta: { borderRadius: radius.s, ...elevation.mid },
});

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  headerTextCol: { flex: 1, paddingRight: 8 },
  headerTitle: { fontSize: 16, fontWeight: "700", color: "#B3402F" },
  headerSubtitle: { fontSize: 12, color: "#2B1A1F", marginTop: 2 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: "#FFFFFF",
  },
  pillText: { fontSize: 12, fontWeight: "600", color: colors.primary },

  // The card recipe (2026-08-01): warm hairline + the whisper shade on the cream ground.
  // `elevation.low` is for controls that float; a section of a form is content.
  sectionCard: {
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.m,
    padding: 10,
    marginBottom: 16,
    backgroundColor: colors.bg,
    ...elevation.soft,
  },
  sectionTitle: { ...serifBold, fontSize: 16, color: colors.ink, marginBottom: 12 },

  counter: { alignSelf: "flex-end", fontSize: 11, color: colors.textMuted, marginTop: 4 },
  counterFull: { color: colors.danger },
  fieldLabel: { fontSize: 14, fontWeight: "500", color: "#2B1A1F", marginBottom: 8 },
  // BOARD 2707:16146: label 8 above its hint, hint 12 above the control it explains.
  // Only the paired label pins its line box. Roboto's free box for 14 is ~19 against the
  // board's 17, and the ~36 screens on the plain label are left alone.
  fieldLabelPaired: { lineHeight: 17, includeFontPadding: false, marginBottom: 8 },
  // BOARD 2707:18109 — the compact field pair inside a card: a 12 label over a 30 box
  // (p8 + a 14 line + p8), r4 instead of r8. Opt-in via `compact`; the standalone 14/41
  // field every other admin form uses is untouched.
  fieldLabelSm: { fontSize: 12, lineHeight: 14, includeFontPadding: false, marginBottom: 8 },
  labelHint: { fontSize: 12, lineHeight: 14, color: "#7D6F70", marginBottom: 12 },
  // Sits under the field it explains, so it pulls up into that field's bottom margin.
  hint: { fontSize: 12, color: "#7D6F70", marginTop: -10, marginBottom: 14 },
  req: { color: "red", fontWeight: "400" },
  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "#B3A6A1",
    borderRadius: radius.s,
    paddingHorizontal: 12,
    marginBottom: 16,
    backgroundColor: "#FFFFFF",
  },
  inputBoxTall: { alignItems: "flex-start", paddingVertical: 12 },
  // BOARD 2707:16038: a 41 box = py12 + a 17 line + py12. Roboto's free line box for 14 is
  // ~18-19, which put every input in every admin form 3.4 over; pinned to the board's 17.
  input: { flex: 1, fontSize: 14, lineHeight: 17, color: "#2B1A1F", paddingVertical: 12 },
  inputMultiline: { minHeight: 64, textAlignVertical: "top", paddingVertical: 0 },
  prefix: { fontSize: 14, color: "#2B1A1F" },

  selectRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 16 },
  // No flex here: PickerField draws this box directly inside a column card, where flex:1
  // would stretch it to the card's height.
  selectBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "#B3A6A1",
    borderRadius: radius.s,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
  },
  // BOARD 2707:18110 / 18195 — the card's compact box. `marginBottom: 0` because the card
  // spaces its children with `gap`, not with each field's own bottom margin.
  inputBoxSm: { borderRadius: 4, paddingHorizontal: 8, marginBottom: 0 },
  inputSm: { fontSize: 12, lineHeight: 14, paddingVertical: 8, includeFontPadding: false },
  // paddingVertical/Horizontal, NOT the `padding` shorthand: `selectBox` above sets the
  // specific properties, and Yoga resolves specific over shorthand regardless of style order,
  // so a `padding: 8` here silently lost to its `paddingVertical: 12` and drew a 42 box.
  selectBoxSm: { borderRadius: 4, paddingVertical: 8, paddingHorizontal: 8, gap: 8 },
  selectTextSm: { fontSize: 12, lineHeight: 14, includeFontPadding: false },
  // BOARD 2810:9613 — the settings row's value pill: a 32 box (py8 + a 16 glyph + py8) on the
  // warm ground `dtPill` already uses, sized by its content instead of filling the row. Same
  // specific-properties rule as `selectBoxSm` above.
  selectBoxPill: {
    backgroundColor: "#F8E9E6",
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    paddingHorizontal: 8,
    gap: 6,
  },
  // No `flex: 1`: the pill hugs its value, which is what makes "3 Min" and "1,000" different
  // widths on the board.
  selectTextPill: { flex: 0, fontSize: 12, lineHeight: 14, includeFontPadding: false, color: "#2B1A1F" },

  selectGrow: { flex: 1 },
  selectBoxOpen: { borderColor: colors.primary },
  selectText: { flex: 1, fontSize: 14, color: "#2B1A1F" },
  selectPlaceholder: { color: "#7D6F70" },
  clear: { padding: 2, marginBottom: 0 },

  scrim: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  // `flexGrow: 0` so the ScrollView shrinks to its content for a short list and only starts
  // scrolling once it would pass 60% of the screen.
  sheet: {
    maxHeight: "60%",
    flexGrow: 0,
    backgroundColor: "#FFFFFF",
    borderRadius: radius.m,
    overflow: "hidden",
    ...elevation.high,
  },
  sheetBody: { paddingVertical: 6 },
  optRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  optText: { fontSize: 14, color: "#2B1A1F" },

  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  // Outlined in both states (2026-08-01): a solid maroon block is reserved for the one
  // screen-level CTA, so the chosen chip takes the cream fill and a maroon rule instead.
  chip: {
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: colors.bg,
  },
  chipOn: { backgroundColor: colors.cream, borderColor: colors.primary },
  chipText: { fontSize: 12, color: "#2B1A1F" },
  chipTextOn: { color: colors.primary, fontWeight: "700" },

  imageBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: "#B3A6A1",
    borderStyle: "dashed",
    borderRadius: radius.s,
    padding: 12,
    marginBottom: 16,
    backgroundColor: "#FFFFFF",
  },
  imageThumb: { width: 48, height: 48, borderRadius: radius.s },
  imageTextCol: { flex: 1 },
  imageCta: { fontSize: 14, fontWeight: "500", color: colors.primary },
  imageMeta: { fontSize: 11, color: "#7D6F70", marginTop: 2 },

  // ---- auction-board field types (2707:16021) ----
  // BOARD 2707:16049: the box is 82 tall = py12 + a 41 input area + a 17 counter line + py12.
  // `height: 82` is on the BOX, not on the TextInput inside it. Five cycles of pinning the
  // input's own height failed identically (52.2 every time, never 41) — Android's EditText
  // keeps its own measured height whatever the style says. The board gives the BOX an exact
  // 82 (2707:16049 / 2707:16170), a plain View honours it, and the input then flexes into
  // whatever is left above the counter. Board value, so it lives here.
  inputBoxCol: {
    flexDirection: "column",
    alignItems: "stretch",
    height: 82,
    paddingVertical: 12,
  },
  // `includeFontPadding: false` matters as much as the lineHeight here: Android adds its own
  // leading above and below the glyphs on top of whatever lineHeight says, so a box built from
  // pinned line boxes still runs ~9 over. Only set where the board gives an exact height.
  // `height`, not `minHeight`: Android enforces a ~48 touch minimum on TextInput, which won a
  // `minHeight: 41` and pushed the counter 6 down the box. An explicit height overrides it.
  // Deliberately NO height here — the box above owns it. `flex: 1` (from `styles.input`) makes
  // the input take the space left over the counter, which is the board's 41 without asking
  // Android for it.
  inputCounterBox: {
    textAlignVertical: "top",
    paddingTop: 0,
    paddingBottom: 0,
    includeFontPadding: false,
  },
  // BOARD 2707:16051 / 2707:16172: the count is right-aligned in both wizard steps.
  counterInside: {
    fontSize: 12,
    lineHeight: 17,
    color: "#7D6F70",
    textAlign: "right",
    includeFontPadding: false,
  },

  // BOARD 2707:16055: 0.5 rule, r8, py8, gap 12, everything centred.
  tile: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#B3A6A1",
    borderRadius: radius.s,
    paddingVertical: 8,
    backgroundColor: "#FFFFFF",
  },
  tileThumb: { width: 32, height: 32, borderRadius: radius.s },
  // A filled grid tile keeps the empty tile's exact 74 height — the row must not jump as
  // photos land in it.
  tileFilled: { height: 74, padding: 0, overflow: "hidden" },
  tileFill: { ...StyleSheet.absoluteFillObject, width: undefined, height: undefined },
  // BOARD 2707:16056: a 16 glyph on a pale pink chip, p8, r20.
  // A hard 32 box rather than padding + glyph: an Ionicon is a Text node and carries its own
  // font padding, so p8 around a "16" glyph measured ~35 and pushed the tile over.
  tileChip: {
    backgroundColor: "#F8E9E6",
    borderRadius: 20,
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  tileTextCol: { alignItems: "center", gap: 8, width: "100%" },
  // BOARD 2707:16059 / 16061: a 14 line for the CTA and 12 for each hint — with free line
  // boxes the tile ran 121 against the board's 110.
  tileCta: {
    fontSize: 12,
    lineHeight: 14,
    fontWeight: "700",
    color: colors.primary,
    includeFontPadding: false,
  },
  tileHint: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: "500",
    color: "#7D6F70",
    textAlign: "center",
    includeFontPadding: false,
  },

  // BOARD 2707:16134: a 44 round chip (24 glyph, p10) 14 from a 14/12 text pair.
  stepBand: { flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 32 },
  stepChip: {
    width: 44,
    height: 44,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8E9E6",
  },
  stepText: { flex: 1, gap: 4 },
  stepTitle: { fontSize: 14, fontWeight: "500", color: "#2B1A1F", includeFontPadding: false },
  stepSub: { fontSize: 12, color: "#7D6F70", includeFontPadding: false },

  // BOARD 2707:16712: a plain 1px fieldset, r12, p12, its children 16 apart.
  fieldCard: {
    borderWidth: 1,
    borderColor: "#B3A6A1",
    borderRadius: radius.m,
    padding: 12,
    gap: 16,
    marginBottom: 16,
    backgroundColor: "#FFFFFF",
  },
  dtBlock: { gap: 8 },
  // 12, not 14: inside a FieldCard the board sets the label smaller (2707:16655).
  dtLabel: { fontSize: 12, fontWeight: "500", color: "#2B1A1F" },
  dtRow: { flexDirection: "row", gap: 8 },
  dtPillPress: { flex: 1 },
  // BOARD 2707:16660: a warm-tinted pill, 0.5 rule, r8, px12 py8.
  dtPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#F8E9E6",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "#B3A6A1",
    borderRadius: radius.s,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  dtText: { flex: 1, fontSize: 12, color: "#2B1A1F" },
  dtPlaceholder: { color: "#7D6F70" },

  checkRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginTop: 4 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: "#B3A6A1",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  checkboxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkBody: { flex: 1 },
  checkLabel: { fontSize: 14, fontWeight: "500", color: "#2B1A1F" },
  checkHint: { fontSize: 12, color: "#7D6F70", marginTop: 3 },

  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#F1E3E7",
    borderRadius: radius.s,
    padding: 8,
  },
  noteBadge: { backgroundColor: "#F1E3E7", borderRadius: radius.s, padding: 4 },
  noteBody: { flex: 1 },
  noteTitle: { fontSize: 14, fontWeight: "500", color: "#BD96A1" },
  noteText: { fontSize: 12, color: "#7D6F70", marginTop: 5 },
});
