import React from 'react';
import { View, Text, TouchableOpacity, FlatList, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../../../toast';
import { MOCK_EXHIBITIONS, MY_STALL } from './exhibitionData';
import { Btn, Page, X } from './exhibitionUi';

// My products (static): this stall's products in the exhibition, with Edit.
export default function ExhibitionMyProductsScreen({ navigation, route }) {
  const exhibition = MOCK_EXHIBITIONS.find((x) => x.id === route?.params?.exhibitionId) || MOCK_EXHIBITIONS[0];
  return (
    <Page navigation={navigation} title={`Stall ${MY_STALL.stallNo} products`} subtitle={exhibition.name}>
      <FlatList
        data={MY_STALL.products}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.list}
        ListFooterComponent={
          <View>
            <Text style={styles.hint}>Exhibition products stay separate from your store.</Text>
            <Btn label="Add product" icon="add" color={X.purple} style={{ marginTop: 12 }} onPress={() => navigation.navigate('ExhibitionAddProduct', { exhibitionId: exhibition.id })} />
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={styles.img}><Icon name="image-outline" size={22} color="#A8A39B" /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.price}>₹{item.price}</Text>
            </View>
            <TouchableOpacity hitSlop={8} onPress={() => showToast('Edit product opens here')}>
              <Text style={styles.edit}>Edit</Text>
            </TouchableOpacity>
          </View>
        )}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: X.border, padding: 12 },
  img: { width: 48, height: 48, borderRadius: 12, backgroundColor: '#EAF1EA', alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 14.5, fontWeight: '700', color: X.ink },
  price: { fontSize: 13, fontWeight: '700', color: X.darkGreen, marginTop: 2 },
  edit: { fontSize: 13, fontWeight: '700', color: X.purple },
  hint: { fontSize: 12, color: X.gray, textAlign: 'center', marginTop: 8 },
});
