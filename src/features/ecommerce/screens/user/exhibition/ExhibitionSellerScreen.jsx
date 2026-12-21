import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../../../toast';
import { MOCK_EXHIBITIONS, MY_STALL, aiToolsFor } from './exhibitionData';
import { Btn, Page, Pill, RoleBar, X } from './exhibitionUi';

const TOOL_ICONS = { 'AI product details': 'sparkles-outline', 'Virtual Try-On': 'shirt-outline', 'Fashion Contest': 'trophy-outline' };

// Seller dashboard (static): opens once the admin approves a stall. Shows my stall, the AI tools the
// stall's store type allows (set by KwikKart), and add / manage products. Exhibition products stay
// separate from the seller's regular store.
export default function ExhibitionSellerScreen({ navigation, route }) {
  const exhibition = MOCK_EXHIBITIONS.find((x) => x.id === route?.params?.exhibitionId) || MOCK_EXHIBITIONS[0];
  const tools = aiToolsFor(MY_STALL.type);

  return (
    <Page navigation={navigation} title="Seller dashboard" subtitle={exhibition.name}>
      <RoleBar navigation={navigation} active="seller" exhibitionId={exhibition.id} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.stall}>
          <View style={styles.no}><Text style={styles.noText}>{MY_STALL.stallNo}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.shop}>{MY_STALL.shop}</Text>
            <Text style={styles.sub}>Stall {MY_STALL.stallNo} · {MY_STALL.type} · {MY_STALL.products.length} products</Text>
          </View>
          <Pill label="Approved" color="#4E7D5B" bg="#EAF1EA" icon="checkmark-circle" />
        </View>

        <Text style={styles.section}>AI tools for this store type</Text>
        {tools.length === 0 ? <Text style={styles.empty}>No AI tools are enabled for this store type yet.</Text> : null}
        {tools.map((t) => (
          <TouchableOpacity key={t} style={styles.tool} activeOpacity={0.85} onPress={() => showToast(`${t} opens here`)}>
            <View style={styles.toolIcon}><Icon name={TOOL_ICONS[t] || 'sparkles-outline'} size={18} color={X.purple} /></View>
            <Text style={styles.toolText}>{t}</Text>
            <Icon name="chevron-forward" size={18} color="#A8A39B" />
          </TouchableOpacity>
        ))}

        <Text style={styles.section}>Products</Text>
        <Btn label="Add product" icon="add" color={X.purple} onPress={() => navigation.navigate('ExhibitionAddProduct', { exhibitionId: exhibition.id })} />
        <Btn label={`My products (${MY_STALL.products.length})`} icon="list-outline" color={X.purple} outline style={{ marginTop: 10 }} onPress={() => navigation.navigate('ExhibitionMyProducts', { exhibitionId: exhibition.id })} />

        <View style={styles.note}>
          <Icon name="information-circle-outline" size={16} color={X.gray} />
          <Text style={styles.noteText}>Exhibition products stay separate from your regular store.</Text>
        </View>
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 32 },
  stall: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#F4ECDD', borderWidth: 1, borderColor: '#F4ECDD', borderRadius: 18, padding: 14 },
  no: { width: 48, height: 48, borderRadius: 14, backgroundColor: X.purple, alignItems: 'center', justifyContent: 'center' },
  noText: { fontSize: 18, fontWeight: '700', color: '#FFFFFF' },
  shop: { fontSize: 16, fontWeight: '700', color: X.ink },
  sub: { fontSize: 12, color: X.gray, marginTop: 2 },
  section: { fontSize: 14, fontWeight: '700', color: '#262522', marginTop: 20, marginBottom: 8 },
  empty: { fontSize: 13, color: X.gray },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: X.border, padding: 12, marginBottom: 8 },
  toolIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: '#F4ECDD', alignItems: 'center', justifyContent: 'center' },
  toolText: { flex: 1, fontSize: 14.5, fontWeight: '700', color: X.ink },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  noteText: { flex: 1, fontSize: 12.5, color: X.gray },
});
