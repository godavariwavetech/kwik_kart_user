import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
  Switch,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { SkeletonCards } from '../../../../components/ui/Skeleton';
import EmptyState from '../../../../components/ui/EmptyState';
import useStoreAccess from '../../../../hooks/useStoreAccess';
import { showToast, confirm } from '../../toast';
import { ECOM } from '../../palette';
import * as bannersApi from '../../../../api/endpoints/ecommerceBanners';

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

// Every banner this org admin has added, in one place (2026-10-09), with the Active switch that
// decides whether shoppers see it -- the member-facing store reads exactly the active ones
// (ecommerceModel.listBanners, is_active = 1). Tap a banner to edit it; "+ Add Banner" opens the
// same form (BannersAndCmapaigns.jsx). Reached from Home.jsx's "Banners & Campaigns" quick action.
// Same list chrome as ManageProducts.
export default function ManageBannersScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const orgId = route.params?.orgId;
  // Store staff (2026-11-02): Add / Edit / Delete / Active follow the role's Banners actions.
  const { can } = useStoreAccess(orgId);

  const [banners, setBanners] = useState(null);
  const [activeFilter, setActiveFilter] = useState('all');
  const [togglingId, setTogglingId] = useState(null);

  // On focus: coming back from the add/edit form must show what was just saved.
  const load = useCallback(() => {
    if (!orgId) return;
    bannersApi
      .list(orgId)
      .then((res) => setBanners(res.data.banners || []))
      .catch((e) => {
        setBanners((prev) => prev || []);
        showToast(e.message);
      });
  }, [orgId]);
  useFocusEffect(load);

  const counts = useMemo(() => {
    const c = { all: banners?.length || 0, active: 0, inactive: 0 };
    (banners || []).forEach((b) => {
      if (b.is_active) c.active += 1;
      else c.inactive += 1;
    });
    return c;
  }, [banners]);

  const FILTERS = [
    { key: 'all', label: `All (${counts.all})` },
    { key: 'active', label: `Active (${counts.active})` },
    { key: 'inactive', label: `Inactive (${counts.inactive})` },
  ];

  const filtered = useMemo(
    () =>
      (banners || []).filter((b) => {
        if (activeFilter === 'active') return !!b.is_active;
        if (activeFilter === 'inactive') return !b.is_active;
        return true;
      }),
    [banners, activeFilter],
  );

  // Optimistic: the switch moves at once and snaps back if the server refuses. Only is_active is
  // sent, so the image and title are untouched.
  const toggleActive = async (banner) => {
    const next = banner.is_active ? 0 : 1;
    setTogglingId(banner.id);
    setBanners((prev) => prev.map((b) => (b.id === banner.id ? { ...b, is_active: next } : b)));
    try {
      await bannersApi.update(banner.id, { is_active: !!next });
      showToast(next ? 'Banner is now visible to customers' : 'Banner hidden from customers');
    } catch (e) {
      setBanners((prev) => prev.map((b) => (b.id === banner.id ? { ...b, is_active: banner.is_active } : b)));
      showToast(e.message);
    } finally {
      setTogglingId(null);
    }
  };

  const remove = async (banner) => {
    const ok = await confirm({
      title: 'Delete banner?',
      message: `"${banner.title || 'Untitled banner'}" will be removed and customers will no longer see it.`,
      confirmText: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await bannersApi.remove(banner.id);
      setBanners((prev) => prev.filter((b) => b.id !== banner.id));
      showToast('Banner deleted');
    } catch (e) {
      showToast(e.message);
    }
  };

  const openForm = (banner) => navigation.navigate('BannersAndCampaigns', { orgId, banner });

  const renderBanner = ({ item }) => (
    <TouchableOpacity style={styles.card} activeOpacity={0.85} onPress={() => openForm(item)} disabled={!can('banners', 'edit')}>
      <Image
        source={{ uri: item.banner_image }}
        style={[styles.bannerImage, !item.is_active && styles.bannerImageInactive]}
      />
      <View style={styles.cardBody}>
        <View style={styles.cardInfo}>
          <Text style={styles.bannerTitle} numberOfLines={1}>
            {item.title || 'Untitled banner'}
          </Text>
          <View
            style={[styles.statusBadge, { backgroundColor: item.is_active ? COLORS.badgeGreenBg : COLORS.badgeRedBg }]}
          >
            <Text style={[styles.statusBadgeText, { color: item.is_active ? COLORS.badgeGreenText : COLORS.badgeRedText }]}>
              {item.is_active ? 'Active' : 'Inactive'}
            </Text>
          </View>
        </View>
        <Switch
          value={!!item.is_active}
          onValueChange={() => toggleActive(item)}
          disabled={!can('banners', 'update_status') || togglingId === item.id}
          trackColor={{ false: '#E0E0E0', true: '#B7EB8F' }}
          thumbColor={item.is_active ? COLORS.primaryGreen : '#9E9E9E'}
        />
        {can('banners', 'delete') ? (
          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={() => remove(item)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Icon name="trash-outline" size={18} color={COLORS.badgeRedText} />
          </TouchableOpacity>
        ) : null}
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Icon name="arrow-back" size={20} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Banners & Campaigns</Text>
        {can('banners', 'add') ? (
          <TouchableOpacity style={styles.createBtn} activeOpacity={0.85} onPress={() => openForm(undefined)}>
            <Text style={styles.createBtnText}>+ Add Banner</Text>
          </TouchableOpacity>
        ) : null}
      </View>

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
                <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>{item.label}</Text>
              </TouchableOpacity>
            );
          }}
        />
      </View>

      {banners === null ? (
        <View style={styles.listContainer}>
          <SkeletonCards rows={3} lines={1} art />
        </View>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="image-outline"
          accent={ECOM.primary}
          accentSoft={ECOM.primarySoft}
          title={banners.length === 0 ? 'No banners yet' : 'No banners here'}
          text={
            banners.length === 0
              ? 'Add a banner to promote offers on your store\'s home screen.'
              : activeFilter === 'active'
                ? 'No banner is visible to customers right now.'
                : 'Every banner is currently active.'
          }
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderBanner}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContainer}
        />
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
  createBtn: {
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },

  filterChipsRow: { marginTop: 6, marginBottom: 8 },
  filterChipsScroll: { paddingHorizontal: 16, gap: 8 },
  filterChip: { backgroundColor: COLORS.chipBg, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 },
  filterChipActive: { backgroundColor: COLORS.activeTabGreen },
  filterChipText: { fontSize: 12, fontWeight: '600', color: '#555555' },
  filterChipTextActive: { color: '#FFFFFF' },

  listContainer: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 },
  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 14,
    overflow: 'hidden',
  },
  // 2:1, the shape the form recommends (1080 x 540).
  bannerImage: { width: '100%', aspectRatio: 2, backgroundColor: '#EEEEEE' },
  bannerImageInactive: { opacity: 0.45 },
  cardBody: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  cardInfo: { flex: 1 },
  bannerTitle: { fontSize: 13, fontWeight: '700', color: COLORS.textDark, marginBottom: 6 },
  statusBadge: { alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  statusBadgeText: { fontSize: 11, fontWeight: '700' },
  deleteBtn: { padding: 4 },
});
