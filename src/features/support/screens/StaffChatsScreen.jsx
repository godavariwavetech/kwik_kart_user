import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SectionList, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import PremiumEmpty from '../../../components/ui/PremiumEmpty';
import { showToast } from '../../ecommerce/toast';
import * as chatApi from '../../../api/endpoints/chat';
import { watchChats } from '../../../lib/chatSocket';
import { Page } from '../../ecommerce/screens/user/exhibition/exhibitionUi';
import { chatTime } from '../../ecommerce/screens/user/chatTime';
import { ECOM } from '../../ecommerce/palette';

// The answering side: chats escalated to me as Store Admin, and chats with my own store as seller.
export default function StaffChatsScreen({ navigation }) {
  const [sections, setSections] = useState(null);
  const token = useSelector((s) => s.auth.token);

  const load = useCallback(() => {
    Promise.all([chatApi.adminList(), chatApi.sellerList()])
      .then(([a, s]) =>
        setSections(
          [
            { title: 'From your sellers', as: 'admin', data: (a.data || []).filter((c) => c.from_seller) },
            { title: 'Escalated to you (Store Admin)', as: 'admin', data: (a.data || []).filter((c) => !c.from_seller) },
            { title: 'As seller', as: 'seller', data: s.data || [] },
          ].filter((x) => x.data.length),
        ),
      )
      .catch((e) => {
        showToast(e.message);
        setSections((prev) => prev || []);
      });
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
      return watchChats(token, load, load);
    }, [load, token]),
  );

  return (
    <Page navigation={navigation} title="Customer chats">
      {sections === null ? (
        <ActivityIndicator style={styles.flex} color={ECOM.primary} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item, index) => `${item.chat_id}-${index}`}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={styles.list}
          renderSectionHeader={({ section }) => <Text style={styles.section}>{section.title}</Text>}
          renderItem={({ item, section }) => (
            <TouchableOpacity
              style={styles.row}
              activeOpacity={0.8}
              onPress={() =>
                navigation.navigate('ChatThread', {
                  as: section.as,
                  chatId: item.chat_id,
                  vendorId: item.vendor_id,
                  storeName: item.customer_name || 'Customer',
                })
              }
            >
              <View style={styles.flex}>
                <Text style={styles.name} numberOfLines={1}>{item.customer_name || 'Customer'}</Text>
                <Text style={styles.sub} numberOfLines={1}>
                  {item.store_name}
                  {item.order_number ? ` · Order #${item.order_number}` : ''}
                  {(section.as === 'seller' && item.escalated) || item.read_only ? ' · Escalated (read only)' : ''}
                  {section.as === 'admin' && item.admin_label === 'Exhibition Organiser' ? ' · Exhibition Organiser' : ''}
                </Text>
                {item.waiting ? <Text style={styles.waiting}>Waiting for reply</Text> : null}
                <Text style={[styles.sub, item.unread > 0 && styles.unread]} numberOfLines={1}>{item.last_message}</Text>
              </View>
              <View style={styles.meta}>
                <Text style={styles.time}>{chatTime(item.last_message_at)}</Text>
                {item.unread > 0 ? (
                  <View style={styles.badge}><Text style={styles.badgeText}>{item.unread}</Text></View>
                ) : null}
              </View>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <PremiumEmpty icon="chatbubbles-outline" title="No customer chats" text="Chats from your customers show here." />
          }
        />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { padding: 16 },
  section: { fontSize: 12, fontWeight: '700', color: ECOM.accentDark, marginTop: 8, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#EADFD0', padding: 12, marginBottom: 10 },
  name: { fontSize: 15, fontWeight: '700', color: ECOM.ink },
  sub: { fontSize: 12, color: '#7D6F70', marginTop: 2 },
  unread: { color: ECOM.ink, fontWeight: '600' },
  waiting: { alignSelf: 'flex-start', marginTop: 6, fontSize: 11, fontWeight: '700', color: '#B3402F' },
  meta: { alignItems: 'flex-end', gap: 6 },
  time: { fontSize: 11, color: '#7D6F70' },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: ECOM.primary, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
});
