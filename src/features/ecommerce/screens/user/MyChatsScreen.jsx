import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SectionList, RefreshControl, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import PremiumEmpty from '../../../../components/ui/PremiumEmpty';
import { showToast } from '../../toast';
import * as chatApi from '../../../../api/endpoints/chat';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import * as visitorApi from '../../../../api/endpoints/visitor';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import { ECOM } from '../../palette';
import { chatTime } from './chatTime';

// Help > Stores: the customer's chats with sellers. A new one can be started with any seller of a
// store they have joined, a stall of a contest they have joined, or one they have ordered from.
async function sellersOfMyOrders() {
  const res = await ecommerceApi.listMyOrders();
  return (res.data.orders || []).flatMap((o) => (o.vendors || []).map((v) => ({ vendor_id: v.vendor_id, vendor_name: v.vendor_name })));
}

async function sellersOfMyStores() {
  // The same list as My Stores. /my/orgs would also return stall and seller-only links.
  const res = await visitorApi.myStores();
  const lists = await Promise.all(
    (res.data.joined || []).map((o) =>
      ecommerceApi
        .searchVendors({ org_id: o.id, limit: 50 })
        .then((r) => r.data.vendors || [])
        // A store this login cannot shop in (e.g. a pending request) has no sellers to show.
        .catch(() => []),
    ),
  );
  return lists.flat().map((v) => ({ vendor_id: v.id, vendor_name: v.business_name }));
}

// The stalls of the contests marked "Joined" on the home screen.
async function stallsOfMyContests() {
  const res = await visitorApi.contests();
  const lists = await Promise.all(
    (res.data.contests || [])
      .filter((c) => c.joined)
      .map((c) =>
        contestApi
          .listProducts(c.id, c.org_id || undefined)
          .then((r) => (r.data.vendors || []).map((v) => ({ vendor_id: v.id, vendor_name: v.business_name, contest: c.title })))
          .catch(() => []),
      ),
  );
  return lists.flat();
}

export default function MyChatsScreen({ route }) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [chats, setChats] = useState(null);
  const [sellers, setSellers] = useState([]);
  const [stalls, setStalls] = useState([]);
  const [ordered, setOrdered] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () =>
      Promise.all([
        chatApi
          .listMine()
          // The Kwikkart support chat is under Something Else, not among the stores.
          .then((res) => setChats((res.data || []).filter((c) => c.vendor_id !== 0)))
          .catch((e) => {
            showToast(e.message);
            setChats((prev) => prev || []);
          }),
        stallsOfMyContests()
          .then(setStalls)
          .catch((e) => showToast(e.message)),
        sellersOfMyStores()
          .then(setSellers)
          .catch((e) => showToast(e.message)),
        sellersOfMyOrders()
          .then(setOrdered)
          .catch((e) => showToast(e.message)),
      ]),
    [],
  );
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // An order's chat does not stand in for the general chat with that seller.
  const chatted = new Set((chats || []).filter((c) => !c.thread_order_id).map((c) => c.vendor_id));
  const newSellers = [...new Map([...ordered, ...sellers, ...stalls].map((v) => [v.vendor_id, v])).values()].filter((v) => !chatted.has(v.vendor_id));
  const sections = chats
    ? [
        ...(chats.length ? [{ key: 'chats', title: 'Your chats', data: chats }] : []),
        ...(newSellers.length ? [{ key: 'stores', title: 'Start a new chat', data: newSellers }] : []),
      ]
    : [];

  const renderItem = ({ item, section }) => {
    const isChat = section.key === 'chats';
    const name = (isChat ? item.store_name : item.vendor_name) || 'Store';
    return (
      <TouchableOpacity
        style={styles.row}
        activeOpacity={0.8}
        onPress={() =>
          navigation.navigate(
            'ChatThread',
            isChat
              ? { chatId: item.chat_id, vendorId: item.vendor_id, storeName: name }
              : { vendorId: item.vendor_id, storeName: name },
          )
        }
      >
        <View style={styles.avatar}>
          <Icon name={isChat ? 'chatbubble-ellipses-outline' : 'storefront-outline'} size={20} color={ECOM.primary} />
        </View>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>{name}</Text>
          {item.order_number ? <Text style={styles.preview}>Order #{item.order_number}</Text> : null}
          <Text style={[styles.preview, item.unread > 0 && styles.previewUnread]} numberOfLines={1}>
            {isChat ? item.last_message : item.contest ? `Contest: ${item.contest}` : 'Tap to send a message'}
          </Text>
        </View>
        {isChat ? (
          <View style={styles.meta}>
            <Text style={styles.time}>{chatTime(item.last_message_at)}</Text>
            {item.unread > 0 ? (
              <View style={styles.badge}><Text style={styles.badgeText}>{item.unread}</Text></View>
            ) : null}
          </View>
        ) : null}
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Icon name="arrow-back" size={22} color={ECOM.ink} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{route.params?.title || 'Chat'}</Text>
      </View>
      <SectionList
        sections={sections}
        keyExtractor={(item) => String(item.chat_id || `store-${item.vendor_id}`)}
        renderItem={renderItem}
        renderSectionHeader={({ section }) => <Text style={styles.sectionTitle}>{section.title}</Text>}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            colors={[ECOM.primary]}
            onRefresh={() => {
              setRefreshing(true);
              load().finally(() => setRefreshing(false));
            }}
          />
        }
        ListEmptyComponent={
          chats ? (
            <PremiumEmpty
              icon="chatbubbles-outline"
              title="No chats yet"
              text="Join a store or a contest to chat with its sellers here."
            />
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ECOM.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14, backgroundColor: '#FFFFFF' },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: ECOM.ink },
  sectionTitle: { fontSize: 12, fontWeight: '700', color: ECOM.accentDark, marginHorizontal: 18, marginTop: 16, marginBottom: 8 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 16,
    marginHorizontal: 16, marginBottom: 10, padding: 12, borderWidth: 1, borderColor: '#EADFD0',
  },
  avatar: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#F3E6EA', alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700', color: ECOM.ink },
  preview: { fontSize: 13, color: '#7D6F70', marginTop: 2 },
  previewUnread: { color: ECOM.ink, fontWeight: '600' },
  meta: { alignItems: 'flex-end', gap: 6 },
  time: { fontSize: 11, color: '#7D6F70' },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: ECOM.primary, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
});
