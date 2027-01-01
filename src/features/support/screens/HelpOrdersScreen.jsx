import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import PremiumEmpty from '../../../components/ui/PremiumEmpty';
import { showToast } from '../../ecommerce/toast';
import * as ecommerceApi from '../../../api/endpoints/ecommerce';
import { Page, fmtDate } from '../../ecommerce/screens/user/exhibition/exhibitionUi';
import { ECOM } from '../../ecommerce/palette';

const STATUS = { 1: 'Placed', 2: 'Confirmed', 3: 'Packed', 4: 'Out for Delivery', 5: 'Delivered', 6: 'Cancelled' };

// Help > Orders: every order this customer has placed, with a Chat button for each seller in it.
export default function HelpOrdersScreen({ navigation }) {
  const [orders, setOrders] = useState(null);

  useFocusEffect(
    useCallback(() => {
      // No store or exhibition filter: help is about any order.
      ecommerceApi
        .listMyOrders()
        .then((res) => setOrders(res.data.orders || []))
        .catch((e) => {
          showToast(e.message);
          setOrders((prev) => prev || []);
        });
    }, []),
  );

  const renderOrder = ({ item }) => (
    <View style={styles.card}>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() =>
          navigation.navigate('EcommerceOrderDetails', item.parent_order_id ? { parentId: item.parent_order_id } : { id: item.id })
        }
      >
        <Text style={styles.number}>#{item.order_number}</Text>
        <Text style={styles.sub}>
          {fmtDate(item.placed_at)} · ₹{Number(item.grand_total).toFixed(2)}
        </Text>
      </TouchableOpacity>
      {(item.vendors || []).map((v) => (
        <View key={v.order_id} style={styles.seller}>
          <View style={styles.flex}>
            <Text style={styles.name} numberOfLines={1}>{v.vendor_name}</Text>
            <Text style={styles.sub}>{STATUS[v.status] || 'Placed'}</Text>
          </View>
          <TouchableOpacity
            style={styles.chat}
            activeOpacity={0.85}
            onPress={() =>
              navigation.navigate('ChatThread', { vendorId: v.vendor_id, orderId: v.order_id, storeName: v.vendor_name })
            }
            accessibilityRole="button"
            accessibilityLabel={`Chat with ${v.vendor_name} about order ${item.order_number}`}
          >
            <Icon name="chatbubble-ellipses-outline" size={15} color="#FFFFFF" />
            <Text style={styles.chatText}>Chat</Text>
          </TouchableOpacity>
        </View>
      ))}
    </View>
  );

  return (
    <Page navigation={navigation} title="Orders" subtitle="Chat with the seller of an order">
      {orders === null ? (
        <ActivityIndicator style={styles.flex} color={ECOM.primary} />
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(o) => String(o.id)}
          renderItem={renderOrder}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<PremiumEmpty icon="receipt-outline" title="No orders yet" text="Your placed orders show here." />}
        />
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { padding: 16 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#EADFD0', padding: 14, marginBottom: 10 },
  number: { fontSize: 15, fontWeight: '700', color: ECOM.ink },
  sub: { fontSize: 12, color: '#7D6F70', marginTop: 2 },
  seller: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F1E8DC' },
  name: { fontSize: 14, fontWeight: '600', color: ECOM.ink },
  chat: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: ECOM.primary, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chatText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
