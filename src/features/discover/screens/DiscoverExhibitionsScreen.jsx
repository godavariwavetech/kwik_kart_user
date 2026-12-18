import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, FlatList, TextInput, TouchableOpacity, Modal, StatusBar, RefreshControl, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as discoverApi from '../../../api/endpoints/discover';
import { C, ItemCard, EmptyState, DiscoverNav, runItemAction, screenStyles as S } from '../DiscoverUi';

const ACCESS_CHIPS = [['', 'All'], ['public', 'Public'], ['private', 'Private'], ['invite_only', 'Invite only']];
const WHEN = [['week', 'This week'], ['month', 'This month'], ['3months', 'Next 3 months']];
const SORT = [['soon', 'Starting soon'], ['new', 'Newest']];

function Chip({ on, label, onPress }) {
  return (
    <TouchableOpacity style={[S.chip, on && S.chipOn]} activeOpacity={0.8} onPress={onPress}>
      <Text style={[S.chipText, on && S.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  );
}

// Browse every exhibition: search, access chips, and a filter sheet (access, dates, city, sort).
export default function DiscoverExhibitionsScreen({ navigation, route }) {
  const [q, setQ] = useState(route?.params?.q || '');
  const [f, setF] = useState({ access: route?.params?.access || '', when: '', city: '', sort: 'soon' });
  const [draft, setDraft] = useState(f);
  const [sheet, setSheet] = useState(false);
  const [rows, setRows] = useState(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const res = await discoverApi.exhibitions({ q: q.trim() || undefined, access: f.access || undefined, when: f.when || undefined, city: f.city.trim() || undefined, sort: f.sort });
      if (mine !== seq.current) return; // a newer search is already running
      setRows(res.data.exhibitions);
      setTotal(res.data.total);
      setError(null);
    } catch (e) {
      if (mine === seq.current) setError(e.message || 'Could not load');
    }
  }, [q, f]);

  // Search as you type, a little after the last key.
  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);
  // Come back from a detail page with the freshest join / request state.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const act = async (item) => {
    setBusyId(item.id);
    const changed = await runItemAction({ kind: 'exhibition', item, navigation });
    setBusyId(null);
    if (changed) load();
  };

  const apply = () => { setF(draft); setSheet(false); };
  const activeFilters = [f.when, f.city.trim(), f.sort !== 'soon' ? 'x' : ''].filter(Boolean).length;

  return (
    <SafeAreaView style={S.bg} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor={C.white} />
      <View style={S.header}>
        <View style={{ flex: 1 }}>
          <Text style={S.title}>Exhibitions</Text>
          <Text style={S.sub}>{rows ? `${total} ${total === 1 ? 'exhibition' : 'exhibitions'}` : ' '}</Text>
        </View>
        <TouchableOpacity style={styles.filterBtn} onPress={() => { setDraft(f); setSheet(true); }} activeOpacity={0.8}>
          <Icon name="options-outline" size={18} color={C.white} />
          {activeFilters ? <View style={styles.dot} /> : null}
        </TouchableOpacity>
      </View>
      <View style={S.search}>
        <Icon name="search-outline" size={18} color={C.slate} />
        <TextInput style={S.searchInput} value={q} onChangeText={setQ} placeholder="Search exhibitions or city" placeholderTextColor={C.slate} />
      </View>
      <View style={S.chips}>
        {ACCESS_CHIPS.map(([v, l]) => <Chip key={l} on={f.access === v} label={l} onPress={() => setF({ ...f, access: v })} />)}
      </View>

      {/* flex:1 so the bottom bar stays at the bottom while loading / on error, not under the spinner */}
      {rows === null ? (
        <View style={{ flex: 1 }}>
          {error ? <EmptyState icon="cloud-offline-outline" title="Couldn't load exhibitions" text={error} /> : <ActivityIndicator style={{ marginTop: 40 }} color={C.orange} />}
        </View>
      ) : null}
      {rows ? (
        <FlatList
          style={{ flex: 1 }}
          data={rows}
          keyExtractor={(x) => String(x.id)}
          contentContainerStyle={{ padding: 16, gap: 14 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={C.orange} />}
          ListEmptyComponent={<EmptyState title="No exhibitions found" text="Try a different search or clear the filters." />}
          renderItem={({ item }) => (
            <ItemCard
              kind="exhibition"
              item={item}
              width="100%"
              busy={busyId === item.id}
              onPress={() => navigation.navigate('DiscoverExhibitionDetail', { id: item.id })}
              onAction={() => act(item)}
            />
          )}
        />
      ) : null}
      <DiscoverNav navigation={navigation} active="DiscoverExhibitions" />

      <Modal visible={sheet} transparent animationType="slide" onRequestClose={() => setSheet(false)}>
        <TouchableOpacity style={styles.dim} activeOpacity={1} onPress={() => setSheet(false)} />
        <View style={styles.sheet}>
          <View style={styles.sheetHead}>
            <Text style={S.title}>Filter exhibitions</Text>
            <TouchableOpacity onPress={() => setDraft({ access: '', when: '', city: '', sort: 'soon' })}><Text style={styles.clear}>Clear all</Text></TouchableOpacity>
          </View>
          <Text style={styles.label}>ACCESS</Text>
          <View style={styles.wrap}>{ACCESS_CHIPS.map(([v, l]) => <Chip key={l} on={draft.access === v} label={l} onPress={() => setDraft({ ...draft, access: v })} />)}</View>
          <Text style={styles.label}>DATES</Text>
          <View style={styles.wrap}>{WHEN.map(([v, l]) => <Chip key={v} on={draft.when === v} label={l} onPress={() => setDraft({ ...draft, when: draft.when === v ? '' : v })} />)}</View>
          <Text style={styles.label}>CITY</Text>
          <TextInput style={styles.cityInput} value={draft.city} onChangeText={(v) => setDraft({ ...draft, city: v })} placeholder="e.g. Hyderabad" placeholderTextColor={C.slate} />
          <Text style={styles.label}>SORT BY</Text>
          <View style={styles.wrap}>{SORT.map(([v, l]) => <Chip key={v} on={draft.sort === v} label={l} onPress={() => setDraft({ ...draft, sort: v })} />)}</View>
          <TouchableOpacity style={styles.apply} onPress={apply} activeOpacity={0.85}><Text style={styles.applyText}>Apply filters</Text></TouchableOpacity>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  filterBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 6, right: 6, width: 9, height: 9, borderRadius: 5, backgroundColor: C.orange },
  dim: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)' },
  sheet: { backgroundColor: C.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingBottom: 28 },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  clear: { color: C.deep, fontWeight: '700', fontSize: 13 },
  label: { fontSize: 11, fontWeight: '800', color: C.slate, letterSpacing: 1, marginTop: 14, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cityInput: { borderWidth: 1, borderColor: C.mist, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: C.ink },
  apply: { backgroundColor: C.orange, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 20 },
  applyText: { color: C.white, fontWeight: '800', fontSize: 15 },
});
