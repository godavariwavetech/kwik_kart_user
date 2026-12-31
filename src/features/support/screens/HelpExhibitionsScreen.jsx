import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SectionList, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import PremiumEmpty from '../../../components/ui/PremiumEmpty';
import { showToast } from '../../ecommerce/toast';
import * as exhibitionsApi from '../../../api/endpoints/exhibitions';
import { Page } from '../../ecommerce/screens/user/exhibition/exhibitionUi';
import { ECOM } from '../../ecommerce/palette';

// The sellers behind one stall. A whole-store stall has no single seller, so its stall page lists them.
async function sellersOfStall(exhibitionId, stall) {
  if (stall.vendor_id) return [{ vendor_id: stall.vendor_id, name: stall.org_name, label: stall.stall_label ? `Stall ${stall.stall_label}` : '' }];
  const res = await exhibitionsApi.getStall(exhibitionId, stall.id);
  return (res.data.sellers || []).map((v) => ({ vendor_id: v.id, name: v.business_name, label: stall.org_name }));
}

// Every approved exhibition this login is in, with the sellers taking part (not the user's own stall).
async function load() {
  const res = await exhibitionsApi.myExhibitions();
  const mine = (res.data.exhibitions || []).filter((e) => e.approval_status === 'approved');
  return Promise.all(
    mine.map(async (e) => {
      try {
        const stalls = (await exhibitionsApi.listStalls(e.id)).data.stalls || [];
        const sellers = (await Promise.all(stalls.filter((s) => !s.mine).map((s) => sellersOfStall(e.id, s).catch(() => [])))).flat();
        // One row per seller, even with two stalls.
        return { id: e.id, title: e.title, data: [...new Map(sellers.map((s) => [s.vendor_id, s])).values()] };
      } catch {
        // An exhibition that is not open has no stall list.
        return { id: e.id, title: e.title, data: [] };
      }
    }),
  );
}

export default function HelpExhibitionsScreen({ navigation }) {
  const [sections, setSections] = useState(null);

  useFocusEffect(
    useCallback(() => {
      load()
        .then(setSections)
        .catch((e) => {
          showToast(e.message);
          setSections((prev) => prev || []);
        });
    }, []),
  );

  return (
    <Page navigation={navigation} title="Exhibitions" subtitle="Chat with a seller taking part">
      {sections === null ? (
        <ActivityIndicator style={styles.flex} color={ECOM.primary} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => String(item.vendor_id)}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={styles.list}
          renderSectionHeader={({ section }) => <Text style={styles.section}>{section.title}</Text>}
          renderSectionFooter={({ section }) =>
            section.data.length ? null : <Text style={styles.none}>No sellers to chat with here.</Text>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.row}
              activeOpacity={0.8}
              onPress={() => navigation.navigate('ChatThread', { vendorId: item.vendor_id, storeName: item.name })}
            >
              <View style={styles.iconBox}>
                <Icon name="storefront-outline" size={20} color={ECOM.primary} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
                {item.label && item.label !== item.name ? <Text style={styles.sub} numberOfLines={1}>{item.label}</Text> : null}
              </View>
              <Icon name="chatbubble-ellipses-outline" size={18} color={ECOM.primary} />
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <PremiumEmpty icon="ticket-outline" title="No exhibitions yet" text="Join an exhibition to chat with its sellers here." />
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
  none: { fontSize: 13, color: '#7D6F70', marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#EADFD0', padding: 12, marginBottom: 10 },
  iconBox: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#F3E6EA', alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15, fontWeight: '700', color: ECOM.ink },
  sub: { fontSize: 12, color: '#7D6F70', marginTop: 2 },
});
