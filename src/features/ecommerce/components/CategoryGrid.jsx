import React, { useEffect, useState } from "react";
import { View, Text, Image, StyleSheet } from "react-native";
import Icon from "react-native-vector-icons/Ionicons";
import Press from "../../../components/ui/Press";
import { spacing, radius } from "../../../theme";
import { ECOM } from "../palette";

// Row shapes repeat down a section (a wide tile + two, then four across) to get the
// staggered look of the grocery-app category grids. Numbers are flex weights.
const ROW_PATTERNS = [
  { weights: [1.75, 1, 1.05], height: 122 },
  { weights: [1.1, 1, 1, 1], height: 108 },
];
const TILE_BG = "#EEE4D6";

function buildRows(tiles) {
  const rows = [];
  let i = 0;
  let p = 0;
  while (i < tiles.length) {
    const pattern = ROW_PATTERNS[p % ROW_PATTERNS.length];
    const slice = tiles.slice(i, i + pattern.weights.length);
    rows.push({
      height: pattern.height,
      cols: pattern.weights.length,
      cells: slice.map((tile, idx) => ({ tile, weight: pattern.weights[idx] })),
    });
    i += pattern.weights.length;
    p += 1;
  }
  return rows;
}

function Tile({ tile, weight, height, onSelect }) {
  const [failed, setFailed] = useState(false);
  const [slot, setSlot] = useState(null);
  const [ratio, setRatio] = useState(null);
  const showImage = tile.image && !failed;
  // Transparent PNGs float on the tile; ordinary photos get a rounded frame instead.
  const isCutout = /\.png(\?|$)/i.test(tile.image || "");

  // "contain" centres the picture vertically, leaving a gap under wide images. Size the
  // cutout ourselves so it fits the slot and sits flush on the tile's bottom edge.
  let cutoutSize = null;
  if (isCutout && slot && ratio) {
    const w = Math.min(slot.width, slot.height * ratio);
    cutoutSize = { width: w, height: w / ratio };
  }

  // The cutout's aspect ratio is read up front with Image.getSize, and the <Image> is only created
  // once its final size is known. It used to be mounted at 1x1 px to measure it via onLoad -- iOS
  // decodes a network image at the size of the view it first loads into, so every PNG tile was
  // decoded at ~1 px and then stretched up: a blurred blob on iPhone (Android re-decodes, so it
  // looked fine there).
  useEffect(() => {
    if (!isCutout || !tile.image) return undefined;
    let live = true;
    Image.getSize(
      tile.image,
      (w, h) => { if (live && w && h) setRatio(w / h); },
      () => { if (live) setFailed(true); },
    );
    return () => { live = false; };
  }, [isCutout, tile.image]);

  return (
    <Press
      style={[styles.tile, { flex: weight, height }]}
      scale={0.96}
      onPress={() => onSelect?.(tile)}
      testID="category-tile"
    >
      <Text style={[styles.tileLabel, weight < 1.2 && styles.tileLabelNarrow]} numberOfLines={4}>
        {tile.label}
      </Text>
      <View
        style={[
          styles.imageSlot,
          weight < 1.2 && styles.imageSlotNarrow,
          !isCutout && styles.photoSlot,
        ]}
        pointerEvents="none"
        onLayout={(e) => {
          const { width, height: h } = e.nativeEvent.layout;
          setSlot({ width, height: h });
        }}
      >
        {showImage ? (
          isCutout && !cutoutSize ? null : (
            <Image
              source={{ uri: tile.image }}
              style={isCutout ? cutoutSize : styles.image}
              resizeMode={isCutout ? "contain" : "cover"}
              onError={() => setFailed(true)}
            />
          )
        ) : (
          <View style={styles.iconWrap}>
            <Icon name={tile.icon || "basket-outline"} size={34} color={ECOM.accent} />
          </View>
        )}
      </View>
    </Press>
  );
}

export default function CategoryGrid({ sections = [], onSelect, renderAfterSection }) {
  return (
    <View>
      {sections.map((section, sectionIndex) => (
        <React.Fragment key={section.key}>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            {buildRows(section.tiles).map((row, r) => (
              <View key={r} style={styles.row}>
                {row.cells.map(({ tile, weight }) => (
                  <Tile
                    key={tile.key}
                    tile={tile}
                    weight={weight}
                    height={row.height}
                    onSelect={onSelect}
                  />
                ))}
                {row.cells.length <= 2 && row.cells.length < row.cols
                  ? Array.from({ length: row.cols - row.cells.length }, (_, k) => (
                      <View key={`pad${k}`} style={styles.pad} />
                    ))
                  : null}
              </View>
            ))}
          </View>
          {renderAfterSection ? renderAfterSection(sectionIndex) : null}
        </React.Fragment>
      ))}
    </View>
  );
}

const GAP = spacing.s + 2;

const styles = StyleSheet.create({
  section: { marginBottom: spacing.l },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: ECOM.ink,
    marginBottom: spacing.m,
  },
  row: { flexDirection: "row", gap: GAP, marginBottom: GAP },
  pad: { flex: 1 },
  tile: {
    backgroundColor: TILE_BG,
    borderRadius: radius.l,
    padding: 9,
    overflow: "hidden",
  },
  tileLabel: { fontSize: 12.5, fontWeight: "700", color: ECOM.ink, lineHeight: 16 },
  tileLabelNarrow: { fontSize: 11, lineHeight: 14 },
  imageSlot: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: "84%",
    height: "64%",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  imageSlotNarrow: { width: "100%" },
  photoSlot: { borderTopLeftRadius: radius.m, overflow: "hidden" },
  image: { width: "100%", height: "100%" },
  iconWrap: { flex: 1, alignSelf: "stretch", alignItems: "center", justifyContent: "center" },
});
