import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
  Linking,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import VendorHeader from '../vendor/components/VendorHeader';
import * as tryBuyApi from '../../../../api/endpoints/tryBuy';
import { TRY_COLORS } from '../../components/TryAtHomeCard';
import { showToast } from '../../toast';

// Furniture rental video calls, one list for both sides (route.params.mode):
//   'customer' (default)  the calls the customer booked        GET /my/video-calls
//   'seller'              the calls customers booked with them GET /my/vendor/video-calls
// Each row: title, when, who, status, and Join video call (the Google Meet link from the booking).

const TABS = [
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'past', label: 'Past' },
];

const fmtWhen = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
};

export default function VideoCallsScreen({ navigation, route }) {
  const seller = route?.params?.mode === 'seller';
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState('upcoming');
  const [calls, setCalls] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () =>
      (seller ? tryBuyApi.sellerVideoCalls() : tryBuyApi.myVideoCalls())
        .then((res) => setCalls(res.data || []))
        .catch((e) => {
          showToast(e.message || 'Could not load video calls');
          setCalls((prev) => prev || []);
        }),
    [seller],
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // A call is "upcoming" until 30 minutes past its end, and a cancelled one is always past.
  const now = Date.now();
  const isUpcoming = (c) => Number(c.status) !== 2 && new Date(c.end_time).getTime() + 30 * 60000 > now;
  const upcoming = (calls || []).filter(isUpcoming).sort((a, b) => new Date(a.start_time) - new Date(b.start_time));
  const past = (calls || []).filter((c) => !isUpcoming(c));
  const shown = tab === 'upcoming' ? upcoming : past;

  const renderItem = ({ item: c }) => {
    const cancelled = Number(c.status) === 2;
    const who = seller
      ? `${c.customer_name || 'Customer'}${c.customer_mobile ? ` · ${c.customer_mobile}` : ''}`
      : c.business_name || 'Seller';
    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.iconWrap}>
            <Icon name="videocam-outline" size={22} color={TRY_COLORS.main} />
          </View>
          <View style={styles.info}>
            <Text style={styles.title} numberOfLines={2}>{c.title}</Text>
            <Text style={styles.sub}>{fmtWhen(c.start_time)}</Text>
            <Text style={styles.sub} numberOfLines={1}>{who}</Text>
          </View>
          {cancelled ? <Text style={styles.cancelled}>Cancelled</Text> : null}
        </View>
        {!cancelled && c.hangout_link ? (
          <TouchableOpacity
            style={[styles.joinBtn, tab === 'past' && styles.joinBtnOff]}
            activeOpacity={0.85}
            onPress={() => Linking.openURL(c.hangout_link).catch(() => showToast('Could not open the link'))}
          >
            <Icon name="videocam" size={16} color="#FFFFFF" />
            <Text style={styles.joinText}>Join video call</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  };

  const list = (
    <>
      <View style={styles.tabs}>
        {TABS.map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.tab, tab === t.key && styles.tabActive]}
            onPress={() => setTab(t.key)}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>
              {t.label}
              {calls ? ` (${t.key === 'upcoming' ? upcoming.length : past.length})` : ''}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      {calls === null ? (
        <ActivityIndicator color={TRY_COLORS.main} style={styles.loading} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(c) => String(c.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[TRY_COLORS.main]} />}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {tab === 'upcoming'
                ? seller
                  ? 'No upcoming video calls from customers.'
                  : 'No upcoming video calls. Book one from a rentable item: Rent, then Video call with seller.'
                : 'No past video calls.'}
            </Text>
          }
        />
      )}
    </>
  );

  if (seller) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <VendorHeader navigation={navigation} title="Video Calls" />
        {list}
      </View>
    );
  }
  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Icon name="arrow-back" size={20} color="#1A1A1A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My video calls</Text>
      </View>
      {list}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FA' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: '#E3E3E3',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#1A1A1A' },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 12,
    padding: 4,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EAEAEA',
  },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 8 },
  tabActive: { backgroundColor: TRY_COLORS.main },
  tabText: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  tabTextActive: { color: '#FFFFFF', fontWeight: 'bold' },
  loading: { marginTop: 40 },
  list: { padding: 16, paddingBottom: 32 },
  empty: { textAlign: 'center', color: '#8A8A8A', marginTop: 40, fontSize: 13, lineHeight: 19, paddingHorizontal: 24 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#EAEAEA',
    padding: 12,
    marginBottom: 12,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start' },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: TRY_COLORS.soft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  info: { flex: 1 },
  title: { fontSize: 14, fontWeight: 'bold', color: '#1A1A1A' },
  sub: { fontSize: 12.5, color: '#6B7280', marginTop: 2 },
  cancelled: { fontSize: 11, fontWeight: '700', color: '#C62828', marginLeft: 8 },
  joinBtn: {
    marginTop: 12,
    height: 42,
    borderRadius: 10,
    backgroundColor: TRY_COLORS.main,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  joinBtnOff: { opacity: 0.55 },
  joinText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
});
