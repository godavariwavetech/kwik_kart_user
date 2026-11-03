import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  FlatList,
  Image,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { SkeletonCards } from '../../../../components/ui/Skeleton';
import EmptyState from '../../../../components/ui/EmptyState';
import { t } from '../../../../i18n';
import useStoreAccess from '../../../../hooks/useStoreAccess';
import { showToast } from '../../toast';
import * as vendorsApi from '../../../../api/endpoints/vendors';
import { ECOM } from '../../palette';

const COLORS = {
  primaryGreen: '#2D8037',
  activeTabGreen: '#25781E',
  activeBadgeBg: '#EAF7EB',
  activeBadgeText: '#2D8037',
  pendingBadgeBg: '#FFF1E0',
  pendingBadgeText: '#B45F06',
  blockedBadgeBg: '#FBE7E7',
  blockedBadgeText: '#C23B3B',
  background: '#F8F9FA',
  cardBg: '#FFFFFF',
  textDark: '#1A1A1A',
  textLight: '#7A7A7A',
  border: '#ECEEF2',
  chipBg: '#F1F3F6',
};

// Same approval/status precedence as VendorsListScreen (Super Admin's approval_status wins over
// the operational active/blocked toggle while pending/rejected): kept in sync since this screen
// replaces it as the Vendors tab, reading the same vendorsApi rows.
function statusOf(v) {
  if (v.approval_status === 1) return 'pending';
  if (v.approval_status === 3) return 'inactive';
  return v.status === 1 ? 'active' : 'inactive';
}

function statusBadge(status) {
  if (status === 'pending') return { bg: COLORS.pendingBadgeBg, text: COLORS.pendingBadgeText, label: t('vendors.pendingApproval') };
  // This bucket merges "Rejected" and the vendor's own "Closed" toggle (see statusOf) --
  // the Inactive filter tab above already calls it that, so the row badge now agrees instead
  // of saying "Blocked" (misleadingly punitive for a vendor who just closed their own shop).
  if (status === 'inactive') return { bg: COLORS.blockedBadgeBg, text: COLORS.blockedBadgeText, label: t('vendors.inactive') };
  return { bg: COLORS.activeBadgeBg, text: COLORS.activeBadgeText, label: t('vendors.active') };
}

export default function ManageVendorsScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const orgId = route.params?.orgId;
  const { can } = useStoreAccess(orgId);

  const [rows, setRows] = useState(null);
  const [activeFilter, setActiveFilter] = useState(route.params?.filter || 'all');
  const [searchQuery, setSearchQuery] = useState('');
  // Home's Pending Approvals / Active Sellers cards land here with { filter }. This is a tab
  // that stays mounted, so the initial state above only covers the first visit — re-apply on
  // every navigate that carries a filter, then clear it so the same card tapped again (after
  // the user switched chips here) still changes the param and re-applies.
  const filterParam = route.params?.filter;
  useEffect(() => {
    if (!filterParam) return;
    setActiveFilter(filterParam);
    navigation.setParams({ filter: undefined });
  }, [filterParam, navigation]);

  // useFocusEffect, not mount-only — VendorForm/VendorDetail stay on the stack above this tab,
  // so coming back here (Add Vendor, or an edit) must re-fetch (see VendorsListScreen).
  const load = useCallback(() => {
    vendorsApi
      .list(orgId)
      .then((res) => setRows(res.data.vendors || []))
      .catch((e) => {
        setRows([]);
        showToast(e.message);
      });
  }, [orgId]);
  useFocusEffect(load);

  const counts = useMemo(() => {
    const c = { all: rows?.length || 0, pending: 0, active: 0, inactive: 0 };
    (rows || []).forEach((v) => {
      c[statusOf(v)] += 1;
    });
    return c;
  }, [rows]);

  const FILTERS = [
    { key: 'all', label: `All (${counts.all})` },
    { key: 'pending', label: `Pending (${counts.pending})` },
    { key: 'active', label: `Active (${counts.active})` },
    { key: 'inactive', label: `Inactive (${counts.inactive})` },
  ];

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (rows || []).filter((v) => {
      if (activeFilter !== 'all' && statusOf(v) !== activeFilter) return false;
      if (!q) return true;
      return (
        v.business_name?.toLowerCase().includes(q) ||
        v.mobile?.toLowerCase().includes(q) ||
        v.category?.toLowerCase().includes(q)
      );
    });
  }, [rows, activeFilter, searchQuery]);

  const renderVendorCard = ({ item }) => {
    const badge = statusBadge(statusOf(item));
    return (
      <TouchableOpacity
        style={styles.vendorCard}
        activeOpacity={0.8}
        onPress={() => navigation.navigate('EcommerceVendorDetail', { vendor: item, orgId })}
      >
        {item.image_url ? (
          <Image source={{ uri: item.image_url }} style={styles.avatarCircle} />
        ) : (
          <View style={[styles.avatarCircle, styles.avatarFallback]}>
            <MaterialCommunityIcons name="storefront-outline" size={24} color={COLORS.primaryGreen} />
          </View>
        )}

        <View style={styles.vendorInfoCol}>
          <Text style={styles.vendorName}>{item.business_name}</Text>
          {!!item.category && <Text style={styles.vendorCategory}>{item.category}</Text>}
          {!!item.city && (
            <View style={styles.locationRow}>
              <Icon name="location-sharp" size={13} color={COLORS.textDark} style={styles.locationPin} />
              <Text style={styles.locationText}>{item.city}</Text>
            </View>
          )}
        </View>

        <View style={styles.cardRightCol}>
          <View style={[styles.activeBadge, { backgroundColor: badge.bg }]}>
            <View style={[styles.statusDot, { backgroundColor: badge.text }]} />
            <Text style={[styles.activeBadgeText, { color: badge.text }]}>{badge.label}</Text>
          </View>
          <Icon name="chevron-forward" size={16} color="#A3A3A3" style={styles.chevronIcon} />
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      {/* Top Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Manage Sellers</Text>
        {can('sellers', 'add') ? (
          <TouchableOpacity
            style={styles.createVendorBtn}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('AdminVendorCreate', { orgId })}
          >
            <Text style={styles.createVendorText}>+ Create Seller</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Search Bar & Filter Button */}
      <View style={styles.searchRow}>
        <View style={styles.searchContainer}>
          <Icon name="search-outline" size={18} color="#999999" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search sellers by name, mobile or category"
            placeholderTextColor="#999999"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
        {/* <TouchableOpacity
          style={styles.filterIconButton}
          activeOpacity={0.8}
          onPress={() => showToast(t('admin.comingSoon'))}
        >
          <MaterialCommunityIcons name="tune-variant" size={20} color="#555555" />
        </TouchableOpacity> */}
      </View>

      {/* Horizontal Filter Chips */}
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

      {/* Vendors List */}
      {rows === null ? (
        <SkeletonCards rows={4} lines={2} art />
      ) : filteredRows.length === 0 ? (
        <EmptyState
          icon="storefront-outline"
          accent={ECOM.primary}
          accentSoft={ECOM.primarySoft}
          title={rows.length === 0 ? t('vendors.empty') : 'No sellers here'}
          text={rows.length === 0 ? t('vendors.emptySub') : 'No sellers match your search/filter'}
        />
      ) : (
        <FlatList
          data={filteredRows}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderVendorCard}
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
  headerTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textDark,
  },
  createVendorBtn: {
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createVendorText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },

  // Search & Filter Row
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
  filterIconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  // Chips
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

  // List & Cards
  listContainer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
    gap: 12,
  },
  vendorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.cardBg,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarFallback: {
    backgroundColor: '#E8F8F2',
  },
  vendorInfoCol: {
    flex: 1,
  },
  vendorName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textDark,
    marginBottom: 2,
  },
  vendorCategory: {
    fontSize: 11,
    color: COLORS.textLight,
    marginBottom: 4,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  locationPin: {
    marginRight: 2,
  },
  locationText: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.textDark,
  },

  cardRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  activeBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  chevronIcon: {
    marginLeft: 2,
  },
});
