import React from "react";
import { View, Text, Image, ScrollView, Pressable, StyleSheet } from "react-native";
import { launchImageLibrary } from "react-native-image-picker";
import Icon from "react-native-vector-icons/Ionicons";
import Press from "./Press";
import { colors, spacing, radius } from "../../theme";
import { t } from "../../i18n";
import { showToast } from "../../utils/toast";

// Attach several photos to something. Shared by the devotee compose sheet and the admin
// announcement form — the chrome around them differs, the strip does not, and two copies of
// a picker is two places to fix the next base64 or selection-limit bug.
//
// `value` is [{ uri, image_url }]:
//   uri       — what to preview. A local file:// for a fresh pick, the https URL for one
//               already saved on the post being edited.
//   image_url — what to SEND. A data: URI for a fresh pick, which the backend's media.js
//               middleware swaps for an S3 URL; for an existing photo it is that S3 URL
//               already, and media.js passes a non-data-URI straight through, so a kept photo
//               round-trips unchanged instead of being re-uploaded.
//
// The caller sends `value.map(m => ({ image_url: m.image_url }))`.

// Downscaled hard: the card renders these at ~110dp, and a full 12MP photo is ~4MB of base64
// in the request body — on a temple's mobile data that is a post that fails rather than sends.
const MAX_DIM = 1440;
const QUALITY = 0.7;

export default function PhotoPicker({ value = [], onChange, max = 6, disabled, addLabel }) {
  const pick = async () => {
    const room = max - value.length;
    if (room <= 0) return showToast(t("hub.composeMediaMax", { n: max }));
    try {
      const r = await launchImageLibrary({
        mediaType: "photo",
        includeBase64: true,
        // The picker itself stops at the remaining slots, so a member never stages a seventh
        // photo only for the server to reject the whole post.
        selectionLimit: room,
        maxWidth: MAX_DIM,
        maxHeight: MAX_DIM,
        quality: QUALITY,
      });
      if (r.didCancel) return;
      if (r.errorCode) return showToast(r.errorMessage || t("hub.composeMediaFailed"));
      const picked = (r.assets || [])
        .filter((a) => a.base64)
        .map((a) => ({
          uri: a.uri,
          image_url: `data:${a.type || "image/jpeg"};base64,${a.base64}`,
        }));
      if (!picked.length) return showToast(t("hub.composeMediaFailed"));
      onChange([...value, ...picked].slice(0, max));
    } catch (e) {
      showToast(e.message);
    }
  };

  const removeAt = (i) => onChange(value.filter((_, n) => n !== i));

  return (
    <View>
      {/* Horizontal, so six thumbnails never push the submit button off a short screen the
          way a wrapping grid would. */}
      {value.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.strip}
          keyboardShouldPersistTaps="handled"
        >
          {value.map((m, i) => (
            <View key={`${m.uri}-${i}`} style={styles.thumbWrap}>
              <Image source={{ uri: m.uri }} style={styles.thumb} />
              {/* Plain Pressable: Press is animated and reanimated owns its style prop. */}
              <Pressable
                style={styles.thumbX}
                onPress={() => removeAt(i)}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                disabled={disabled}
              >
                <Icon name="close" size={13} color="#FFFFFF" />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : null}

      {/* Outlined, not filled: the recipe keeps one filled maroon block per screen, and that
          is the screen's own CTA, not this. */}
      <Press style={styles.add} onPress={pick} scale={0.96} disabled={disabled}>
        <Icon name="image-outline" size={20} color={colors.primary} />
        <Text style={styles.addLabel}>
          {value.length
            ? t("hub.composeMediaCount", { n: value.length, max: max })
            : addLabel || t("hub.composeAddPhotos")}
        </Text>
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { gap: spacing.s, paddingBottom: spacing.m, paddingRight: spacing.s },
  thumbWrap: { width: 84, height: 84 },
  thumb: { width: 84, height: 84, borderRadius: radius.m, backgroundColor: colors.skeleton },
  // Half off the corner so it never covers the middle of the thumbnail. The dark disc is what
  // keeps a white × legible over a bright photo.
  thumbX: {
    position: "absolute",
    top: -5,
    right: -5,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(0,0,0,0.62)",
    alignItems: "center",
    justifyContent: "center",
  },
  add: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: spacing.s + 2,
    paddingVertical: 12,
    borderRadius: radius.m,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.cream,
  },
  addLabel: { fontSize: 13, fontWeight: "600", color: colors.primary },
});
