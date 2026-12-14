import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity, FlatList, Switch, StatusBar, ActivityIndicator, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import VendorHeader from './components/VendorHeader';
import VendorTabBar from './components/VendorTabBar';
import { VendorProductRowsSkeleton } from './components/VendorSkeletons';
import { VENDOR_GREEN, VENDOR_BLUE } from './vendorMock';
import * as vendorPortalApi from '../../../../api/endpoints/vendorPortal';
import * as packagesApi from '../../../../api/endpoints/packages';
import { downloadProductsExcel, pickProductsExcel, uploadProductsExcel } from './productsExcel';
import { showToast } from '../../toast';
import { reviewBadge } from '../../productReview';

// "Products" (design ref: iPhone 16 - 29, 2026-09-19) — the vendor's catalogue, with a
// per-item Active/Inactive toggle and an edit shortcut. GET/PUT /my/vendor/products
// (2026-09-21) — the Switch calls updateProduct with is_available flipped; Add/Edit's
// `onSave` now calls create/update instead of only touching local state. No delete
// affordance exists in this design (no swipe/long-press/button anywhere in it), so
// DELETE /my/vendor/products/:id is implemented server-side but intentionally left
// unwired here rather than adding a new UI element.
const SWITCH_ON = '#DC2626';

const pctOff = (price, mrp) => (mrp > price ? Math.round(((mrp - price) / mrp) * 100) : 0);

// The bottom price row isn't nested inside the name/rating column — it's a sibling
// below, indented by exactly the thumbnail's footprint so it lines up under the text
// instead of under the image. Keeping the row split this way (rather than stacking
// price under rating in one tall column) also means the switch only ever centers
// against the short name+rating block, not the taller name+rating+price one.
const THUMB_SIZE = 56;
const THUMB_GAP = 12;

const Separator = () => <View style={styles.divider} />;

// Not yet live for customers -- see productReview.js.
const ReviewBadge = ({ status }) => {
  const review = reviewBadge(status);
  if (!review) return null;
  return (
    <View style={[styles.reviewBadge, { backgroundColor: review.bg }]}>
      <Text style={[styles.reviewBadgeText, { color: review.color }]}>{review.text}</Text>
    </View>
  );
};

export default function VendorProductsScreen({ navigation }) {
  const [products, setProducts] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);

  const load = useCallback(() => {
    vendorPortalApi
      .myProducts()
      .then((res) => setProducts(res.data.products || []))
      .catch((e) => {
        setProducts([]);
        showToast(e.message);
      });
  }, []);

  useFocusEffect(load);

  const onExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await downloadProductsExcel();
    } catch (e) {
      showToast(e.message || 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  // Pick -> upload -> show a success/failure summary -> refresh the list so any updated
  // price/stock/category is reflected immediately. Never touches images (see
  // vendorProductsCtrl.importProducts / parseImportRow on the backend).
  const onImport = async () => {
    if (importing) return;
    try {
      const file = await pickProductsExcel();
      if (!file) return; // vendor cancelled the picker
      setImporting(true);
      const result = await uploadProductsExcel(file);
      const failedCount = result.failed?.length || 0;
      const lines = [`Updated ${result.success} of ${result.total} product(s).`];
      if (failedCount) {
        lines.push(`Failed: ${failedCount}`);
        lines.push(...result.failed.slice(0, 5).map((f) => `Row ${f.row} (ID ${f.product_id ?? '-'}): ${f.reason}`));
        if (failedCount > 5) lines.push(`...and ${failedCount - 5} more.`);
      }
      Alert.alert(failedCount ? 'Import Completed With Errors' : 'Import Successful', lines.join('\n'));
      load();
    } catch (e) {
      showToast(e.message || 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  // Optimistic — flips the Switch immediately, then rolls back and toasts if the PUT fails,
  // rather than leaving the Switch showing the old state with no visible feedback either way.
  // Sends only {is_available}: the PUT is a real partial update server-side (2026-09-21 fix —
  // it used to resend name/price/mrp only, which reused the create-shaped validator and
  // silently zeroed stock_qty/description on every toggle since it never sent those either).
  const toggleActive = (product) => {
    const next = !product.is_available;
    setProducts((cur) => cur.map((p) => (p.id === product.id ? { ...p, is_available: next } : p)));
    vendorPortalApi.updateProduct(product.id, { is_available: next }).catch((e) => {
      setProducts((cur) => cur.map((p) => (p.id === product.id ? { ...p, is_available: !next } : p)));
      showToast(e.message);
    });
  };

  // No onSave callback needed — useFocusEffect(load) above already refetches whenever
  // this screen regains focus, including the pop back from Add/Edit's navigation.goBack().
  const openAdd = () => navigation.navigate('VendorProductForm');

  const openEdit = (product) => navigation.navigate('VendorProductForm', { product });

  // Choose what you sell (2026-11-06) -- only for a store with a store type (its master data).
  const [catalogVendorId, setCatalogVendorId] = useState(null);
  const [quickAddOn, setQuickAddOn] = useState(false);
  useEffect(() => {
    vendorPortalApi
      .myVendor()
      .then((res) => {
        const v = res.data.vendor || {};
        if (v.catalog_store_type_id ?? v.store_type_id) setCatalogVendorId(v.id);
        // Super Admin's Feature Access for this store type (GET /my/vendor -> features).
        setQuickAddOn(!!v.features?.quick_add_sarvam);
      })
      .catch(() => {});
  }, []);
  const openCatalogSetup = () => navigation.navigate('StoreCatalogSetup', { vendorId: catalogVendorId });

  // Furniture sellers only (2026-12-23): rental packages made from these products.
  const [isFurniture, setIsFurniture] = useState(false);
  useEffect(() => {
    packagesApi
      .manageContext({ seller: true })
      .then((r) => setIsFurniture(!!r.data?.is_furniture))
      .catch(() => setIsFurniture(false));
  }, []);

  const renderItem = ({ item, index }) => (
    <View>
      <View style={styles.cardTopRow}>
        <View style={styles.thumb}>
          {item.image_url ? (
            <Image source={{ uri: item.image_url }} style={styles.thumbImg} />
          ) : (
            <Icon name={index % 2 === 0 ? 'restaurant-outline' : 'fast-food-outline'} size={24} color={VENDOR_GREEN} />
          )}
        </View>

        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
          <View style={styles.ratingRow}>
            <Icon name="star" size={12} color={VENDOR_GREEN} />
            <Text style={styles.ratingText}>{item.rating_avg} ({item.rating_count})</Text>
          </View>
          <ReviewBadge status={item.master_review_status} />
        </View>

        <Switch
          value={!!item.is_available}
          onValueChange={() => toggleActive(item)}
          trackColor={{ false: '#D9D9D9', true: SWITCH_ON }}
          thumbColor="#FFFFFF"
          style={styles.switch}
        />
      </View>

      <View style={styles.cardBottomRow}>
        <View style={styles.priceLeft}>
          <Text style={styles.price}>₹{item.price}</Text>
          <Text style={styles.mrp}>₹{item.mrp}</Text>
        </View>
        <View style={styles.priceRight}>
          <Text style={styles.discount}>{pctOff(item.price, item.mrp)}%OFF</Text>
          <TouchableOpacity
            style={styles.editBadge}
            activeOpacity={0.8}
            onPress={() => openEdit(item)}
          >
            <Icon name="create-outline" size={13} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <VendorHeader
        navigation={navigation}
        title="Products"
        right={
          <TouchableOpacity activeOpacity={0.7} onPress={openAdd}>
            <Text style={styles.addText}>Add</Text>
          </TouchableOpacity>
        }
      />

      {/* Quick Add (2026-11-09): speak / photograph products -> review -> add to inventory. */}
      {quickAddOn ? (
        <TouchableOpacity
          style={styles.catalogBar}
          activeOpacity={0.7}
          onPress={() => navigation.navigate('VendorQuickAddProducts', { mode: 'seller' })}
        >
          <Icon name="mic-outline" size={18} color={VENDOR_GREEN} />
          <Text style={styles.catalogBarText}>Add products by voice or photo</Text>
          <Icon name="chevron-forward" size={18} color={VENDOR_GREEN} />
        </TouchableOpacity>
      ) : null}

      {catalogVendorId ? (
        <TouchableOpacity style={styles.catalogBar} activeOpacity={0.7} onPress={openCatalogSetup}>
          <Icon name="albums-outline" size={18} color={VENDOR_GREEN} />
          <Text style={styles.catalogBarText}>Choose categories & products from master data</Text>
          <Icon name="chevron-forward" size={18} color={VENDOR_GREEN} />
        </TouchableOpacity>
      ) : null}

      {isFurniture ? (
        <>
          <TouchableOpacity
            style={styles.catalogBar}
            activeOpacity={0.7}
            onPress={() => navigation.navigate('PackageForm', { seller: true, thenList: true })}
          >
            <Icon name="add-circle-outline" size={18} color={VENDOR_GREEN} />
            <Text style={styles.catalogBarText}>Create Package from your products</Text>
            <Icon name="chevron-forward" size={18} color={VENDOR_GREEN} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.catalogBar}
            activeOpacity={0.7}
            onPress={() => navigation.navigate('PackagesManage', { seller: true })}
          >
            <Icon name="albums-outline" size={18} color={VENDOR_GREEN} />
            <Text style={styles.catalogBarText}>Rental Packages</Text>
            <Icon name="chevron-forward" size={18} color={VENDOR_GREEN} />
          </TouchableOpacity>
        </>
      ) : null}

      {/* Export / Import Products bar hidden for now (2026-10-09). onExport/onImport, the
          exporting/importing state, the productsExcel helpers and the excelBar/excelBtn styles are
          all kept -- uncomment this block to bring the buttons back.
      <View style={styles.excelBar}>
        <TouchableOpacity style={styles.excelBtn} activeOpacity={0.7} onPress={onExport} disabled={exporting}>
          {exporting ? (
            <ActivityIndicator size="small" color={VENDOR_GREEN} />
          ) : (
            <Icon name="download-outline" size={16} color={VENDOR_GREEN} />
          )}
          <Text style={styles.excelBtnText}>Export Products</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.excelBtn} activeOpacity={0.7} onPress={onImport} disabled={importing}>
          {importing ? (
            <ActivityIndicator size="small" color={VENDOR_GREEN} />
          ) : (
            <Icon name="cloud-upload-outline" size={16} color={VENDOR_GREEN} />
          )}
          <Text style={styles.excelBtnText}>Import Products</Text>
        </TouchableOpacity>
      </View>
      */}

      {/* Skeleton rows until the first load lands (2026-11-06) -- products === null; "No products
          yet." used to show while loading, which read as an empty store. */}
      {products === null ? (
        <View style={styles.list}>
          <VendorProductRowsSkeleton />
        </View>
      ) : (
      <FlatList
        style={styles.list}
        data={products}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        ItemSeparatorComponent={Separator}
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={<Text style={styles.emptyText}>No products yet.</Text>}
      />
      )}

      <VendorTabBar navigation={navigation} active="details" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },

  addText: { fontSize: 15, fontWeight: '700', color: VENDOR_GREEN },

  excelBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  excelBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: VENDOR_GREEN,
  },
  excelBtnText: { fontSize: 12, fontWeight: '700', color: VENDOR_GREEN },

  list: { flex: 1 },
  catalogBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 8, marginBottom: 4,
    paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, backgroundColor: '#F3FAF5', borderWidth: 1, borderColor: '#E5F3EB',
  },
  catalogBarText: { flex: 1, fontSize: 14, fontWeight: '600', color: VENDOR_GREEN },
  listContainer: { padding: 16 },
  divider: { height: 1, backgroundColor: '#EAEAEA', marginVertical: 14 },
  emptyText: { textAlign: 'center', color: '#8A8A8A', marginTop: 40, fontSize: 13 },

  cardTopRow: { flexDirection: 'row', alignItems: 'center' },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: 12,
    backgroundColor: '#EAF7EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: THUMB_GAP,
    overflow: 'hidden',
  },
  thumbImg: { width: THUMB_SIZE, height: THUMB_SIZE },
  info: { flex: 1, paddingRight: 8 },
  name: { fontSize: 14, fontWeight: '700', color: '#1A1A1A' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  ratingText: { fontSize: 12, color: '#8A8A8A' },
  reviewBadge: { alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  reviewBadgeText: { fontSize: 11, fontWeight: '700' },
  switch: { marginLeft: 4, transform: [{ scaleX: 1.15 }, { scaleY: 1.15 }] },

  // Indented by the thumbnail's footprint so it lines up under the name/rating text
  // above, not under the image — see THUMB_SIZE/THUMB_GAP comment above.
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingLeft: THUMB_SIZE + THUMB_GAP,
  },
  priceLeft: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  price: { fontSize: 15, fontWeight: '700', color: '#1A1A1A' },
  mrp: { fontSize: 12, color: '#DC2626', textDecorationLine: 'line-through' },
  priceRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  discount: { fontSize: 12, color: '#8A8A8A' },
  editBadge: {
    width: 20,
    height: 20,
    borderRadius: 5,
    backgroundColor: VENDOR_BLUE,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
