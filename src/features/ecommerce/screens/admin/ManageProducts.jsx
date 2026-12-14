import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  FlatList,
  Image,
  Switch,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { Dropdown } from 'react-native-element-dropdown';
import { SkeletonCards } from '../../../../components/ui/Skeleton';
import EmptyState from '../../../../components/ui/EmptyState';
import useStoreAccess from '../../../../hooks/useStoreAccess';
import { showToast } from '../../toast';
import { reviewBadge } from '../../productReview';
import * as productsApi from '../../../../api/endpoints/products';
import * as packagesApi from '../../../../api/endpoints/packages';

const COLORS = {
  primaryGreen: '#2D8037',
  activeTabGreen: '#25781E',
  background: '#F8F9FA',
  cardBg: '#FFFFFF',
  textDark: '#1A1A1A',
  textLight: '#7A7A7A',
  border: '#ECEEF2',
  chipBg: '#F1F3F6',
  badgeGreenBg: '#EAF7EB',
  badgeGreenText: '#2D8037',
  badgeRedBg: '#FEECEC',
  badgeRedText: '#D32F2F',
};

const fmtMoney = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN')}`;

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

// Every product belonging to a vendor registered under this org admin's org — server-enforced
// scoping (uapi productsCtrl.list gates on perm.isOrgAdmin), this screen just renders what
// comes back. Reached from Home.jsx's "Manage Products" quick action with { orgId }.
export default function ManageProductsScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const orgId = route.params?.orgId;
  // Store staff (2026-11-02): Add and the Active switch follow the role's Products actions.
  const { can } = useStoreAccess(orgId);
  const canToggle = can('products', 'update_status');

  const [activeFilter, setActiveFilter] = useState('all');
  const [sellerId, setSellerId] = useState('all'); // vendors_t.id, or 'all'
  const [searchQuery, setSearchQuery] = useState('');
  const [products, setProducts] = useState(null);
  const [togglingId, setTogglingId] = useState(null);

  const load = useCallback(() => {
    if (!orgId) return;
    productsApi
      .list(orgId)
      .then((res) => setProducts(res.data.products || []))
      .catch((e) => {
        setProducts([]);
        showToast(e.message);
      });
  }, [orgId]);
  useFocusEffect(load);

  // Furniture stores only (2026-12-23): rental packages made from these products. Any other
  // store type gets is_furniture false and this screen is exactly as before.
  const [isFurniture, setIsFurniture] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (!orgId) return;
      packagesApi
        .manageContext({ orgId })
        .then((r) => setIsFurniture(!!r.data?.is_furniture))
        .catch(() => setIsFurniture(false));
    }, [orgId]),
  );

  // Seller filter: every seller that has products here, with their count, A-Z. Built from the
  // list itself (each row carries vendor_id/vendor_name), so it never offers an empty seller.
  const sellers = useMemo(() => {
    const byId = new Map();
    (products || []).forEach((p) => {
      const s = byId.get(p.vendor_id) || { id: p.vendor_id, name: p.vendor_name || 'Unnamed seller', count: 0 };
      s.count += 1;
      byId.set(p.vendor_id, s);
    });
    const list = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
    return [
      { label: `All Sellers (${products?.length || 0})`, value: 'all' },
      ...list.map((s) => ({ label: `${s.name} (${s.count})`, value: s.id })),
    ];
  }, [products]);

  // The picked seller's products -- the status chips count and filter within these.
  const sellerProducts = useMemo(
    () => (sellerId === 'all' ? products || [] : (products || []).filter((p) => p.vendor_id === sellerId)),
    [products, sellerId],
  );

  const counts = useMemo(() => {
    const c = { all: sellerProducts.length, in_stock: 0, out_stock: 0, inactive: 0 };
    sellerProducts.forEach((p) => {
      if (!p.is_available) c.inactive += 1;
      if (Number(p.stock_qty) > 0) c.in_stock += 1;
      else c.out_stock += 1;
    });
    return c;
  }, [sellerProducts]);

  const FILTERS = [
    { key: 'all', label: `All (${counts.all})` },
    { key: 'in_stock', label: `In Stock (${counts.in_stock})` },
    { key: 'out_stock', label: `Out of Stock (${counts.out_stock})` },
    { key: 'inactive', label: `Inactive (${counts.inactive})` },
  ];

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sellerProducts.filter((p) => {
      if (activeFilter === 'in_stock' && !(Number(p.stock_qty) > 0)) return false;
      if (activeFilter === 'out_stock' && Number(p.stock_qty) > 0) return false;
      if (activeFilter === 'inactive' && p.is_available) return false;
      if (!q) return true;
      return (
        p.name?.toLowerCase().includes(q) ||
        p.category_name?.toLowerCase().includes(q) ||
        p.vendor_name?.toLowerCase().includes(q)
      );
    });
  }, [sellerProducts, activeFilter, searchQuery]);

  const toggleStatus = async (product) => {
    setTogglingId(product.id);
    const next = product.is_available ? 0 : 1;
    try {
      await productsApi.updateStatus(product.id, next);
      setProducts((prev) => prev.map((p) => (p.id === product.id ? { ...p, is_available: next } : p)));
    } catch (e) {
      showToast(e.message);
    } finally {
      setTogglingId(null);
    }
  };

  const renderProductItem = ({ item }) => (
    <TouchableOpacity
      style={styles.productCard}
      activeOpacity={0.8}
      onPress={() => navigation.navigate('ProductDetailsAdmin', { product: item, orgId })}
    >
      <View style={styles.imageContainer}>
        {item.image_url ? (
          <Image source={{ uri: item.image_url }} style={styles.productImage} />
        ) : (
          <View style={[styles.productImage, styles.imageFallback]}>
            <MaterialCommunityIcons name="image-off-outline" size={20} color="#B0B0B0" />
          </View>
        )}
      </View>

      <View style={styles.productInfoCol}>
        <Text style={styles.productName} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.productCategory}>
          {item.category_name}{item.weight_label ? ` • ${item.weight_label}` : ''}
        </Text>

        <View style={styles.vendorRow}>
          <Icon name="storefront-outline" size={12} color={COLORS.textLight} />
          <Text style={styles.vendorName}>{item.vendor_name}</Text>
        </View>

        <View style={styles.priceRow}>
          <Text style={styles.priceText}>{fmtMoney(item.price)}</Text>
          {item.mrp > item.price && <Text style={styles.mrpText}>{fmtMoney(item.mrp)}</Text>}
          <Text style={styles.stockText}>  •  Stock: {item.stock_qty}</Text>
        </View>
        <ReviewBadge status={item.master_review_status} />
      </View>

      {/* Active/Inactive toggle */}
      <View style={styles.actionCol}>
        <View
          style={[
            styles.stockBadge,
            { backgroundColor: item.is_available ? COLORS.badgeGreenBg : COLORS.badgeRedBg },
          ]}
        >
          <Text
            style={[
              styles.stockBadgeText,
              { color: item.is_available ? COLORS.badgeGreenText : COLORS.badgeRedText },
            ]}
          >
            {item.is_available ? 'Active' : 'Inactive'}
          </Text>
        </View>

        <Switch
          value={!!item.is_available}
          onValueChange={() => toggleStatus(item)}
          disabled={!canToggle || togglingId === item.id}
          trackColor={{ false: '#E0E0E0', true: '#B7EB8F' }}
          thumbColor={item.is_available ? COLORS.primaryGreen : '#9E9E9E'}
          style={styles.stockSwitch}
        />

        <Icon name="chevron-forward" size={16} color="#A3A3A3" />
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Icon name="arrow-back" size={20} color={COLORS.textDark} />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Manage Products</Text>

        {can('products', 'add') ? (
          <View style={styles.headerActions}>
            {/* Quick Add (voice / photo) is not offered on the admin side -- sellers get it, gated by
                Feature Access (VendorProductsScreen). The mic icon used to open QuickAddProducts here.
                AI feature icons hidden on the admin side (commented out):
            AI Product Test (2026-11-19): separate screen, the Add Product form is unchanged.
            <TouchableOpacity
              style={styles.quickBtn}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('AiProductTest', { orgId })}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Icon name="sparkles" size={16} color={COLORS.primaryGreen} />
            </TouchableOpacity>
            Photoroom Test (2026-11-20): separate screen, kept apart from the OpenAI ones.
            <TouchableOpacity
              style={styles.quickBtn}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('PhotoroomTest', { orgId })}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Icon name="images-outline" size={16} color={COLORS.primaryGreen} />
            </TouchableOpacity>
            */}
            <TouchableOpacity
              style={styles.createBtn}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('ProductFormAdmin', { orgId })}
            >
              <Text style={styles.createBtnText}>+ Add Product</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      {isFurniture ? (
        <View style={styles.packageBar}>
          <TouchableOpacity
            style={styles.packageLink}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('PackagesManage', { orgId })}
          >
            <Icon name="albums-outline" size={16} color={COLORS.primaryGreen} />
            <Text style={styles.packageLinkText}>Rental Packages</Text>
            <Icon name="chevron-forward" size={14} color={COLORS.primaryGreen} />
          </TouchableOpacity>
          {can('products', 'add') ? (
            <TouchableOpacity
              style={styles.packageCreateBtn}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('PackageForm', { orgId, thenList: true })}
            >
              <Text style={styles.packageCreateText}>+ Create Package</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {/* Search Bar */}
      <View style={styles.searchRow}>
        <View style={styles.searchContainer}>
          <Icon name="search-outline" size={18} color="#999999" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search products by title or category"
            placeholderTextColor="#999999"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
      </View>

      {/* Seller filter */}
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
          search={sellers.length > 8}
          searchPlaceholder="Search seller"
          inputSearchStyle={styles.sellerSearch}
          maxHeight={320}
          disable={!products?.length}
          onChange={(s) => setSellerId(s.value)}
          renderLeftIcon={() => (
            <Icon name="storefront-outline" size={16} color={COLORS.primaryGreen} style={styles.sellerIcon} />
          )}
        />
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterChipsRow}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={FILTERS}
          keyExtractor={(item) => item.key}
          contentContainerStyle={styles.filterChipsScroll}
          renderItem={({ item }) => {
            const isActive = activeFilter === item.key;
            return (
              <TouchableOpacity
                style={[styles.filterChip, isActive && styles.filterChipActive]}
                onPress={() => setActiveFilter(item.key)}
                activeOpacity={0.8}
              >
                <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      </View>

      {/* Product List */}
      {products === null ? (
        <View style={styles.listContainer}>
          <SkeletonCards rows={4} lines={2} art />
        </View>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="cube-outline"
          title="No products"
          text={products.length === 0 ? "Your vendors haven't added any products yet" : 'No products match your search/filter'}
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderProductItem}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContainer}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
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
  headerTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textDark,
  },
  createBtn: {
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  // Furniture rental packages bar (2026-12-23)
  packageBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.cardBg,
  },
  packageLink: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  packageLinkText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryGreen },
  packageCreateBtn: {
    borderWidth: 1,
    borderColor: COLORS.primaryGreen,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  packageCreateText: { color: COLORS.primaryGreen, fontSize: 12, fontWeight: '700' },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quickBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.primaryGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Search
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 8,
    gap: 10,
  },
  searchContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    paddingHorizontal: 12,
    height: 42,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  searchIcon: {
    marginRight: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textDark,
    padding: 0,
  },

  // Seller filter
  sellerRow: {
    paddingHorizontal: 16,
    marginTop: 10,
  },
  sellerDropdown: {
    height: 42,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
  },
  sellerDropdownActive: {
    borderColor: COLORS.primaryGreen,
  },
  sellerIcon: {
    marginRight: 6,
  },
  sellerText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textDark,
  },
  sellerItemText: {
    fontSize: 13,
    color: COLORS.textDark,
  },
  sellerList: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  sellerSearch: {
    height: 40,
    fontSize: 13,
    borderRadius: 8,
  },

  // Filters
  filterChipsRow: {
    marginTop: 14,
    marginBottom: 8,
  },
  filterChipsScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  filterChip: {
    backgroundColor: COLORS.chipBg,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  filterChipActive: {
    backgroundColor: COLORS.activeTabGreen,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#555555',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },

  // List
  listContainer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
    gap: 12,
  },
  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cardBg,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  imageContainer: {
    width: 58,
    height: 58,
    borderRadius: 8,
    backgroundColor: '#F5F5F5',
    marginRight: 12,
    overflow: 'hidden',
  },
  productImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  imageFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  productInfoCol: {
    flex: 1,
  },
  productName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textDark,
    marginBottom: 2,
  },
  productCategory: {
    fontSize: 11,
    color: COLORS.textLight,
    marginBottom: 3,
  },
  vendorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 4,
  },
  vendorName: {
    fontSize: 10,
    color: COLORS.textLight,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  priceText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.primaryGreen,
    marginRight: 6,
  },
  mrpText: {
    fontSize: 10,
    color: COLORS.textLight,
    textDecorationLine: 'line-through',
  },
  reviewBadge: { alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  reviewBadgeText: { fontSize: 11, fontWeight: '700' },
  stockText: {
    fontSize: 10,
    color: COLORS.textLight,
  },

  // Action / Status
  actionCol: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 60,
  },
  stockBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  stockBadgeText: {
    fontSize: 9,
    fontWeight: '700',
  },
  stockSwitch: {
    transform: [{ scaleX: 0.75 }, { scaleY: 0.75 }],
    marginVertical: -4,
  },
});
