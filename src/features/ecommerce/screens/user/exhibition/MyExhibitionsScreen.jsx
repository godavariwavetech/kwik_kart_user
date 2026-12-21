import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../../../toast';
import * as exhibitionsApi from '../../../../../api/endpoints/exhibitions';
import { Page, PHASE, APPROVAL, fmtRange, X } from './exhibitionUi';
import { ExhibitionCardsSkeleton } from './ExhibitionSkeletons';
import { openSellerApp } from './openSellerApp';

const ROLE_LABEL = { admin: 'Exhibition Admin', seller: 'Seller', member: 'Member' };

// Exhibitions this login is in. Approved ones open the visitor view; a request still waiting for
// Super Admin shows its status (and only the creator ever sees it). Roles/approval come from the server.
export default function MyExhibitionsScreen({ navigation }) {
  const [list, setList] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await exhibitionsApi.myExhibitions();
      setList(res.data.exhibitions);
    } catch (e) {
      showToast(e.message);
      setList((p) => p || []);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  const refresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  const renderItem = ({ item }) => {
    const approved = item.approval_status === 'approved';
    const pill = approved ? PHASE[item.phase] || PHASE.LIVE : APPROVAL[item.approval_status];
    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={approved ? 0.85 : 1}
        onPress={() => approved && navigation.navigate('ExhibitionHome', { exhibitionId: item.id })}
      >
        <View style={styles.top}>
          <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
          <View style={[styles.pill, { backgroundColor: pill.bg }]}>
            <View style={[styles.dot, { backgroundColor: pill.color }]} />
            <Text style={[styles.pillText, { color: pill.color }]}>{pill.label}</Text>
          </View>
        </View>
        <Text style={styles.sub}>{fmtRange(item.start_date, item.end_date)}</Text>
        {item.venue_address ? <Text style={styles.sub} numberOfLines={1}>{item.venue_address}</Text> : null}
        <View style={styles.roles}>
          {item.roles.map((r) => (
            <View key={r} style={styles.role}><Text style={styles.roleText}>{ROLE_LABEL[r]}</Text></View>
          ))}
        </View>
        {!approved ? (
          <Text style={styles.note}>
            {item.approval_status === 'rejected'
              ? `Not approved${item.rejection_reason ? `: ${item.rejection_reason}` : '.'}`
              : 'Waiting for Super Admin approval. You will be able to open it once it is approved.'}
          </Text>
        ) : item.roles.includes('admin') || item.roles.includes('seller') ? (
          <View>
            <Text style={styles.note}>
              {item.roles.includes('admin') ? 'You run this exhibition.' : 'You have a stall here.'} Manage it in the KwikKart Seller app with this same mobile number
              (My Organizations, Exhibitions).
            </Text>
            <TouchableOpacity style={styles.sellerBtn} activeOpacity={0.85} onPress={openSellerApp}>
              <Icon name="open-outline" size={16} color="#FFFFFF" />
              <Text style={styles.sellerBtnText}>Open Seller app</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </TouchableOpacity>
    );
  };

  return (
    <Page navigation={navigation} title="My exhibitions" subtitle="Exhibitions you created, sell in or joined">
      {list === null ? <ExhibitionCardsSkeleton /> : (
        <FlatList
          data={list}
          keyExtractor={(e) => String(e.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Icon name="calendar-outline" size={42} color="#B3A6A1" />
              <Text style={styles.emptyTitle}>No exhibitions yet</Text>
              <Text style={styles.emptySub}>Join one with a code, or create your own.</Text>
              <TouchableOpacity style={styles.joinBtn} activeOpacity={0.85} onPress={() => navigation.navigate('JoinExhibition')}>
                <Text style={styles.joinText}>Join with code</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 32, gap: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 22, borderWidth: 1, borderColor: X.border, padding: 16 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  title: { flex: 1, fontSize: 16, fontWeight: '700', color: X.ink },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 11, fontWeight: '700' },
  sub: { fontSize: 12.5, color: X.gray, marginTop: 4 },
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  role: { backgroundColor: '#F3E6EA', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  roleText: { fontSize: 11, fontWeight: '700', color: X.darkGreen },
  note: { fontSize: 12, color: '#8C5A69', marginTop: 10, lineHeight: 17 },
  sellerBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: X.orange, borderRadius: 999, height: 42, marginTop: 12 },
  sellerBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  empty: { alignItems: 'center', paddingTop: 60 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#2B1A1F', marginTop: 12 },
  emptySub: { fontSize: 13, color: X.gray, marginTop: 4 },
  joinBtn: { backgroundColor: X.green, borderRadius: 999, paddingHorizontal: 22, height: 44, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  joinText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
