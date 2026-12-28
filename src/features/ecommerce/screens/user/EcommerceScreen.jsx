import React, { useCallback, useEffect, useRef, useState } from "react";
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
import * as eventsApi from "../../../../api/endpoints/events";
import * as vendorPortalApi from "../../../../api/endpoints/vendorPortal";
import * as notificationsApi from "../../../../api/endpoints/notifications";
import * as packagesApi from "../../../../api/endpoints/packages";
import FurniturePackagesList from "../../components/FurniturePackagesList";
import { fetchCart, selectCategory } from "../../../../store/slices/ecommerceSlice";
import { enterVisitorMode } from "../../../../store/slices/authSlice";
import { resolveImage } from "../../imageUrl";
import { SHOW_PROFILE_TAB } from "../../featureFlags";
import { useIsFashionStore } from "../../fashionStore";
import StoreClosedNotice from "../../components/StoreClosedNotice";
import { reopenLabel } from "../../storeStatus";

// Store-less browsing within one org: the home lists every department this org's vendors stock
// as a section of tiles (its categories; 2026-11-06). Picking a tile opens the products of that
// category from every seller IN THIS ORG — the user is never asked to choose a store.
export default function EcommerceScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const isFocused = useIsFocused();
  const { cart } = useSelector((s) => s.ecommerce);
  const user = useSelector((s) => s.auth.user);
  const activeOrgId = useSelector((s) => s.auth.activeOrgId);
  const activeEventId = useSelector((s) => s.auth.activeEventId);
  const { orgId: paramOrgId, orgName: paramOrgName } = route?.params || {};

  const [sections, setSections] = useState(null); // null = loading
  // The store's free trial ended with no plan taken (2026-10-14): the server returns no catalogue
  // and flags it, so the empty state says the store is unavailable rather than "no categories".
  const [storeUnavailable, setStoreUnavailable] = useState(false);
  // Store switched Inactive by its seller(s) (2026-11-30): { open, reopen_at } from the same
  // categories reply. Closed sellers' products aren't listed, so a closed one-seller store has no
  // categories either -- the notice says when it opens again.
  const [storeStatus, setStoreStatus] = useState(null);
  const storeClosed = !!storeStatus && !storeStatus.open;
  const [banners, setBanners] = useState([]);
  const [myOrgs, setMyOrgs] = useState([]);
  // Gates the Sidebar's "Vendor Dashboard" item — same identity check vendorFlow.js's
  // openVendorDashboard uses (vendors_t.user_id, auto-linked by mobile at creation), not
  // org_admin: an org_admin who isn't themselves a registered vendor has nothing to manage in
  // the vendor module, and this has to be known BEFORE the Sidebar opens, since it decides
  // whether the item shows at all (client, 2026-09-25). The fetch itself is below, once orgId
  // is resolved — scoped to THIS org so an org_admin of org A who is ALSO a vendor of org B
  // doesn't get offered (or land on) org B's Vendor Dashboard while browsing org A (2026-09-30).
  const [isVendor, setIsVendor] = useState(false);
  // Set only when this screen is the universal login landing for a Temple/Utsav account (no
  // Super Mart org, only an active event) — resolves that event's own org on demand, since
  // nothing upstream hands one to an INITIAL route (client, 2026-09-25: Ecommerce became the
  // landing for every account type, not just Mart — see RootNavigator's homeRoute).
  const [eventOrg, setEventOrg] = useState(null); // { id, name } | null

  useEffect(() => {
    if (paramOrgId || activeOrgId || !activeEventId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await eventsApi.getEvent(activeEventId);
        const ev = res.data?.event;
        if (!cancelled && ev) setEventOrg({ id: ev.org_id, name: ev.event_name });
      } catch (e) {
        // Offline, or the event no longer exists — the pill just has nothing to show yet.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [paramOrgId, activeOrgId, activeEventId]);

  // Reached three ways: with orgId/orgName forwarded as route params (the Utsav-flow
  // "Ecommerce" module tile, scoped to one org per event), or as the universal login
  // landing/tab-bar "StoreHome" for either a Mart account (activeOrgId) or a Temple/Utsav
  // account (activeEventId, resolved to eventOrg above) — neither of which passes params to an
  // INITIAL route. Falling back through Redux state means this screen never depends on being
  // handed params at mount.
  const orgId = paramOrgId ?? activeOrgId ?? eventOrg?.id;
  const isFashion = useIsFashionStore(orgId);

  // Bell badge: unread store notifications for this store, refreshed whenever Home is shown.
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  useFocusEffect(
    useCallback(() => {
      if (!orgId) return undefined;
      let cancelled = false;
      notificationsApi
        .unreadCount(orgId)
        .then((res) => !cancelled && setUnreadNotifications(res.data.unread || 0))
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [orgId]),
  );

  const loadVendor = useCallback(
    () =>
      vendorPortalApi
        .myVendor(orgId)
        .then((res) => setIsVendor(res.data.vendor?.approval_status === 2))
        .catch(() => setIsVendor(false)),
    [orgId],
  );
  useFocusEffect(loadVendor);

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
  useFocusEffect(loadMyOrgs);

  // A vendor-only login (no org_members_t row — see RootNavigator's mart-boot fallback) has
  // a valid orgId but never appears in myOrgs above, so it would otherwise show "Select an
  // organization" forever even though its catalog loads fine. Fetched only for that case.
  const [vendorOnlyOrg, setVendorOnlyOrg] = useState(null);
  useEffect(() => {
    if (!orgId || myOrgs.some((o) => o.id === orgId)) {
      setVendorOnlyOrg(null);
      return;
    }
    let cancelled = false;
    orgsApi
      .getOrg(orgId)
      .then((res) => {
        if (!cancelled) setVendorOnlyOrg(res.data.org);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [orgId, myOrgs]);

  const activeOrg = myOrgs.find((o) => o.id === orgId) ?? vendorOnlyOrg;
  const orgName = paramOrgName ?? activeOrg?.org_name ?? eventOrg?.name;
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
        setStoreStatus(catRes.data.store_status || null);
        // Department > Category (2026-11-06): each Department is a section and its Categories are
        // the tiles (image + name); a tile opens CategoryProducts, whose side rail lists that
        // category's Subcategories and their products. The API returns categories in department
        // order. A category with no department keeps the older layout below (its own section,
        // its subcategories as tiles).
        const deptSections = [];
        const byDept = {};
        const noDept = [];
        catRes.data.categories.forEach((c) => {
          if (!c.department_id || !c.department_name) { noDept.push(c); return; }
          if (!byDept[c.department_id]) {
            byDept[c.department_id] = { key: `d${c.department_id}`, title: c.department_name, tiles: [] };
            deptSections.push(byDept[c.department_id]);
          }
          byDept[c.department_id].tiles.push({
            key: `c${c.id}`,
            label: c.name,
            image: resolveImage(c.image_url),
            tint: c.tint_color,
            icon: c.icon,
            categoryId: c.id,
            categoryName: c.name,
            subcategoryId: null,
          });
        });
        setSections([
          ...deptSections,
          ...noDept.map((c) => {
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
        ]);
      })
      .catch((e) => {
        showToast(e.message);
        setSections((prev) => prev || []);
      });
  }, [orgId]);
  useFocusEffect(loadCategories);

  const refreshCategories = () => {
    setSections(null); // skeleton while it reloads, so the tap visibly does something
    loadCategories();
  };

  // A closed store with a reopening time comes back on its own while this screen is open: reload
  // a few seconds after that time (the server reopens it then). Only for the next 12 hours --
  // further out, the next focus or pull-to-refresh picks it up.
  const reopenAt = storeClosed ? storeStatus.reopen_at : null;
  useEffect(() => {
    if (!reopenAt || !isFocused) return undefined;
    const wait = new Date(reopenAt).getTime() - Date.now() + 3000;
    if (!(wait > 0) || wait > 12 * 3600 * 1000) return undefined;
    const timer = setTimeout(loadCategories, wait);
    return () => clearTimeout(timer);
  }, [reopenAt, isFocused, loadCategories]);

  const loadBanners = useCallback(
    () =>
      ecommerceApi
        .listBanners(orgId)
        .then((res) => setBanners(res.data.banners))
        .catch(() => setBanners([])),
    [orgId],
  );
  useFocusEffect(loadBanners);

  // Furniture rental packages (2026-12-23): only Furniture stores have any, so every other store
  // gets [] and its home is unchanged (no Products | Packages switch).
  const [packages, setPackages] = useState([]);
  const [storeTab, setStoreTab] = useState('products');
  const loadPackages = useCallback(() => {
    if (!orgId) return Promise.resolve();
    return packagesApi
      .list(orgId)
      // Rental packages: the app's package flow is Rent Now through the rent checkout.
      .then((res) => setPackages((res.data?.packages || []).filter((p) => p.rent?.available)))
      .catch(() => setPackages([]));
  }, [orgId]);
  useFocusEffect(
    useCallback(() => {
      loadPackages();
    }, [loadPackages]),
  );
  useEffect(() => setStoreTab('products'), [orgId]);
  const showPackages = packages.length > 0;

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
      await Promise.all([loadCategories(), loadBanners(), loadMyOrgs(), loadVendor(), loadPackages(), dispatch(fetchCart(orgId))]);
    } finally {
      setRefreshing(false);
    }
  };

  // Tapping the Home tab while already on it scrolls to the top and refreshes the page.
  const scrollRef = useRef(null);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;
  useEffect(() => {
    const unsub = navigation.addListener("tabPress", () => {
      if (!navigation.isFocused()) return;
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      onRefreshRef.current();
    });
    return unsub;
  }, [navigation]);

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
        ref={scrollRef}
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
        {/* ---- Welcome row: avatar (opens the Profile tab, which has Log out), greeting,
            notifications, cart. The menu sheet it used to open is off (2026-12-28); to restore:
            onPress={() => navigation.navigate('Sidebar', { orgId, isOrgAdmin: activeOrg?.role_key === 'org_admin', isVendor })} ---- */}
        <View style={[styles.section, styles.welcomeRow, { marginTop: insets.top + spacing.s }]}>
          <TouchableOpacity
            style={styles.avatarWrap}
            activeOpacity={0.85}
            onPress={() => navigation.navigate(SHOW_PROFILE_TAB ? 'StoreProfile' : 'MartProfile')}
            accessibilityRole="button"
            accessibilityLabel="Profile"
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

          {/* Fashion stores: Wishlist and Profile live here (their bottom tabs make room for the
              Fashion Contest tab). */}
          {isFashion ? (
            <>
              <TouchableOpacity style={styles.iconBtn} activeOpacity={0.75} onPress={() => navigation.navigate('EcommerceWishlist')}>
                <Icon name="heart-outline" size={20} color={ECOM.ink} />
              </TouchableOpacity>
              {/* Profile icon hidden here (2026-12-15): Profile is now a bottom tab on every store. Uncomment to restore.
              <TouchableOpacity style={styles.iconBtn} activeOpacity={0.75} onPress={() => navigation.navigate('MartProfile')}>
                <Icon name="person-outline" size={20} color={ECOM.ink} />
              </TouchableOpacity>
              */}
            </>
          ) : null}

          {/* Store notifications (2026-11-06): unread count for THIS store; the screen can also
              show every store the customer belongs to. */}
          <TouchableOpacity
            style={styles.iconBtn}
            activeOpacity={0.75}
            onPress={() => navigation.navigate('MyNotifications')}
          >
            <Icon name="notifications-outline" size={20} color={ECOM.ink} />
            {unreadNotifications > 0 ? (
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>{unreadNotifications > 9 ? '9+' : unreadNotifications}</Text>
              </View>
            ) : null}
          </TouchableOpacity>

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

        {/* ---- Active store card, with the way out to Visitor Home. Switching stores from this card
            is commented out (2026-12-28); stores are picked in Visitor Home > My Stores. To
            restore: make this View a TouchableOpacity with
            onPress={() => navigation.navigate('MyMarts')} and bring back the chevron below. ---- */}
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
            {/* <Icon name="chevron-down" size={18} color={ECOM.accent} /> */}
            {/* Leaving the store re-mounts the navigator on Visitor Home (RootNavigator), and the
                app reopens there next time. */}
            <TouchableOpacity
              style={styles.visitorBtn}
              activeOpacity={0.85}
              onPress={() => dispatch(enterVisitorMode())}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Go to Visitor Home"
            >
              <Icon name="home" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Exhibition Mode (preview) card hidden (2026-12-15). Uncomment to restore.
        <View style={styles.section}>
          <TouchableOpacity
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F1E3E7', borderWidth: 1, borderColor: '#F1E3E7', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, marginTop: spacing.s }}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('MartHome', { mode: 'exhibition' })}
          >
            <MaterialCommunityIcons name="calendar-star" size={22} color="#BD96A1" />
            <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: '#8C5A69' }}>Exhibition Mode (preview)</Text>
            <Icon name="chevron-forward" size={18} color="#BD96A1" />
          </TouchableOpacity>
        </View>
        */}

        {/* Store switched Inactive (2026-11-30): when it opens again, right under its name. */}
        {storeClosed ? (
          <View style={styles.section}>
            <StoreClosedNotice reopenAt={storeStatus.reopen_at} />
          </View>
        ) : null}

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

        {/* The Fashion Contest card that used to sit here is gone: fashion stores reach contests
            from the Fashion Contest bottom tab instead. */}

        {/* ---- Products | Packages (Furniture stores with rental packages only) ---- */}
        {showPackages ? (
          <View style={[styles.section, styles.storeTabs]}>
            {[
              { key: 'products', label: 'Products' },
              { key: 'packages', label: `Packages (${packages.length})` },
            ].map((t) => (
              <TouchableOpacity
                key={t.key}
                style={[styles.storeTab, storeTab === t.key && styles.storeTabActive]}
                activeOpacity={0.85}
                onPress={() => setStoreTab(t.key)}
              >
                <Text style={[styles.storeTabText, storeTab === t.key && styles.storeTabTextActive]}>{t.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        {showPackages && storeTab === 'packages' ? (
          <View style={styles.section}>
            <FurniturePackagesList
              packages={packages}
              onOpen={(p) => navigation.navigate('EcommercePackageDetail', { packageId: p.id, orgId })}
            />
          </View>
        ) : (
        /* ---- Categories, grouped as sections of tiles ---- */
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
                    {storeClosed ? 'Back ' : 'Store '}
                    <Text style={styles.emptyTitleAccent}>{storeClosed ? 'Soon' : 'Unavailable'}</Text>
                  </Text>
                  <Text style={styles.emptySub}>
                    {storeClosed && reopenLabel(storeStatus.reopen_at)
                      ? `${reopenLabel(storeStatus.reopen_at)}. Products and ordering will be available again then.`
                      : "This store isn't taking orders right now. Please check back later."}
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
              renderAfterSection={(i) => (i === 0 ? <BannerCarousel banners={banners} /> : null)}
            />
          )}
        </View>
        )}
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
  root: { flex: 1, backgroundColor: colors.cream },
  section: { paddingHorizontal: spacing.m, marginTop: spacing.l },

  // ---- Products | Packages (Furniture rental packages, 2026-12-23) ----
  storeTabs: { flexDirection: "row", gap: 10 },
  storeTab: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 24,
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EADFD0",
  },
  storeTabActive: { backgroundColor: ECOM.primary, borderColor: ECOM.primary },
  storeTabText: { fontSize: 14, fontWeight: "600", color: ECOM.ink, letterSpacing: 0.3 },
  storeTabTextActive: { color: "#F4ECDF" },

  // ---- welcome row ----
  welcomeRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatarWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: "hidden",
  },
  avatarImg: { width: "100%", height: "100%" },
  avatarFallback: { alignItems: "center", justifyContent: "center", backgroundColor: "#EADFD0" },
  avatarInitial: { fontSize: 16, fontWeight: "700", color: ECOM.primary },
  welcomeTextCol: { flex: 1 },
  welcomeLabel: { fontSize: 12, color: "#7D6F70" },
  welcomeName: { fontSize: 15, fontWeight: "700", color: ECOM.ink, marginTop: 1 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#EEE4D6",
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
    backgroundColor: "#B3402F",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
  cartBadgeText: { fontSize: 9, fontWeight: "700", color: "#FFFFFF" },

  // ---- active organization card ----
  orgCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EADFD0",
    borderRadius: radius.l,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  visitorBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: ECOM.primary, alignItems: "center", justifyContent: "center" },
  orgLogoBox: {
    width: 32,
    height: 32,
    borderRadius: 12,
    backgroundColor: ECOM.primary,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  orgLogoImg: { width: "100%", height: "100%" },
  orgTextCol: { flex: 1 },
  orgCardName: { fontSize: 14, fontWeight: "700", color: ECOM.ink },
  orgLocationRow: { flexDirection: "row", alignItems: "center", marginTop: 2, gap: 3 },
  orgCardLocation: { fontSize: 11, color: "#7D6F70" },

  // ---- search ----
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#EADFD0",
    borderRadius: radius.pill,
    paddingHorizontal: 20,
    paddingVertical: 5,
  },
  searchInput: { flex: 1, fontSize: 15, color: "#7D6F70", paddingVertical: 6 },

  // ---- section headings ----
  sectionHeading: { fontSize: 19, fontWeight: "700", color: ECOM.ink, letterSpacing: 0.2 },

  // ---- empty categories ----
  emptyWrap: { alignItems: "center", paddingTop: spacing.s, paddingHorizontal: spacing.s },
  emptyArt: { width: "100%", aspectRatio: 1369 / 1149, alignItems: "center", justifyContent: "center" },
  // Soft mint disc behind the cart, as in the design.
  emptyArtGlow: {
    position: "absolute",
    width: "78%",
    aspectRatio: 1,
    borderRadius: 999,
    backgroundColor: "#EADFD0",
  },
  emptyArtImg: { width: "88%", height: "88%" },
  emptyTitle: { fontSize: 24, fontWeight: "700", color: ECOM.ink, textAlign: "center", marginTop: spacing.m },
  emptyTitleAccent: { color: "#BD96A1" },
  emptySub: {
    fontSize: 14,
    lineHeight: 20,
    color: "#7D6F70",
    textAlign: "center",
    marginTop: spacing.s,
    paddingHorizontal: spacing.m,
  },
  emptyBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: ECOM.primary,
    borderRadius: radius.pill,
    paddingVertical: 14,
    paddingHorizontal: 48,
    marginTop: spacing.l,
  },
  emptyBtnText: { fontSize: 15, fontWeight: "600", color: "#F4ECDF", letterSpacing: 0.3 },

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
