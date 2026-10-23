import React, { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, StatusBar, Image, RefreshControl } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import { useDispatch, useSelector } from "react-redux";
import Icon from "react-native-vector-icons/Ionicons";
import MaterialCommunityIcons from "react-native-vector-icons/MaterialCommunityIcons";
import Press from "../../../../components/ui/Press";
import { HomeSkeleton } from "../../components/StoreSkeletons";
import CategoryGrid from "../../components/CategoryGrid";
import BannerCarousel from "../../components/BannerCarousel";
import { colors, spacing, radius, elevation } from "../../../../theme";
import { ECOM } from "../../palette";
import { showToast } from "../../toast";
import * as ecommerceApi from "../../../../api/endpoints/ecommerce";
import * as orgsApi from "../../../../api/endpoints/orgs";
import { fetchCart, selectCategory } from "../../../../store/slices/ecommerceSlice";
import { resolveImage } from "../../imageUrl";

// Store-less browsing within one org: the home lists every category this org's vendors stock
// as a section of tiles (its sub-categories). Picking a tile opens the products of that
// category from every seller IN THIS ORG — the user is never asked to choose a store.
export default function EcommerceScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const isFocused = useIsFocused();
  const { cart } = useSelector((s) => s.ecommerce);
  const user = useSelector((s) => s.auth.user);
  const activeOrgId = useSelector((s) => s.auth.activeOrgId);
  const { orgId: paramOrgId, orgName: paramOrgName } = route?.params || {};
  const orgId = paramOrgId ?? activeOrgId;

  const [sections, setSections] = useState(null); // null = loading
  // The store's free trial ended with no plan taken (2026-10-14): the server returns no catalogue
  // and flags it, so the empty state says the store is unavailable rather than "no categories".
  const [storeUnavailable, setStoreUnavailable] = useState(false);
  const [banners, setBanners] = useState([]);
  const [myOrgs, setMyOrgs] = useState([]);

  // The org-switcher pill (client, 2026-09-25): every mart the user is an approved member of,
  // so it can show the active one's name/logo/location/role here, and the "Switch"/"Store
  // admin" affordances know whether this account manages it. Every type (not just Mart) —
  // matches SwitchOrganization.jsx's list, since a Temple/Utsav org_admin can land here too now.
  const loadMyOrgs = useCallback(
    () =>
      orgsApi
        .myOrgs()
        .then((res) => {
          const mine = (res.data.orgs || []).filter((o) => o.membership_status === 2);
          setMyOrgs(mine);
        })
        .catch(() => {}),
    [],
  );
  // Wrapped so the effect returns nothing -- useFocusEffect treats a returned Promise as an error.
  useFocusEffect(useCallback(() => { loadMyOrgs(); }, [loadMyOrgs]));

  const activeOrg = myOrgs.find((o) => o.id === orgId);
  const orgName = paramOrgName ?? activeOrg?.org_name;
  const activeOrgLocation = activeOrg
    ? [activeOrg.city, activeOrg.state].filter(Boolean).join(', ')
    : '';

  // useFocusEffect, not mount-only useEffect: a vendor who just added their first product for
  // this org needs the category grid to pick it up on the very next visit to this tab, not
  // only on a fresh mount. React Navigation tab screens stay mounted across tab switches, so a
  // mount-only fetch left this grid showing whatever it looked like (e.g. genuinely empty)
  // the first time it was ever opened in the session (client, 2026-09-24).
  // Also the empty state's Refresh button.
  const loadCategories = useCallback(() => {
    return Promise.all([ecommerceApi.listCategories(orgId), ecommerceApi.listSubcategories(undefined, orgId)])
      .then(([catRes, subRes]) => {
        const subs = subRes.data.subcategories;
        setStoreUnavailable(!!catRes.data.store_unavailable);
        setSections(
          catRes.data.categories.map((c) => {
            const own = subs.filter((sc) => sc.category_id === c.id);
            // A category with no sub-categories yet is shown as a single tile of itself.
            const tiles = own.length
              ? own.map((sc) => ({
                  key: `s${sc.id}`,
                  label: sc.name,
                  image: resolveImage(sc.image_url),
                  tint: sc.tint_color,
                  icon: sc.icon,
                  categoryId: c.id,
                  categoryName: c.name,
                  subcategoryId: sc.id,
                }))
              : [
                  {
                    key: `c${c.id}`,
                    label: c.name,
                    image: resolveImage(c.image_url),
                    tint: c.tint_color,
                    icon: c.icon,
                    categoryId: c.id,
                    categoryName: c.name,
                    subcategoryId: null,
                  },
                ];
            return { key: c.id, title: c.name, tiles };
          }),
        );
      })
      .catch((e) => {
        showToast(e.message);
        setSections((prev) => prev || []);
      });
  }, [orgId]);
  useFocusEffect(useCallback(() => { loadCategories(); }, [loadCategories]));

  const refreshCategories = () => {
    setSections(null); // skeleton while it reloads, so the tap visibly does something
    loadCategories();
  };

  const loadBanners = useCallback(
    () =>
      ecommerceApi
        .listBanners(orgId)
        .then((res) => setBanners(res.data.banners))
        .catch(() => setBanners([])),
    [orgId],
  );
  useFocusEffect(useCallback(() => { loadBanners(); }, [loadBanners]));

  // This org's cart only — each org has its own (also makes it the org checkout orders from).
  useFocusEffect(
    useCallback(() => {
      dispatch(fetchCart(orgId));
    }, [dispatch, orgId]),
  );

  // Pull to refresh (client, 2026-10-15): everything the focus effects above load, at once.
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([loadCategories(), loadBanners(), loadMyOrgs(), dispatch(fetchCart(orgId))]);
    } finally {
      setRefreshing(false);
    }
  };

  const openTile = (tile) => {
    dispatch(selectCategory({ categoryId: tile.categoryId, categoryName: tile.categoryName }));
    navigation.navigate("EcommerceCategory", {
      categoryId: tile.categoryId,
      subcategoryId: tile.subcategoryId,
      label: tile.categoryName,
      orgId,
      orgName,
    });
  };

  const cartCount = cart.items.reduce((sum, it) => sum + it.qty, 0);

  return (
    <View style={styles.root}>
      {isFocused ? <StatusBar barStyle="dark-content" backgroundColor={colors.bg} translucent /> : null}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[ECOM.primary]}
            tintColor={ECOM.primary}
            progressViewOffset={insets.top}
          />
        }
      >
        {/* ---- Welcome row: avatar (opens the same Admin/Vendor Dashboard + My Organizations
            menu the old hamburger did), greeting, notifications, cart ---- */}
        <View style={[styles.section, styles.welcomeRow, { marginTop: insets.top + spacing.s }]}>
          <TouchableOpacity
            style={styles.avatarWrap}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('StoreProfile')}
          >
            {user?.profile_image ? (
              <Image source={{ uri: user.profile_image }} style={styles.avatarImg} />
            ) : (
              <View style={[styles.avatarImg, styles.avatarFallback]}>
                <Text style={styles.avatarInitial}>{(user?.name || '?').charAt(0).toUpperCase()}</Text>
              </View>
            )}
          </TouchableOpacity>

          <View style={styles.welcomeTextCol}>
            <Text style={styles.welcomeLabel}>Welcome,</Text>
            <Text style={styles.welcomeName} numberOfLines={1}>
              {user?.name || 'Guest'}
            </Text>
          </View>

          {/* No notification feed wired up yet — inert, same as CurvedHeader's bell elsewhere
              in the app until one exists. */}
        

          <TouchableOpacity
            style={styles.iconBtn}
            activeOpacity={0.75}
            onPress={() => navigation.navigate('EcommerceCheckout')}
          >
            <Icon name="cart-outline" size={20} color={ECOM.ink} />
            {cartCount > 0 ? (
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>{cartCount > 9 ? '9+' : cartCount}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        </View>

        {/* ---- Active organization card: switching orgs/products/categories all key off
            orgId above, which falls back through Redux's activeOrgId -- so tapping through to
            MyMarts and switching there is all this needs to do. ---- */}
        <View style={styles.section}>
          <View style={styles.orgCard}>
            <View style={styles.orgLogoBox}>
              {activeOrg?.logo ? (
                <Image source={{ uri: resolveImage(activeOrg.logo) }} style={styles.orgLogoImg} />
              ) : (
                <MaterialCommunityIcons name="storefront" size={18} color="#FFFFFF" />
              )}
            </View>
            <View style={styles.orgTextCol}>
              <Text style={styles.orgCardName} numberOfLines={1}>
                {orgName || 'Select an organization'}
              </Text>
              {activeOrgLocation ? (
                <View style={styles.orgLocationRow}>
                  <Icon name="location-sharp" size={11} color={ECOM.accent} />
                  <Text style={styles.orgCardLocation} numberOfLines={1}>
                    {activeOrgLocation}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        {/* ---- Search ---- */}
        <View style={styles.section}>
          <TouchableOpacity
            style={styles.searchBar}
            activeOpacity={0.8}
            onPress={() => navigation.navigate("EcommerceSearch", { orgId, orgName })}
          >
            <Icon name="search-outline" size={22} color={ECOM.accent} />
            <Text style={styles.searchInput}>Search for products</Text>
          </TouchableOpacity>
        </View>

        {/* ---- Categories, grouped as sections of tiles ---- */}
        <View style={styles.section}>
          {sections === null ? (
            <HomeSkeleton />
          ) : sections.length === 0 ? (
            <View style={styles.emptyWrap}>
              <View style={styles.emptyArt}>
                <View style={styles.emptyArtGlow} />
                <Image
                  source={require("../../../../assets/userhome_emptystate.png")}
                  style={styles.emptyArtImg}
                  resizeMode="contain"
                />
              </View>
              {storeUnavailable ? (
                <>
                  <Text style={styles.emptyTitle}>
                    Store <Text style={styles.emptyTitleAccent}>Unavailable</Text>
                  </Text>
                  <Text style={styles.emptySub}>
                    This store isn't taking orders right now. Please check back later.
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.emptyTitle}>
                    No Categories <Text style={styles.emptyTitleAccent}>Available</Text>
                  </Text>
                  <Text style={styles.emptySub}>
                    We're working on adding amazing categories for you. Please check back soon!
                  </Text>
                </>
              )}
              <Press style={styles.emptyBtn} scale={0.97} onPress={refreshCategories}>
                <Icon name="refresh" size={18} color="#FFFFFF" />
                <Text style={styles.emptyBtnText}>Refresh</Text>
              </Press>
            </View>
          ) : (
            <CategoryGrid
              sections={sections}
              onSelect={openTile}
              renderAfterSection={(i) => (i === 0 ? <BannerCarousel
                    banners={banners}
                    onPress={(b) =>
                      b.category_id &&
                      openTile({ categoryId: b.category_id, categoryName: b.category_name, subcategoryId: b.subcategory_id })
                    }
                  /> : null)}
            />
          )}
        </View>
      </ScrollView>

      {cartCount > 0 ? (
        <View style={[styles.cartBar, { bottom: 16 }]}>
          <Press
            style={styles.cartBarInner}
            scale={0.97}
            onPress={() => navigation.navigate("EcommerceCheckout")}
          >
            <Icon name="bag-handle" size={16} color="#FFFFFF" />
            <Text style={styles.cartBarText}>
              {cartCount} {cartCount === 1 ? "Item" : "Items"}
            </Text>
            <Text style={styles.cartBarViewCart}>View Cart</Text>
            <Icon name="chevron-forward" size={15} color="#FFFFFF" />
          </Press>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  section: { paddingHorizontal: spacing.m, marginTop: spacing.l },

  // ---- welcome row ----
  welcomeRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatarWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: "hidden",
  },
  avatarImg: { width: "100%", height: "100%" },
  avatarFallback: { alignItems: "center", justifyContent: "center", backgroundColor: "#E8F5E9" },
  avatarInitial: { fontSize: 16, fontWeight: "800", color: ECOM.primary },
  welcomeTextCol: { flex: 1 },
  welcomeLabel: { fontSize: 12, color: "#8A8A8A" },
  welcomeName: { fontSize: 15, fontWeight: "800", color: ECOM.ink, marginTop: 1 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#F4F4F4",
    alignItems: "center",
    justifyContent: "center",
  },
  cartBadge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#E53E3E",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
  cartBadgeText: { fontSize: 9, fontWeight: "800", color: "#FFFFFF" },

  // ---- active organization card ----
  orgCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3FAF5",
    borderWidth: 1,
    borderColor: "#E5F3EB",
    borderRadius: radius.m,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  orgLogoBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: ECOM.accent,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  orgLogoImg: { width: "100%", height: "100%" },
  orgTextCol: { flex: 1 },
  orgCardName: { fontSize: 14, fontWeight: "800", color: ECOM.ink },
  orgLocationRow: { flexDirection: "row", alignItems: "center", marginTop: 2, gap: 3 },
  orgCardLocation: { fontSize: 11, color: "#667D70" },

  // ---- search ----
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: "#F4F4F4",
    borderRadius: radius.pill,
    paddingHorizontal: 20,
    paddingVertical: 5,
  },
  searchInput: { flex: 1, fontSize: 15, color: "#7A7A7A", paddingVertical: 6 },

  // ---- section headings ----
  sectionHeading: { fontSize: 17, fontWeight: "800", color: ECOM.ink },

  // ---- empty categories ----
  emptyWrap: { alignItems: "center", paddingTop: spacing.s, paddingHorizontal: spacing.s },
  emptyArt: { width: "100%", aspectRatio: 1369 / 1149, alignItems: "center", justifyContent: "center" },
  // Soft mint disc behind the cart, as in the design.
  emptyArtGlow: {
    position: "absolute",
    width: "78%",
    aspectRatio: 1,
    borderRadius: 999,
    backgroundColor: "#EEF7EE",
  },
  emptyArtImg: { width: "88%", height: "88%" },
  emptyTitle: { fontSize: 24, fontWeight: "800", color: ECOM.ink, textAlign: "center", marginTop: spacing.m },
  emptyTitleAccent: { color: ECOM.accent },
  emptySub: {
    fontSize: 14,
    lineHeight: 20,
    color: "#6B7280",
    textAlign: "center",
    marginTop: spacing.s,
    paddingHorizontal: spacing.m,
  },
  emptyBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: ECOM.accent,
    borderRadius: radius.m,
    paddingVertical: 13,
    paddingHorizontal: 48,
    marginTop: spacing.l,
  },
  emptyBtnText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },

  // ---- floating cart bar ----
  cartBar: { position: "absolute", left: spacing.l, right: spacing.l, alignItems: "center" },
  cartBarInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: ECOM.ink,
    borderRadius: radius.pill,
    paddingHorizontal: 18,
    paddingVertical: 12,
    ...elevation.high,
  },
  cartBarText: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" },
  cartBarViewCart: { fontSize: 13, fontWeight: "700", color: "#FFFFFF", marginLeft: 6 },
});
