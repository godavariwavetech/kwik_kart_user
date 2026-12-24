import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, FlatList, TextInput, TouchableOpacity, StatusBar, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as discoverApi from '../../../api/endpoints/discover';
import { ListSkeleton } from '../DiscoverSkeleton';
import { C, CONTEST_COVER_H, ItemCard, EmptyState, DiscoverNav, runItemAction, screenStyles as S } from '../DiscoverUi';

const SEG = [['', 'All'], ['public', 'Public'], ['private', 'Private']];

// Fashion contests of the exhibitions: All / Public / Private. A private contest adapts to the visitor's
// request: Request to Join -> Request Pending -> open (once approved).
export default function DiscoverContestsScreen({ navigation, route }) {
  const [q, setQ] = useState('');
  const [access, setAccess] = useState(route?.params?.access || '');
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const res = await discoverApi.contests({ q: q.trim() || undefined, access: access || undefined });
      if (mine !== seq.current) return;
      setRows(res.data.contests);
      setError(null);
    } catch (e) {
      if (mine === seq.current) setError(e.message || 'Could not load');
    }
  }, [q, access]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const act = async (item) => {
    setBusyId(item.id);
    const changed = await runItemAction({ kind: 'contest', item, navigation });
    setBusyId(null);
    if (changed) load();
  };

  return (
    <SafeAreaView style={S.bg} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={C.white} />
      <View style={S.header}>
        <View style={{ flex: 1 }}>
          <Text style={S.title}>Fashion Contests</Text>
          <Text style={S.sub}>Enter, get votes, win prizes</Text>
        </View>
      </View>
      <View style={S.search}>
        <Icon name="search-outline" size={18} color={C.slate} />
        <TextInput style={S.searchInput} value={q} onChangeText={setQ} placeholder="Search contests" placeholderTextColor={C.slate} />
      </View>
      <View style={S.chips}>
        {SEG.map(([v, l]) => (
          <TouchableOpacity key={l} style={[S.chip, access === v && S.chipOn]} activeOpacity={0.8} onPress={() => setAccess(v)}>
            <Text style={[S.chipText, access === v && S.chipTextOn]}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* flex:1 so the bottom bar stays at the bottom while loading / on error, not under the spinner */}
      {rows === null ? (
        <View style={{ flex: 1 }}>
          {error ? <EmptyState icon="cloud-offline-outline" title="Couldn't load contests" text={error} /> : <ListSkeleton coverHeight={CONTEST_COVER_H} />}
        </View>
      ) : null}
      {rows ? (
        <FlatList
          style={{ flex: 1 }}
          data={rows}
          keyExtractor={(x) => String(x.id)}
          contentContainerStyle={{ padding: 16, gap: 14 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={C.orange} />}
          ListEmptyComponent={<EmptyState icon="trophy-outline" title="No contests right now" text="Contests of live and upcoming exhibitions will show up here." />}
          renderItem={({ item }) => (
            <ItemCard
              kind="contest"
              item={item}
              width="100%"
              coverHeight={CONTEST_COVER_H}
              busy={busyId === item.id}
              onPress={() => navigation.navigate('DiscoverContestDetail', { id: item.id })}
              onAction={() => act(item)}
            />
          )}
        />
      ) : null}
      <DiscoverNav navigation={navigation} active="DiscoverContests" />
    </SafeAreaView>
  );
}
