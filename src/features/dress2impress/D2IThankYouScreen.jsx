import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Reveal } from '../ecommerce/components/OrderPlacedAnimation';
import { D, SERIF } from './d2i';
import { D2IHeader, PrimaryButton, Wave } from './D2IUi';

// Shown after a store is recommended. Back to Home returns to Visitor Home on My Stores, where the new store is listed.
export default function D2IThankYouScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const home = () => navigation.popTo('VisitorHome', { tab: 'stores' });
  return (
    <View style={styles.page}>
      <D2IHeader onBack={home} title="Add Favorite Store" paddingTop={insets.top + 6} />
      <View style={styles.body}>
        <View style={styles.illu}>
          <MaterialCommunityIcons name="storefront" size={120} color={D.danger} />
          <View style={styles.check}><Icon name="checkmark" size={34} color="#FFFFFF" /></View>
        </View>
        <Reveal delay={150}><Text style={styles.title}>Thank You!</Text></Reveal>
        <Reveal delay={300}><Text style={styles.sub}>We will notify you once the{'\n'}store is live.</Text></Reveal>
        <Reveal delay={450} style={{ alignSelf: 'stretch' }}>
          <View style={styles.note}>
            <MaterialCommunityIcons name="bell-ring-outline" size={52} color={D.burgundy} />
            <View style={{ flex: 1, paddingLeft: 14 }}>
              <Text style={styles.noteText}>Remember, get</Text>
              <Text style={styles.off}>25% OFF</Text>
              <Text style={styles.noteText}>on your first order from the new store.</Text>
            </View>
          </View>
        </Reveal>
        <View style={{ alignSelf: 'stretch', paddingHorizontal: 30, marginTop: 24 }}>
          <PrimaryButton label="Back to Home" icon="home-outline" onPress={home} />
        </View>
      </View>
      <Wave height={64 + insets.bottom} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: D.paper },
  body: { flex: 1, alignItems: 'center', paddingTop: 10 },
  illu: { width: 240, height: 200, borderRadius: 120, backgroundColor: D.tint2, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  check: { position: 'absolute', bottom: 22, width: 62, height: 62, borderRadius: 31, backgroundColor: D.ok, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: '#FFFFFF' },
  title: { ...SERIF, fontStyle: 'normal', fontSize: 40, fontWeight: '800', color: D.deep, textAlign: 'center' },
  sub: { fontSize: 20, color: D.muted, textAlign: 'center', marginTop: 8, lineHeight: 28 },
  note: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FBE3EA', borderRadius: 18, padding: 18, marginTop: 22, marginHorizontal: 22 },
  noteText: { fontSize: 17, color: D.ink, fontWeight: '600', lineHeight: 24 },
  off: { alignSelf: 'flex-start', backgroundColor: D.burgundy, color: '#FFFFFF', fontSize: 24, fontWeight: '900', paddingHorizontal: 10, marginVertical: 3, overflow: 'hidden' },
});
