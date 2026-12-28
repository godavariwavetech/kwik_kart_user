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
import { selectActiveContestId } from '../../../../store/slices/ecommerceSlice';
import { backToContest } from '../../../dress2impress/contestNav';
import { shallowEqual, useDispatch, useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import PremiumEmpty from '../../../../components/ui/PremiumEmpty';
import { ECOM } from '../../palette';
import { showToast, confirm } from '../../toast';
import { resolveImage } from '../../imageUrl';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import * as tryBuyApi from '../../../../api/endpoints/tryBuy';
import CartTypeSwitch from '../../components/CartTypeSwitch';
import { meetNote } from '../../meetLink';
import TryBuyVideoConferenceModal from '../../components/TryBuyVideoConferenceModal';
import {
  OptionChips,
  TRY_COLORS,
  TRY_LABEL,
  formatCharge,
} from '../../components/TryAtHomeCard';
import {
  lineIdOf,
  tryLinesOf,
  removeTryAtHomeItem,
  removeTryAtHomeLines,
  updateTryAtHomeQty,
  updateTryAtHomeVariant,
  toQuoteItems,
  TRY_AT_HOME_MAX_QTY,
} from '../../../../store/slices/tryAtHomeSlice';
import { dayLabel, SLOT_STATE_TEXT, SLOT_ERROR_CODES } from '../../tryBuySlots';
import { shareTryBuyInvite } from './sharedTryBuyUi';
import { addBookings } from '../../contestBookings';

// Slot picker sheet (2026-11-17, client mock): green accents, two-line day cards.
const SLOT_GREEN = '#4E7D5B';
const CART_GREEN = SLOT_GREEN;
const QTY_OPTIONS = Array.from({ length: TRY_AT_HOME_MAX_QTY }, (_, i) => ({
  key: i + 1,
  label: String(i + 1),
}));
const SLOT_OFF_TEXT = { full: 'Fully booked', closed: 'Booking closed' };
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Day card lines: "Tue" / "17 Nov"; today is "Today" / its date, or "Today" / "Closed"|"Full"
// when nothing is left to book.
const dayCardText = (day, today, open) => {
  const [y, m, d] = day.date.split('-').map(Number);
  const wd = SHORT_DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const dateText = `${d} ${SHORT_MONTHS[m - 1]}`;
  if (day.date === today)
    return ['Today', open ? dateText : day.slots.every(s => s.state === 'full') ? 'Full' : 'Closed'];
  return [wd, dateText];
};

const toMin = t => {
  const [h, mm] = String(t || '').split(':').map(Number);
  return Number.isFinite(h) ? h * 60 + (mm || 0) : null;
};

// "<Seller> delivers Try & Buy orders in 1-hour slots" -- the length is named only when every
// slot the server listed is the same length.
const slotSubtitle = (seller, data, label = 'Try & Buy') => {
  const who = seller || 'This seller';
  const lens = new Set();
  (data?.days || []).forEach(d =>
    d.slots.forEach(s => {
      const a = toMin(s.start_time);
      const b = toMin(s.end_time);
      if (a != null && b != null && b > a) lens.add(b - a);
    }),
  );
  if (lens.size !== 1) return `${who} delivers ${label} orders in these slots`;
  const len = [...lens][0];
  const text = len % 60 === 0 ? `${len / 60}-hour` : `${len}-minute`;
  return `${who} delivers ${label} orders in ${text} slots`;
};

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
  // Inside a store contest: that contest's own list (and no shared carts, which belong to normal shopping).
  const items = useSelector(tryLinesOf, shallowEqual);
  const contestId = useSelector(selectActiveContestId);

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
  const vcLinesRef = useRef([]); // cart lines already booked by the Video Conference flow
  const [note, setNote] = useState('');
  const [editingLine, setEditingLine] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [modeOpen, setModeOpen] = useState(false); // "Try at Home / Video Conference" popup
  const [vcOpen, setVcOpen] = useState(false); // video conference confirm / link modal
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

  // Booking details (client mock, 2026-11-17): MRP / discount from the server's quote lines.
  const totals = useMemo(() => {
    let mrp = 0;
    let count = 0;
    (quote?.sellers || []).forEach(s =>
      s.items.forEach(l => {
        if (!l.available) return;
        const unit = Number(l.mrp) > Number(l.price) ? Number(l.mrp) : Number(l.price);
        mrp += unit * l.qty;
        count += l.qty;
      }),
    );
    if (!quote) count = items.reduce((n, it) => n + it.quantity, 0);
    const value = Number(quote?.items_value) || 0;
    return { mrp, count, discount: Math.max(0, Math.round((mrp - value) * 100) / 100) };
  }, [quote, items]);

  // First open slot, for the slot box's "Next available: ..." line.
  const nextSlot = useMemo(() => {
    for (const d of slotData?.days || []) {
      const s = d.slots.find(x => x.state === 'available');
      if (s) return { date: d.date, label: s.label };
    }
    return null;
  }, [slotData]);

  const scrollRef = useRef(null);
  const detailsY = useRef(0);

  // Open shared Try & Buy bookings this person is in (2026-11-17) -- shown as a banner, so a
  // shared cart (where the owner's items now live) is always one tap away.
  const [openShares, setOpenShares] = useState([]);
  const loadShares = useCallback(
    () =>
      tryBuyApi
        .myShares()
        .then(r => setOpenShares(contestId ? [] : r.data.shares || []))
        .catch(() => {}),
    [contestId],
  );
  useFocusEffect(
    useCallback(() => {
      loadShares();
    }, [loadShares]),
  );

  // ONE Try & Buy cart (2026-11-18): sharing never moves the products out of this cart. The
  // open share this person owns for the cart's seller is shown INSIDE it -- friends' items as an
  // "Added by friends" section -- and "Confirm booking" books the share (everyone's items, one
  // booking). Shares the person is a guest in keep their banner (a friend's cart, not theirs).
  const ownShare = sellerId
    ? // A share made from a placed order (2026-11-18, source_request_id) is not this cart's share.
      openShares.find(s => s.is_owner && !s.source_request_id && String(s.vendor_id) === String(sellerId))
    : null;
  const ownShareId = ownShare?.id ?? null;
  const guestShares = openShares.filter(s => !s.is_owner);
  const [shareView, setShareView] = useState(null);
  const loadShareView = useCallback(() => {
    if (!ownShareId) {
      setShareView(null);
      return;
    }
    tryBuyApi
      .getShare(ownShareId)
      .then(r => setShareView(r.data))
      .catch(() => {});
  }, [ownShareId]);
  useFocusEffect(
    useCallback(() => {
      loadShareView();
    }, [loadShareView]),
  );
  const friends =
    shareView?.status === 'open'
      ? (shareView.members || []).filter(m => !m.is_you && m.items.length)
      : [];
  const friendItems = friends.flatMap(m =>
    m.items.map(it => ({ ...it, addedBy: (m.name || 'Friend').split(' ')[0] })),
  );
  const friendsCount = friendItems.reduce((n, it) => n + it.qty, 0);
  const friendsValue = friendItems.reduce(
    (n, it) => n + (it.available ? Number(it.line_value) || 0 : 0),
    0,
  );

  // The cart's items / slot / address / note copied into the owner's share (one open share per
  // owner + seller: createShare creates it, or refreshes it and replaces the owner's items).
  const syncShare = () =>
    tryBuyApi.createShare({
      items: toQuoteItems(items),
      ...(addressId ? { address_id: addressId } : {}),
      ...(slotPick ? { slot_id: slotPick.slot_id, slot_date: slotPick.date } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    });

  // While shared, friends see this cart's current products: a change here is copied to the
  // share shortly after.
  useEffect(() => {
    if (!ownShareId || !items.length) return undefined;
    const sent = toQuoteItems(items);
    const t = setTimeout(() => {
      tryBuyApi.createShare({ items: sent }).catch(() => {});
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownShareId, itemsKey]);

  // "Share Try & Buy" (2026-11-17; one cart 2026-11-18): the cart is copied to a shared booking on
  // the server (friends who open the link / enter the code add their own items there) and the
  // share sheet opens with the link + code. The products STAY in this cart, and the customer
  // stays here, until the booking is placed.
  const [sharing, setSharing] = useState(false);
  const me = useSelector(s => s.auth.user);
  const shareTryBuy = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      const r = await syncShare();
      const { code } = r.data;
      loadShares();
      await shareTryBuyInvite({
        code,
        ownerName: me?.name || null,
        storeName:
          sellerById[sellerId]?.vendor_name || groups[0]?.vendorName || 'the store',
        slotText: slotPick
          ? `${dayLabel(slotPick.date, slotData?.today)}, ${slotPick.label}`
          : null,
        fee: quote ? quote.delivery_total : null,
      }).catch(() => {});
    } catch (e) {
      showToast(e.message || 'Could not share');
    } finally {
      setSharing(false);
    }
  };

  const sharesBanner = guestShares.length ? (
    <View style={styles.cShareBanners}>
      {guestShares.map(s => (
        <TouchableOpacity
          key={String(s.id)}
          style={styles.cShareBanner}
          activeOpacity={0.85}
          onPress={() => navigation.navigate('SharedTryBuyCart', { shareId: s.id })}
        >
          <Icon name="people-outline" size={18} color={CART_GREEN} />
          <View style={styles.flex1}>
            <Text style={styles.cShareBannerTitle} numberOfLines={1}>
              {s.is_owner
                ? `Your shared ${label} · ${s.vendor_name}`
                : `${(s.owner_name || 'Friend').split(' ')[0]}'s shared ${label} · ${s.vendor_name}`}
            </Text>
            <Text style={styles.cShareBannerSub}>Open the shared cart</Text>
          </View>
          <Icon name="chevron-forward" size={16} color={CART_GREEN} />
        </TouchableOpacity>
      ))}
    </View>
  ) : null;

  const continueShopping = () =>
    backToContest(navigation) || navigation.navigate('Ecommerce', { screen: 'StoreHome' });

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
    setEditingLine(lineIdOf(it.productId, variantId, color, it.scope));
  };

  const pickAddress = () =>
    navigation.navigate('EcommerceAddresses', {
      selectMode: true,
      targetRoute: 'EcommerceTryAtHomeCart',
    });

  // meetLink: set by the Video Conference flow -- the booking is then placed with the call link in its note,
  // the cart is cleared later (finishVideoBooking) so the link sheet stays on screen, and no dialog is shown.
  // Returns true when the booking was placed.
  const submit = async (meetLink = null) => {
    if (!selectedAddress) { showToast('Choose a delivery address'); return false; }
    if (unavailable) { showToast('Remove the unavailable items first'); return false; }
    if (!slotPick) { showToast('Choose a delivery slot'); return false; }
    setSubmitting(true);
    const sentLines = items.map(it => it.lineId);
    // Lines added through a Fashion Contest's Try & Buy participation: one entry per product.
    const contestLines = items.filter(it => it.contest);
    const pick = slotPick;
    const sellerName = groups[0]?.vendorName || 'the seller';
    try {
      // Availability can change while the cart is open -- check the slot again first.
      const fresh = await loadSlots();
      if (fresh && findSlot(fresh, pick)?.state !== 'available') {
        showToast(
          'That slot is no longer available. Please choose another slot.',
        );
        return false;
      }
      let placed = null;
      const bookingNote = meetLink ? meetNote(meetLink, note.trim()) : note.trim();
      if (ownShareId) {
        // Shared: this cart's items, slot, address and note go into the share and the share is
        // booked -- one booking with the friends' items listed above, never a second one.
        await syncShare();
        await tryBuyApi.bookShare(ownShareId);
        setShareView(null);
        loadShares();
      } else {
        placed = await tryBuyApi.createRequest({
          items: toQuoteItems(items),
          address_id: addressId,
          slot_id: pick.slot_id,
          slot_date: pick.date,
          ...(contestLines.length ? { contest_id: contestLines[0].contest.id } : {}),
          ...(bookingNote ? { note: bookingNote } : {}),
        });
      }
      if (meetLink) {
        vcLinesRef.current = sentLines;
        return true;
      }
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
        }. The seller will accept it soon. No payment has been taken. You can find it in your orders.`,
        confirmText: 'View orders',
        cancelText: 'Close',
        accentColor: TRY_COLORS.main,
      }).then(go =>
        go ? navigation.navigate('EcommerceYourOrders') : null,
      );
      if (contestLines.length && placed?.data?.request_ids?.length) {
        // No contest entry yet: it is saved later, with the customer's name and photo, once the
        // product is delivered. Remember which booking is for which contest product, then show the
        // contest, where its progress is.
        const c = contestLines[0].contest;
        const bookings = [];
        contestLines.forEach(l => {
          if (!bookings.some(b => b.productId === l.productId))
            bookings.push({
              requestId: placed.data.request_ids[0],
              contestId: c.id,
              orgId: c.orgId,
              title: c.title,
              productId: l.productId,
              productName: l.name,
              vendorId: l.vendorId,
            });
        });
        await addBookings(bookings);
        navigation.navigate('UserFashionContestDetail', { orgId: c.orgId, id: c.id });
      }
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
      if (ownShareId) {
        loadShares(); // the share may have closed meanwhile
        loadShareView();
      }
    } finally {
      setSubmitting(false);
    }
    return false;
  };

  // Video Conference: the modal made the Meet link -> place the booking with it. Cart is cleared when the
  // link sheet is closed (it would otherwise unmount with the emptied cart).
  const bookWithVideoLink = link => submit(link);
  const finishVideoBooking = booked => {
    setVcOpen(false);
    if (!booked) return;
    dispatch(removeTryAtHomeLines(vcLinesRef.current));
    vcLinesRef.current = [];
    setNote('');
    setSlotPick(null);
    navigation.navigate('EcommerceTryBuyRequests'); // My bookings: shows the Join video call button
  };

  // Confirm booking -> pick how: Try at Home (the existing booking, unchanged) or a video call.
  const startTryAtHome = () => {
    setModeOpen(false);
    submit();
  };
  const startVideoConference = () => {
    setModeOpen(false);
    setVcOpen(true);
  };

  const header = (
    <>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
        >
          <Icon name="arrow-back" size={20} color="#2B1A1F" />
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
        {sharesBanner}
        <PremiumEmpty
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

      {/* Try & Buy cart layout (client mock, 2026-11-17) */}
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.cScroll}
      >
        {sharesBanner}
        {quoteError ? (
          <TouchableOpacity
            style={[styles.errorBanner, styles.cBannerGap]}
            onPress={refreshQuote}
            activeOpacity={0.85}
          >
            <Icon name="alert-circle-outline" size={16} color="#B3402F" />
            <Text style={styles.errorText}>{quoteError}. Tap to retry.</Text>
          </TouchableOpacity>
        ) : null}
        {unavailable ? (
          <View style={[styles.errorBanner, styles.cBannerGap]}>
            <Icon name="alert-circle-outline" size={16} color="#B3402F" />
            <Text style={styles.errorText}>
              {unavailable} {unavailable === 1 ? 'item is' : 'items are'} no
              longer available for {label}. Remove{' '}
              {unavailable === 1 ? 'it' : 'them'} to continue.
            </Text>
          </View>
        ) : null}

        {groups.length > 1 ? (
          <View style={[styles.oneSellerBox, styles.cBannerGap]}>
            <View style={styles.oneSellerHead}>
              <Icon name="storefront-outline" size={16} color="#8C5A69" />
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
          const sellerName = seller?.vendor_name || g.vendorName;
          const count = g.items.reduce((n, it) => n + it.quantity, 0);
          return (
            <View key={String(g.vendorId)} style={styles.cSection}>
              <View style={styles.cSellerHead}>
                <MaterialCommunityIcons
                  name="storefront-outline"
                  size={18}
                  color={CART_GREEN}
                />
                <Text style={styles.cSellerName} numberOfLines={1}>
                  {sellerName} · {count} {count === 1 ? 'item' : 'items'}
                </Text>
                {seller ? (
                  <Text style={styles.cSellerFee}>
                    Trial fee {formatCharge(seller.delivery_charge)}
                  </Text>
                ) : null}
              </View>

              {g.items.map((it, idx) => {
                const live = lineByKey[it.lineId];
                const isOff = live && !live.available;
                const price = live ? live.price : it.price;
                const mrp = live ? live.mrp : it.mrp;
                const off =
                  mrp && Number(mrp) > Number(price)
                    ? Math.round(((Number(mrp) - Number(price)) / Number(mrp)) * 100)
                    : 0;
                const editing = editingLine === it.lineId;
                const canSize = it.sizeOptions.length > 1;
                const sizeName = live?.variant_name || it.variantName;
                const brand = it.brand || live?.brand;
                return (
                  <View
                    key={it.lineId}
                    style={[styles.cItem, idx > 0 && styles.cItemDivider]}
                  >
                    <View style={styles.cItemRow}>
                      <Image
                        source={{
                          uri: resolveImage(live?.image_url || it.image),
                        }}
                        style={[styles.cItemImage, isOff && styles.dim]}
                      />
                      <View style={styles.cItemBody}>
                        <View style={styles.cItemTop}>
                          <Text style={styles.cBrand} numberOfLines={1}>
                            {brand
                              ? String(brand).toUpperCase()
                              : live?.name || it.name}
                          </Text>
                          <TouchableOpacity
                            onPress={() => remove(it)}
                            hitSlop={10}
                            accessibilityLabel="Remove item"
                          >
                            <Icon name="close" size={18} color="#7D6F70" />
                          </TouchableOpacity>
                        </View>
                        {brand ? (
                          <Text style={styles.cName} numberOfLines={1}>
                            {live?.name || it.name}
                          </Text>
                        ) : null}
                        <Text style={styles.cSoldBy} numberOfLines={1}>
                          Sold by: {sellerName}
                          {it.color ? ` · ${it.color}` : ''}
                        </Text>

                        <View style={styles.cPills}>
                          {sizeName || canSize ? (
                            <TouchableOpacity
                              style={styles.cPill}
                              activeOpacity={0.8}
                              disabled={!canSize && it.colors.length <= 1}
                              onPress={() =>
                                setEditingLine(editing ? null : it.lineId)
                              }
                            >
                              <Text style={styles.cPillText}>
                                Size: {sizeName || '-'}
                              </Text>
                              {canSize || it.colors.length > 1 ? (
                                <Icon name="chevron-down" size={13} color="#2B1A1F" />
                              ) : null}
                            </TouchableOpacity>
                          ) : null}
                          <TouchableOpacity
                            style={styles.cPill}
                            activeOpacity={0.8}
                            onPress={() =>
                              setEditingLine(editing ? null : it.lineId)
                            }
                          >
                            <Text style={styles.cPillText}>
                              Qty: {it.quantity}
                            </Text>
                            <Icon name="chevron-down" size={13} color="#2B1A1F" />
                          </TouchableOpacity>
                        </View>

                        <View style={styles.cPriceRow}>
                          <Text style={styles.cPrice}>₹{money(price)}</Text>
                          {off > 0 ? (
                            <Text style={styles.cMrp}>₹{money(mrp)}</Text>
                          ) : null}
                          {off > 0 ? (
                            <Text style={styles.cOff}>{off}% off</Text>
                          ) : null}
                        </View>
                        {isOff ? (
                          <Text style={styles.offReason}>{live.reason}</Text>
                        ) : (
                          <View style={styles.cTrialRow}>
                            <Icon name="home" size={12} color={CART_GREEN} />
                            <Text style={styles.cTrialText}>
                              Home trial · pay after you try
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>

                    {editing ? (
                      <View style={styles.editor}>
                        {canSize ? (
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
                                canSize && styles.editorGap,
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
                        <Text
                          style={[
                            styles.editorLabel,
                            (canSize || it.colors.length > 1) &&
                              styles.editorGap,
                          ]}
                        >
                          Quantity
                        </Text>
                        <OptionChips
                          compact
                          options={QTY_OPTIONS}
                          value={it.quantity}
                          onChange={q => setQty(it, q)}
                        />
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          );
        })}

        {/* Shared (2026-11-18): what friends added through the share link, in this same cart.
            Each friend changes their own items; they are booked together with the products above. */}
        {friendItems.length ? (
          <View style={styles.cSection}>
            <View style={styles.cSellerHead}>
              <Icon name="people-outline" size={18} color={CART_GREEN} />
              <Text style={styles.cSellerName} numberOfLines={1}>
                Added by friends · {friendsCount}{' '}
                {friendsCount === 1 ? 'item' : 'items'}
              </Text>
            </View>
            {friendItems.map((it, idx) => (
              <View
                key={`f${it.id}`}
                style={[styles.cItem, idx > 0 && styles.cItemDivider]}
              >
                <View style={styles.cItemRow}>
                  <Image
                    source={{ uri: resolveImage(it.image_url) }}
                    style={[styles.cItemImage, !it.available && styles.dim]}
                  />
                  <View style={styles.cItemBody}>
                    <Text style={styles.cBrand} numberOfLines={1}>
                      {it.brand ? String(it.brand).toUpperCase() : it.name}
                    </Text>
                    {it.brand ? (
                      <Text style={styles.cName} numberOfLines={1}>
                        {it.name}
                      </Text>
                    ) : null}
                    <Text style={styles.cSoldBy} numberOfLines={1}>
                      {[
                        `Added by ${it.addedBy}`,
                        it.variant_name && `Size ${it.variant_name}`,
                        it.color,
                        `Qty ${it.qty}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                    <View style={styles.cPriceRow}>
                      <Text style={styles.cPrice}>₹{money(it.price)}</Text>
                    </View>
                    {!it.available ? (
                      <Text style={styles.offReason}>
                        {it.reason || 'No longer available'}
                      </Text>
                    ) : null}
                  </View>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {/* Try together (client mock, 2026-11-17): invite friends & family over the share sheet */}
        {sellerId ? (
          <View style={styles.cSection}>
            <View style={styles.cShareCard}>
              <View style={styles.cShareIcon}>
                <Icon name="people-outline" size={20} color={CART_GREEN} />
              </View>
              <View style={styles.flex1}>
                <Text style={styles.cShareTitle}>
                  Try together with friends & family
                </Text>
                <Text style={styles.cShareSub}>
                  Invite them to add {label} items from{' '}
                  {sellerById[sellerId]?.vendor_name || groups[0].vendorName} to
                  this booking.
                </Text>
                {quote ? (
                  <View style={styles.cShareFeeRow}>
                    <MaterialCommunityIcons
                      name="truck-outline"
                      size={14}
                      color={CART_GREEN}
                    />
                    <Text style={styles.cShareFee}>
                      One delivery charge for everyone ·{' '}
                      {formatCharge(quote.delivery_total)}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
            <TouchableOpacity
              style={styles.cShareBtn}
              activeOpacity={0.9}
              onPress={shareTryBuy}
              disabled={sharing}
            >
              {sharing ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.cShareBtnText}>Share {label}</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Slot, address, note */}
        <View style={styles.cSection}>
          {sellerId ? (
            <>
              <Text style={styles.cSectionTitle}>
                Delivery slot
              </Text>
              <TouchableOpacity
                style={[styles.cBox, styles.cSlotBox]}
                activeOpacity={0.85}
                onPress={openSlots}
              >
                <Icon name="time-outline" size={20} color={CART_GREEN} />
                <View style={styles.flex1}>
                  {slotPick ? (
                    <>
                      <Text style={styles.cBoxTitle}>
                        {dayLabel(slotPick.date, slotData?.today)},{' '}
                        {slotPick.label}
                      </Text>
                      <Text style={styles.cBoxSub}>Delivery slot selected</Text>
                    </>
                  ) : (
                    <>
                      <Text style={styles.cBoxTitle}>Choose a delivery slot</Text>
                      <Text style={styles.cBoxSub}>
                        {slotsError
                          ? 'Could not load slots. Tap to retry.'
                          : slotData === null
                          ? 'Loading slots…'
                          : nextSlot
                          ? `Next available: ${dayLabel(
                              nextSlot.date,
                              slotData.today,
                            ).toLowerCase()}, ${nextSlot.label}`
                          : 'No delivery slots open right now'}
                      </Text>
                    </>
                  )}
                </View>
                <Text style={styles.cBoxAction}>
                  {slotPick ? 'Change' : 'Choose'}
                </Text>
              </TouchableOpacity>
            </>
          ) : null}

          <Text style={[styles.cSectionTitle, sellerId && styles.cTitleGap]}>
            Delivery address
          </Text>
          {addresses === null ? (
            <ActivityIndicator color={CART_GREEN} style={styles.addrLoading} />
          ) : (
            <TouchableOpacity
              style={styles.cBox}
              activeOpacity={0.85}
              onPress={pickAddress}
            >
              <Icon
                name={selectedAddress ? 'location-outline' : 'add-circle-outline'}
                size={20}
                color={CART_GREEN}
              />
              <View style={styles.flex1}>
                {selectedAddress ? (
                  <>
                    <Text style={styles.cBoxTitle}>
                      {selectedAddress.label ? `${selectedAddress.label} · ` : ''}
                      {selectedAddress.contact_name}
                    </Text>
                    <Text style={styles.cBoxSub} numberOfLines={2}>
                      {[
                        selectedAddress.house_no,
                        selectedAddress.address_line,
                        selectedAddress.city,
                        selectedAddress.pincode,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </Text>
                  </>
                ) : (
                  <Text style={styles.cBoxTitle}>Add a delivery address</Text>
                )}
              </View>
              <Text style={styles.cBoxAction}>
                {selectedAddress ? 'Change' : 'Add'}
              </Text>
            </TouchableOpacity>
          )}

          <Text style={[styles.cSectionTitle, styles.cTitleGap]}>
            Note for the seller (optional)
          </Text>
          <TextInput
            style={styles.cNote}
            value={note}
            onChangeText={setNote}
            placeholder="e.g. Please call before arriving"
            placeholderTextColor="#B3A6A1"
            multiline
            maxLength={300}
          />
        </View>

        {/* Booking details */}
        <View
          style={styles.cSection}
          onLayout={e => {
            detailsY.current = e.nativeEvent.layout.y;
          }}
        >
          <View style={styles.cDetailsHead}>
            <Text style={styles.cDetailsTitle}>
              BOOKING DETAILS ({totals.count + friendsCount}{' '}
              {totals.count + friendsCount === 1 ? 'ITEM' : 'ITEMS'})
            </Text>
            {quoting ? (
              <ActivityIndicator size="small" color={CART_GREEN} />
            ) : null}
          </View>
          {quote ? (
            <>
              <View style={styles.cRow}>
                <Text style={styles.cRowLabel}>Total MRP</Text>
                <Text style={styles.cRowValue}>₹{money(totals.mrp)}</Text>
              </View>
              {totals.discount > 0 ? (
                <View style={styles.cRow}>
                  <Text style={styles.cRowLabel}>Discount on MRP</Text>
                  <Text style={[styles.cRowValue, styles.cGreen]}>
                    −₹{money(totals.discount)}
                  </Text>
                </View>
              ) : null}
              <View style={styles.cRow}>
                <Text style={styles.cRowLabel}>Items value (pay after trial)</Text>
                <Text style={styles.cRowValue}>₹{money(quote.items_value)}</Text>
              </View>
              {friendsCount ? (
                <View style={styles.cRow}>
                  <Text style={styles.cRowLabel}>
                    Friends' items value ({friendsCount})
                  </Text>
                  <Text style={styles.cRowValue}>₹{money(friendsValue)}</Text>
                </View>
              ) : null}
              <View style={styles.cRow}>
                <Text style={styles.cRowLabel}>{label} delivery fee</Text>
                <Text style={styles.cRowValue}>
                  {formatCharge(quote.delivery_total)}
                </Text>
              </View>
              <View style={[styles.cRow, styles.cPayRow]}>
                <Text style={styles.cPayLabel}>To pay</Text>
                <Text style={styles.cPayValue}>
                  {formatCharge(quote.delivery_total)}
                </Text>
              </View>
              <View style={styles.cInfo}>
                <Icon
                  name="information-circle-outline"
                  size={16}
                  color="#7D6F70"
                />
                <Text style={styles.cInfoText}>
                  Only the {formatCharge(quote.delivery_total)} fee is charged (paid on
                  delivery). You pay for items after the trial, only for what you
                  keep.
                </Text>
              </View>
            </>
          ) : quoteError ? null : (
            <Text style={styles.placeholderNote}>Loading prices…</Text>
          )}
        </View>
      </ScrollView>

      <View
        style={[styles.cFooter, { paddingBottom: Math.max(insets.bottom, 12) }]}
      >
        {blocker ? <Text style={styles.blockerText}>{blocker}</Text> : null}
        <View style={styles.cFooterRow}>
          <View>
            <Text style={styles.cFooterAmount}>
              {quote ? formatCharge(quote.delivery_total) : '—'}
            </Text>
            <TouchableOpacity
              hitSlop={8}
              onPress={() =>
                scrollRef.current?.scrollTo({ y: detailsY.current, animated: true })
              }
            >
              <Text style={styles.cFooterLink}>View details</Text>
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={[styles.cConfirm, !canRequest && styles.requestBtnOff]}
            activeOpacity={0.9}
            onPress={() => setModeOpen(true)}
            disabled={!canRequest}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.cConfirmText}>Confirm booking</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
      <TryBuyVideoConferenceModal
        visible={vcOpen}
        onClose={finishVideoBooking}
        onBook={bookWithVideoLink}
        vendorId={sellerId}
        sellerName={groups[0]?.vendorName || 'the seller'}
        slot={slotPick}
        today={slotData?.today}
        productNames={[...new Set(items.map(it => it.name).filter(Boolean))]}
        email={me?.email}
        bottomInset={insets.bottom}
      />
      <Modal
        visible={modeOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModeOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setModeOpen(false)} />
        <View
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}
        >
          <View style={styles.sheetGrabber} />
          <View style={styles.slotHead}>
            <View style={styles.flex1}>
              <Text style={styles.sheetTitle}>How would you like to try?</Text>
              <Text style={styles.sheetSub}>
                {slotPick
                  ? `${dayLabel(slotPick.date, slotData?.today)}, ${slotPick.label}`
                  : 'Choose one to continue'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setModeOpen(false)}
              hitSlop={8}
              accessibilityLabel="Close"
            >
              <Icon name="close" size={24} color="#2B1A1F" />
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={styles.modeCard}
            activeOpacity={0.85}
            onPress={startTryAtHome}
          >
            <View style={styles.modeIcon}>
              <Icon name="home-outline" size={22} color={TRY_COLORS.main} />
            </View>
            <View style={styles.flex1}>
              <Text style={styles.modeTitle}>Try at Home</Text>
              <Text style={styles.modeSub}>
                The seller brings the items to your address in this slot.
              </Text>
            </View>
            <Icon name="chevron-forward" size={18} color="#7D6F70" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.modeCard}
            activeOpacity={0.85}
            onPress={startVideoConference}
          >
            <View style={styles.modeIcon}>
              <Icon name="videocam-outline" size={22} color={TRY_COLORS.main} />
            </View>
            <View style={styles.flex1}>
              <Text style={styles.modeTitle}>Video Conference</Text>
              <Text style={styles.modeSub}>
                See the items live with the seller on a video call.
              </Text>
            </View>
            <Icon name="chevron-forward" size={18} color="#7D6F70" />
          </TouchableOpacity>
        </View>
      </Modal>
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
          <View style={styles.sheetGrabber} />
          <View style={styles.slotHead}>
            <View style={styles.flex1}>
              <Text style={styles.sheetTitle}>Choose a delivery slot</Text>
              <Text style={styles.sheetSub} numberOfLines={2}>
                {slotSubtitle(groups[0]?.vendorName, slotData, label)}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setSlotsOpen(false)}
              hitSlop={8}
              accessibilityLabel="Close"
            >
              <Icon name="close" size={24} color="#2B1A1F" />
            </TouchableOpacity>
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
                <Icon name="alert-circle-outline" size={16} color="#B3402F" />
                <Text style={styles.errorText}>
                  {slotsError}. Tap to retry.
                </Text>
              </TouchableOpacity>
            ) : slotData === null ? (
              <ActivityIndicator
                color={SLOT_GREEN}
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
                    const [top, bottom] = dayCardText(d, slotData.today, open);
                    return (
                      <TouchableOpacity
                        key={d.date}
                        style={[
                          styles.dayCard,
                          on && styles.dayCardOn,
                          !open && !on && styles.dayCardOff,
                        ]}
                        activeOpacity={0.85}
                        onPress={() => setSlotDate(d.date)}
                        accessibilityState={{ selected: on }}
                      >
                        <Text
                          style={[
                            styles.dayCardTop,
                            !open && styles.dayCardTextOff,
                            on && styles.dayCardTextOn,
                          ]}
                        >
                          {top}
                        </Text>
                        <Text
                          style={[
                            styles.dayCardBottom,
                            !open && styles.dayCardTextOff,
                            on && styles.dayCardTextOn,
                          ]}
                        >
                          {bottom}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                <Text style={styles.slotsLabel}>Available slots</Text>
                <View style={styles.windowList}>
                  {(
                    slotData.days.find(d => d.date === slotDate)?.slots || []
                  ).map(s => {
                    const on =
                      slotPick?.slot_id === s.slot_id &&
                      slotPick?.date === slotDate;
                    const ok = s.state === 'available';
                    const low = ok && s.remaining <= 2;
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
                            start_time: s.start_time,
                            end_time: s.end_time,
                          })
                        }
                        accessibilityState={{ selected: on, disabled: !ok }}
                      >
                        <Icon
                          name={on ? 'radio-button-on' : 'radio-button-off'}
                          size={20}
                          color={on ? SLOT_GREEN : ok ? '#B3A6A1' : '#B3A6A1'}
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
                            low && styles.slotLeftLow,
                            !ok && styles.slotLeftOff,
                          ]}
                        >
                          {ok
                            ? low
                              ? `Only ${s.remaining} left`
                              : `${s.remaining} left`
                            : SLOT_OFF_TEXT[s.state] ||
                              SLOT_STATE_TEXT[s.state] ||
                              'Unavailable'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}
          </ScrollView>
          <TouchableOpacity
            style={[styles.slotConfirm, !slotPick && styles.requestBtnOff]}
            activeOpacity={0.9}
            disabled={!slotPick}
            onPress={() => setSlotsOpen(false)}
          >
            <Text style={styles.slotConfirmText}>
              {slotPick ? 'Confirm slot' : 'Pick a slot'}
            </Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4ECDF' },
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
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#EADFD0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerTitle: { flex: 1, fontSize: 16, fontWeight: '600', color: '#2B1A1F' },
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
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  infoText: { flex: 1, fontSize: 12, color: '#7D6F70', lineHeight: 17 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F8E9E6',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: '#B3402F',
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
    borderColor: '#EADFD0',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    backgroundColor: '#FFFFFF',
  },
  itemCardOff: { borderColor: '#B3402F', backgroundColor: '#F8E9E6' },
  dim: { opacity: 0.5 },
  itemRow: { flexDirection: 'row', gap: 12 },
  itemImage: {
    width: 84,
    height: 100,
    borderRadius: 12,
    backgroundColor: '#EADFD0',
  },
  itemBody: { flex: 1, gap: 3 },
  itemName: { fontSize: 14, fontWeight: '700', color: '#2B1A1F', marginTop: 4 },
  itemMeta: { fontSize: 12, color: '#7D6F70' },
  itemMetaBold: { fontWeight: '700', color: '#2B1A1F' },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  price: { fontSize: 15, fontWeight: '700', color: '#2B1A1F' },
  mrp: { fontSize: 12, color: '#7D6F70', textDecorationLine: 'line-through' },
  offReason: {
    fontSize: 12,
    color: '#B3402F',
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
    color: '#2B1A1F',
  },
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  linkText: { fontSize: 12.5, fontWeight: '700', color: ECOM.ink },
  removeText: { color: '#B3402F' },

  editor: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#EEE4D6',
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
    borderColor: '#EADFD0',
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2B1A1F',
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
    color: '#2B1A1F',
    marginBottom: 8,
  },
  fieldGap: { marginTop: 14 },
  addrLoading: { alignSelf: 'flex-start' },
  addressBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#EADFD0',
    borderRadius: 12,
    padding: 12,
  },
  addressName: { fontSize: 13, fontWeight: '700', color: '#2B1A1F' },
  addressLine: { fontSize: 12, color: '#7D6F70', marginTop: 2 },
  changeText: { fontSize: 12.5, fontWeight: '700', color: TRY_COLORS.main },
  // Slot picker sheet (restyled 2026-11-17 to the client's mock).
  windowList: { gap: 10 },
  windowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#EADFD0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
  },
  windowRowOn: {
    borderColor: SLOT_GREEN,
    borderWidth: 1.5,
    backgroundColor: '#EAF1EA',
  },
  windowText: { fontSize: 14, color: '#2B1A1F', fontWeight: '600' },
  windowRowOff: { backgroundColor: '#EEE4D6', borderColor: '#EADFD0' },
  windowTextOff: { color: '#B3A6A1' },
  slotHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  slotHeadLabel: { marginBottom: 0 },
  slotBoxOn: { borderColor: TRY_COLORS.main, backgroundColor: TRY_COLORS.soft },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 8,
    maxHeight: '85%',
  },
  sheetGrabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#EADFD0',
    marginBottom: 12,
  },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: '#2B1A1F' },
  modeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    marginTop: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: TRY_COLORS.border,
    backgroundColor: '#FFFFFF',
  },
  modeIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: TRY_COLORS.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeTitle: { fontSize: 15, fontWeight: '700', color: '#2B1A1F' },
  modeSub: { fontSize: 12, color: '#7D6F70', marginTop: 2, lineHeight: 16 },
  sheetSub: { fontSize: 12, color: '#7D6F70', marginTop: 3 },
  sheetScroll: { flexGrow: 0, marginTop: 6 },
  slotLeft: { fontSize: 12, fontWeight: '600', color: SLOT_GREEN },
  slotLeftLow: { color: '#8C5A69' },
  slotLeftOff: { color: '#B3A6A1', fontWeight: '500' },
  slotsLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2B1A1F',
    marginTop: 6,
    marginBottom: 10,
  },
  dayRow: { gap: 8, paddingVertical: 10 },
  dayCard: {
    minWidth: 58,
    borderWidth: 1,
    borderColor: '#EADFD0',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  dayCardOn: { borderColor: SLOT_GREEN, backgroundColor: SLOT_GREEN },
  dayCardOff: { backgroundColor: '#EEE4D6', borderColor: '#EADFD0' },
  dayCardTop: { fontSize: 12, color: '#7D6F70' },
  dayCardBottom: { fontSize: 13.5, fontWeight: '700', color: '#2B1A1F', marginTop: 2 },
  dayCardTextOn: { color: '#FFFFFF' },
  dayCardTextOff: { color: '#B3A6A1', fontWeight: '500' },
  slotConfirm: {
    marginTop: 16,
    backgroundColor: SLOT_GREEN,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  slotConfirmText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  oneSellerBox: {
    backgroundColor: '#F1E3E7',
    borderWidth: 1,
    borderColor: '#BD96A1',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    gap: 10,
  },
  oneSellerHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  oneSellerText: {
    flex: 1,
    fontSize: 12.5,
    color: '#8C5A69',
    fontWeight: '600',
    lineHeight: 17,
  },
  oneSellerBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  keepBtn: {
    borderWidth: 1,
    borderColor: '#8C5A69',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    maxWidth: '100%',
  },
  keepBtnText: { fontSize: 12.5, fontWeight: '700', color: '#8C5A69' },
  noteInput: {
    borderWidth: 1,
    borderColor: '#EADFD0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 64,
    textAlignVertical: 'top',
    fontSize: 13,
    color: '#2B1A1F',
  },
  placeholderNote: { fontSize: 11.5, color: '#7D6F70', marginTop: 10 },

  sumRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 4,
  },
  sumLabel: { flex: 1, fontSize: 13, color: '#7D6F70' },
  sumValue: { fontSize: 13, fontWeight: '700', color: '#2B1A1F' },
  sumTotal: {
    borderTopWidth: 1,
    borderTopColor: '#EEE4D6',
    marginTop: 6,
    paddingTop: 10,
  },
  sumTotalLabel: { flex: 1, fontSize: 14, fontWeight: '700', color: '#2B1A1F' },
  sumTotalValue: { fontSize: 15, fontWeight: '700', color: '#2B1A1F' },

  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderColor: '#EADFD0',
    elevation: 5,
  },
  footerBtns: { flexDirection: 'row', gap: 10 },
  blockerText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#8C5A69',
    textAlign: 'center',
    marginBottom: 8,
  },
  outlineBtn: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#B3A6A1',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
  },
  outlineBtnText: { fontSize: 13.5, fontWeight: '700', color: '#2B1A1F' },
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

  // Try & Buy cart layout (client mock, 2026-11-17).
  cScroll: { paddingBottom: 140, backgroundColor: '#EEE4D6' },
  cBannerGap: { marginHorizontal: 12, marginTop: 10, marginBottom: 0 },
  cSection: { backgroundColor: '#FFFFFF', paddingHorizontal: 14, paddingVertical: 14, marginTop: 8 },
  cSellerHead: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 10 },
  cSellerName: { flex: 1, fontSize: 14, fontWeight: '700', color: '#2B1A1F' },
  cSellerFee: { fontSize: 12, color: '#7D6F70' },
  cItem: { paddingVertical: 12 },
  cItemDivider: { borderTopWidth: 1, borderTopColor: '#EADFD0' },
  cItemRow: { flexDirection: 'row', gap: 12 },
  cItemImage: { width: 76, height: 96, borderRadius: 6, backgroundColor: '#EADFD0' },
  cItemBody: { flex: 1 },
  cItemTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cBrand: { flex: 1, fontSize: 14, fontWeight: '700', color: '#2B1A1F' },
  cName: { fontSize: 12.5, color: '#2B1A1F', marginTop: 2 },
  cSoldBy: { fontSize: 11.5, color: '#7D6F70', marginTop: 2 },
  cPills: { flexDirection: 'row', gap: 8, marginTop: 8 },
  cPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#EEE4D6',
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  cPillText: { fontSize: 12, fontWeight: '600', color: '#2B1A1F' },
  cPriceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 8 },
  cPrice: { fontSize: 15, fontWeight: '700', color: '#2B1A1F' },
  cMrp: { fontSize: 12, color: '#7D6F70', textDecorationLine: 'line-through' },
  cOff: { fontSize: 12, fontWeight: '700', color: CART_GREEN },
  cTrialRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  cTrialText: { fontSize: 11.5, fontWeight: '600', color: CART_GREEN },

  cShareBanners: { marginHorizontal: 12, marginTop: 10, gap: 8 },
  cShareBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#4E7D5B',
    backgroundColor: '#EAF1EA',
  },
  cShareBannerTitle: { fontSize: 13.5, fontWeight: '700', color: '#2B1A1F' },
  cShareBannerSub: { fontSize: 12, color: '#7D6F70', marginTop: 1 },
  cShareCard: {
    flexDirection: 'row',
    gap: 12,
    borderWidth: 1,
    borderColor: '#4E7D5B',
    backgroundColor: '#EAF1EA',
    borderRadius: 14,
    padding: 12,
  },
  cShareIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cShareTitle: { fontSize: 14, fontWeight: '700', color: '#2B1A1F' },
  cShareSub: { fontSize: 12, color: '#7D6F70', marginTop: 2, lineHeight: 16 },
  cShareFeeRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  cShareFee: { fontSize: 12, fontWeight: '700', color: CART_GREEN },
  cShareBtn: {
    marginTop: 12,
    height: 48,
    borderRadius: 12,
    backgroundColor: CART_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cShareBtnText: { fontSize: 15.5, fontWeight: '700', color: '#FFFFFF' },
  cSectionTitle: { fontSize: 14.5, fontWeight: '700', color: '#2B1A1F', marginBottom: 10 },
  cTitleGap: { marginTop: 18 },
  cBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#EADFD0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  cSlotBox: { borderColor: '#4E7D5B', backgroundColor: '#EAF1EA' },
  cBoxTitle: { fontSize: 13.5, fontWeight: '700', color: '#2B1A1F' },
  cBoxSub: { fontSize: 12, color: '#7D6F70', marginTop: 2 },
  cBoxAction: { fontSize: 13, fontWeight: '700', color: CART_GREEN },
  cNote: {
    minHeight: 64,
    borderWidth: 1,
    borderColor: '#EADFD0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#2B1A1F',
    textAlignVertical: 'top',
  },

  cDetailsHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  cDetailsTitle: { fontSize: 12, fontWeight: '700', color: '#7D6F70', letterSpacing: 0.5 },
  cRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 },
  cRowLabel: { flex: 1, fontSize: 13, color: '#2B1A1F' },
  cRowValue: { fontSize: 13, fontWeight: '600', color: '#2B1A1F' },
  cGreen: { color: CART_GREEN },
  cPayRow: { borderTopWidth: 1, borderTopColor: '#EADFD0', marginTop: 6, paddingTop: 12 },
  cPayLabel: { fontSize: 15, fontWeight: '700', color: '#2B1A1F' },
  cPayValue: { fontSize: 15, fontWeight: '700', color: '#2B1A1F' },
  cInfo: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#EEE4D6',
    borderRadius: 8,
    padding: 10,
    marginTop: 10,
  },
  cInfoText: { flex: 1, fontSize: 12, color: '#7D6F70', lineHeight: 17 },

  cFooter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EADFD0',
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  cFooterRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  cFooterAmount: { fontSize: 17, fontWeight: '700', color: '#2B1A1F' },
  cFooterLink: { fontSize: 12.5, fontWeight: '700', color: CART_GREEN, marginTop: 1 },
  cConfirm: {
    flex: 1,
    height: 50,
    borderRadius: 12,
    backgroundColor: CART_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cConfirmText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
});
