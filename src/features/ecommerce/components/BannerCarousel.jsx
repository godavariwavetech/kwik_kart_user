import React, { useEffect, useRef, useState } from "react";
import { View, Image, FlatList, StyleSheet } from "react-native";
import { radius } from "../../../theme";
import { ECOM } from "../palette";

// Taller than the source art (1167x350); resizeMode "cover" crops the sides to fill.
const ASPECT = 2.2;
const AUTO_MS = 4000;

export default function BannerCarousel({ banners = [] }) {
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
            <Image
              source={{ uri: item.banner_image }}
              style={{ width, height: width / ASPECT, borderRadius: radius.l }}
              resizeMode="cover"
            />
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
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 5,
    marginTop: 10,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#A8A39B" },
  dotActive: { width: 18, backgroundColor: ECOM.accent },
});
