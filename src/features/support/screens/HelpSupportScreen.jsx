import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import * as chatApi from '../../../api/endpoints/chat';
import Icon from 'react-native-vector-icons/Ionicons';
import CurvedScreenHeader from '../../../components/ui/CurvedScreenHeader';
import Press from '../../../components/ui/Press';
import { showToast } from '../../ecommerce/toast';
import { ECOM } from '../../ecommerce/palette';
import { chatTime } from '../../ecommerce/screens/user/chatTime';

// The one place to get help, reached from Profile, the menu and the floating Help button.
// Orders, Stores and Exhibitions lead to a seller; Something Else is Kwikkart's own support chat.
const OPTIONS = [
  { key: 'orders', icon: 'receipt-outline', title: 'Orders', text: 'Chat with the seller of an order', route: 'HelpOrders' },
  { key: 'stores', icon: 'storefront-outline', title: 'Stores', text: 'Chat with a seller from your stores', route: 'MyChats', params: { title: 'Stores' } },
  { key: 'exhibitions', icon: 'ticket-outline', title: 'Exhibitions', text: 'Chat with a seller at your exhibitions', route: 'HelpExhibitions' },
  { key: 'other', icon: 'chatbubbles-outline', title: 'Something Else', text: 'Chat with Kwikkart support', route: 'ChatThread', params: { support: true, vendorId: 0, storeName: 'Kwikkart Support' } },
];

// Only for people who answer customers: a seller, or a Store Admin with an escalated chat.
const STAFF_OPTION = { key: 'staff', icon: 'people-outline', title: 'Customer chats', text: 'Chats from your customers', route: 'StaffChats' };

export default function HelpSupportScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [isStaff, setIsStaff] = useState(false);
  const [chats, setChats] = useState([]);
  useFocusEffect(
    useCallback(() => {
      chatApi
        .listMine()
        .then((res) => setChats(res.data || []))
        .catch((e) => showToast(e.message));
      Promise.all([chatApi.adminList(), chatApi.sellerList()])
        .then(([a, s]) => setIsStaff(!!(a.data?.length || s.data?.length)))
        .catch(() => {});
    }, []),
  );
  return (
    <View style={styles.container}>
      {/* Draws the maroon header behind the status bar, so its light icons stay readable. */}
      <StatusBar translucent backgroundColor="transparent" />
      <CurvedScreenHeader title="Help & Support" />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={styles.heading}>How can we help?</Text>
        {(isStaff ? [...OPTIONS, STAFF_OPTION] : OPTIONS).map((o) => (
          <Press key={o.key} style={styles.row} onPress={() => navigation.navigate(o.route, o.params)} accessibilityRole="button">
            <View style={styles.iconBox}>
              <Icon name={o.icon} size={20} color={ECOM.primary} />
            </View>
            <View style={styles.info}>
              <Text style={styles.title}>{o.title}</Text>
              <Text style={styles.text}>{o.text}</Text>
            </View>
            <Icon name="chevron-forward" size={16} color={ECOM.accent} />
          </Press>
        ))}
        {/* Kept quieter than the choices above: one shared card, no shadow, smaller type. */}
        {chats.length ? (
          <>
            <Text style={[styles.heading, styles.history]}>Chat history</Text>
            <View style={styles.panel}>
              {chats.map((c, index) => (
                <Press
                  key={c.chat_id}
                  style={styles.chatRow}
                  onPress={() => navigation.navigate('ChatThread', { chatId: c.chat_id, vendorId: c.vendor_id, storeName: c.store_name })}
                  accessibilityRole="button"
                >
                  <View style={styles.avatar}>
                    {c.vendor_id === 0 ? (
                      <Icon name="headset-outline" size={17} color={ECOM.primary} />
                    ) : (
                      <Text style={styles.initial}>{(c.store_name || 'S').trim().charAt(0).toUpperCase()}</Text>
                    )}
                  </View>
                  <View style={[styles.chatBody, index < chats.length - 1 && styles.divider]}>
                    <View style={styles.line}>
                      <Text style={styles.name} numberOfLines={1}>{c.store_name || 'Store'}</Text>
                      <Text style={[styles.time, c.unread > 0 && styles.timeUnread]}>{chatTime(c.last_message_at)}</Text>
                    </View>
                    <View style={styles.line}>
                      <Text style={[styles.preview, c.unread > 0 && styles.unread]} numberOfLines={1}>{c.last_message}</Text>
                      {c.unread > 0 ? (
                        <View style={styles.badge}><Text style={styles.badgeText}>{c.unread}</Text></View>
                      ) : null}
                    </View>
                    {c.order_number ? <Text style={styles.order} numberOfLines={1}>Order #{c.order_number}</Text> : null}
                  </View>
                  <Icon name="chevron-forward" size={14} color={ECOM.accent} style={styles.chevron} />
                </Press>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ECOM.bg },
  content: { padding: 16 },
  heading: { fontSize: 12, fontWeight: '700', color: ECOM.accentDark, marginHorizontal: 2, marginBottom: 10 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 16,
    marginBottom: 10, padding: 14, borderWidth: 1, borderColor: '#EADFD0', overflow: 'hidden',
  },
  iconBox: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#F3E6EA', alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1 },
  title: { fontSize: 15, fontWeight: '700', color: ECOM.ink },
  text: { fontSize: 13, color: '#7D6F70', marginTop: 2 },
  history: { marginTop: 14 },
  panel: { backgroundColor: '#FFFDF9', borderRadius: 16, borderWidth: 1, borderColor: '#EADFD0', paddingLeft: 12 },
  chatRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#F3E6EA', alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 14, fontWeight: '700', color: ECOM.primary },
  chevron: { marginRight: 12 },
  chatBody: { flex: 1, paddingVertical: 12 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E2D6C5' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontSize: 14, fontWeight: '600', color: ECOM.ink },
  time: { fontSize: 10.5, color: '#A39596' },
  timeUnread: { color: ECOM.primary },
  preview: { flex: 1, fontSize: 12.5, color: '#7D6F70', marginTop: 3 },
  unread: { color: ECOM.ink, fontWeight: '600' },
  order: { fontSize: 10.5, color: '#A39596', marginTop: 2 },
  badge: { minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 5, backgroundColor: ECOM.primary, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 10, fontWeight: '700', color: '#FFFFFF' },
});
