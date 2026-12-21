import React from 'react';
import { Text, TouchableOpacity, FlatList, View, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { MOCK_EXHIBITIONS, stallsOf } from './exhibitionData';
import { Page, X } from './exhibitionUi';

// Registered stalls (static): stall number + shop name; tap a stall to see its products.
export default function ExhibitionStallsAdminScreen({ navigation, route }) {
  const exhibition = MOCK_EXHIBITIONS.find((x) => x.id === route?.params?.exhibitionId) || MOCK_EXHIBITIONS[0];
  const stalls = stallsOf(exhibition.id);
  return (
    <Page navigation={navigation} title="Registered stalls" subtitle={`${exhibition.name} · ${stalls.length} stalls`}>
      <FlatList
        data={stalls}
        keyExtractor={(s) => s.id}
        contentContainerStyle={styles.list}
        ListFooterComponent={<Text style={styles.hint}>Tap a stall to see its products</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.row}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('ExhibitionStall', { exhibitionId: exhibition.id, stallId: item.id })}
          >
            <View style={styles.no}><Text style={styles.noText}>{item.stallNo.replace('A-', '')}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.sub}>{item.type} · {item.products.length} products</Text>
            </View>
            <Icon name="chevron-forward" size={18} color="#A8A39B" />
          </TouchableOpacity>
        )}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: X.border, padding: 12 },
  no: { width: 44, height: 44, borderRadius: 14, backgroundColor: X.orangeBg, alignItems: 'center', justifyContent: 'center' },
  noText: { fontSize: 16, fontWeight: '700', color: X.orange },
  name: { fontSize: 15, fontWeight: '700', color: X.ink },
  sub: { fontSize: 12, color: X.gray, marginTop: 2 },
  hint: { fontSize: 12, color: X.gray, textAlign: 'center', marginTop: 8 },
});
