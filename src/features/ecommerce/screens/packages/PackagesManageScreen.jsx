import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, FlatList, Image, Switch, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Dropdown } from 'react-native-element-dropdown';
import { SkeletonCards } from '../../../../components/ui/Skeleton';
import EmptyState from '../../../../components/ui/EmptyState';
import useStoreAccess from '../../../../hooks/useStoreAccess';
import { showToast, confirm } from '../../toast';
import * as packagesApi from '../../../../api/endpoints/packages';
import { PKG_COLORS as COLORS, fmtMoney, rentFrom, scopeFromParams, scopeParams } from './packageUi';

// Furniture rental packages (2026-12-23) -- the list a store admin (Manage Products) or a seller
// (Add / Manage Products) manages: search, status and (store admin) seller filters, active switch,
// edit, delete. Laid out like ManageProducts.jsx. Opened only for Furniture stores; for any other
// store the server answers "not furniture" and this screen says so instead of listing anything.
// Deleting a package never deletes its products.
export default function PackagesManageScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const scope = useMemo(() => scopeFromParams(route.params), [route.params]);
  const isSeller = !!scope.seller;
  // Store staff: the store's Products permissions (the server checks the same ones).
  const { can } = useStoreAccess(isSeller ? null : scope.orgId);
  const canAdd = isSeller || can('products', 'add');
  const canEdit = isSeller || can('products', 'edit');
  const canToggle = isSeller || can('products', 'update_status');

  const [context, setContext] = useState(null);
  const [packages, setPackages] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sellerId, setSellerId] = useState('all');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(() => {
    packagesApi
      .manageContext(scope)
      .then((r) => {
        setContext(r.data);
        if (!r.data?.is_furniture) return setPackages([]);
        return packagesApi.manageList(scope).then((l) => setPackages(l.data || []));
      })
      .catch((e) => {
        setPackages([]);
        showToast(e.message);
      });
  }, [scope]);
  useFocusEffect(load);

  const sellers = useMemo(() => {
    const list = context?.sellers || [];
    return [
      { label: `All Sellers (${packages?.length || 0})`, value: 'all' },
      ...list.map((s) => ({
        label: `${s.business_name || 'Unnamed seller'} (${(packages || []).filter((p) => p.vendor_id === s.vendor_id).length})`,
        value: s.vendor_id,
      })),
    ];
  }, [context, packages]);

  const sellerPackages = useMemo(
    () => (sellerId === 'all' ? packages || [] : (packages || []).filter((p) => p.vendor_id === sellerId)),
    [packages, sellerId],
  );
  const counts = useMemo(() => {
    const c = { all: sellerPackages.length, active: 0, inactive: 0 };
    sellerPackages.forEach((p) => (p.is_active ? (c.active += 1) : (c.inactive += 1)));
    return c;
  }, [sellerPackages]);
  const FILTERS = [
    { key: 'all', label: `All (${counts.all})` },
    { key: 'active', label: `Active (${counts.active})` },
    { key: 'inactive', label: `Inactive (${counts.inactive})` },
  ];
  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sellerPackages.filter((p) => {
      if (statusFilter === 'active' && !p.is_active) return false;
      if (statusFilter === 'inactive' && p.is_active) return false;
      return !q || p.name?.toLowerCase().includes(q) || p.vendor_name?.toLowerCase().includes(q);
    });
  }, [sellerPackages, statusFilter, searchQuery]);

  const openCreate = () => navigation.navigate('PackageForm', scopeParams(scope));
  const openEdit = (pkg) => navigation.navigate('PackageForm', { ...scopeParams(scope), packageId: pkg.id });

  const toggle = async (pkg) => {
    setBusyId(pkg.id);
    try {
      await packagesApi.manageSetStatus(scope, pkg.id, !pkg.is_active);
      setPackages((prev) => prev.map((p) => (p.id === pkg.id ? { ...p, is_active: !pkg.is_active } : p)));
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (pkg) => {
    const ok = await confirm({
      title: 'Delete package?',
      message: `"${pkg.name}" will be removed. Its products stay in your catalogue.`,
      confirmText: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    setBusyId(pkg.id);
    try {
      await packagesApi.manageRemove(scope, pkg.id);
      setPackages((prev) => prev.filter((p) => p.id !== pkg.id));
      showToast('Package deleted');
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const renderItem = ({ item }) => {
    const from = rentFrom(item.rental_plans);
    const names = (item.lines || []).map((l) => l.product_name).join(', ');
    return (
      <TouchableOpacity style={styles.card} activeOpacity={0.8} onPress={() => (canEdit ? openEdit(item) : null)}>
        {item.image_url ? (
          <Image source={{ uri: item.image_url }} style={styles.image} />
        ) : (
          <View style={[styles.image, styles.imageFallback]}>
            <MaterialCommunityIcons name="sofa-outline" size={22} color="#B0B0B0" />
          </View>
        )}
        <View style={styles.infoCol}>
          <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
          <Text style={styles.meta} numberOfLines={2}>
            {item.items?.length || 0} {item.items?.length === 1 ? 'product' : 'products'}
            {names ? ` • ${names}` : ''}
          </Text>
          {!isSeller && item.vendor_name ? (
            <View style={styles.vendorRow}>
              <Icon name="storefront-outline" size={12} color={COLORS.textLight} />
              <Text style={styles.meta}>{item.vendor_name}</Text>
            </View>
          ) : null}
          <Text style={styles.price}>
            {/* Purchase options (2026-12-11): Rent (rent grid) and / or Buy (package_price). */}
            {from !== null ? `Rent from ${fmtMoney(from)}/month` : item.package_price ? '' : 'No price set'}
            {item.package_price ? (
              <Text style={from !== null ? styles.meta : undefined}>{`${from !== null ? '  •  ' : ''}Buy ${fmtMoney(item.package_price)}`}</Text>
            ) : null}
          </Text>
          {item.problem ? <Text style={styles.problem}>{item.problem}</Text> : null}
        </View>
        <View style={styles.actionCol}>
          <View style={[styles.badge, { backgroundColor: item.is_active ? COLORS.badgeGreenBg : COLORS.badgeRedBg }]}>
            <Text style={[styles.badgeText, { color: item.is_active ? COLORS.badgeGreenText : COLORS.badgeRedText }]}>
              {item.is_active ? 'Active' : 'Inactive'}
            </Text>
          </View>
          <Switch
            value={!!item.is_active}
            onValueChange={() => toggle(item)}
            disabled={!canToggle || busyId === item.id}
            trackColor={{ false: '#E0E0E0', true: '#B7EB8F' }}
            thumbColor={item.is_active ? COLORS.primaryGreen : '#9E9E9E'}
            style={styles.switch}
          />
          {canEdit ? (
            <TouchableOpacity onPress={() => remove(item)} disabled={busyId === item.id} hitSlop={8}>
              <Icon name="trash-outline" size={18} color={COLORS.badgeRedText} />
            </TouchableOpacity>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  const notFurniture = context && !context.is_furniture;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} hitSlop={8}>
          <Icon name="arrow-back" size={20} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Rental Packages</Text>
        {canAdd && context?.is_furniture ? (
          <TouchableOpacity style={styles.createBtn} activeOpacity={0.85} onPress={openCreate}>
            <Text style={styles.createBtnText}>+ Create Package</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {notFurniture ? (
        <EmptyState icon="cube-outline" title="Not available" text="Packages are available only for Furniture stores." />
      ) : (
        <>
          <View style={styles.searchRow}>
            <View style={styles.searchContainer}>
              <Icon name="search-outline" size={18} color="#999999" style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search packages"
                placeholderTextColor="#999999"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>
          </View>

          {!isSeller && (context?.sellers?.length || 0) > 1 ? (
            <View style={styles.sellerRow}>
              <Dropdown
                style={[styles.sellerDropdown, sellerId !== 'all' && styles.sellerDropdownActive]}
                placeholderStyle={styles.sellerText}
                selectedTextStyle={styles.sellerText}
                itemTextStyle={styles.sellerItemText}
                containerStyle={styles.sellerList}
                activeColor={COLORS.badgeGreenBg}
                data={sellers}
                labelField="label"
                valueField="value"
                value={sellerId}
                maxHeight={320}
                onChange={(s) => setSellerId(s.value)}
                renderLeftIcon={() => (
                  <Icon name="storefront-outline" size={16} color={COLORS.primaryGreen} style={styles.sellerIcon} />
                )}
              />
            </View>
          ) : null}

          <View style={styles.filterChipsRow}>
            {FILTERS.map((f) => {
              const on = statusFilter === f.key;
              return (
                <TouchableOpacity
                  key={f.key}
                  style={[styles.filterChip, on && styles.filterChipActive]}
                  onPress={() => setStatusFilter(f.key)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.filterChipText, on && styles.filterChipTextActive]}>{f.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {packages === null ? (
            <View style={styles.listContainer}>
              <SkeletonCards rows={4} lines={2} art />
            </View>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon="cube-outline"
              title="No packages"
              text={
                packages.length === 0
                  ? 'Create a rental package from your existing products, e.g. a Living Room set.'
                  : 'No packages match your search/filter'
              }
            />
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(item) => String(item.id)}
              renderItem={renderItem}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.listContainer}
            />
          )}
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E4E8',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: COLORS.textDark },
  createBtn: { backgroundColor: COLORS.primaryGreen, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 },
  createBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  searchRow: { paddingHorizontal: 16, marginTop: 8 },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingHorizontal: 12,
    height: 42,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  searchIcon: { marginRight: 6 },
  searchInput: { flex: 1, fontSize: 12, color: COLORS.textDark, padding: 0 },
  sellerRow: { paddingHorizontal: 16, marginTop: 10 },
  sellerDropdown: {
    height: 42,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
  },
  sellerDropdownActive: { borderColor: COLORS.primaryGreen },
  sellerIcon: { marginRight: 6 },
  sellerText: { fontSize: 12, fontWeight: '600', color: COLORS.textDark },
  sellerItemText: { fontSize: 13, color: COLORS.textDark },
  sellerList: { borderRadius: 12 },
  filterChipsRow: { flexDirection: 'row', paddingHorizontal: 16, marginTop: 12, marginBottom: 4, gap: 8 },
  filterChip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 18, backgroundColor: COLORS.chipBg },
  filterChipActive: { backgroundColor: COLORS.primaryGreen },
  filterChipText: { fontSize: 12, fontWeight: '600', color: COLORS.textDark },
  filterChipTextActive: { color: '#FFFFFF' },
  listContainer: { padding: 16, paddingBottom: 32 },
  card: {
    flexDirection: 'row',
    backgroundColor: COLORS.cardBg,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  image: { width: 64, height: 64, borderRadius: 10, backgroundColor: COLORS.chipBg },
  imageFallback: { alignItems: 'center', justifyContent: 'center' },
  infoCol: { flex: 1, marginLeft: 12 },
  name: { fontSize: 14, fontWeight: '700', color: COLORS.textDark },
  meta: { fontSize: 11, color: COLORS.textLight, marginTop: 2 },
  vendorRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  price: { fontSize: 13, fontWeight: '700', color: COLORS.primaryGreen, marginTop: 6 },
  problem: { fontSize: 11, color: COLORS.badgeRedText, marginTop: 4 },
  actionCol: { alignItems: 'flex-end', justifyContent: 'space-between', marginLeft: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  badgeText: { fontSize: 10, fontWeight: '700' },
  switch: { transform: [{ scaleX: 0.85 }, { scaleY: 0.85 }], marginVertical: -4 },
});
