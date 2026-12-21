import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Image, RefreshControl, ScrollView, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import { resolveImage } from '../../imageUrl';
import { showToast } from '../../toast';
import { PURPLE, PURPLE_SOFT, fmtRange, timeLine } from './fashionContestUserUi';
import { CONTEST_STATUS } from '../../fashionContest';
import { ContestCardsSkeleton } from '../../components/ContestSkeletons';
import { shareFashionContest } from '../../../../lib/share';

// Fashion Contest list for a Clothing store's customers: the contests the store's admin runs,
// grouped All / Ongoing / Upcoming / Completed (voting-closed ones sit under Completed) / Joined.
const TABS = [
  { key: 'all', label: 'All', statuses: ['active', 'upcoming', 'voting_closed', 'completed'] },
  { key: 'active', label: 'Ongoing', statuses: ['active'] },
  { key: 'upcoming', label: 'Upcoming', statuses: ['upcoming'] },
  { key: 'completed', label: 'Completed', statuses: ['voting_closed', 'completed'] },
  { key: 'mine', label: 'Joined', statuses: null }, // contests the customer has entered
];
const entriesText = (n) => `${n} ${n === 1 ? 'entry' : 'entries'}`;

export default function FashionContestsScreen() {
  const navigation = useNavigation();
  const params = useRoute().params || {};
  const activeOrgId = useSelector((s) => s.auth.activeOrgId);
  // Exhibition Mode: opened from an exhibition's home with its id. Then there is NO store org -- the
  // server lists only that exhibition's contests, and every screen after this one carries orgId null
  // (it finds the exhibition from the contest). Store Mode is unchanged.
  const exhibitionId = params.exhibitionId || null;
  const orgId = exhibitionId ? null : (params.orgId ?? activeOrgId);
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState('all');
  const [items, setItems] = useState(null);
  const [enabled, setEnabled] = useState(true);
  const [mine, setMine] = useState({}); // contest id -> the customer's own entries in it
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () =>
      contestApi
        .listContests(orgId, exhibitionId)
        .then((res) => {
          setEnabled(!!res.data.enabled);
          const list = res.data.contests || [];
          setItems(list);
          // Which contests the customer has entered: their entries come with each scoreboard.
          Promise.all(
            list.map((c) =>
              contestApi.getLeaderboard(c.id, orgId).then((r) => [c.id, r.data.mine || []]).catch(() => [c.id, []]),
            ),
          ).then((pairs) => setMine(Object.fromEntries(pairs)));
        })
        .catch((e) => {
          showToast(e.message);
          setItems((prev) => prev || []);
        }),
    [orgId, exhibitionId],
  );
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const statuses = TABS.find((t) => t.key === tab).statuses;
  const shown = (items || []).filter((c) => (statuses ? statuses.includes(c.status) : (mine[c.id] || []).length > 0));

  const renderItem = ({ item }) => {
    const img = item.banner_image ? resolveImage(item.banner_image) : null;
    const when = timeLine(item);
    // Once the organiser has declared the winners the card says so, so people open it to see who won.
    const declared = !!item.winner_declared;
    const st = declared
      ? { label: 'Winners declared', color: '#8C5A69', bg: '#F1E3E7' }
      : CONTEST_STATUS[item.status] || { label: item.status, color: '#7D6F70', bg: '#EEE4D6' };
    const joined = (mine[item.id] || []).length;
    const count = item.entries_count ?? item.participants_count;
    const open = () => navigation.navigate('UserFashionContestDetail', { orgId, id: item.id });
    return (
      <View style={styles.card}>
        <TouchableOpacity activeOpacity={0.9} onPress={open}>
          <View>
            {img ? (
              <Image source={{ uri: img }} style={styles.banner} />
            ) : (
              <View style={[styles.banner, styles.bannerEmpty]}>
                <Icon name="shirt-outline" size={40} color={PURPLE} />
              </View>
            )}
            <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
              <View style={[styles.statusDot, { backgroundColor: st.color }]} />
              <Text style={[styles.statusText, { color: st.color }]}>{st.label}</Text>
            </View>
          </View>
          <View style={styles.body}>
            <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
            {declared ? (
              <View style={styles.winnerStrip}>
                <Icon name="trophy" size={15} color="#8C5A69" />
                <Text style={styles.winnerStripText} numberOfLines={1}>Winners are out - open to see who won</Text>
              </View>
            ) : null}
            {item.description ? <Text style={styles.desc} numberOfLines={2}>{item.description}</Text> : null}
            <Text style={styles.tag} numberOfLines={1}>
              {item.hashtag ? `# ${String(item.hashtag).replace(/^#/, '')} · ` : ''}ID FC-{item.id}
            </Text>
            <View style={styles.infoRow}>
              <Icon name="calendar-outline" size={15} color="#7D6F70" />
              <Text style={styles.infoText} numberOfLines={1}>{fmtRange(item)}{when ? ` · ${when}` : ''}</Text>
            </View>
            <View style={styles.infoRow}>
              {item.top_prize ? (
                <View style={styles.prizePill}>
                  <Icon name="trophy-outline" size={15} color="#8C5A69" />
                  <Text style={styles.prizeText} numberOfLines={1}>{item.top_prize}</Text>
                </View>
              ) : <View style={{ flex: 1 }} />}
              {count != null ? (
                <View style={styles.count}>
                  <Icon name="people-outline" size={16} color="#7D6F70" />
                  <Text style={styles.countText}>{count}</Text>
                </View>
              ) : null}
            </View>
            {joined ? (
              <View style={styles.joined}>
                <Icon name="checkmark-circle" size={14} color="#4E7D5B" />
                <Text style={styles.joinedText}>You're participating · {entriesText(joined)}</Text>
              </View>
            ) : null}
          </View>
        </TouchableOpacity>
        {exhibitionId ? null : (
          <TouchableOpacity style={styles.shareBtn} activeOpacity={0.8} hitSlop={8} onPress={() => shareFashionContest(item, orgId)}>
            <Icon name="share-social" size={18} color={PURPLE} />
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.cta} activeOpacity={0.9} onPress={open}>
          <Text style={styles.ctaText}>{declared ? 'See Winners' : !joined && item.status === 'active' ? 'Join Contest' : 'View Contest'}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        {params.tab || exhibitionId ? null : (
          <TouchableOpacity style={styles.back} activeOpacity={0.8} onPress={() => navigation.goBack()}>
            <Icon name="chevron-back" size={22} color="#2B1A1F" />
          </TouchableOpacity>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Fashion Contests</Text>
          <Text style={styles.headerSub} numberOfLines={1}>{params.orgName || 'Show your style, win prizes'}</Text>
        </View>
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {TABS.map((t) => (
            <TouchableOpacity key={t.key} style={[styles.tab, tab === t.key && styles.tabOn]} activeOpacity={0.8} onPress={() => setTab(t.key)}>
              <Text style={[styles.tabText, tab === t.key && styles.tabTextOn]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
      <FlatList
        data={items === null ? [] : shown}
        keyExtractor={(c) => String(c.id)}
        renderItem={renderItem}
        contentContainerStyle={[styles.list, { paddingBottom: (exhibitionId ? 24 : insets.bottom + 24) }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[PURPLE]} />}
        ListEmptyComponent={
          items === null ? <ContestCardsSkeleton rows={3} style={{ padding: 0 }} /> : (
            <View style={styles.empty}>
              <Icon name="trophy-outline" size={40} color="#B3A6A1" />
              <Text style={styles.emptyTitle}>
                {enabled
                  ? (tab === 'mine' ? "You haven't joined a contest yet"
                    : exhibitionId && (items || []).length === 0 ? 'No fashion contests yet' : 'No contests here')
                  : 'Not available'}
              </Text>
              <Text style={styles.emptyText}>
                {enabled
                  ? (exhibitionId && (items || []).length === 0
                    ? 'This exhibition has no fashion contests right now. Check back soon.'
                    : 'Check the other tabs, or come back soon for new contests.')
                  : (exhibitionId ? 'Fashion Contests are not enabled for this exhibition.' : 'Fashion Contest is available for clothing stores.')}
              </Text>
            </View>
          )
        }
      />
      {exhibitionId ? (
        <View style={[styles.exBar, { paddingBottom: insets.bottom }]}>
          {[
            ['Contests', 'trophy', 'trophy-outline', null],
            ['Stalls', 'storefront', 'storefront-outline', () => navigation.navigate('ExhibitionHome', { exhibitionId, skipContests: true })],
            ['Cart', 'cart', 'cart-outline', () => navigation.navigate('EcommerceCheckout', { exhibitionId })],
            ['Orders', 'receipt', 'receipt-outline', () => navigation.navigate('EcommerceYourOrders', { exhibitionId })],
            ['Profile', 'person', 'person-outline', () => navigation.navigate('MartProfile', { showBack: true, exhibitionId })],
          ].map(([label, on, off, go]) => (
            <TouchableOpacity key={label} style={styles.exTab} activeOpacity={0.8} onPress={go || undefined} disabled={!go}>
              <Icon name={!go ? on : off} size={22} color={!go ? '#641E32' : '#7D6F70'} />
              <Text style={[styles.exTabText, !go && styles.exTabTextOn]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  exBar: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: 8, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#F3E6EA' },
  exTab: { alignItems: 'center', justifyContent: 'center', minWidth: 64 },
  exTabText: { fontSize: 11, fontWeight: '600', color: '#7D6F70', marginTop: 3 },
  exTabTextOn: { color: '#641E32', fontWeight: '700' },
  container: { flex: 1, backgroundColor: '#F3E6EA' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12, backgroundColor: '#FFFFFF' },
  back: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: '#EADFD0', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#2B1A1F' },
  headerSub: { fontSize: 12, color: '#7D6F70', marginTop: 1 },
  tabs: { paddingHorizontal: 16, paddingVertical: 10, gap: 8, backgroundColor: '#FFFFFF' },
  tab: { borderRadius: 999, paddingVertical: 9, paddingHorizontal: 20, backgroundColor: PURPLE_SOFT, borderWidth: 1, borderColor: '#F3E6EA' },
  tabOn: { backgroundColor: PURPLE, borderColor: PURPLE },
  tabText: { fontSize: 13, fontWeight: '700', color: '#641E32' },
  tabTextOn: { color: '#FFFFFF' },
  list: { padding: 16, gap: 16 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: '#F3E6EA', padding: 10 },
  banner: { width: '100%', height: 150, borderRadius: 16, backgroundColor: PURPLE_SOFT },
  bannerEmpty: { alignItems: 'center', justifyContent: 'center' },
  shareBtn: { position: 'absolute', top: 10, right: 10, width: 36, height: 36, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', elevation: 3 },
  statusPill: { position: 'absolute', top: 10, left: 10, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 11, fontWeight: '700' },
  body: { paddingHorizontal: 6, paddingTop: 14 },
  title: { fontSize: 19, fontWeight: '700', color: '#2B1A1F' },
  desc: { fontSize: 13, color: '#7D6F70', marginTop: 6, lineHeight: 19 },
  tag: { fontSize: 12.5, fontWeight: '700', color: PURPLE, marginTop: 10 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  infoText: { flex: 1, fontSize: 12.5, color: '#7D6F70' },
  winnerStrip: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: '#F1E3E7', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, marginTop: 6 },
  winnerStripText: { fontSize: 12.5, fontWeight: '700', color: '#8C5A69', flexShrink: 1 },
  prizePill: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: '#F1E3E7', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  prizeText: { flexShrink: 1, fontSize: 13, fontWeight: '700', color: '#8C5A69' },
  count: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  countText: { fontSize: 13, fontWeight: '700', color: '#2B1A1F' },
  joined: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: '#EAF1EA', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginTop: 10 },
  joinedText: { fontSize: 12, fontWeight: '700', color: '#4E7D5B' },
  cta: { backgroundColor: PURPLE, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingVertical: 14, marginTop: 14, marginHorizontal: 6, marginBottom: 6 },
  ctaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#2B1A1F', marginTop: 12 },
  emptyText: { fontSize: 13, color: '#7D6F70', textAlign: 'center', marginTop: 6, lineHeight: 18 },
});
