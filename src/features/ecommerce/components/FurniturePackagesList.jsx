import React from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { ECOM } from '../palette';
import { resolveImage } from '../imageUrl';
import { formatRupees } from './RentSelectSheet';

// Furniture rental packages on the store home (2026-12-23): the store's "Packages" tab. Shown
// only when the server lists packages for this store, which happens only for Furniture stores.
// packages: GET /ecommerce/packages (api/endpoints/packages.list). onOpen(pkg) -> package details.
export default function FurniturePackagesList({ packages, onOpen }) {
  if (!packages?.length) {
    return <Text style={styles.empty}>No packages available right now.</Text>;
  }
  return (
    <View>
      {packages.map((p) => {
        const plans = p.rent?.plans || [];
        const from = plans.length ? Math.min(...plans.map((x) => Number(x.monthly_rent))) : null;
        const names = (p.items || []).map((i) => i.product_name);
        return (
          <TouchableOpacity key={p.id} style={styles.card} activeOpacity={0.88} onPress={() => onOpen(p)}>
            {p.image_url ? (
              <Image source={{ uri: resolveImage(p.image_url) }} style={styles.image} />
            ) : (
              <View style={[styles.image, styles.imageFallback]}>
                <MaterialCommunityIcons name="sofa-outline" size={36} color={ECOM.accent} />
              </View>
            )}
            <View style={styles.body}>
              <Text style={styles.name} numberOfLines={2}>{p.name}</Text>
              {names.length ? (
                <Text style={styles.includes} numberOfLines={2}>
                  Includes: {names.join(', ')}
                </Text>
              ) : null}
              <View style={styles.footer}>
                <View style={styles.flex}>
                  {from !== null ? (
                    <Text style={styles.price}>
                      {formatRupees(from)}
                      <Text style={styles.perMonth}>/month</Text>
                    </Text>
                  ) : p.buy?.available ? (
                    <Text style={styles.price}>{formatRupees(p.package_price)}</Text>
                  ) : null}
                  {plans.length > 1 ? <Text style={styles.from}>Starting price</Text> : null}
                </View>
                <View style={styles.viewBtn}>
                  <Text style={styles.viewText}>View Package</Text>
                </View>
              </View>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  empty: { textAlign: 'center', color: '#77736D', marginVertical: 32, fontSize: 13 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    marginBottom: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#EAE3D8',
  },
  image: { width: '100%', height: 170, backgroundColor: ECOM.primarySoft },
  imageFallback: { alignItems: 'center', justifyContent: 'center' },
  body: { padding: 12 },
  name: { fontSize: 15, fontWeight: '700', color: ECOM.ink },
  includes: { fontSize: 12, color: '#77736D', marginTop: 4 },
  footer: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  price: { fontSize: 16, fontWeight: '800', color: ECOM.accentDark },
  perMonth: { fontSize: 12, fontWeight: '600', color: '#77736D' },
  from: { fontSize: 11, color: '#A8A39B' },
  viewBtn: { backgroundColor: ECOM.primary, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 14 },
  viewText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});
