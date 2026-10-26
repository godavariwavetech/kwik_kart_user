import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  TouchableOpacity,
  Animated,
  Easing,
  useWindowDimensions,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

// Admin Home's "share your QR PDF" reminder (2026-10-16) -- a centred card that zooms in on
// open and zooms back out on close. The parent only flips `visible`; the card stays mounted
// through the exit animation and unmounts after it. Colours follow Admin Home's COLORS.
const C = {
  green: '#27AE60',
  greenBg: '#EAF8EE',
  textDark: '#1A1A1A',
  textLight: '#777777',
  border: '#ECEEF2',
};

export default function QrReminderPopup({ visible, onClose, onDownload, onShare }) {
  const { width } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const scale = useRef(new Animated.Value(0.8)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      scale.setValue(0.8);
      fade.setValue(0);
      Animated.parallel([
        Animated.spring(scale, { toValue: 1, friction: 6, tension: 90, useNativeDriver: true }),
        Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
      ]).start();
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(scale, {
          toValue: 0.8,
          duration: 160,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(fade, { toValue: 0, duration: 160, useNativeDriver: true }),
      ]).start(() => setMounted(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.center}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: fade }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>

        <Animated.View
          style={[
            styles.card,
            { width: Math.min(width - 32, 420), opacity: fade, transform: [{ scale }] },
          ]}
        >
          <TouchableOpacity style={styles.close} onPress={onClose} hitSlop={10} activeOpacity={0.7}>
            <Icon name="close" size={20} color={C.textLight} />
          </TouchableOpacity>

          <View style={styles.iconRing}>
            <MaterialCommunityIcons name="qrcode-scan" size={34} color={C.green} />
          </View>
          <Text style={styles.title}>Invite your customers to your Super Mart! ❤️</Text>
          <Text style={styles.text}>
            Share your Shop QR Code on WhatsApp or display it at your store. Let customers scan,
            explore your products, and order directly from you.
          </Text>

          <TouchableOpacity style={styles.primary} activeOpacity={0.85} onPress={onDownload}>
            <Icon name="download-outline" size={20} color="#FFFFFF" />
            <Text style={styles.primaryText}>Download QR PDF</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.secondary} activeOpacity={0.8} onPress={onShare}>
            <Icon name="share-social-outline" size={20} color={C.green} />
            <Text style={styles.secondaryText}>Share QR PDF</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.later} activeOpacity={0.7} onPress={onClose}>
            <Text style={styles.laterText}>Maybe Later</Text>
          </TouchableOpacity>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.45)' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 26,
    paddingBottom: 10,
    alignItems: 'center',
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  close: { position: 'absolute', top: 12, right: 12, padding: 4 },
  iconRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: C.greenBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: { fontSize: 19, fontWeight: 'bold', color: C.textDark, textAlign: 'center' },
  text: {
    fontSize: 14,
    lineHeight: 21,
    color: C.textLight,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 20,
  },
  primary: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.green,
    borderRadius: 14,
    paddingVertical: 14,
  },
  primaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700', marginLeft: 8 },
  secondary: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: C.green,
    borderRadius: 14,
    paddingVertical: 13,
    marginTop: 10,
  },
  secondaryText: { color: C.green, fontSize: 15, fontWeight: '700', marginLeft: 8 },
  later: { paddingVertical: 12, paddingHorizontal: 24, marginTop: 4 },
  laterText: { fontSize: 15, fontWeight: '600', color: C.textLight },
});
