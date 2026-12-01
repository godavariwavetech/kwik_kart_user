import React, { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as contestApi from '../../../api/endpoints/fashionContestCustomer';

// Home entry point for Fashion Contest. Shown only when the server says this store is a Clothing
// store the user belongs to AND it has a contest to show; renders nothing otherwise (grocery,
// pharmacy, a failed request...), so other stores' home screens are untouched.
export const CONTEST_PURPLE = '#6D3AE8';

export default function FashionContestCard({ orgId, orgName }) {
  const navigation = useNavigation();
  const [contests, setContests] = useState([]);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      if (!orgId) {
        setContests([]);
        return undefined;
      }
      contestApi
        .listContests(orgId)
        .then((res) => live && setContests(res.data?.enabled ? res.data.contests || [] : []))
        .catch(() => live && setContests([]));
      return () => {
        live = false;
      };
    }, [orgId]),
  );

  if (!contests.length) return null;
  const live = contests.find((c) => c.status === 'active');
  const lead = live || contests[0];
  const ongoing = contests.filter((c) => c.status === 'active').length;

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.9}
      onPress={() => navigation.navigate('UserFashionContests', { orgId, orgName })}
    >
      <View style={styles.icon}>
        <Icon name="trophy" size={26} color="#FFFFFF" />
      </View>
      <View style={styles.info}>
        <Text style={styles.kicker}>{live ? 'FASHION CONTEST · LIVE' : 'FASHION CONTEST'}</Text>
        <Text style={styles.title} numberOfLines={1}>{lead.title}</Text>
        <Text style={styles.sub} numberOfLines={1}>
          {ongoing > 1 ? `${ongoing} contests running · ` : ''}{lead.top_prize ? `Win ${lead.top_prize}` : 'See details & prizes'}
        </Text>
      </View>
      <Icon name="chevron-forward" size={20} color="#FFFFFF" />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: CONTEST_PURPLE,
    borderRadius: 16,
    padding: 14,
  },
  icon: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  info: { flex: 1, marginRight: 8 },
  kicker: { fontSize: 10.5, fontWeight: '800', color: '#E4DAFF', letterSpacing: 0.6 },
  title: { fontSize: 15.5, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
  sub: { fontSize: 12, color: '#E4DAFF', marginTop: 2 },
});
