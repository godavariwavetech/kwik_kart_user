import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const ORANGE = '#E0600F';
const GREEN = '#2E7D32';

// Exhibition Mode on the Join Store screen: pick Create or Join existing.
// Both lead to their own screens (UI only for now).
export default function ExhibitionModeSection({ navigation }) {
  return (
    <View>
      <View style={[styles.card, styles.createCard]}>
        <View style={styles.head}>
          <View style={[styles.icon, { backgroundColor: '#FDE3CC' }]}>
            <MaterialCommunityIcons name="calendar-star" size={24} color={ORANGE} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Create Exhibition</Text>
            <Text style={styles.sub}>Host your own exhibition. You become its Exhibition Admin.</Text>
          </View>
        </View>
        {[
          ['Add name, dates and venue', 'document-text-outline'],
          ['Approve stalls and give stall numbers', 'checkmark-done-outline'],
          ['Share the exhibition link or code', 'share-social-outline'],
        ].map(([t, ic]) => (
          <View key={t} style={styles.point}>
            <Icon name={ic} size={16} color={ORANGE} />
            <Text style={styles.pointText}>{t}</Text>
          </View>
        ))}
        <TouchableOpacity
          style={[styles.btn, { backgroundColor: ORANGE }]}
          activeOpacity={0.85}
          onPress={() => navigation.navigate('CreateExhibition')}
        >
          <Text style={styles.btnText}>Create Exhibition</Text>
          <Icon name="arrow-forward" size={18} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.note}>Your exhibition is sent to Super Admin for approval before it goes live.</Text>
      </View>

      <View style={styles.orRow}>
        <View style={styles.orLine} />
        <Text style={styles.orText}>OR</Text>
        <View style={styles.orLine} />
      </View>

      <View style={[styles.card, styles.joinCard]}>
        <View style={styles.head}>
          <View style={[styles.icon, { backgroundColor: '#DDEFD5' }]}>
            <MaterialCommunityIcons name="storefront-outline" size={24} color={GREEN} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Join Existing Exhibition</Text>
            <Text style={styles.sub}>Join with the code or link shared by the exhibition organiser.</Text>
          </View>
        </View>
        {[
          ['Open the link or enter the code', 'link-outline'],
          ['Try products with Virtual Try-On', 'shirt-outline'],
          ['Want to sell? Request your own stall', 'add-circle-outline'],
        ].map(([t, ic]) => (
          <View key={t} style={styles.point}>
            <Icon name={ic} size={16} color={GREEN} />
            <Text style={styles.pointText}>{t}</Text>
          </View>
        ))}
        <TouchableOpacity
          style={[styles.btn, { backgroundColor: '#44A114' }]}
          activeOpacity={0.85}
          onPress={() => navigation.navigate('JoinExhibition')}
        >
          <Text style={styles.btnText}>Join with Code</Text>
          <Icon name="arrow-forward" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.mineRow} activeOpacity={0.85} onPress={() => navigation.navigate('MyExhibitions')}>
        <MaterialCommunityIcons name="calendar-check-outline" size={20} color={ORANGE} />
        <Text style={styles.mineText}>My exhibitions</Text>
        <Icon name="chevron-forward" size={18} color="#9AA4B2" />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, padding: 16 },
  createCard: { backgroundColor: 'rgba(255, 244, 232, 0.95)', borderWidth: 1, borderColor: '#FBE3C8' },
  joinCard: { backgroundColor: 'rgba(234, 245, 228, 0.92)' },
  head: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  icon: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  title: { fontSize: 17, fontWeight: '700', color: '#1A1A1A' },
  sub: { fontSize: 12, color: '#6B7280', marginTop: 2, lineHeight: 17 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
  pointText: { fontSize: 13, color: '#374151', flex: 1 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 12, marginTop: 14 },
  btnText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  note: { fontSize: 11.5, color: '#9A5B1F', textAlign: 'center', marginTop: 10 },
  orRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 14, gap: 10 },
  orLine: { flex: 1, height: 1, backgroundColor: '#E3E8E0' },
  orText: { fontSize: 12, fontWeight: '700', color: '#9AA4B2' },
  mineRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E3E8E0', paddingHorizontal: 14, height: 50, marginTop: 14 },
  mineText: { flex: 1, fontSize: 14, fontWeight: '700', color: '#1A1A1A' },
});
