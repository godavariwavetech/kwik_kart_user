import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { ADMIN_STATS, EXHIBITION_STATUS, MOCK_EXHIBITIONS, MOCK_REQUESTS } from './exhibitionData';
import { Btn, Page, Pill, RoleBar, X } from './exhibitionUi';

// Admin dashboard (static): the person who created the exhibition. Stalls, pending requests, items,
// recent requests, and the share link.
export default function ExhibitionAdminScreen({ navigation, route }) {
  const exhibition = MOCK_EXHIBITIONS.find((x) => x.id === route?.params?.exhibitionId) || MOCK_EXHIBITIONS[0];
  const st = EXHIBITION_STATUS[exhibition.status];
  const recent = MOCK_REQUESTS.filter((r) => r.status === 'pending').slice(0, 2);

  const tile = (value, label, color, onPress, hot) => (
    <TouchableOpacity style={[styles.tile, hot && styles.tileHot]} activeOpacity={0.85} onPress={onPress}>
      <Text style={[styles.tileValue, { color }]}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <Page navigation={navigation} title={exhibition.name} subtitle="Exhibition Admin" right={<Pill label={st.label} color={st.color} bg={st.bg} />}>
      <RoleBar navigation={navigation} active="admin" exhibitionId={exhibition.id} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.tiles}>
          {tile(ADMIN_STATS.stalls, 'Stalls', X.ink, () => navigation.navigate('ExhibitionStallsAdmin', { exhibitionId: exhibition.id }))}
          {tile(ADMIN_STATS.pending, 'Pending', X.orange, () => navigation.navigate('ExhibitionApprovals', { exhibitionId: exhibition.id }), true)}
          {tile(ADMIN_STATS.items, 'Items', X.ink, () => navigation.navigate('ExhibitionStallsAdmin', { exhibitionId: exhibition.id }))}
        </View>

        <View style={styles.rowHead}>
          <Text style={styles.section}>Recent requests</Text>
          <TouchableOpacity onPress={() => navigation.navigate('ExhibitionApprovals', { exhibitionId: exhibition.id })}>
            <Text style={styles.link}>View all</Text>
          </TouchableOpacity>
        </View>
        {recent.map((r) => (
          <TouchableOpacity key={r.id} style={styles.req} activeOpacity={0.85} onPress={() => navigation.navigate('ExhibitionApprovals', { exhibitionId: exhibition.id })}>
            <View style={styles.reqIcon}><Icon name="storefront-outline" size={20} color={X.orange} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.reqName}>{r.shop}</Text>
              <Text style={styles.reqSub}>{r.type} · {r.owner}</Text>
            </View>
            <Pill label="Pending" color="#8C5A69" bg="#F1E3E7" />
          </TouchableOpacity>
        ))}

        <Text style={styles.section}>Manage</Text>
        <TouchableOpacity style={styles.menu} activeOpacity={0.85} onPress={() => navigation.navigate('ExhibitionApprovals', { exhibitionId: exhibition.id })}>
          <Icon name="checkmark-done-outline" size={20} color={X.orange} />
          <Text style={styles.menuText}>Approvals</Text>
          <View style={styles.badge}><Text style={styles.badgeText}>{ADMIN_STATS.pending}</Text></View>
          <Icon name="chevron-forward" size={18} color="#B3A6A1" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.menu} activeOpacity={0.85} onPress={() => navigation.navigate('ExhibitionStallsAdmin', { exhibitionId: exhibition.id })}>
          <Icon name="grid-outline" size={20} color={X.orange} />
          <Text style={styles.menuText}>Registered stalls</Text>
          <Icon name="chevron-forward" size={18} color="#B3A6A1" />
        </TouchableOpacity>

        <Btn label="Share exhibition link" icon="share-social-outline" color={X.orange} style={{ marginTop: 16 }} onPress={() => navigation.navigate('ExhibitionShare', { exhibitionId: exhibition.id })} />
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 32 },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: X.border, alignItems: 'center', paddingVertical: 16 },
  tileHot: { backgroundColor: X.orangeBg, borderColor: X.orangeBorder },
  tileValue: { fontSize: 24, fontWeight: '700' },
  tileLabel: { fontSize: 12, color: X.gray, marginTop: 2 },
  rowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  section: { fontSize: 14, fontWeight: '700', color: '#2B1A1F', marginTop: 20, marginBottom: 8 },
  link: { fontSize: 12.5, fontWeight: '700', color: X.orange, marginTop: 12 },
  req: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: X.border, padding: 12, marginBottom: 8 },
  reqIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: X.orangeBg, alignItems: 'center', justifyContent: 'center' },
  reqName: { fontSize: 14.5, fontWeight: '700', color: X.ink },
  reqSub: { fontSize: 12, color: X.gray, marginTop: 1 },
  menu: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: X.border, padding: 14, marginBottom: 8 },
  menuText: { flex: 1, fontSize: 14.5, fontWeight: '700', color: X.ink },
  badge: { backgroundColor: X.orange, borderRadius: 999, minWidth: 22, height: 22, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  badgeText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
});
