import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { selectShopOrgId } from '../../../../store/slices/ecommerceSlice';
import { useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { showToast } from '../../toast';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import ExhibitionTabBar from '../../components/ExhibitionTabBar';
import { ECOM } from '../../palette';
import { OrderCardsSkeleton } from '../../components/StoreSkeletons';

import { resolveImage } from '../../imageUrl';
import { TRY_COLORS, TRY_LABEL, isTryBuyOrder } from '../../components/TryAtHomeCard';
import * as rentalApi from '../../../../api/endpoints/rental';
import { tenureLabel } from '../../components/RentSelectSheet';
import {
  rentalStatusText,
  rentalStatusColor,
  remainingText,
  fmtRentalDate,
  rentalName,
} from '../../components/RentalOrderInfo';
import RentalActions from '../../components/RentalActions';
const COLORS = {
  headerGreen: ECOM.primary,
  badgeGreen: ECOM.primary,
  background: '#FFFFFF',
  cardBg: '#FFFFFF',
  textDark: '#641E32',
  textGray: '#7D6F70',
  borderColor: '#EADFD0',
  btnGray: '#EEE4D6',
};

// status -> label, matching ecommerce_orders_t.status (1 placed .. 6 cancelled)
const STATUS_LABEL = {
  1: 'Placed', 2: 'Confirmed', 3: 'Packed', 4: 'Out for Delivery', 5: 'Delivered', 6: 'Cancelled',
};

export default function YourOrdersScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const activeOrgId = useSelector(selectShopOrgId); // the contest's store while inside a store contest
  // Opened from an exhibition's Orders tab: only that exhibition's orders, not the active store's.
  const exhibitionId = route?.params?.exhibitionId || null;
  const [orders, setOrders] = useState(null);
  // Rental orders (2026-12-10): this store's rentals (GET /ecommerce/rentals, one row per rented
  // item). The tabs show only when this store has rental orders for this user -- every other
  // store keeps the plain list below, exactly as before.
  const [rentals, setRentals] = useState([]);
  const [tab, setTab] = useState('all');

  // Also re-run after a rental action (Return / Cancel / Extend) so its card shows the new status/dates.
  const loadRentals = useCallback(() => {
    rentalApi
      .myRentals()
      .then((res) =>
        setRentals((res.data.rentals || []).filter((r) => !activeOrgId || Number(r.org_id) === Number(activeOrgId))),
      )
      .catch(() => {}); // no rentals list = no tabs; the orders list is unaffected
  }, [activeOrgId]);

  // Scoped to the active org (2026-09-30) -- re-runs on focus so switching orgs and coming back
  // here shows that org's order history, not whichever org was active when this screen mounted.
  useFocusEffect(
    useCallback(() => {
      ecommerceApi
        .listMyOrders(activeOrgId, exhibitionId)
        .then((res) => setOrders(res.data.orders))
        .catch((e) => {
          showToast(e.message);
          setOrders((prev) => prev || []);
        });
      loadRentals();
    }, [activeOrgId, exhibitionId, loadRentals]),
  );

  const hasRentals = !!orders && (rentals.length > 0 || orders.some((o) => o.is_rental));
  const showRentals = hasRentals && tab === 'rental';
  // With the tabs, All Orders lists Buy orders only -- rent orders are on Rental Orders. A store
  // without rental orders has no tabs, so its list is exactly as before.
  const listOrders = hasRentals ? orders.filter((o) => !o.is_rental) : orders;

  // A rental opens its order, the same way that order's card on All Orders does.
  const openRental = (r) => {
    const entry = (orders || []).find((o) => o.vendors?.some((v) => Number(v.order_id) === Number(r.order_id)));
    navigation.navigate(
      'EcommerceOrderDetails',
      entry?.parent_order_id ? { parentId: entry.parent_order_id } : { id: r.order_id },
    );
  };

  // A rented package is one rental row per item, all with the same order and package_id (from the
  // backend). Show each package order as ONE card with its items listed; single rentals unchanged.
  const rentalEntries = [];
  rentals.forEach((r) => {
    const g = r.package_id ? rentalEntries.find((e) => e.pkg && e.orderId === r.order_id) : null;
    if (g) g.items.push(r);
    else rentalEntries.push({ pkg: !!r.package_id, key: r.package_id ? `pk${r.order_id}` : `r${r.id}`, orderId: r.order_id, items: [r] });
  });

  const renderPackageCard = (e) => {
    const f = e.items[0];
    const statuses = Array.from(new Set(e.items.map((x) => rentalStatusText(x))));
    const rent = e.items.reduce((s, x) => s + Number(x.monthly_rent || 0) * Number(x.qty || 1), 0);
    const remaining = remainingText(f);
    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.imageContainer}>
            <Image source={{ uri: resolveImage(f.package_image || f.image_url) }} style={styles.productImage} />
          </View>
          <View style={styles.orderInfo}>
            <Text style={styles.rentalName} numberOfLines={2}>{f.package_name || 'Rental package'}</Text>
            <Text style={styles.label}>Order #{f.order_number}</Text>
            <View style={[styles.statusBadge, { backgroundColor: rentalStatusColor(f) }]}>
              <Text style={styles.statusText}>{statuses.length === 1 ? statuses[0] : 'Multiple statuses'}</Text>
            </View>
          </View>
        </View>
        <View style={styles.rentalRows}>
          <RentalRow label="Package Rent" value={`₹${Math.round(rent * 100) / 100} / month`} />
          <RentalRow label="Rental Duration" value={tenureLabel(f.tenure_months)} />
          <RentalRow label="Start Date" value={fmtRentalDate(f.start_date) || 'Starts on delivery'} />
          <RentalRow label="End Date" value={fmtRentalDate(f.end_date) || '—'} />
        </View>
        {remaining ? <Text style={styles.rentalRemaining}>{remaining}</Text> : null}
        <Text style={styles.rentalName}>Included Items ({e.items.length})</Text>
        {e.items.map((x) => (
          <View key={x.id} style={styles.pkgItem}>
            <Text style={styles.pkgItemName} numberOfLines={2}>
              {rentalName(x)}{x.qty > 1 ? ` × ${x.qty}` : ''}
            </Text>
            <Text style={styles.pkgItemStatus}>{rentalStatusText(x)}</Text>
          </View>
        ))}
        {/* Cancel / Return / Extend belong to the PACKAGE, not to each item: one request on any row of
            a package moves all of its rows (backend groupFor), so the active row stands for it. */}
        <RentalActions rental={e.items.find((x) => x.status === 'active') || f} onChanged={loadRentals} />
        <TouchableOpacity style={styles.viewDetailsBtn} activeOpacity={0.7} onPress={() => openRental(f)}>
          <Text style={styles.viewDetailsText}>View details</Text>
          <MaterialIcons name="play-arrow" size={14} color={COLORS.badgeGreen} style={styles.detailsArrow} />
        </TouchableOpacity>
      </View>
    );
  };

  const renderRentalEntry = ({ item: e }) => (e.pkg ? renderPackageCard(e) : renderRentalCard({ item: e.items[0] }));

  const renderRentalCard = ({ item: r }) => {
    const remaining = remainingText(r);
    return (
      <View style={styles.card}>
        <View style={styles.cardTop}>
          <View style={styles.imageContainer}>
            <Image source={{ uri: resolveImage(r.image_url) }} style={styles.productImage} />
          </View>
          <View style={styles.orderInfo}>
            <Text style={styles.rentalName} numberOfLines={2}>{rentalName(r)}</Text>
            <Text style={styles.label}>Order #{r.order_number}</Text>
            <View style={[styles.statusBadge, { backgroundColor: rentalStatusColor(r) }]}>
              <Text style={styles.statusText}>{rentalStatusText(r)}</Text>
            </View>
          </View>
        </View>
        <View style={styles.rentalRows}>
          <RentalRow label="Rental Duration" value={tenureLabel(r.tenure_months)} />
          <RentalRow label="Start Date" value={fmtRentalDate(r.start_date) || 'Starts on delivery'} />
          <RentalRow label="End Date" value={fmtRentalDate(r.end_date) || '—'} />
          <RentalRow label="Status" value={rentalStatusText(r)} />
        </View>
        {remaining ? <Text style={styles.rentalRemaining}>{remaining}</Text> : null}
        {/* Return / Cancel / Upgrade / Extend (2026-12-11): only what the backend allows for this rental. */}
        <RentalActions rental={r} onChanged={loadRentals} />
        <TouchableOpacity style={styles.viewDetailsBtn} activeOpacity={0.7} onPress={() => openRental(r)}>
          <Text style={styles.viewDetailsText}>View details</Text>
          <MaterialIcons name="play-arrow" size={14} color={COLORS.badgeGreen} style={styles.detailsArrow} />
        </TouchableOpacity>
      </View>
    );
  };

  const renderOrderCard = ({ item }) => (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.imageContainer}>
          <Image source={{ uri: resolveImage(item.image_url) }} style={styles.productImage} />
        </View>

        <View style={styles.orderInfo}>
          <View style={styles.labelRow}>
            <Text style={styles.label}>Order ID:</Text>
            {isTryBuyOrder(item) ? (
              <View style={styles.tryBadge}>
                <Icon name="shirt-outline" size={11} color={TRY_COLORS.main} />
                <Text style={styles.tryBadgeText}>{TRY_LABEL}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.orderIdText}>#{item.order_number}</Text>

          {/* status is null when the vendors of this order are at different steps — each
              vendor's own status is listed below instead. */}
          <View style={styles.statusBadge}>
            <Icon name="checkmark-circle" size={14} color="#FFFFFF" style={styles.statusIcon} />
            <Text style={styles.statusText}>
              {item.status != null ? STATUS_LABEL[item.status] || 'Placed' : 'In progress'}
            </Text>
          </View>
        </View>
      </View>

      {/* One checkout, several vendors: each delivers separately, so each shows its own status. */}
      {item.vendor_count > 1 ? (
        <View style={styles.vendorList}>
          {item.vendors.map((v) => (
            <View key={v.order_id} style={styles.vendorRow}>
              <Text style={styles.vendorRowName} numberOfLines={1}>{v.vendor_name}</Text>
              <Text style={styles.vendorRowStatus}>{STATUS_LABEL[v.status] || 'Placed'}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.cardMiddle}>
        <View style={styles.middleColLeft}>
          <Text style={styles.label}>Date & Time:</Text>
          <Text style={styles.valueText}>{new Date(item.placed_at).toLocaleString()}</Text>
        </View>
        <View style={styles.middleColRight}>
          <Text style={styles.labelRight}>Total Amount:</Text>
          <Text style={styles.valueTextRight}>₹{Number(item.grand_total).toFixed(2)}/-</Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.viewDetailsBtn}
        activeOpacity={0.7}
        onPress={() =>
          navigation.navigate(
            'EcommerceOrderDetails',
            item.parent_order_id ? { parentId: item.parent_order_id } : { id: item.id },
          )
        }
      >
        <Text style={styles.viewDetailsText}>View details</Text>
        <MaterialIcons name="play-arrow" size={14} color={COLORS.badgeGreen} style={styles.detailsArrow} />
      </TouchableOpacity>
    </View>
  );

  // Empty-state button: back to the store's Home tab; inside an exhibition (no such tab) just go back.
  const goShopping = () => {
    if (!exhibitionId && navigation.getState?.()?.routeNames?.includes('StoreHome')) navigation.navigate('StoreHome');
    else navigation.goBack();
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.headerGreen} />

      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <TouchableOpacity
          style={styles.backButton}
          activeOpacity={0.8}
          onPress={() => navigation?.goBack()}
        >
          <Icon name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.headerTextContainer}>
          <Text style={styles.headerTitle}>Your orders</Text>
          <Text style={styles.headerSubtitle}>
            {showRentals ? `${rentalEntries.length} rentals` : `${listOrders ? listOrders.length : 0} orders`}
          </Text>
        </View>
      </View>

      {hasRentals ? (
        <View style={styles.tabs}>
          {[
            ['all', 'All Orders'],
            ['rental', 'Rental Orders'],
          ].map(([k, label]) => (
            <TouchableOpacity
              key={k}
              style={[styles.tab, tab === k && styles.tabActive]}
              activeOpacity={0.8}
              onPress={() => setTab(k)}
            >
              <Text style={[styles.tabText, tab === k && styles.tabTextActive]}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      {showRentals ? (
        <FlatList
          key="rentals"
          data={rentalEntries}
          keyExtractor={(e) => e.key}
          renderItem={renderRentalEntry}
          contentContainerStyle={[styles.listContainer, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <EmptyOrders
              icon="home-outline"
              title="No rental orders yet"
              message="Items you rent will show up here with their rent, dates and return options."
              cta="Browse rentals"
              onPress={goShopping}
            />
          }
        />
      ) : (
      <FlatList
        data={listOrders}
        keyExtractor={(item) => (item.parent_order_id ? `p${item.parent_order_id}` : String(item.id))}
        renderItem={renderOrderCard}
        contentContainerStyle={[styles.listContainer, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          orders === null ? (
            <OrderCardsSkeleton />
          ) : (
            <EmptyOrders
              icon="receipt-outline"
              title="No orders yet"
              message="When you place an order, you can track it and see all its details here."
              cta="Start shopping"
              onPress={goShopping}
            />
          )
        }
      />
      )}
      {exhibitionId && route?.name === 'EcommerceYourOrders' ? (
        <ExhibitionTabBar navigation={navigation} exhibitionId={exhibitionId} active="Orders" contests={!!route?.params?.contests} />
      ) : null}
    </View>
  );
}

function EmptyOrders({ icon, title, message, cta, onPress }) {
  return (
    <View style={styles.emptyWrap}>
      <View style={styles.emptyCircle}>
        <Icon name={icon} size={44} color={ECOM.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyMsg}>{message}</Text>
      <TouchableOpacity style={styles.emptyBtn} activeOpacity={0.85} onPress={onPress}>
        <Text style={styles.emptyBtnText}>{cta}</Text>
      </TouchableOpacity>
    </View>
  );
}

function RentalRow({ label, value }) {
  return (
    <View style={styles.rentalRow}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.valueText}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4ECDF',
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: TRY_COLORS.soft,
    borderColor: TRY_COLORS.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  tryBadgeText: { fontSize: 11, fontWeight: '700', color: TRY_COLORS.main },
  vendorList: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderColor,
    paddingTop: 8,
  },
  vendorRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 3 },
  vendorRowName: { flex: 1, fontSize: 12, color: COLORS.textDark, fontWeight: '600' },
  vendorRowStatus: { fontSize: 12, color: COLORS.badgeGreen, fontWeight: '600' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 24,
    backgroundColor: COLORS.headerGreen,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  backButton: {
    marginRight: 14,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  headerTextContainer: {
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#F4ECDF',
    marginBottom: 2,
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#FFFFFF',
    opacity: 0.9,
  },

  listContainer: {
    padding: 16,
  },
  emptyWrap: { alignItems: 'center', paddingTop: 70, paddingHorizontal: 32 },
  emptyCircle: {
    width: 96, height: 96, borderRadius: 48, backgroundColor: '#EEE4D6',
    alignItems: 'center', justifyContent: 'center', marginBottom: 18,
  },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#641E32', marginBottom: 6 },
  emptyMsg: { fontSize: 13, color: '#7D6F70', textAlign: 'center', lineHeight: 19, marginBottom: 22 },
  emptyBtn: { backgroundColor: '#641E32', paddingHorizontal: 28, paddingVertical: 12, borderRadius: 24 },
  emptyBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  emptyText: { textAlign: 'center', color: COLORS.textGray, marginTop: 40, fontSize: 13 },
  card: {
    backgroundColor: COLORS.cardBg,
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#641E32',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },

  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  imageContainer: {
    width: 64,
    height: 64,
    borderRadius: 8,
    backgroundColor: '#EADFD0',
    marginRight: 16,
    overflow: 'hidden',
  },
  productImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  orderInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  label: {
    fontSize: 11,
    color: COLORS.textGray,
    marginBottom: 2,
  },
  orderIdText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.textDark,
    marginBottom: 8,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.badgeGreen,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    alignSelf: 'flex-start',
  },
  statusIcon: {
    marginRight: 4,
  },
  statusText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },

  cardMiddle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  middleColLeft: {
    flex: 1,
  },
  middleColRight: {
    alignItems: 'flex-end',
  },
  labelRight: {
    fontSize: 11,
    color: COLORS.textGray,
    marginBottom: 2,
    textAlign: 'right',
  },
  valueText: {
    fontSize: 13,
    color: COLORS.textDark,
    fontWeight: '500',
  },
  valueTextRight: {
    fontSize: 13,
    color: COLORS.textDark,
    fontWeight: '500',
    textAlign: 'right',
  },

  viewDetailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.btnGray,
    borderRadius: 8,
    paddingVertical: 12,
  },
  viewDetailsText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.textDark,
  },
  detailsArrow: {
    marginLeft: 6,
  },

  // Rental Orders tab (2026-12-10).
  tabs: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 12,
    padding: 4,
    borderRadius: 999,
    backgroundColor: COLORS.btnGray,
    borderWidth: 1,
    borderColor: COLORS.borderColor,
  },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 999 },
  tabActive: { backgroundColor: COLORS.badgeGreen },
  tabText: { fontSize: 13, fontWeight: '600', color: COLORS.textGray },
  tabTextActive: { color: '#FFFFFF', fontWeight: 'bold' },
  rentalName: { fontSize: 14, fontWeight: 'bold', color: COLORS.textDark, marginBottom: 4 },
  rentalRows: { marginBottom: 12 },
  pkgItem: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#EADFD0' },
  pkgItemName: { fontSize: 13, color: COLORS.textDark },
  pkgItemStatus: { fontSize: 12, color: COLORS.badgeGreen, marginTop: 2 },
  rentalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  rentalRemaining: { fontSize: 14, fontWeight: 'bold', color: COLORS.badgeGreen, marginBottom: 12 },
});
