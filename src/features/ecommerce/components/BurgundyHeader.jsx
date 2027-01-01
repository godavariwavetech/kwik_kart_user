import React from 'react';
import { View, Text, TouchableOpacity, StatusBar, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { ECOM } from '../palette';

// The "Your orders" header (YourOrdersScreen): burgundy bar, round back button, title with a small line under it.
// The light status bar is set only while the screen is focused: tabs stay mounted and would keep it on other pages.
export default function BurgundyHeader({ title, subtitle, onBack, right }) {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
      {focused ? <StatusBar barStyle="light-content" backgroundColor={ECOM.primary} /> : null}
      <TouchableOpacity style={styles.back} activeOpacity={0.8} onPress={onBack} accessibilityRole="button" accessibilityLabel="Back">
        <Icon name="arrow-back" size={24} color="#FFFFFF" />
      </TouchableOpacity>
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {right || null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingBottom: 24, backgroundColor: ECOM.primary,
    borderBottomLeftRadius: 28, borderBottomRightRadius: 28,
  },
  back: {
    marginRight: 14, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  text: { flex: 1, justifyContent: 'center', minHeight: 48 }, // same height with or without a subtitle
  title: { fontSize: 20, fontWeight: '800', color: '#F4ECDF', marginBottom: 2 },
  subtitle: { fontSize: 12, color: '#FFFFFF', opacity: 0.9 },
});
