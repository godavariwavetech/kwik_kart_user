import React from 'react';
import { View, Text, StyleSheet, StatusBar } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import VendorHeader from './components/VendorHeader';
import VendorTabBar from './components/VendorTabBar';

// Generic stub — currently just Support, which has no design yet. Kept as a reusable
// component (route params drive title/icon/active) since more tab-bar destinations may
// land here again before they get real screens.
// `title`/`icon`/`active` come from each Stack.Screen's initialParams in RootNavigator.
export default function VendorComingSoonScreen({ navigation, route }) {
  const title = route?.params?.title || 'Coming Soon';
  const icon = route?.params?.icon || 'construct-outline';
  const active = route?.params?.active;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <VendorHeader navigation={navigation} title={title} />

      <View style={styles.body}>
        <Icon name={icon} size={48} color="#C9C9C9" />
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.sub}>This is coming soon.</Text>
      </View>

      <VendorTabBar navigation={navigation} active={active} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  title: { fontSize: 15, fontWeight: '700', color: '#1A1A1A', marginTop: 8 },
  sub: { fontSize: 12, color: '#8A8A8A' },
});
