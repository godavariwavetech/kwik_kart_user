import React, { useCallback, useState } from 'react';
import { View, Text, Image, StyleSheet, Switch, TouchableOpacity, ScrollView, StatusBar, ActivityIndicator, RefreshControl } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import VendorTabBar from './components/VendorTabBar';
import { VendorHomeSkeleton, VendorOrderRowsSkeleton } from './components/VendorSkeletons';
import { STATUS_META, VENDOR_GREEN, fmtTime, fmtVendorDate, mapOrder, toUiStatus } from './vendorMock';
import { dayLabel } from '../../tryBuySlots';
import * as tryBuyApi from '../../../../api/endpoints/tryBuy';
import { supportedDepartments } from '../../tryBuyConfig';
import * as vendorPortalApi from '../../../../api/endpoints/vendorPortal';
import * as aiSellerApi from '../../../../api/endpoints/aiSeller';
import * as vendorsApi from '../../../../api/endpoints/vendors';
import * as orgsApi from '../../../../api/endpoints/orgs';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import * as contestApi from '../../../../api/endpoints/fashionContestCustomer';
import * as packagesApi from '../../../../api/endpoints/packages';
import SubscriptionStatusCard from '../../components/SubscriptionStatusCard';
import { showToast } from '../../toast';
import { useSupermartNotificationPrompt } from '../../../../lib/push';
import StoreCloseSheet from '../../components/StoreCloseSheet';
import useStoreSwitch from '../../useStoreSwitch';
import { sellerClosedLine } from '../../storeStatus';

// Vendor "Home" tab (design ref: iPhone 16 - 90, 2026-09-21) — replaces VendorOrdersScreen
// as the Home tab's own screen; VendorOrdersScreen (the New/Processing order queue) is now
// reached from here via "View All" or a Recent Orders row, same as tapping an order still
// pushes VendorOrderTracking. Everything else (VendorTabBar + the other four tabs) is
// unchanged — only the Home tab's destination route moved from VendorOrders to VendorHome
// (see VendorTabBar.jsx / CreateNewSheet.jsx).
//
// The reference's top row of module icons (Utsav/Wedzing/Matrimony/Pilgrimage/Super Mart)
// is skipped per instruction — this screen is only ever reached already inside the vendor
// module, so a switcher back to other modules doesn't apply here. "Vendor Mode" is a plain
// label, not a real mode switch (nothing else for it to switch to yet).
const COLORS = {
  green: VENDOR_GREEN,
  textDark: '#1A1A1A',
  textGray: '#8A8A8A',
  borderColor: '#EAEAEA',
  amber: '#DB8827',
  amberSoft: '#FFF4E0',
  red: '#DC2626',
  redSoft: '#FDECEA',
};

// vendors_t.approval_status: 1 pending, 2 approved, 3 rejected — same scale/copy as
// VendorApprovalStatus (features/ecommerce/screens/vendor). Only 2 (approved) reaches the
// dashboard below; 1/3 render this instead, with no footer tab bar — a pending/rejected
// vendor has nothing real to manage yet (no products/orders exist under an unapproved
// vendor_id), so the rest of the module stays unreachable until approval clears.
const APPROVAL_STATES = {
  1: {
    icon: 'time-outline', tone: COLORS.amber, soft: COLORS.amberSoft,
    title: "You're almost there!",
    body: 'Our team will verify your details and activate your store. Check back soon.',
  },
  3: {
    icon: 'close-circle', tone: COLORS.red, soft: COLORS.redSoft,
    title: 'Registration not approved',
    body: 'Our team could not approve your registration.',
  },
};

const STAT_CARDS = [
  { key: 'total_orders', label: 'Total Orders', icon: 'cube', bg: '#E8F5E9', tint: VENDOR_GREEN },
  { key: 'pending_orders', label: 'Pending Orders', icon: 'cube', bg: '#FFF3E0', tint: '#F57C00' },
  { key: 'total_sales', label: 'Total Sales', icon: 'cube', bg: '#F3E5F5', tint: '#8E24AA' },
  { key: 'total_products', label: 'Total Products', icon: 'cube', bg: '#E3F2FD', tint: '#1E88E5' },
];

// Create Offer / Add Banner commented out (2026-09-21, client) — neither has a vendor-scoped
// backend feature behind it (ecommerce_coupons_t is platform-wide, not vendor-manageable; banner
// management is org-admin-level via EcommerceBannersScreen, not vendor-level) — see
// QuickActionCard.route: undefined already toasted "Coming soon" for both. Add Product/Manage
// Inventory now fill the row alone (flex: 1 each already stretches to fill).
// Furniture sellers only (2026-12-23): rental packages made from their existing products. A row
// of its own under the actions above, so every other store's home is unchanged.
const PACKAGE_ACTIONS = [
  { key: 'packages', label: 'Rental Packages', icon: 'albums', tint: '#F57C00', route: 'PackagesManage', params: { seller: true } },
  // Customers' cancel / return / extend requests, pickups and settlements (2026-12-11).
  { key: 'rentals', label: 'Rental Orders', icon: 'calendar', tint: '#1E88E5', route: 'VendorRentals' },
  // Calls customers booked from a rentable item (Rent > Video call with seller).
  { key: 'video_calls', label: 'Video Calls', icon: 'videocam', tint: '#6D3AE8', route: 'VendorVideoCalls' },
];

const QUICK_ACTIONS = [
  { key: 'add_product', label: 'Add Product', icon: 'cube', tint: VENDOR_GREEN, route: 'VendorProductForm' },
  { key: 'manage_inventory', label: 'Manage Products', icon: 'cube', tint: '#F57C00', route: 'VendorProducts' },
  // Seller coupons (2026-11-19) -- vendor-scoped now, so Create Offer is back.
  { key: 'create_offer', label: 'Coupons', icon: 'cube', tint: '#DC2626', route: 'VendorCoupons' },
  // { key: 'add_banner', label: 'Add Banner', icon: 'cube', tint: '#1E88E5' },
];

function StatCard({ card, value }) {
  return (
    <View style={[styles.statCard, { backgroundColor: card.bg }]}>
      <View style={styles.statIconWrap}>
        <Icon name={card.icon} size={22} color={card.tint} />
        <View style={[styles.statBadge, { backgroundColor: card.tint }]}>
          <Icon name="checkmark" size={9} color="#FFFFFF" />
        </View>
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{card.label}</Text>
    </View>
  );
}

function QuickActionCard({ action, onPress }) {
  return (
    <TouchableOpacity style={[styles.qaCard, { borderColor: action.tint }]} activeOpacity={0.85} onPress={onPress}>
      <View style={styles.qaIconWrap}>
        <Icon name={action.icon} size={20} color={action.tint} />
        <View style={[styles.statBadge, { backgroundColor: action.tint }]}>
          <Icon name="checkmark" size={8} color="#FFFFFF" />
        </View>
      </View>
      <Text style={styles.qaLabel}>{action.label}</Text>
    </TouchableOpacity>
  );
}

function RecentOrderCard({ order, onPress }) {
  const meta = STATUS_META[order.status] || STATUS_META.new;
  return (
    <TouchableOpacity style={styles.orderCard} activeOpacity={0.85} onPress={onPress}>
      <View style={styles.orderThumb}>
        {order.image_url ? (
          <Image source={{ uri: order.image_url }} style={styles.orderThumbImg} />
        ) : (
          <Icon name="fast-food-outline" size={22} color={COLORS.green} />
        )}
      </View>
      <View style={styles.orderInfo}>
        <Text style={styles.orderNumber} numberOfLines={1}>#{order.order_number}</Text>
        <Text style={styles.orderMeta}>{order.item_count} Item{order.item_count === 1 ? '' : 's'} | ₹{Number(order.grand_total).toFixed(2)}</Text>
        <Text style={styles.orderDate}>{fmtVendorDate(order.placed_at)}</Text>
        {order.try_buy_request_id ? (
          <View style={styles.tryRow}>
            <View style={styles.tryBadge}>
              <Text style={styles.tryBadgeText}>Try & Buy</Text>
            </View>
            {order.try_buy?.slot_label ? (
              <Text style={styles.trySlot} numberOfLines={1}>
                {dayLabel(order.try_buy.slot_date)} · {order.try_buy.slot_label}
              </Text>
            ) : null}
          </View>
        ) : null}
        {/* Normal order: the delivery slot the customer booked at checkout (2026-11-24). */}
        {!order.try_buy_request_id && order.delivery_slot?.slot_label ? (
          <Text style={styles.orderSlot} numberOfLines={1}>
            Deliver {dayLabel(order.delivery_slot.slot_date)} · {order.delivery_slot.slot_label}
          </Text>
        ) : null}
      </View>
      <View style={styles.orderRight}>
        {order.locked ? (
          <View style={[styles.orderPill, styles.lockedPill]}>
            <Icon name="lock-closed" size={10} color={COLORS.red} />
            <Text style={[styles.orderPillText, { color: COLORS.red }]}>Locked</Text>
          </View>
        ) : (
          <View style={[styles.orderPill, { backgroundColor: meta.pillBg }]}>
            <Text style={[styles.orderPillText, { color: meta.pillText }]}>{meta.label}</Text>
          </View>
        )}
        <Icon name="chevron-forward" size={16} color={COLORS.textGray} />
      </View>
    </TouchableOpacity>
  );
}

// A Try & Buy request (seller's request list row) in the shape RecentOrderCard renders. Status
// comes from its order when it has one (Accepted / Out for delivery / Delivered ...), else from
// the request itself.
const REQUEST_UI_STATUS = { requested: 'new', accepted: 'accepted', rejected: 'rejected', cancelled: 'cancelled' };
function requestCard(r) {
  return {
    id: r.order_id ? `o${r.order_id}` : `r${r.id}`,
    order_id: r.order_id || null,
    order_number: r.order_number || `TRY-${r.id}`,
    grand_total: r.delivery_charge,
    item_count: (r.items || []).reduce((n, it) => n + Number(it.qty || 0), 0),
    image_url: r.items?.[0]?.image_url || null,
    placed_at: r.created_at,
    status: r.order_status
      ? toUiStatus({ status: r.order_status, confirmed_at: r.order_confirmed_at })
      : REQUEST_UI_STATUS[r.status] || 'new',
    try_buy_request_id: r.id,
    try_buy: { slot_date: r.slot_date, slot_label: r.slot_label },
  };
}

export default function VendorHomeScreen({ navigation, route }) {
  useSupermartNotificationPrompt();
  const insets = useSafeAreaInsets();
  const authUser = useSelector((s) => s.auth.user) || {};
  // Passed by every entry point that already knows which org it means (openVendorDashboard,
  // SidebarScreen, ModeHeader, BecomeAVendor, VendorRegistrationForm) -- without it this screen
  // used to re-resolve "my vendor" globally (vendorsModel.getByUserId, no ORDER BY), so a login
  // with vendor rows in more than one org could land here showing a DIFFERENT org's dashboard
  // than the one that got them here (2026-09-30). VendorTabBar's own in-module "Home" tab still
  // omits it -- once already inside the vendor module there's nothing else to disambiguate with,
  // same as every other vendor-module screen's unscoped /my/vendor* calls.
  const orgId = route?.params?.orgId;
  const [vendor, setVendor] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [contestOn, setContestOn] = useState(false);
  const [isFurniture, setIsFurniture] = useState(false); // packages (2026-12-23)
  const [stats, setStats] = useState(null);
  const [productCount, setProductCount] = useState(null);
  // "Add Product with AI" is offered only when the server says this store (clothing) may use AI.
  const [aiEnabled, setAiEnabled] = useState(false);
  const [orders, setOrders] = useState([]);
  // Recent Orders skeleton until the first /my/vendor/orders reply (not "No orders yet" flashing).
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  // Recent Orders tabs (2026-11-23): normal orders | Try & Buy requests (orders with
  // try_buy_request_id). The Try & Buy tab shows when this store offers Try & Buy or has any.
  const [recentTab, setRecentTab] = useState('orders');
  const [offersTryBuy, setOffersTryBuy] = useState(false);
  // Every Try & Buy request of this store, any date / status (GET /vendors/:id/try-buy-requests).
  const [tryReqs, setTryReqs] = useState([]);
  // Gates the avatar menu's "Admin Dashboard" item — same membership check EcommerceScreen uses.
  const [isOrgAdmin, setIsOrgAdmin] = useState(false);
  // The seller's free trial / plan state (2026-10-14) -- once it ends, customers' new orders arrive
  // locked and the card says how many they're missing (2026-10-15).
  const [subStatus, setSubStatus] = useState(null);

  // Only an approved (2) vendor has anything real to show on the dashboard below — a
  // pending/rejected one gets the ApprovalGate instead, so products/orders/analytics
  // (which a pending vendor can't have yet anyway, ownership resolves from this same
  // vendor row) are only fetched once approval is confirmed.
  const load = useCallback(() => {
    return vendorPortalApi
      .myVendor(orgId)
      .then((res) => {
        const v = res.data.vendor;
        setVendor(v);
        setLoaded(true);
        orgsApi
          .myOrgs()
          .then((r) =>
            setIsOrgAdmin(
              (r.data.orgs || []).some(
                (o) => o.id === v.org_id && o.membership_status === 2 && o.role_key === 'org_admin',
              ),
            ),
          )
          .catch(() => {});
        if (v.approval_status !== 2) return;
        ecommerceApi
          .getSubscriptionStatusFresh(v.org_id)
          .then((r) => setSubStatus(r.data))
          .catch(() => setSubStatus(null));
        contestApi
          .listSellerContests(v.org_id)
          .then((r) => setContestOn(!!r.data.enabled && (r.data.contests || []).length > 0))
          .catch(() => setContestOn(false));
        vendorsApi.analytics(v.id).then((r) => setStats(r.data)).catch((e) => showToast(e.message));
        packagesApi
          .manageContext({ seller: true })
          .then((r) => setIsFurniture(!!r.data?.is_furniture))
          .catch(() => setIsFurniture(false));
        tryBuyApi
          .getStoreSettings(v.id)
          .then((r) => setOffersTryBuy(supportedDepartments(r.data.departments).some((d) => d.enabled)))
          .catch(() => setOffersTryBuy(false));
        tryBuyApi
          .vendorRequests(v.id)
          .then((r) => setTryReqs((r.data.requests || []).map(requestCard)))
          .catch(() => setTryReqs([]));
        vendorPortalApi
          .myProducts()
          .then((r) => setProductCount((r.data.products || []).length))
          .catch(() => setProductCount(0));
        aiSellerApi
          .getStudio()
          .then((r) => setAiEnabled(!!r.data.enabled))
          .catch(() => setAiEnabled(false));
        vendorPortalApi
          .myOrders()
          .then((r) => setOrders((r.data.orders || []).map(mapOrder)))
          .catch((e) => showToast(e.message))
          .finally(() => setOrdersLoaded(true));
      })
      .catch((e) => {
        setVendor(null);
        setLoaded(true);
        showToast(e.message);
      });
  }, [orgId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = async () => {
    setRefreshing(true);
    try { await load(); } finally { setRefreshing(false); }
  };

  // Store Active/Inactive (2026-11-30): switching OFF asks when the store opens again.
  const store = useStoreSwitch(vendor, setVendor);

  const runAction = (action) => {
    if (action.route) navigation.navigate(action.route, action.params);
    else showToast('Coming soon');
  };

  const pendingOrders = stats ? stats.placed + stats.confirmed + stats.packed + stats.out_for_delivery : null;
  const statValues = {
    total_orders: stats ? stats.total_orders : '—',
    pending_orders: pendingOrders != null ? pendingOrders : '—',
    total_sales: stats ? `₹${stats.revenue >= 1000 ? `${Math.round(stats.revenue / 100) / 10}k` : stats.revenue}` : '—',
    total_products: productCount != null ? productCount : '—',
  };

  // Skeleton while the seller record loads (2026-11-06) -- same green header and tab bar as the
  // loaded screen, so only the content fills in.
  if (!loaded) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor={COLORS.green} />
        <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
          <View style={styles.headerTopRow}>
            <View style={styles.avatar}>
              <Icon name="person" size={22} color="#FFFFFF" />
            </View>
            <View style={styles.headerNameCol}>
              <Text style={styles.headerName} numberOfLines={1}>{authUser.name || 'Seller'}</Text>
              <View style={styles.modePill}>
                <Text style={styles.modePillText}>Seller Mode</Text>
              </View>
            </View>
          </View>
        </View>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} scrollEnabled={false}>
          <VendorHomeSkeleton />
        </ScrollView>
        <VendorTabBar navigation={navigation} active="home" />
      </View>
    );
  }

  if (!vendor) {
    return (
      <View style={[styles.container, styles.centered]}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <Icon name="storefront-outline" size={48} color={COLORS.textGray} />
        <Text style={styles.gateTitle}>No seller profile found</Text>
      </View>
    );
  }

  if (vendor.approval_status !== 2) {
    const state = APPROVAL_STATES[vendor.approval_status] || APPROVAL_STATES[1];
    return (
      <View style={[styles.container, styles.centered]}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <View style={[styles.gateCircle, { backgroundColor: state.soft }]}>
          <Icon name={state.icon} size={56} color={state.tone} />
        </View>
        <Text style={styles.gateTitle}>{state.title}</Text>
        <Text style={styles.gateBody}>{state.body}</Text>
        {vendor.approval_status === 3 && vendor.rejection_reason ? (
          <Text style={styles.gateReason}>Reason: {vendor.rejection_reason}</Text>
        ) : null}
        <View style={styles.gateStoreCard}>
          <Text style={styles.gateStoreName} numberOfLines={1}>{vendor.business_name}</Text>
          {vendor.store_type_name || vendor.category ? <Text style={styles.gateStoreMeta}>{vendor.store_type_name || vendor.category}</Text> : null}
        </View>
        <TouchableOpacity style={styles.gateRefresh} onPress={load} activeOpacity={0.8}>
          <Text style={styles.gateRefreshText}>Check status</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Recent Orders tabs: the 3 latest normal orders | ALL Try & Buy requests (every date).
  const normalOrders = orders.filter((o) => !o.try_buy_request_id);
  const tryOrders = tryReqs;
  const showTryTab = offersTryBuy || tryOrders.length > 0;
  const recentList = showTryTab && recentTab === 'try' ? tryOrders : normalOrders.slice(0, 3);
  const openRecent = (order) => {
    if (order.try_buy_request_id && !order.order_id) {
      // A request from before requests became orders: answered on the requests screen.
      navigation.navigate('VendorTryBuyRequests', { vendorId: vendor?.id });
    } else {
      navigation.navigate('VendorOrderTracking', { order: order.order_id ? { ...order, id: order.order_id } : order });
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.green} />

      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <View style={styles.headerTopRow}>
          {/* Same bottom-sheet menu as the User home's avatar (client, 2026-09-29). */}
          <TouchableOpacity
            style={styles.avatar}
            activeOpacity={0.8}
            onPress={() =>
              navigation.navigate('Sidebar', {
                orgId: vendor?.org_id,
                isOrgAdmin,
                isVendor: vendor?.approval_status === 2,
                from: 'vendor',
              })
            }
          >
            {authUser.profile_image ? (
              <Image source={{ uri: authUser.profile_image }} style={styles.avatarImg} />
            ) : (
              <Icon name="person" size={22} color="#FFFFFF" />
            )}
          </TouchableOpacity>
          <View style={styles.headerNameCol}>
            <Text style={styles.headerName} numberOfLines={1}>{authUser.name || 'Seller'}</Text>
            <View style={styles.modePill}>
              <Text style={styles.modePillText}>Seller Mode</Text>
            </View>
          </View>
          {/* <TouchableOpacity hitSlop={10} onPress={() => showToast('Coming soon')} style={styles.headerIconBtn}>
            <Icon name="notifications-outline" size={22} color="#FFFFFF" />
          </TouchableOpacity> */}
          <TouchableOpacity hitSlop={10} onPress={() => navigation.navigate('VendorProfile', { orgId: vendor?.org_id ?? orgId })} style={styles.headerIconBtn}>
            <Icon name="settings-outline" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.green]} tintColor={COLORS.green} />}
      >
        {vendor ? (
          <TouchableOpacity
            style={styles.storeCard}
            activeOpacity={0.9}
            onPress={() => navigation.navigate('VendorDetails')}
          >
            <View style={styles.storeImageWrap}>
              {vendor.image_url ? (
                <Image source={{ uri: vendor.image_url }} style={styles.storeImage} />
              ) : (
                <Icon name="storefront" size={28} color={COLORS.green} />
              )}
            </View>
            <View style={styles.storeInfo}>
              <View style={styles.storeRow}>
                <Text style={styles.storeName} numberOfLines={1}>{vendor.business_name}</Text>
                <Icon name="chevron-forward" size={14} color={COLORS.textDark} />
              </View>
              {vendor.city ? (
                <View style={styles.storeRow}>
                  <Icon name="location-outline" size={13} color={COLORS.textGray} style={styles.storeRowIcon} />
                  <Text style={styles.storeMeta}>{vendor.city}</Text>
                </View>
              ) : null}
              <View style={styles.storeRow}>
                <Icon name="time-outline" size={13} color={COLORS.textGray} style={styles.storeRowIcon} />
                <Text style={styles.storeMeta}>
                  {vendor.open_time && vendor.close_time
                    ? `Open: ${fmtTime(vendor.open_time)} - ${fmtTime(vendor.close_time)}`
                    : 'Hours not set'}
                </Text>
              </View>
              {!store.isOpen ? (
                <TouchableOpacity style={styles.closedRow} activeOpacity={0.7} onPress={store.editReopen}>
                  <Text style={styles.closedText} numberOfLines={2}>{sellerClosedLine(vendor.reopen_at)}</Text>
                  <Text style={styles.closedChange}>Change</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <Switch
              value={store.isOpen}
              onValueChange={store.setOpen}
              trackColor={{ false: '#D9D9D9', true: COLORS.green }}
              thumbColor="#FFFFFF"
              style={styles.availabilitySwitch}
            />
          </TouchableOpacity>
        ) : null}

        <SubscriptionStatusCard
          status={subStatus}
          onPress={() => navigation.navigate('SubscriptionPlans', { orgId: vendor?.org_id })}
        />

        <View style={styles.sectionRow}>
          {/* "View Reports" removed (2026-10-02, client) -- it opened Billing Account
              (VendorAccounts), not a reports screen; nothing should link there from here. */}
          <Text style={styles.sectionTitle}>Today's Overview</Text>
        </View>
        <View style={styles.statsRow}>
          {STAT_CARDS.map((card) => (
            <StatCard key={card.key} card={card} value={statValues[card.key]} />
          ))}
        </View>

        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Quick Actions</Text>
          <TouchableOpacity activeOpacity={0.7} onPress={() => navigation.navigate('VendorDetails')}>
            <View style={styles.sectionLink}>
              <Text style={styles.sectionLinkText}>Manage Store</Text>
              <Icon name="chevron-forward" size={13} color={COLORS.green} />
            </View>
          </TouchableOpacity>
        </View>
        <View style={styles.qaRow}>
          {QUICK_ACTIONS.map((action) => (
            <QuickActionCard key={action.key} action={action} onPress={() => runAction(action)} />
          ))}
        </View>
        {isFurniture ? (
          <View style={styles.qaRow}>
            {PACKAGE_ACTIONS.map((action) => (
              <QuickActionCard key={action.key} action={action} onPress={() => runAction(action)} />
            ))}
          </View>
        ) : null}
        {contestOn ? (
          <TouchableOpacity
            style={styles.contestCard}
            activeOpacity={0.9}
            onPress={() => navigation.navigate('VendorContests', { orgId: vendor?.org_id ?? orgId })}
          >
            <Icon name="trophy-outline" size={22} color="#C2185B" />
            <Text style={styles.contestText}>Fashion Contest dashboard</Text>
            <Icon name="chevron-forward" size={18} color="#6B7280" />
          </TouchableOpacity>
        ) : null}
        {aiEnabled && vendor?.features?.catalogue_autofill ? (
          <TouchableOpacity
            style={[styles.aiBanner, contestOn && styles.aiBannerAfterContest]}
            activeOpacity={0.9}
            onPress={() => navigation.navigate('VendorAiProduct')}
          >
            <View style={styles.aiBannerIcon}>
              <Icon name="sparkles" size={20} color="#6D3AE8" />
            </View>
            <View style={styles.aiBannerText}>
              <Text style={styles.aiBannerTitle}>Add Product in 2 Minutes</Text>
              <Text style={styles.aiBannerSub}>Upload photos and AI does the rest</Text>
            </View>
            <Icon name="chevron-forward" size={18} color="#6D3AE8" />
          </TouchableOpacity>
        ) : null}

        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Recent Orders</Text>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() =>
              showTryTab && recentTab === 'try'
                ? navigation.navigate('VendorTryBuyRequests', { vendorId: vendor?.id })
                : navigation.navigate('VendorOrders')
            }
          >
            <View style={styles.sectionLink}>
              <Text style={styles.sectionLinkText}>View All</Text>
              <Icon name="chevron-forward" size={13} color={COLORS.green} />
            </View>
          </TouchableOpacity>
        </View>
        {showTryTab ? (
          <View style={styles.recentTabs}>
            {[
              { key: 'orders', label: 'Orders', count: normalOrders.length },
              { key: 'try', label: 'Try & Buy', count: tryOrders.length },
            ].map((t) => {
              const on = recentTab === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  style={[styles.recentTab, on && (t.key === 'try' ? styles.recentTabTryOn : styles.recentTabOn)]}
                  activeOpacity={0.8}
                  onPress={() => setRecentTab(t.key)}
                  accessibilityState={{ selected: on }}
                >
                  <Text style={[styles.recentTabText, on && styles.recentTabTextOn]}>
                    {t.label}
                    {t.count ? ` (${t.count})` : ''}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}
        {!ordersLoaded ? (
          <VendorOrderRowsSkeleton />
        ) : recentList.length ? (
          recentList.map((order) => (
            <RecentOrderCard
              key={order.id}
              order={order}
              onPress={() => openRecent(order)}
            />
          ))
        ) : (
          <Text style={styles.emptyText}>
            {showTryTab && recentTab === 'try' ? 'No Try & Buy bookings yet.' : 'No orders yet.'}
          </Text>
        )}
      </ScrollView>

      <VendorTabBar navigation={navigation} active="home" />
      <StoreCloseSheet {...store.sheetProps} color={COLORS.green} />
    </View>
  );
}

const styles = StyleSheet.create({
  recentTabs: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  recentTab: {
    borderWidth: 1,
    borderColor: COLORS.borderColor,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: '#FFFFFF',
  },
  recentTabOn: { backgroundColor: VENDOR_GREEN, borderColor: VENDOR_GREEN },
  recentTabTryOn: { backgroundColor: '#5925DC', borderColor: '#5925DC' },
  recentTabText: { fontSize: 12.5, fontWeight: '700', color: COLORS.textDark },
  recentTabTextOn: { color: '#FFFFFF' },
  // Try & Buy order (2026-11-23): bills only the Try & Buy delivery charge; booked slot shown.
  tryRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6, flexWrap: 'wrap' },
  tryBadge: { backgroundColor: '#F4F3FF', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  tryBadgeText: { fontSize: 10.5, fontWeight: '800', color: '#5925DC' },
  trySlot: { fontSize: 11.5, color: '#3E1C96', fontWeight: '600', flexShrink: 1 },
  orderSlot: { fontSize: 11.5, color: '#067647', fontWeight: '600', marginTop: 4 },
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  scroll: { padding: 16, paddingBottom: 24 },

  centered: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  gateCircle: {
    width: 112, height: 112, borderRadius: 56,
    alignItems: 'center', justifyContent: 'center', marginBottom: 20,
  },
  gateTitle: { fontSize: 19, fontWeight: '800', color: COLORS.textDark, textAlign: 'center', marginTop: 12 },
  gateBody: { fontSize: 13, color: COLORS.textGray, textAlign: 'center', lineHeight: 20, marginTop: 8 },
  gateReason: { fontSize: 12, color: COLORS.red, textAlign: 'center', marginTop: 8 },
  gateStoreCard: {
    marginTop: 22, borderWidth: 1, borderColor: COLORS.borderColor, borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center', maxWidth: '100%',
  },
  gateStoreName: { fontSize: 14, fontWeight: '700', color: COLORS.textDark },
  gateStoreMeta: { fontSize: 12, color: COLORS.textGray, marginTop: 2 },
  gateRefresh: { marginTop: 18 },
  gateRefreshText: { fontSize: 13, fontWeight: '700', color: COLORS.green },

  header: {
    backgroundColor: COLORS.green,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    paddingHorizontal: 16,
    paddingBottom: 18,
  },
  headerTopRow: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: 44, height: 44, borderRadius: 22 },
  headerNameCol: { flex: 1, marginLeft: 10 },
  headerName: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginTop: 4,
  },
  modePillText: { fontSize: 11, fontWeight: '600', color: COLORS.textDark },
  headerIconBtn: { marginLeft: 12 },

  storeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0F9EC',
    borderWidth: 1,
    borderColor: '#D9EFCB',
    borderRadius: 16,
    padding: 12,
    marginTop: 4, // 20 below the header with the scroll padding (2026-12-10, was -14: touching it)
    marginBottom: 20,
  },
  storeImageWrap: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    overflow: 'hidden',
  },
  storeImage: { width: 56, height: 56 },
  storeInfo: { flex: 1, gap: 4 },
  storeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  storeRowIcon: { marginRight: -2 },
  storeName: { fontSize: 15, fontWeight: '700', color: COLORS.textDark, marginRight: 4, flexShrink: 1 },
  storeMeta: { fontSize: 12, color: COLORS.textGray, flexShrink: 1 },
  availabilitySwitch: { marginLeft: 8 },
  // Inactive with its reopening time (2026-11-30) -- tap to change the time.
  closedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 4,
    backgroundColor: COLORS.redSoft,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  closedText: { flexShrink: 1, fontSize: 12, fontWeight: '600', color: COLORS.red },
  closedChange: { fontSize: 12, fontWeight: '700', color: COLORS.green },

  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '700', fontStyle: 'italic', color: COLORS.textDark },
  sectionLink: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  sectionLinkText: { fontSize: 13, fontWeight: '700', color: COLORS.green },

  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 24 },
  statCard: { flex: 1, borderRadius: 14, padding: 10, alignItems: 'flex-start' },
  statIconWrap: { marginBottom: 8 },
  statBadge: {
    position: 'absolute',
    top: -2,
    right: -6,
    width: 12,
    height: 12,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  statValue: { fontSize: 16, fontWeight: '800', color: COLORS.textDark },
  statLabel: { fontSize: 10, color: COLORS.textGray, marginTop: 2 },

  qaRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  contestCard: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#F3D4E3', padding: 14, marginTop: 12 },
  contestText: { flex: 1, fontSize: 14, fontWeight: '700', color: '#1F2937' },
  aiBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginBottom: 24,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#DCCFFA',
    backgroundColor: '#FAF7FF',
  },
  // A little space below the Fashion Contest dashboard card, when both show (2026-12-08).
  aiBannerAfterContest: { marginTop: 12 },
  aiBannerIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#F1EBFF', alignItems: 'center', justifyContent: 'center' },
  aiBannerText: { flex: 1 },
  aiBannerTitle: { fontSize: 15, fontWeight: '800', color: '#1A1A1A' },
  aiBannerSub: { fontSize: 12.5, color: '#666666', marginTop: 2 },
  qaCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    gap: 8,
  },
  qaIconWrap: {},
  qaLabel: { fontSize: 10, fontWeight: '600', color: COLORS.textDark, textAlign: 'center' },

  orderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.borderColor,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  orderThumb: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EAF7EC',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    overflow: 'hidden',
  },
  orderThumbImg: { width: 44, height: 44 },
  orderInfo: { flex: 1 },
  orderNumber: { fontSize: 13, fontWeight: '700', color: COLORS.textDark },
  orderMeta: { fontSize: 12, color: COLORS.textGray, marginTop: 2 },
  orderDate: { fontSize: 11, color: COLORS.textGray, marginTop: 2 },
  orderRight: { alignItems: 'flex-end', gap: 6 },
  orderPill: { borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3 },
  lockedPill: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#FEECEC' },
  orderPillText: { fontSize: 10, fontWeight: '700' },

  emptyText: { textAlign: 'center', color: COLORS.textGray, marginTop: 20, fontSize: 13 },
});
