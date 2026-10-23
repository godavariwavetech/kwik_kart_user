import React, { useEffect, useRef, useState } from "react";
import { View, Image, FlatList, StyleSheet, Text, TouchableOpacity } from "react-native";
import LinearGradient from "react-native-linear-gradient";
import { radius } from "../../../theme";
import { ECOM } from "../palette";

// Taller than the source art (1167x350); resizeMode "cover" crops the sides to fill.
const ASPECT = 2.2;
const AUTO_MS = 4000;

// A banner without banner_image is drawn here: gradient, title/subtitle/CTA on the left,
// product cut-outs on the right. Sizes scale off the card width so it reads the same on
// every phone.
function PromoBanner({ item, width, height }) {
  const s = width / 340;
  const images = item.images || [];
  const colors = item.colors || [ECOM.accentDark, ECOM.accent];

  return (
    <LinearGradient
      colors={colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.promo, { width, height }]}
    >
      {/* Soft background circles for depth. */}
      <View style={[styles.circle, { width: height * 1.3, height: height * 1.3, borderRadius: height, right: -height * 0.35, top: -height * 0.2 }]} />
      <View style={[styles.circle, { width: height * 0.6, height: height * 0.6, borderRadius: height, left: width * 0.38, bottom: -height * 0.3 }]} />

      <View style={[styles.promoText, { paddingLeft: 18 * s, width: width * 0.56 }]}>
        <Text style={[styles.promoTitle, { fontSize: 19 * s, lineHeight: 23 * s }]}>{item.title}</Text>
        {item.subtitle ? (
          <Text style={[styles.promoSubtitle, { fontSize: 11.5 * s, marginTop: 4 * s }]} numberOfLines={1}>
            {item.subtitle}
          </Text>
        ) : null}
        {item.cta ? (
          <View style={[styles.cta, { marginTop: 10 * s, paddingHorizontal: 12 * s, paddingVertical: 5 * s }]}>
            <Text style={[styles.ctaText, { color: colors[0], fontSize: 11.5 * s }]}>{item.cta} ›</Text>
          </View>
        ) : null}
      </View>

      {images.length === 1 ? (
        <Image
          source={{ uri: images[0] }}
          resizeMode="contain"
          style={{ position: "absolute", right: 10 * s, top: height * 0.1, width: width * 0.4, height: height * 0.8 }}
        />
      ) : images.length > 1 ? (
        <>
          <Image
            source={{ uri: images[0] }}
            resizeMode="contain"
            style={{ position: "absolute", right: width * 0.16, top: height * 0.12, width: width * 0.28, height: height * 0.62 }}
          />
          <Image
            source={{ uri: images[1] }}
            resizeMode="contain"
            style={{ position: "absolute", right: 8 * s, bottom: height * 0.06, width: width * 0.24, height: height * 0.72 }}
          />
        </>
      ) : null}
    </LinearGradient>
  );
}

export default function BannerCarousel({ banners = [], onPress }) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const listRef = useRef(null);
  const count = banners.length;

  useEffect(() => {
    if (count < 2 || !width) return undefined;
    const t = setInterval(() => {
      setIndex((i) => {
        const next = (i + 1) % count;
        listRef.current?.scrollToOffset({ offset: next * width, animated: true });
        return next;
      });
    }, AUTO_MS);
    return () => clearInterval(t);
  }, [count, width]);

  if (!count) return null;

  const height = width / ASPECT;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.wrap}>
      {width ? (
        <FlatList
          ref={listRef}
          data={banners}
          keyExtractor={(b) => String(b.id)}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          renderItem={({ item }) => (
            <TouchableOpacity activeOpacity={0.9} disabled={!onPress} onPress={() => onPress?.(item)}>
              {item.banner_image ? (
                <Image
                  source={{ uri: item.banner_image }}
                  style={{ width, height, borderRadius: radius.l }}
                  resizeMode="cover"
                />
              ) : (
                <PromoBanner item={item} width={width} height={height} />
              )}
            </TouchableOpacity>
          )}
        />
      ) : null}
      {count > 1 ? (
        <View style={styles.dots}>
          {banners.map((b, i) => (
            <View key={b.id} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 24 },
  promo: { borderRadius: radius.l, overflow: "hidden", justifyContent: "center" },
  circle: { position: "absolute", backgroundColor: "rgba(255,255,255,0.12)" },
  promoText: { zIndex: 1 },
  promoTitle: { color: "#FFFFFF", fontWeight: "800" },
  promoSubtitle: { color: "rgba(255,255,255,0.9)", fontWeight: "500" },
  cta: { alignSelf: "flex-start", backgroundColor: "#FFFFFF", borderRadius: 999 },
  ctaText: { fontWeight: "700" },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 5,
    marginTop: 10,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#D0D0D0" },
  dotActive: { width: 18, backgroundColor: ECOM.accent },
});
