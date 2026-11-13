import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  StatusBar,
  ActivityIndicator,
  Modal,
  Pressable,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useDispatch, useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import EmptyState from '../../../../components/ui/EmptyState';
import { ECOM } from '../../palette';
import { showToast, confirm } from '../../toast';
import { resolveImage } from '../../imageUrl';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import * as tryBuyApi from '../../../../api/endpoints/tryBuy';
import CartTypeSwitch from '../../components/CartTypeSwitch';
import {
  TryAtHomeBadge,
  OptionChips,
  TRY_COLORS,
  TRY_LABEL,
  formatCharge,
} from '../../components/TryAtHomeCard';
import {
  removeTryAtHomeItem,
  removeTryAtHomeLines,
  updateTryAtHomeQty,
  updateTryAtHomeVariant,
  toQuoteItems,
  TRY_AT_HOME_MAX_QTY,
} from '../../../../store/slices/tryAtHomeSlice';
import { dayLabel, SLOT_STATE_TEXT, SLOT_ERROR_CODES } from '../../tryBuySlots';

// The picked slot's current entry in a slot payload, if it is still listed.
const findSlot = (data, pick) =>
  pick
    ? data?.days
        .find(d => d.date === pick.date)
        ?.slots.find(s => s.slot_id === pick.slot_id)
    : null;

const money = n => {
  const v = Math.round(Number(n || 0) * 100) / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
};

// Try & Buy cart (2026-11-21, dynamic). The list itself is the local tryAtHome slice (only the
// customer's selection); everything shown about it -- prices, availability, each seller's Try &
// Buy delivery charge -- is the server's quote, refreshed whenever the list or address changes.
// Nothing here touches the normal cart, coupons, wallet or payment, and no payment is taken.
export default function TryAtHomeCartScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const items = useSelector(s => s.tryAtHome.items);

  const [quote, setQuote] = useState(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState(null);
  const [addresses, setAddresses] = useState(null); // null = loading
  const [addressId, setAddressId] = useState(
    route?.params?.selectedAddressId || null,
  );
  // The seller's delivery slots (2026-11-22): { today, days: [{ date, slots: [...] }] } from the
  // server, which also decides every slot's state. null = loading / no single seller yet.
  const [slotData, setSlotData] = useState(null);
  const [slotsError, setSlotsError] = useState(null);
  const [slotDate, setSlotDate] = useState(null);
  const [slotPick, setSlotPick] = useState(null); // { slot_id, date, label }
  const [slotsOpen, setSlotsOpen] = useState(false); // slot picker modal
  const slotSeq = useRef(0);
  const [note, setNote] = useState('');
  const [editingLine, setEditingLine] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const quoteSeq = useRef(0);

  const label = quote?.label || TRY_LABEL;

  // The address picker (AddressListScreen selectMode) hands its choice back as a route param.
  useEffect(() => {
    if (route?.params?.selectedAddressId)
      setAddressId(route.params.selectedAddressId);
  }, [route?.params?.selectedAddressId]);

  const loadAddresses = useCallback(() => {
    ecommerceApi
      .listAddresses()
      .then(r => {
        const list = r.data.addresses || [];
        setAddresses(list);
        setAddressId(cur =>
          cur && list.some(a => a.id === cur)
            ? cur
            : (list.find(a => a.is_default) || list[0])?.id || null,
        );
      })
      .catch(() => setAddresses([]));
  }, []);

  useFocusEffect(loadAddresses);

  const itemsKey = items.map(it => `${it.lineId}:${it.quantity}`).join(',');

  const refreshQuote = useCallback(() => {
    if (!items.length) {
      setQuote(null);
      return;
    }
    const seq = ++quoteSeq.current;
    setQuoting(true);
    setQuoteError(null);
    tryBuyApi
      .quote(toQuoteItems(items), addressId)
      .then(r => {
        if (seq === quoteSeq.current) setQuote(r.data);
      })
      .catch(e => {
        if (seq === quoteSeq.current)
          setQuoteError(e.message || 'Could not load prices');
      })
      .finally(() => {
        if (seq === quoteSeq.current) setQuoting(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey, addressId]);

  useFocusEffect(refreshQuote);

  // Server lines by the same key the slice uses (productId|variantId|color).
  const lineByKey = useMemo(() => {
    const m = {};
    (quote?.sellers || []).forEach(s =>
      s.items.forEach(l => {
        m[l.key] = l;
      }),
    );
    return m;
  }, [quote]);
  const sellerById = useMemo(() => {
    const m = {};
    (quote?.sellers || []).forEach(s => {
      m[s.vendor_id] = s;
    });
    return m;
  }, [quote]);

  // Grouped by seller, in the order sellers were first added.
  const groups = useMemo(() => {
    const order = [];
    const by = {};
    items.forEach(it => {
      const key = String(it.vendorId);
      if (!by[key]) {
        by[key] = {
          vendorId: it.vendorId,
          vendorName: it.vendorName || 'Seller',
          items: [],
        };
        order.push(key);
      }
      by[key].items.push(it);
    });
    return order.map(k => by[k]);
  }, [items]);

  // One seller per Try & Buy request (2026-11-22). A list saved before that rule can still hold
  // several sellers: the customer keeps one (banner below) before slots are shown.
  const sellerId = groups.length === 1 ? groups[0].vendorId : null;

  // Slots are always re-read from the server: on focus, when the seller changes, and right
  // before the request is sent. Returns the fresh data (or null on failure).
  const loadSlots = useCallback(async () => {
    if (!sellerId) {
      setSlotData(null);
      return null;
    }
    const seq = ++slotSeq.current;
    setSlotsError(null);
    try {
      const r = await tryBuyApi.vendorSlots(sellerId);
      if (seq !== slotSeq.current) return null;
      setSlotData(r.data);
      return r.data;
    } catch (e) {
      if (seq === slotSeq.current)
        setSlotsError(e.message || 'Could not load delivery slots');
      return null;
    }
  }, [sellerId]);

  useFocusEffect(
    useCallback(() => {
      loadSlots();
    }, [loadSlots]),
  );

  // Keep the chosen date valid, defaulting to the first day that still has an open slot; drop a
  // picked slot that is no longer available.
  useEffect(() => {
    const days = slotData?.days || [];
    setSlotDate(cur =>
      cur && days.some(d => d.date === cur)
        ? cur
        : (
            days.find(d => d.slots.some(s => s.state === 'available')) ||
            days[0]
          )?.date || null,
    );
    setSlotPick(cur =>
      cur && findSlot(slotData, cur)?.state === 'available' ? cur : null,
    );
  }, [slotData]);

  // Slots are picked in a bottom-sheet modal; opening it re-reads them from the server.
  const openSlots = () => {
    setSlotsOpen(true);
    loadSlots();
  };

  const keepSeller = vendorId =>
    dispatch(
      removeTryAtHomeLines(
        items.filter(it => it.vendorId !== vendorId).map(it => it.lineId),
      ),
    );

  const unavailable = quote ? quote.unavailable_count : 0;
  const selectedAddress =
    (addresses || []).find(a => a.id === addressId) || null;
  const canRequest =
    !!quote &&
    !quoting &&
    !quoteError &&
    unavailable === 0 &&
    !!selectedAddress &&
    !submitting &&
    !!sellerId &&
    !!slotPick;
  // Why the Request button is grey, shown above it (null while loading or when it's ready).
  const blocker =
    !quote || quoting || submitting
      ? null
      : unavailable
      ? 'Remove the unavailable items to continue'
      : !sellerId
      ? 'Keep one seller to continue'
      : addresses !== null && !selectedAddress
      ? 'Add a delivery address to continue'
      : slotData && !slotPick
      ? 'Choose a delivery slot to continue'
      : null;

  const continueShopping = () =>
    navigation.navigate('Ecommerce', { screen: 'StoreHome' });

  const remove = async it => {
    const ok = await confirm({
      title: `Remove from ${label}?`,
      message: `${it.name} will be removed from your ${label} list. Your shopping cart is not affected.`,
      confirmText: 'Remove',
      destructive: true,
    });
    if (ok) {
      dispatch(removeTryAtHomeItem(it.lineId));
      if (editingLine === it.lineId) setEditingLine(null);
    }
  };

  const setQty = (it, q) => {
    if (q > TRY_AT_HOME_MAX_QTY)
      return showToast(`Up to ${TRY_AT_HOME_MAX_QTY} per item`);
    if (q < 1) return remove(it);
    dispatch(updateTryAtHomeQty({ lineId: it.lineId, quantity: q }));
  };

  const changeVariant = (it, patch) => {
    dispatch(updateTryAtHomeVariant({ lineId: it.lineId, ...patch }));
    const variantId = 'variantId' in patch ? patch.variantId : it.variantId;
    const color = 'color' in patch ? patch.color : it.color;
    setEditingLine(`${it.productId}|${variantId ?? ''}|${color ?? ''}`);
  };

  const pickAddress = () =>
    navigation.navigate('EcommerceAddresses', {
      selectMode: true,
      targetRoute: 'EcommerceTryAtHomeCart',
    });

  const submit = async () => {
    if (!selectedAddress) return showToast('Choose a delivery address');
    if (unavailable) return showToast('Remove the unavailable items first');
    if (!slotPick) return showToast('Choose a delivery slot');
    setSubmitting(true);
    const sentLines = items.map(it => it.lineId);
    const pick = slotPick;
    const sellerName = groups[0]?.vendorName || 'the seller';
    try {
      // Availability can change while the cart is open -- check the slot again first.
      const fresh = await loadSlots();
      if (fresh && findSlot(fresh, pick)?.state !== 'available') {
        showToast(
          'That slot is no longer available. Please choose another slot.',
        );
        return;
      }
      await tryBuyApi.createRequest({
        items: toQuoteItems(items),
        address_id: addressId,
        slot_id: pick.slot_id,
        slot_date: pick.date,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      dispatch(removeTryAtHomeLines(sentLines));
      setNote('');
      setSlotPick(null);
      await confirm({
        title: `${label} booked`,
        message: `Your booking was sent to ${sellerName} for ${dayLabel(
          pick.date,
          fresh?.today || slotData?.today,
        )}, ${
          pick.label
        }. The seller will accept it soon. No payment has been taken.`,
        confirmText: 'View bookings',
        cancelText: 'Close',
        accentColor: TRY_COLORS.main,
      }).then(go =>
        go ? navigation.navigate('EcommerceTryBuyRequests') : null,
      );
    } catch (e) {
      if (SLOT_ERROR_CODES.includes(e.payload?.code)) {
        // Filled up / closed between the check and the booking: show the fresh slots.
        showToast(e.message);
        setSlotPick(null);
        loadSlots();
      } else if (e.payload?.code === 'TRY_BUY_ONE_SELLER') {
        showToast(e.message);
      } else if (e.payload?.code === 'TRY_BUY_UNAVAILABLE' && e.payload?.data) {
        setQuote(e.payload.data);
        showToast('Some items changed – please review them');
      } else if (e.payload?.code === 'ADDRESS_LOCATION_MISSING') {
        showToast(e.message);
        if (selectedAddress)
          navigation.navigate('EcommerceAddressForm', {
            address: selectedAddress,
          });
      } else {
        showToast(e.message || 'Could not place the booking');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const header = (
    <>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
        >
          <Icon name="arrow-back" size={20} color="#1A1A1A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{label}</Text>
        <TouchableOpacity
          style={styles.headerLink}
          onPress={() => navigation.navigate('EcommerceTryBuyRequests')}
        >
          <Icon name="receipt-outline" size={15} color={TRY_COLORS.main} />
          <Text style={styles.headerLinkText}>My bookings</Text>
        </TouchableOpacity>
      </View>
      <CartTypeSwitch navigation={navigation} value="try" />
    </>
  );

  if (!items.length) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        {header}
        <EmptyState
          icon="shirt-outline"
          title={label}
          text={`No products added for ${label} yet.`}
          accent={TRY_COLORS.main}
          accentSoft={TRY_COLORS.soft}
          action={
            <TouchableOpacity
              style={styles.primaryBtn}
              activeOpacity={0.9}
              onPress={continueShopping}
            >
              <Text style={styles.primaryBtnText}>Continue Shopping</Text>
            </TouchableOpacity>
          }
        />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      {header}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        <View style={styles.infoBanner}>
          <Icon
            name="information-circle-outline"
            size={16}
            color={TRY_COLORS.main}
          />
          <Text style={styles.infoText}>
            This list is separate from your shopping cart. Cart coupons and
            offers don't apply here.
          </Text>
        </View>

        {quoteError ? (
          <TouchableOpacity
            style={styles.errorBanner}
            onPress={refreshQuote}
            activeOpacity={0.85}
          >
            <Icon name="alert-circle-outline" size={16} color="#B42318" />
            <Text style={styles.errorText}>{quoteError}. Tap to retry.</Text>
          </TouchableOpacity>
        ) : null}
        {unavailable ? (
          <View style={styles.errorBanner}>
            <Icon name="alert-circle-outline" size={16} color="#B42318" />
            <Text style={styles.errorText}>
              {unavailable} {unavailable === 1 ? 'item is' : 'items are'} no
              longer available for {label}. Remove{' '}
              {unavailable === 1 ? 'it' : 'them'} to continue.
            </Text>
          </View>
        ) : null}

        {groups.length > 1 ? (
          <View style={styles.oneSellerBox}>
            <View style={styles.oneSellerHead}>
              <Icon name="storefront-outline" size={16} color="#B54708" />
              <Text style={styles.oneSellerText}>
                {label} works with one seller at a time. Choose which seller's
                products to keep.
              </Text>
            </View>
            <View style={styles.oneSellerBtns}>
              {groups.map(g => (
                <TouchableOpacity
                  key={String(g.vendorId)}
                  style={styles.keepBtn}
                  activeOpacity={0.85}
                  onPress={() => keepSeller(g.vendorId)}
                >
                  <Text style={styles.keepBtnText} numberOfLines={1}>
                    Keep {sellerById[g.vendorId]?.vendor_name || g.vendorName}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : null}

        {groups.map(g => {
          const seller = sellerById[g.vendorId];
          return (
            <View key={String(g.vendorId)} style={styles.sellerSection}>
              <View style={styles.sellerHead}>
                <MaterialCommunityIcons
                  name="storefront-outline"
                  size={18}
                  color={ECOM.ink}
                />
                <Text style={styles.sellerName} numberOfLines={1}>
                  Sold by {seller?.vendor_name || g.vendorName}
                </Text>
                {seller ? (
                  <Text style={styles.sellerCharge}>
                    Delivery {formatCharge(seller.delivery_charge)}
                  </Text>
                ) : null}
              </View>

              {g.items.map(it => {
                const live = lineByKey[it.lineId];
                const isOff = live && !live.available;
                const price = live ? live.price : it.price;
                const mrp = live ? live.mrp : it.mrp;
                const editing = editingLine === it.lineId;
                return (
                  <View
                    key={it.lineId}
                    style={[styles.itemCard, isOff && styles.itemCardOff]}
                  >
                    <View style={styles.itemRow}>
                      <Image
                        source={{
                          uri: resolveImage(live?.image_url || it.image),
                        }}
                        style={[styles.itemImage, isOff && styles.dim]}
                      />
                      <View style={styles.itemBody}>
                        <TryAtHomeBadge small label={label} />
                        <Text style={styles.itemName} numberOfLines={2}>
                          {live?.name || it.name}
                        </Text>
                        {it.brand ? (
                          <Text style={styles.itemMeta}>{it.brand}</Text>
                        ) : null}
                        <Text style={styles.itemMeta}>
                          {it.variantName ? (
                            <>
                              Size{' '}
                              <Text style={styles.itemMetaBold}>
                                {live?.variant_name || it.variantName}
                              </Text>
                              {'   '}
                            </>
                          ) : null}
                          {it.color ? (
                            <>
                              Colour{' '}
                              <Text style={styles.itemMetaBold}>
                                {it.color}
                              </Text>
                            </>
                          ) : null}
                        </Text>
                        <View style={styles.priceRow}>
                          <Text style={styles.price}>₹{money(price)}</Text>
                          {mrp && Number(mrp) > Number(price) ? (
                            <Text style={styles.mrp}>₹{money(mrp)}</Text>
                          ) : null}
                        </View>
                        {isOff ? (
                          <Text style={styles.offReason}>{live.reason}</Text>
                        ) : null}
                      </View>
                    </View>

                    <View style={styles.actionsRow}>
                      <View style={styles.stepper}>
                        <TouchableOpacity
                          style={styles.stepBtn}
                          onPress={() => setQty(it, it.quantity - 1)}
                        >
                          <Icon
                            name="remove"
                            size={16}
                            color={TRY_COLORS.main}
                          />
                        </TouchableOpacity>
                        <Text style={styles.stepQty}>{it.quantity}</Text>
                        <TouchableOpacity
                          style={styles.stepBtn}
                          onPress={() => setQty(it, it.quantity + 1)}
                        >
                          <Icon name="add" size={16} color={TRY_COLORS.main} />
                        </TouchableOpacity>
                      </View>
                      {it.sizeOptions.length > 1 || it.colors.length > 1 ? (
                        <TouchableOpacity
                          style={styles.linkBtn}
                          onPress={() =>
                            setEditingLine(editing ? null : it.lineId)
                          }
                        >
                          <Icon
                            name={editing ? 'chevron-up' : 'create-outline'}
                            size={15}
                            color={ECOM.ink}
                          />
                          <Text style={styles.linkText}>
                            {editing ? 'Done' : 'Change'}
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                      <TouchableOpacity
                        style={styles.linkBtn}
                        onPress={() => remove(it)}
                      >
                        <Icon name="trash-outline" size={15} color="#D32F2F" />
                        <Text style={[styles.linkText, styles.removeText]}>
                          Remove
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {editing ? (
                      <View style={styles.editor}>
                        {it.sizeOptions.length > 1 ? (
                          <>
                            <Text style={styles.editorLabel}>Size</Text>
                            <OptionChips
                              compact
                              options={it.sizeOptions.map(o => ({
                                key: o.id,
                                label: o.name,
                              }))}
                              value={it.variantId}
                              onChange={v =>
                                changeVariant(it, { variantId: v })
                              }
                            />
                          </>
                        ) : null}
                        {it.colors.length > 1 ? (
                          <>
                            <Text
                              style={[
                                styles.editorLabel,
                                it.sizeOptions.length > 1 && styles.editorGap,
                              ]}
                            >
                              Colour
                            </Text>
                            <OptionChips
                              compact
                              options={it.colors.map(c => ({
                                key: c,
                                label: c,
                              }))}
                              value={it.color}
                              onChange={v => changeVariant(it, { color: v })}
                            />
                          </>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          );
        })}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Booking details</Text>
          <Text style={styles.fieldLabel}>Delivery address</Text>
          {addresses === null ? (
            <ActivityIndicator
              color={TRY_COLORS.main}
              style={styles.addrLoading}
            />
          ) : selectedAddress ? (
            <TouchableOpacity
              style={styles.addressBox}
              activeOpacity={0.85}
              onPress={pickAddress}
            >
              <Icon name="location-outline" size={18} color={TRY_COLORS.main} />
              <View style={styles.flex1}>
                <Text style={styles.addressName}>
                  {selectedAddress.label ? `${selectedAddress.label} · ` : ''}
                  {selectedAddress.contact_name}
                </Text>
                <Text style={styles.addressLine} numberOfLines={2}>
                  {[
                    selectedAddress.house_no,
                    selectedAddress.address_line,
                    selectedAddress.city,
                    selectedAddress.pincode,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </Text>
              </View>
              <Text style={styles.changeText}>Change</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.addressBox}
              activeOpacity={0.85}
              onPress={pickAddress}
            >
              <Icon
                name="add-circle-outline"
                size={18}
                color={TRY_COLORS.main}
              />
              <Text style={[styles.flex1, styles.addressLine]}>
                Add a delivery address
              </Text>
            </TouchableOpacity>
          )}

          {sellerId ? (
            <>
              <Text style={[styles.fieldLabel, styles.fieldGap]}>
                Delivery slot
              </Text>
              <TouchableOpacity
                style={[styles.addressBox, slotPick && styles.slotBoxOn]}
                activeOpacity={0.85}
                onPress={openSlots}
              >
                <Icon name="time-outline" size={18} color={TRY_COLORS.main} />
                <View style={styles.flex1}>
                  {slotPick ? (
                    <>
                      <Text style={styles.addressName}>
                        {dayLabel(slotPick.date, slotData?.today)}
                      </Text>
                      <Text style={styles.addressLine}>{slotPick.label}</Text>
                    </>
                  ) : (
                    <Text style={styles.addressLine}>
                      {slotsError
                        ? 'Could not load slots. Tap to retry.'
                        : slotData === null
                        ? 'Loading slots…'
                        : !slotData.days.length
                        ? 'No delivery slots open right now'
                        : 'Choose a delivery slot'}
                    </Text>
                  )}
                </View>
                <Text style={styles.changeText}>
                  {slotPick ? 'Change' : 'Choose'}
                </Text>
              </TouchableOpacity>
            </>
          ) : null}

          <Text style={[styles.fieldLabel, styles.fieldGap]}>
            Note for the seller (optional)
          </Text>
          <TextInput
            style={styles.noteInput}
            value={note}
            onChangeText={setNote}
            placeholder="e.g. Please call before arriving"
            placeholderTextColor="#A0A0A0"
            multiline
            maxLength={300}
          />
        </View>

        <View style={styles.card}>
          <View style={styles.summaryHead}>
            <Text style={styles.cardTitle}>Booking summary</Text>
            {quoting ? (
              <ActivityIndicator size="small" color={TRY_COLORS.main} />
            ) : null}
          </View>
          {quote ? (
            <>
              <View style={styles.sumRow}>
                <Text style={styles.sumLabel}>Items value</Text>
                <Text style={styles.sumValue}>₹{money(quote.items_value)}</Text>
              </View>
              {quote.sellers
                .filter(s => s.items_count > 0)
                .map(s => (
                  <View key={String(s.vendor_id)} style={styles.sumRow}>
                    <Text style={styles.sumLabel} numberOfLines={1}>
                      {label} delivery · {s.vendor_name}
                    </Text>
                    <Text style={styles.sumValue}>
                      {formatCharge(s.delivery_charge)}
                    </Text>
                  </View>
                ))}
              <View style={[styles.sumRow, styles.sumTotal]}>
                <Text style={styles.sumTotalLabel}>{label} delivery total</Text>
                <Text style={styles.sumTotalValue}>
                  {formatCharge(quote.delivery_total)}
                </Text>
              </View>
              <Text style={styles.placeholderNote}>
                No payment is taken when you place this booking. Items value is
                shown for reference.
              </Text>
            </>
          ) : quoteError ? null : (
            <Text style={styles.placeholderNote}>Loading prices…</Text>
          )}
        </View>
      </ScrollView>

      <View
        style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}
      >
        {blocker ? <Text style={styles.blockerText}>{blocker}</Text> : null}
        <View style={styles.footerBtns}>
          <TouchableOpacity
            style={styles.outlineBtn}
            activeOpacity={0.9}
            onPress={continueShopping}
          >
            <Text style={styles.outlineBtnText}>Continue Shopping</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.requestBtn, !canRequest && styles.requestBtnOff]}
            activeOpacity={0.9}
            onPress={submit}
            disabled={!canRequest}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Icon name="home-outline" size={16} color="#FFFFFF" />
                <Text style={styles.requestBtnText}>Book {label}</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
      <Modal
        visible={slotsOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSlotsOpen(false)}
      >
        <Pressable
          style={styles.backdrop}
          onPress={() => setSlotsOpen(false)}
        />
        <View
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}
        >
          <View style={styles.slotHead}>
            <Text style={styles.sheetTitle}>Choose a delivery slot</Text>
            <View style={styles.sheetActions}>
              <TouchableOpacity
                onPress={loadSlots}
                hitSlop={8}
                style={styles.slotRefresh}
              >
                <Icon name="refresh" size={14} color={TRY_COLORS.main} />
                <Text style={styles.changeText}>Refresh</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setSlotsOpen(false)}
                hitSlop={8}
                accessibilityLabel="Close"
              >
                <Icon name="close" size={22} color="#1A1A1A" />
              </TouchableOpacity>
            </View>
          </View>
          <ScrollView
            style={styles.sheetScroll}
            showsVerticalScrollIndicator={false}
          >
            {slotsError ? (
              <TouchableOpacity
                style={styles.errorBanner}
                onPress={loadSlots}
                activeOpacity={0.85}
              >
                <Icon name="alert-circle-outline" size={16} color="#B42318" />
                <Text style={styles.errorText}>
                  {slotsError}. Tap to retry.
                </Text>
              </TouchableOpacity>
            ) : slotData === null ? (
              <ActivityIndicator
                color={TRY_COLORS.main}
                style={styles.addrLoading}
              />
            ) : !slotData.days.length ? (
              <Text style={styles.placeholderNote}>
                This seller has no delivery slots open right now.
              </Text>
            ) : (
              <>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.dayRow}
                >
                  {slotData.days.map(d => {
                    const on = d.date === slotDate;
                    const open = d.slots.some(s => s.state === 'available');
                    const dayOff = d.slots.every(s => s.state === 'full')
                      ? 'Full'
                      : 'Closed';
                    return (
                      <TouchableOpacity
                        key={d.date}
                        style={[
                          styles.dayChip,
                          on && styles.dayChipOn,
                          !open && styles.dayChipOff,
                        ]}
                        activeOpacity={0.85}
                        onPress={() => setSlotDate(d.date)}
                      >
                        <Text
                          style={[
                            styles.dayChipText,
                            on && styles.dayChipTextOn,
                          ]}
                        >
                          {dayLabel(d.date, slotData.today)}
                        </Text>
                        {!open ? (
                          <Text
                            style={[
                              styles.dayChipSub,
                              on && styles.dayChipTextOn,
                            ]}
                          >
                            {dayOff}
                          </Text>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                <View style={styles.windowList}>
                  {(
                    slotData.days.find(d => d.date === slotDate)?.slots || []
                  ).map(s => {
                    const on =
                      slotPick?.slot_id === s.slot_id &&
                      slotPick?.date === slotDate;
                    const ok = s.state === 'available';
                    return (
                      <TouchableOpacity
                        key={s.slot_id}
                        style={[
                          styles.windowRow,
                          on && styles.windowRowOn,
                          !ok && styles.windowRowOff,
                        ]}
                        activeOpacity={0.85}
                        disabled={!ok}
                        onPress={() =>
                          setSlotPick({
                            slot_id: s.slot_id,
                            date: slotDate,
                            label: s.label,
                          })
                        }
                        accessibilityState={{ selected: on, disabled: !ok }}
                      >
                        <Icon
                          name={on ? 'radio-button-on' : 'radio-button-off'}
                          size={18}
                          color={
                            on ? TRY_COLORS.main : ok ? '#9A9A9A' : '#CFCFCF'
                          }
                        />
                        <Text
                          style={[
                            styles.windowText,
                            styles.flex1,
                            !ok && styles.windowTextOff,
                          ]}
                        >
                          {s.label}
                        </Text>
                        <Text
                          style={[
                            styles.slotLeft,
                            ok && s.remaining <= 2 && styles.slotLeftLow,
                            !ok && styles.slotLeftOff,
                          ]}
                        >
                          {ok
                            ? `${s.remaining} left`
                            : SLOT_STATE_TEXT[s.state] || 'Unavailable'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}
          </ScrollView>
          <TouchableOpacity
            style={[
              styles.requestBtn,
              styles.sheetDone,
              !slotPick && styles.requestBtnOff,
            ]}
            activeOpacity={0.9}
            disabled={!slotPick}
            onPress={() => setSlotsOpen(false)}
          >
            <Text style={styles.requestBtnText}>
              {slotPick ? 'Confirm slot' : 'Pick a slot'}
            </Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  flex1: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  backBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8E8E8',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerTitle: { flex: 1, fontSize: 16, fontWeight: '600', color: '#1A1A1A' },
  headerLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  headerLinkText: { fontSize: 12.5, fontWeight: '700', color: TRY_COLORS.main },
  scroll: { padding: 16, paddingBottom: 120 },

  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: TRY_COLORS.soft,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  infoText: { flex: 1, fontSize: 12, color: '#4A4A55', lineHeight: 17 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3F2',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: '#B42318',
    lineHeight: 17,
    fontWeight: '600',
  },

  sellerSection: { marginTop: 6, marginBottom: 14 },
  sellerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  sellerName: { flex: 1, fontSize: 14, fontWeight: '700', color: ECOM.ink },
  sellerCharge: { fontSize: 12, color: TRY_COLORS.main, fontWeight: '700' },

  itemCard: {
    borderWidth: 1,
    borderColor: '#ECECEC',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    backgroundColor: '#FFFFFF',
  },
  itemCardOff: { borderColor: '#F4C7C3', backgroundColor: '#FFFBFA' },
  dim: { opacity: 0.5 },
  itemRow: { flexDirection: 'row', gap: 12 },
  itemImage: {
    width: 84,
    height: 100,
    borderRadius: 10,
    backgroundColor: '#EEEEEE',
  },
  itemBody: { flex: 1, gap: 3 },
  itemName: { fontSize: 14, fontWeight: '700', color: '#1A1A1A', marginTop: 4 },
  itemMeta: { fontSize: 12, color: '#6B6B6B' },
  itemMetaBold: { fontWeight: '700', color: '#1A1A1A' },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  price: { fontSize: 15, fontWeight: '800', color: '#1A1A1A' },
  mrp: { fontSize: 12, color: '#8A8A8A', textDecorationLine: 'line-through' },
  offReason: {
    fontSize: 12,
    color: '#B42318',
    fontWeight: '700',
    marginTop: 2,
  },

  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    gap: 14,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: TRY_COLORS.border,
    borderRadius: 8,
    marginRight: 'auto',
  },
  stepBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  stepQty: {
    minWidth: 22,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: '#1A1A1A',
  },
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  linkText: { fontSize: 12.5, fontWeight: '700', color: ECOM.ink },
  removeText: { color: '#D32F2F' },

  editor: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F0F0F0',
  },
  editorLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: ECOM.ink,
    marginBottom: 6,
  },
  editorGap: { marginTop: 10 },

  card: {
    borderWidth: 1,
    borderColor: '#ECECEC',
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1A1A1A',
    marginBottom: 10,
  },
  summaryHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  fieldLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#4A4A4A',
    marginBottom: 8,
  },
  fieldGap: { marginTop: 14 },
  addrLoading: { alignSelf: 'flex-start' },
  addressBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E6E6E6',
    borderRadius: 10,
    padding: 12,
  },
  addressName: { fontSize: 13, fontWeight: '700', color: '#1A1A1A' },
  addressLine: { fontSize: 12, color: '#6B6B6B', marginTop: 2 },
  changeText: { fontSize: 12.5, fontWeight: '700', color: TRY_COLORS.main },
  windowList: { gap: 8 },
  windowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#E6E6E6',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  windowRowOn: {
    borderColor: TRY_COLORS.main,
    backgroundColor: TRY_COLORS.soft,
  },
  windowText: { fontSize: 13, color: '#1A1A1A', fontWeight: '600' },
  windowRowOff: { backgroundColor: '#F7F7F7', borderColor: '#EEEEEE' },
  windowTextOff: { color: '#A0A0A0' },
  slotHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  slotHeadLabel: { marginBottom: 0 },
  slotRefresh: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  slotBoxOn: { borderColor: TRY_COLORS.main, backgroundColor: TRY_COLORS.soft },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 16,
    paddingTop: 16,
    maxHeight: '80%',
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: '#1A1A1A' },
  sheetActions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  sheetScroll: { flexGrow: 0, marginTop: 4 },
  sheetDone: { flex: 0, marginTop: 14 },
  slotLeft: { fontSize: 12, fontWeight: '700', color: '#067647' },
  slotLeftLow: { color: '#B54708' },
  slotLeftOff: { color: '#9A9A9A' },
  dayRow: { gap: 8, paddingVertical: 10 },
  dayChip: {
    borderWidth: 1,
    borderColor: '#E0E0E0',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 7,
    alignItems: 'center',
  },
  dayChipOn: { borderColor: TRY_COLORS.main, backgroundColor: TRY_COLORS.main },
  dayChipOff: { opacity: 0.6 },
  dayChipText: { fontSize: 12.5, fontWeight: '700', color: '#1A1A1A' },
  dayChipTextOn: { color: '#FFFFFF' },
  dayChipSub: { fontSize: 10, color: '#8A8A8A' },
  oneSellerBox: {
    backgroundColor: '#FFFAEB',
    borderWidth: 1,
    borderColor: '#FEDF89',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    gap: 10,
  },
  oneSellerHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  oneSellerText: {
    flex: 1,
    fontSize: 12.5,
    color: '#93370D',
    fontWeight: '600',
    lineHeight: 17,
  },
  oneSellerBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  keepBtn: {
    borderWidth: 1,
    borderColor: '#B54708',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    maxWidth: '100%',
  },
  keepBtnText: { fontSize: 12.5, fontWeight: '700', color: '#B54708' },
  noteInput: {
    borderWidth: 1,
    borderColor: '#E6E6E6',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 64,
    textAlignVertical: 'top',
    fontSize: 13,
    color: '#1A1A1A',
  },
  placeholderNote: { fontSize: 11.5, color: '#8A8A8A', marginTop: 10 },

  sumRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 4,
  },
  sumLabel: { flex: 1, fontSize: 13, color: '#6B6B6B' },
  sumValue: { fontSize: 13, fontWeight: '700', color: '#1A1A1A' },
  sumTotal: {
    borderTopWidth: 1,
    borderTopColor: '#F0F0F0',
    marginTop: 6,
    paddingTop: 10,
  },
  sumTotalLabel: { flex: 1, fontSize: 14, fontWeight: '700', color: '#1A1A1A' },
  sumTotalValue: { fontSize: 15, fontWeight: '800', color: '#1A1A1A' },

  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderColor: '#E0E0E0',
    elevation: 5,
  },
  footerBtns: { flexDirection: 'row', gap: 10 },
  blockerText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#B54708',
    textAlign: 'center',
    marginBottom: 8,
  },
  outlineBtn: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#D5D5D5',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
  },
  outlineBtnText: { fontSize: 13.5, fontWeight: '700', color: '#1A1A1A' },
  requestBtn: {
    flex: 1.3,
    flexDirection: 'row',
    gap: 6,
    backgroundColor: TRY_COLORS.main,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
  },
  requestBtnOff: { opacity: 0.5 },
  requestBtnText: { fontSize: 13.5, fontWeight: '700', color: '#FFFFFF' },
  primaryBtn: {
    backgroundColor: ECOM.primary,
    borderRadius: 8,
    paddingHorizontal: 28,
    paddingVertical: 12,
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
