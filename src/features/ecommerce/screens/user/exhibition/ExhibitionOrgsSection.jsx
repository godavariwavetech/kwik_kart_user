import React, { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as exhibitionsApi from '../../../../../api/endpoints/exhibitions';
import { PHASE, APPROVAL, fmtRange, X } from './exhibitionUi';

const ROLE_LABEL = { admin: 'Admin', seller: 'Seller', member: 'Member' };

// "Exhibitions" part of My Organizations (switch screen): the exhibitions this login created, sells in
// or joined, next to the stores above. An approved one opens its visitor Home; one still waiting for
// Super Admin shows its status. Quiet when there are none. Roles/approval come from the server.
export default function ExhibitionOrgsSection({ navigation }) {
  const [list, setList] = useState([]);

  useFocusEffect(
    useCallback(() => {
      exhibitionsApi.myExhibitions().then((r) => setList(r.data.exhibitions || [])).catch(() => {});
    }, []),
  );

  if (!list.length) return null;
  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>Exhibitions</Text>
      {list.map((e) => {
        const approved = e.approval_status === 'approved';
        const pill = approved ? PHASE[e.phase] || PHASE.LIVE : APPROVAL[e.approval_status];
        return (
          <TouchableOpacity
            key={e.id}
            style={styles.card}
            activeOpacity={approved ? 0.85 : 1}
            onPress={() => approved && navigation.navigate('ExhibitionHome', { exhibitionId: e.id })}
          >
            <View style={styles.icon}><Icon name="calendar-outline" size={20} color={X.orange} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={1}>{e.title}</Text>
              <Text style={styles.sub} numberOfLines={1}>{fmtRange(e.start_date, e.end_date)}</Text>
              <View style={styles.row}>
                <View style={[styles.pill, { backgroundColor: pill.bg }]}>
                  <Text style={[styles.pillText, { color: pill.color }]}>{pill.label}</Text>
                </View>
                {e.roles.map((r) => <Text key={r} style={styles.role}>{ROLE_LABEL[r]}</Text>)}
              </View>
            </View>
            {approved ? <Icon name="chevron-forward" size={18} color="#B3A6A1" /> : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 14 },
  heading: { fontSize: 13, fontWeight: '700', color: '#2B1A1F', marginBottom: 8 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: X.orangeBorder, padding: 12, marginBottom: 10 },
  icon: { width: 42, height: 42, borderRadius: 14, backgroundColor: X.orangeBg, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 13.5, fontWeight: '700', color: '#2B1A1F' },
  sub: { fontSize: 11, color: '#7D6F70', marginTop: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  pillText: { fontSize: 10.5, fontWeight: '700' },
  role: { fontSize: 10.5, fontWeight: '700', color: '#4E7D5B' },
});
