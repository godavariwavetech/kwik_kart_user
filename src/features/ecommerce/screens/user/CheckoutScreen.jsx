import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  StatusBar,
  Modal,
  Pressable,
  ActivityIndicator,
  Switch,
  Platform,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { backToContest } from '../../../dress2impress/contestNav';
import { useDispatch, useSelector } from 'react-redux';
import RazorpayCheckout from 'react-native-razorpay';
import Icon from 'react-native-vector-icons/Ionicons';
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { showToast, confirm } from '../../toast';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import * as rentalApi from '../../../../api/endpoints/rental';
import * as packagesApi from '../../../../api/endpoints/packages';
import { formatRupees, tenureLabel, RENT_LABEL } from '../../components/RentSelectSheet';
import * as paymentsApi from '../../../../api/endpoints/payments';
import { getOrg } from '../../../../api/endpoints/orgs';
import { fetchCart, updateCartItemThunk, removeCartItemThunk, setCartAddressId, selectShopOrgId } from '../../../../store/slices/ecommerceSlice';
import NotServiceableBadge, { isNotServiceable } from '../../components/NotServiceableBadge';
import StoreClosedNotice from '../../components/StoreClosedNotice';

import { placeEcommerceOrder } from '../../checkoutFlow';
import { placeRentOnlineOrder } from '../../rentAutoPayFlow';
import { ECOM } from '../../palette';
import ExhibitionTabBar from '../../components/ExhibitionTabBar';
import { SuccessBurst, Confetti, Reveal } from '../../components/OrderPlacedAnimation';
import { CheckoutSkeleton } from '../../components/StoreSkeletons';
import CartTypeSwitch, { useTryBuyOnly } from '../../components/CartTypeSwitch';
import DeliverySlotSheet from '../../components/DeliverySlotSheet';
import * as deliverySlotsApi from '../../../../api/endpoints/deliverySlots';
import { dayLabel } from '../../tryBuySlots';
import { COVERAGE_INDIA, expectedDateText } from '../../deliveryCoverage';

import { resolveImage } from '../../imageUrl';

// ₹ amounts: whole rupees without decimals (₹450), otherwise two places (₹449.50).
const money = (n) => {
  const v = Math.round(Number(n || 0) * 100) / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
};

// The only place "can't be delivered" is shown (2026-10-24): judged against the delivery address
// chosen here, never while browsing.
// Rent: most of one item per order line (server: utils/rental.js MAX_QTY).
const RENT_MAX_QTY = 5;

const NOT_DELIVERABLE ='Not deliverable to the selected delivery address. Please change the address.';

const COLORS = {
  primaryGreen: ECOM.primary,
  lightGreenBg: '#F3E6EA',
  textDark: '#2B1A1F',
  textLight: '#7D6F70',
  border: '#EADFD0',
  background: '#F4ECDF',
  blueText: '#641E32',
  redBorder: '#B3402F',
};

// Package buy quote (POST /ecommerce/packages/:id/quote, mode 'buy') in the package checkout's
// shape: one seller whose lines are the package's items -- so the package card, address and
// footer read it exactly as they read a package rent quote.
function buyQuoteAsCheckout(q) {
  const items = (q?.items || []).map((it) => ({
    key: `pkg${it.item_id}`,
    product_id: it.product_id,
    variant_id: it.variant_id,
    name: it.product_name,
    variant_name: it.variant_name,
    image_url: it.image_url,
    qty: it.quantity,
    available: true,
  }));
  const individual = Number(q?.individual_total) || 0;
  const price = Number(q?.items_total) || 0;
  return {
    label: 'Buy',
    package: { id: q?.package_id, name: q?.name },
    individual_total: individual,
    items_total: price,
    savings: Math.max(0, Math.round((individual - price) * 100) / 100),
    pay_now: q?.pay_now,
    sellers: [
      {
        vendor_id: q?.vendor_id || null,
        vendor_name: q?.vendor_name || null,
        delivery_coverage: q?.delivery_coverage || null,
        items,
        delivery_charge: q?.delivery_charge || 0,
        pay_now: q?.pay_now,
        discount: q?.discount || 0,
        coupon: q?.coupon || null,
        coupons: q?.coupons || [],
      },
    ],
  };
}

export default function CheckoutScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const { cart, cartOrgId, cartStatus } = useSelector((s) => s.ecommerce);
  // Rent (2026-12-16, Furniture; one checkout for Buy and Rent since 2026-12-10): the product
  // page's Rent sheet opens this same screen with route.params.rent = { productId, variantId,
  // tenureMonths }. In rent mode the item and every amount come from the server's rent quote
  // (POST /ecommerce/rent/quote, re-run when the address changes) and the order goes to
  // POST /ecommerce/rent/orders (cash on delivery). The normal cart, its coupons, slots, wallet
  // and online payment are not used -- and the Buy flow below is unchanged.
  const rentParams = route?.params?.rent || null;
  // Furniture rental package (2026-12-23): the package page's Rent Now opens this same rent
  // checkout with route.params.pkgRent = { packageId, name, tenureMonths, replacements }. It is
  // rent mode in every way (address, delivery slot, seller coupon, cash on delivery); only the
  // quote and the order go to the package endpoints, which price the package with the customer's
  // replacements and return the rent quote's own shape. Without pkgRent nothing here changes.
  // Buy a Furniture package (2026-12-11): the package page's Buy opens this same package checkout
  // with route.params.pkgBuy = { packageId, name } -- address, seller coupon, delivery slot, cash on
  // delivery, the package as the store built it (POST /ecommerce/packages/:id/quote|orders, mode
  // 'buy'). Without pkgBuy nothing here changes.
  const pkgBuyParams = route?.params?.pkgRent ? null : route?.params?.pkgBuy || null;
  const isPkgBuy = !!pkgBuyParams?.packageId;
  const pkgParams = route?.params?.pkgRent || pkgBuyParams;
  const isPackage = (!!pkgParams?.packageId && !!pkgParams?.tenureMonths) || isPkgBuy;
  const isRent = (!!rentParams?.productId && !!rentParams?.tenureMonths) || isPackage;
  // A shared Try & Buy guest has no normal cart in this store (2026-11-17): straight to Try & Buy.
  const tryBuyOnly = useTryBuyOnly();
  useEffect(() => {
    if (tryBuyOnly && !isRent) navigation.replace('EcommerceTryAtHomeCart');
  }, [tryBuyOnly, isRent, navigation]);
  // The cart (and with it serviceability for the chosen address and each item's stock) is being
  // re-checked with the server -- after load, an address change or a quantity change.
  const checking = cartStatus === 'loading';
  const activeOrgId = useSelector(selectShopOrgId); // the contest's store while inside a store contest

  const [slots, setSlots] = useState([]);
  const [selectedSlotId, setSelectedSlotId] = useState(null);
  const [instruction, setInstruction] = useState('');
  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState(route?.params?.selectedAddressId || null);
  // The "Have a coupon?" box: a seller's code goes to that seller, anything else is tried as a
  // platform coupon (whole checkout, unchanged).
  const [couponCode, setCouponCode] = useState('');
  const [platformCode, setPlatformCode] = useState(null);
  // Seller coupons (2026-11-19): { [vendor_id]: code }, one per seller. Kept while this screen is
  // up; every amount comes from the server's preview of the cart, never worked out here.
  const [sellerCodes, setSellerCodes] = useState({});
  const [quote, setQuote] = useState(null);
  const [cartCoupons, setCartCoupons] = useState(null); // GET /ecommerce/cart/coupons -> sellers
  const [couponSheetVendor, setCouponSheetVendor] = useState(null);
  const [sheetCode, setSheetCode] = useState('');
  const quoteSeq = useRef(0);
  const [paymentMethod, setPaymentMethod] = useState('cod');
  // Wallet coins (2026-10-22): credited when a store cut an order the buyer had paid for, usable
  // at any store. The server decides how much is actually used; this mirrors it for the bill.
  const [wallet, setWallet] = useState(null);
  const [useWallet, setUseWallet] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false); // "Place this order?" before it is actually placed
  // Set once an order is placed -- drives the success modal.
  const [placedOrder, setPlacedOrder] = useState(null);

  // Super Admin-controlled Supermart access + COD/Online Payment toggles (org_platform_modules_t
  // / org_supermart_settings_t, see uapi orgsModel.getOrgById). Fails open on a fetch error
  // (network hiccup) since the backend re-validates every one of these on placeOrder regardless
  // — this is only for a responsive checkout UI, not the authoritative gate.
  const [supermart, setSupermart] = useState(null);
  const [supermartLoading, setSupermartLoading] = useState(true);

  useEffect(() => {
    if (!activeOrgId) {
      setSupermartLoading(false);
      return;
    }
    setSupermartLoading(true);
    getOrg(activeOrgId)
      .then((res) => {
        const s = res.data?.org?.supermart || { access_enabled: true, cod_enabled: true, online_payment_enabled: false };
        setSupermart(s);
        setPaymentMethod((prev) => {
          if (prev === 'cod' && s.cod_enabled) return prev;
          if (prev === 'online' && s.online_payment_enabled) return prev;
          if (s.cod_enabled) return 'cod';
          if (s.online_payment_enabled) return 'online';
          return prev;
        });
      })
      .catch(() => setSupermart({ access_enabled: true, cod_enabled: true, online_payment_enabled: false }))
      .finally(() => setSupermartLoading(false));
  }, [activeOrgId]);

  // Serviceability (2026-10-03): the cart is judged against the chosen delivery address while
  // this screen is up (fetchCart sends it as address_id), and back to the browsing location after.
  useFocusEffect(
    useCallback(() => {
      if (isRent) return undefined; // rent mode never reads or changes the cart
      dispatch(setCartAddressId(selectedAddressId));
      dispatch(fetchCart());
      return () => dispatch(setCartAddressId(null));
    }, [dispatch, selectedAddressId, isRent]),
  );

  useEffect(() => {
    ecommerceApi
      .listDeliverySlots()
      .then((res) => {
        setSlots(res.data.slots);
        if (res.data.slots.length) setSelectedSlotId((prev) => prev || res.data.slots[0].id);
      })
      .catch((e) => showToast(e.message));
  }, []);

  // On focus, not mount: an address added/edited/deleted on the address screens has to be in
  // this list when we come back, or the one just picked there can't be found and the card keeps
  // saying "Add a delivery address" (2026-09-29).
  useFocusEffect(
    useCallback(() => {
      ecommerceApi
        .listAddresses()
        .then((res) => {
          const list = res.data.addresses;
          setAddresses(list);
          setSelectedAddressId((prev) => {
            if (prev && list.some((a) => a.id === prev)) return prev;
            const def = list.find((a) => a.is_default) || list[0];
            return def ? def.id : null;
          });
        })
        .catch((e) => showToast(e.message));
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      ecommerceApi
        .getWallet()
        .then((res) => setWallet(res.data))
        .catch(() => setWallet(null)); // no coins shown is fine; the order doesn't depend on it
    }, []),
  );

  // AddressListScreen (selectMode) merges selectedAddressId back onto this route.
  useEffect(() => {
    if (route?.params?.selectedAddressId) setSelectedAddressId(route.params.selectedAddressId);
  }, [route?.params?.selectedAddressId]);

  // ---- coupons (2026-11-19) ----
  // Cart rows grouped by seller, in cart order -- each seller's section carries its own coupon.
  const sellerGroups = useMemo(() => {
    const groups = [];
    const byVendor = {};
    cart.items.forEach((it) => {
      if (!byVendor[it.vendor_id]) {
        byVendor[it.vendor_id] = {
          vendor_id: it.vendor_id,
          vendor_name: it.vendor_name,
          // Store switched Inactive (2026-11-30); older servers don't send it -> open.
          closed: it.vendor_open === false,
          reopen_at: it.vendor_reopen_at || null,
          // Across India seller (2026-12-16): no slot -- an expected date range, COD only.
          india: it.delivery_coverage === COVERAGE_INDIA,
          items: [],
        };
        groups.push(byVendor[it.vendor_id]);
      }
      byVendor[it.vendor_id].items.push(it);
    });
    return groups;
  }, [cart.items]);
  const cartKey = cart.items.map((it) => `${it.id}:${it.qty}`).join(',');

  // ---- seller delivery slots (2026-11-24) ----
  // One slot section per seller in the cart (shown as "Section 1, 2, ..." -- never the seller's
  // name). The server lists only bookable slots and names each seller's earliest one as the
  // default; picks are kept per seller, so changing one never touches another. A seller with no
  // bookable slot is still ordered, without a slot (client, 2026-11-16).
  const [slotSections, setSlotSections] = useState(null); // { [vendor_id]: section } | null = loading
  const [slotsError, setSlotsError] = useState(null);
  const [slotPicks, setSlotPicks] = useState({}); // { [vendor_id]: { slot_id, date, label } }
  const [slotSheetVendor, setSlotSheetVendor] = useState(null);
  const slotSeq = useRef(0);
  const vendorKey = sellerGroups.map((g) => g.vendor_id).join(',');

  const loadSlots = useCallback(async () => {
    const seq = ++slotSeq.current;
    if (!vendorKey) {
      setSlotSections({});
      return {};
    }
    setSlotsError(null);
    try {
      const res = await deliverySlotsApi.cartSlots(cartOrgId ?? undefined);
      if (seq !== slotSeq.current) return null;
      const map = {};
      (res.data.sellers || []).forEach((s) => {
        map[s.vendor_id] = s;
      });
      setSlotSections(map);
      return map;
    } catch (e) {
      if (seq === slotSeq.current) setSlotsError(e.message || 'Could not load delivery slots');
      return null;
    }
  }, [vendorKey, cartOrgId]);

  useFocusEffect(
    useCallback(() => {
      if (!isRent) loadSlots();
    }, [loadSlots, isRent]),
  );

  // Keep each seller's pick while it is still offered; otherwise (first load, or it filled up /
  // closed) fall back to that seller's earliest slot. Sellers with none get no pick.
  useEffect(() => {
    if (!slotSections) return;
    setSlotPicks((cur) => {
      const next = {};
      Object.values(slotSections).forEach((sec) => {
        const c = cur[sec.vendor_id];
        const still = c && sec.days.some((d) => d.date === c.date && d.slots.some((s) => s.slot_id === c.slot_id));
        if (still) next[sec.vendor_id] = c;
        else if (sec.default) next[sec.vendor_id] = sec.default;
      });
      return next;
    });
  }, [slotSections]);

  // What placeOrder sends: one pick per seller in this cart that has slots.
  const sellerSlotList = sellerGroups
    .filter((g) => slotPicks[g.vendor_id])
    .map((g) => ({ vendor_id: g.vendor_id, slot_id: slotPicks[g.vendor_id].slot_id, date: slotPicks[g.vendor_id].date }));
  const slotsMissing = !!slotSections && sellerGroups.some((g) => slotSections[g.vendor_id]?.has_slots && !slotPicks[g.vendor_id]);

  // Each seller's coupons, and whether they apply to this cart -- refreshed as the cart changes.
  useEffect(() => {
    if (isRent || !cart.items.length) {
      setCartCoupons(null);
      return;
    }
    ecommerceApi
      .listCartCoupons(cartOrgId ?? undefined)
      .then((res) => setCartCoupons(res.data.sellers || []))
      .catch(() => setCartCoupons([]));
  }, [cartKey, cartOrgId]); // eslint-disable-line react-hooks/exhaustive-deps

  // The server prices the bill for the chosen coupons (re-run on any cart or coupon change; only
  // the latest answer counts).
  const sellerCouponList = useMemo(
    () => Object.keys(sellerCodes).map((v) => ({ vendor_id: Number(v), code: sellerCodes[v] })),
    [sellerCodes],
  );
  useEffect(() => {
    if (isRent || !cart.items.length || (!sellerCouponList.length && !platformCode)) {
      setQuote(null);
      return;
    }
    const seq = ++quoteSeq.current;
    ecommerceApi
      .previewCartCoupons(cartOrgId ?? undefined, sellerCouponList, platformCode)
      .then((res) => {
        if (seq === quoteSeq.current) setQuote(res.data);
      })
      .catch((e) => {
        if (seq === quoteSeq.current) {
          setQuote(null);
          showToast(e.message);
        }
      });
  }, [cartKey, cartOrgId, sellerCouponList, platformCode]); // eslint-disable-line react-hooks/exhaustive-deps

  // In rent mode (2026-12-10) the coupon row and sheet read the rent quote's seller instead
  // (rentSeller, below): its coupon result and its coupon list. The cart path is unchanged.
  const quoteFor = (vendorId) =>
    isRent
      ? (rentSeller && rentSeller.vendor_id === vendorId ? rentSeller : null)
      : quote?.sellers?.find((s) => s.vendor_id === vendorId) || null;
  const couponsFor = (vendorId) =>
    isRent
      ? (rentSeller && rentSeller.vendor_id === vendorId ? rentSeller.coupons || [] : [])
      : cartCoupons?.find((s) => s.vendor_id === vendorId)?.coupons || [];
  const couponsLoaded = () => (isRent ? !!rentQuote : cartCoupons !== null);

  const applySellerCoupon = (vendorId, code) => {
    setSellerCodes((cur) => ({ ...cur, [vendorId]: String(code).trim().toUpperCase() }));
    setCouponSheetVendor(null);
    setSheetCode('');
  };
  const removeSellerCoupon = (vendorId) =>
    setSellerCodes((cur) => {
      const next = { ...cur };
      delete next[vendorId];
      return next;
    });

  const applyCoupon = () => {
    const code = couponCode.trim().toUpperCase();
    if (!code) return;
    // Rent: a code typed here is tried as the (one) seller's coupon.
    if (isRent) {
      if (!rentVendorId) return showToast('Loading, please wait…');
      applySellerCoupon(rentVendorId, code);
      setCouponCode('');
      return;
    }
    // A seller's code typed in the general box goes to that seller.
    const seller = (cartCoupons || []).find((s) => s.coupons.some((c) => c.code === code));
    if (seller) {
      applySellerCoupon(seller.vendor_id, code);
      setCouponCode('');
      return;
    }
    setPlatformCode(code);
  };

  // Toast the outcome once the server has priced a newly applied coupon.
  const lastToasted = useRef('');
  useEffect(() => {
    if (!quote) return;
    const msgs = [];
    quote.sellers.forEach((s) => {
      if (!s.coupon) return;
      const k = `${s.vendor_id}:${s.coupon.code}:${s.coupon.applied}:${s.discount}`;
      if (lastToasted.current.includes(k)) return;
      msgs.push(s.coupon.applied ? `${s.coupon.code} applied: -₹${s.discount}` : `${s.coupon.code}: ${s.coupon.reason}`);
    });
    if (quote.platform_coupon) {
      const p = quote.platform_coupon;
      const k = `p:${p.code}:${p.applied}:${p.discount}`;
      if (!lastToasted.current.includes(k)) msgs.push(p.applied ? `Coupon applied: -₹${p.discount}` : p.reason);
    }
    lastToasted.current = [
      ...quote.sellers.filter((s) => s.coupon).map((s) => `${s.vendor_id}:${s.coupon.code}:${s.coupon.applied}:${s.discount}`),
      quote.platform_coupon ? `p:${quote.platform_coupon.code}:${quote.platform_coupon.applied}:${quote.platform_coupon.discount}` : '',
    ].join('|');
    if (msgs.length) showToast(msgs[0]);
  }, [quote]);

  const platformApplied = !!quote?.platform_coupon?.applied;
  const platformDiscount = platformApplied ? Number(quote.platform_coupon.discount) || 0 : 0;
  const sellerDiscountTotal = Number(quote?.seller_discount_total) || 0;
  const discount = Math.round((sellerDiscountTotal + platformDiscount) * 100) / 100;
  // Only coupons the server says apply go to the order; the server checks them all again.
  const appliedSellerCoupons = (quote?.sellers || [])
    .filter((s) => s.coupon && s.coupon.applied)
    .map((s) => ({ vendor_id: s.vendor_id, code: s.coupon.code }));
  const appliedSellerLines = (quote?.sellers || []).filter((s) => s.coupon && s.coupon.applied);

  const itemsTotal = cart.items.reduce((sum, it) => {
    const unit = it.variant_id ? Number(it.variant_price) : Number(it.product_price);
    return sum + unit * it.qty;
  }, 0);
  // Each vendor delivers its own part and charges its own delivery (vendor settings); the buyer
  // sees and pays only the sum, once. Same figure the order will record — the server computes both.
  const deliveryCharge = Number(cart.deliveryTotal) || 0;
  const handlingCharge = 0;
  const grandTotal = Math.max(0, itemsTotal - discount + deliveryCharge + handlingCharge);
  const walletBalance = Number(wallet?.balance_amount) || 0;
  const walletUsed = useWallet ? Math.min(walletBalance, grandTotal) : 0;
  const toPay = Math.max(0, grandTotal - walletUsed);
  // Mirrors the two ? : branches below (cod_enabled defaults true while supermart is still
  // loading, same as the JSX previously inlined this).
  const codAvailable = !supermart || supermart.cod_enabled;
  // Across India sellers (2026-12-16): the whole checkout is Cash on Delivery only (the server
  // refuses online payment for it too). A Within Delivery Radius-only cart is unchanged.
  const codOnly = sellerGroups.some((g) => g.india);
  const onlineAvailable = !codOnly && !!(supermart && supermart.online_payment_enabled);
  // The server's address-based quote per Across India seller (GET /ecommerce/cart vendors[].india_delivery).
  const indiaQuoteFor = (vendorId) => (cart.vendors || []).find((v) => v.vendor_id === vendorId)?.india_delivery || null;
  const indiaGroups = sellerGroups.filter((g) => g.india);
  const indiaAllAvailable = indiaGroups.length > 0 && indiaGroups.every((g) => indiaQuoteFor(g.vendor_id)?.serviceable);
  const selectedAddress = addresses.find((a) => a.id === selectedAddressId);
  // Delivery serviceability for the chosen address (2026-10-03). The server re-checks on
  // placeOrder regardless; this only stops the buyer before they try.
  const addressLocationMissing = useSelector((s) => s.ecommerce.cartAddressLocationMissing);
  const unserviceableItems = cart.items.filter(isNotServiceable);
  const deliveryBlocked = !!selectedAddressId && (addressLocationMissing || unserviceableItems.length > 0);
  // Stock (2026-10-09), from the server's latest read (getCart: max_qty / stock_status). Any item
  // out of stock, switched off, or over what's left blocks Place Order until it's fixed; the server
  // re-checks under row locks when the order is placed regardless.
  const stockBlockedItems = cart.items.filter((it) => it.stock_status && it.stock_status !== 'ok');
  const stockBlocked = stockBlockedItems.length > 0;
  const stockNoteFor = (item) => {
    if (item.stock_status === 'unavailable') return `${item.name} is no longer available. Remove it to continue.`;
    if (item.stock_status === 'out_of_stock') return `${item.name} is out of stock. Remove it to continue.`;
    if (item.stock_status === 'insufficient') return `Only ${item.max_qty} of ${item.name} available. Reduce the quantity.`;
    return null;
  };
  // A seller in the cart has switched their store Inactive (2026-11-30): nothing can be ordered
  // until its items are removed or it reopens (the server refuses too, code store_closed). Its
  // section says when it opens again.
  const closedGroups = sellerGroups.filter((g) => g.closed);
  const storeClosedBlocked = closedGroups.length > 0;
  const storeClosedNote = storeClosedBlocked
    ? `${closedGroups.length === 1 ? closedGroups[0].vendor_name || 'A store' : `${closedGroups.length} stores`} in your cart ${
        closedGroups.length === 1 ? 'is' : 'are'
      } currently unavailable. Remove ${closedGroups.length === 1 ? 'its' : 'their'} items to order now, or come back when ${
        closedGroups.length === 1 ? 'it reopens' : 'they reopen'
      }.`
    : null;
  // Place Order needs a serviceable address, orderable stock, a payment mode, and a settled check;
  // `placing` also stops a second tap submitting twice while the first is in flight.
  const orderDisabled =
    placing || checking || storeClosedBlocked || deliveryBlocked || stockBlocked ||
    !!(supermart && !supermart.cod_enabled && !supermart.online_payment_enabled) ||
    (codOnly && !codAvailable);
  // Across India: only Cash on Delivery can be chosen.
  useEffect(() => {
    if (codOnly && paymentMethod !== 'cod') setPaymentMethod('cod');
  }, [codOnly, paymentMethod]);
  const changeAddress = () =>
    navigation.navigate('EcommerceAddresses', { selectMode: true, targetRoute: route?.params?.addressTarget || 'EcommerceCheckout' });

  // Order confirmation (2026-12-10): asked before anything is sent, for Buy and Rent alike.
  // Cancel stays on checkout. The ref stops a second tap opening a second popup.
  const confirmingRef = useRef(false);
  const askConfirmOrder = async () => {
    if (confirmingRef.current) return false;
    confirmingRef.current = true;
    try {
      return await confirm({
        title: 'Confirm Order',
        message: 'Are you sure you want to place this order?',
        confirmText: 'Confirm Order',
        cancelText: 'Cancel',
      });
    } finally {
      confirmingRef.current = false;
    }
  };

  // ---- rent mode (see rentParams above) ----
  const [rentQuote, setRentQuote] = useState(null);
  const [rentQuoting, setRentQuoting] = useState(false);
  const [rentQuoteError, setRentQuoteError] = useState(null);
  const rentQuoteSeq = useRef(0);
  // Quantity stepper, like the cart's (2026-12-10): 1 to RENT_MAX_QTY per item (the rent API's own
  // limit); every change is re-quoted by the server, which also checks stock.
  const [rentQtyPick, setRentQtyPick] = useState(1);
  const rentItems = useMemo(
    () =>
      isRent && !isPackage
        ? [{ product_id: rentParams.productId, variant_id: rentParams.variantId ?? null, tenure_months: rentParams.tenureMonths, qty: rentQtyPick }]
        : [],
    [isRent, isPackage, rentParams?.productId, rentParams?.variantId, rentParams?.tenureMonths, rentQtyPick],
  );
  // Seller coupon on rent (2026-12-10): the same sellerCodes state + coupon row/sheet as the cart
  // (the cart's own coupon calls are off in rent mode). One seller, so at most one code. The
  // server prices it in the rent quote -- off the first month's rent only, never the deposit.
  const rentCouponCode = isRent ? Object.values(sellerCodes)[0] || null : null;
  const [rentRequote, setRentRequote] = useState(0); // bump to re-price with nothing else changed
  useEffect(() => {
    if (!isRent) return;
    const seq = ++rentQuoteSeq.current;
    setRentQuoting(true);
    setRentQuoteError(null);
    (isPkgBuy
      ? packagesApi
          .buyQuote(pkgParams.packageId, { addressId: selectedAddressId, couponCode: rentCouponCode })
          .then((r) => ({ data: buyQuoteAsCheckout(r.data) }))
      : isPackage
      ? packagesApi.rentQuote(pkgParams.packageId, {
          tenureMonths: pkgParams.tenureMonths,
          replacements: pkgParams.replacements,
          addressId: selectedAddressId,
          couponCode: rentCouponCode,
        })
      : rentalApi.quote(rentItems, selectedAddressId, rentCouponCode))
      .then((r) => seq === rentQuoteSeq.current && setRentQuote(r.data))
      .catch((e) => seq === rentQuoteSeq.current && setRentQuoteError(e.message || 'Could not load the rent price'))
      .finally(() => seq === rentQuoteSeq.current && setRentQuoting(false));
  }, [isRent, isPackage, isPkgBuy, pkgParams, rentItems, selectedAddressId, rentCouponCode, rentRequote]);
  const rentSeller = rentQuote?.sellers?.[0] || null;
  const rentVendorId = isRent ? rentSeller?.vendor_id || null : null;
  const rentCoupon = rentSeller?.coupon || null;
  const rentDiscount = Number(rentSeller?.discount) || 0;
  // Toast a newly priced rent coupon once (applied / why not), like the cart does.
  const rentToasted = useRef('');
  useEffect(() => {
    if (!rentCoupon) return;
    const k = `${rentCoupon.code}:${rentCoupon.applied}:${rentCoupon.discount}`;
    if (rentToasted.current === k) return;
    rentToasted.current = k;
    showToast(rentCoupon.applied ? `${rentCoupon.code} applied: -₹${money(rentCoupon.discount)}` : `${rentCoupon.code}: ${rentCoupon.reason}`);
  }, [rentCoupon]);

  // Seller delivery slot on rent (2026-12-10): this seller's bookable slots (GET
  // /ecommerce/delivery-slots/vendor/:id, the cart's section shape) in the same slotSections /
  // slotPicks state, card and sheet as the cart. Across India sellers have no slots.
  const rentIndia = isRent && rentSeller?.delivery_coverage === COVERAGE_INDIA;
  const loadRentSlots = useCallback(async () => {
    const seq = ++slotSeq.current;
    if (!rentVendorId) return null;
    if (rentIndia) {
      const none = { [rentVendorId]: { vendor_id: rentVendorId, has_slots: false, days: [], default: null } };
      setSlotSections(none);
      return none;
    }
    setSlotsError(null);
    try {
      const res = await deliverySlotsApi.vendorSlots(rentVendorId);
      if (seq !== slotSeq.current) return null;
      const map = { [rentVendorId]: res.data };
      setSlotSections(map);
      return map;
    } catch (e) {
      if (seq === slotSeq.current) setSlotsError(e.message || 'Could not load delivery slots');
      return null;
    }
  }, [rentVendorId, rentIndia]);
  useFocusEffect(
    useCallback(() => {
      if (isRent) loadRentSlots();
    }, [isRent, loadRentSlots]),
  );
  const reloadSlots = isRent ? loadRentSlots : loadSlots;
  const rentSlotPick = rentVendorId ? slotPicks[rentVendorId] || null : null;
  const rentSlotsMissing = !!rentVendorId && !!slotSections?.[rentVendorId]?.has_slots && !rentSlotPick;
  const rentLine = rentSeller?.items?.[0] || null;
  const rentLabel = rentQuote?.label || RENT_LABEL;
  const rentMonths = Number(rentLine?.tenure_months || rentParams?.tenureMonths || pkgParams?.tenureMonths) || 0;
  const rentQty = Number(rentLine?.qty || rentQtyPick);
  // − at 1 and Remove leave rent checkout: there is nothing else on it to order.
  const decreaseRentQty = () => (rentQtyPick > 1 ? setRentQtyPick((q) => q - 1) : navigation.goBack());
  const increaseRentQty = () => {
    if (rentQtyPick >= RENT_MAX_QTY) {
      return showToast(`You can rent up to ${RENT_MAX_QTY} of this item in one order.`);
    }
    setRentQtyPick((q) => q + 1);
  };
  const rentTotal = isPackage
    ? rentQuote?.package?.total_rent ?? null
    : rentLine?.monthly_rent != null ? Number(rentLine.monthly_rent) * rentMonths * rentQty : null;
  const pkgSummary = isPackage ? rentQuote?.package || null : null;
  const pkgLines = isPackage ? rentSeller?.items || [] : [];
  const rentAvailable = !!rentLine && !!rentLine.available && !!rentSeller;
  const rentPayNow = rentAvailable ? Number(rentSeller.pay_now) || 0 : 0;
  const rentOrderDisabled = placing || rentQuoting || !!rentQuoteError || !rentAvailable;
  // Online payment for rent (Phase 1): offered only when the store has Online Payment on (same
  // switch as the cart) and not for Across India (cash only) or a package purchase. Cash on
  // delivery stays the default and the only mode otherwise.
  const rentOnlineAvailable = isRent && !isPkgBuy && !rentIndia && !!(supermart && supermart.online_payment_enabled);
  const rentMethod = rentOnlineAvailable && paymentMethod === 'online' ? 'online' : 'cod';
  // AutoPay (2026-12-26): the monthly rent charged automatically through a Razorpay mandate -- offered
  // with Pay Online for a rental of more than one month. ON by default. COD: never active.
  const [rentAutoPay, setRentAutoPay] = useState(true);
  const rentAutoPayShown = rentMethod === 'online' && rentMonths > 1;
  const rentAutoOn = rentAutoPayShown && rentAutoPay;
  const rentMonthly = Number(rentSeller?.first_month_rent) || 0; // the backend's monthly rent

  const placeRentOrder = async () => {
    if (placing) return;
    if (!selectedAddressId) return setAddressModalOpen(true);
    if (rentQuoting) return showToast('Checking availability, please wait…');
    if (rentQuoteError) return showToast(rentQuoteError);
    if (!rentAvailable) return showToast(rentLine?.reason || `Not available on ${rentLabel.toLowerCase()}`);
    if (slotsError) {
      loadRentSlots();
      return showToast('Could not load delivery slots. Please try again.');
    }
    if (!rentIndia && !slotSections) return showToast('Loading delivery slots, please wait…');
    if (rentSlotsMissing) return showToast('Choose a delivery slot');
    if (!(await askConfirmOrder())) return;
    setPlacing(true);
    try {
      const payOnline = rentMethod === 'online';
      const orderOpts = {
        paymentMethod: payOnline ? 'online' : undefined,
        autoPay: payOnline && rentAutoOn,
        // Only a coupon the server says applies is sent (as the cart does); it re-checks it.
        couponCode: rentCoupon?.applied ? rentCoupon.code : undefined,
        sellerSlots: rentSlotPick
          ? [{ vendor_id: rentVendorId, slot_id: rentSlotPick.slot_id, date: rentSlotPick.date }]
          : [],
      };
      const createRentRequest = () =>
        isPkgBuy
          ? packagesApi.buyOrder(pkgParams.packageId, {
              addressId: selectedAddressId,
              note: instruction.trim() || undefined,
              ...orderOpts,
            })
          : isPackage
          ? packagesApi.rentOrder(pkgParams.packageId, {
              tenureMonths: pkgParams.tenureMonths,
              replacements: pkgParams.replacements,
              addressId: selectedAddressId,
              note: instruction.trim() || undefined,
              ...orderOpts,
            })
          : rentalApi.createOrder(rentItems, selectedAddressId, instruction.trim() || undefined, orderOpts);
      let r;
      let autoPayPlaced = false;
      if (payOnline) {
        // The online flow: AutoPay OFF is the cart checkout's own order flow (create the order + Razorpay
        // order, open the payment sheet, confirm or release); ON takes the Razorpay mandate instead
        // (rentAutoPayFlow.js). Either way the server says what was actually set up.
        const paid = await placeRentOnlineOrder({
          createOrder: createRentRequest,
          vendorName: rentSeller?.business_name,
          api: {
            confirmPayment: paymentsApi.confirmPayment,
            releaseOrder: ecommerceApi.releaseUnpaidOrder,
          },
          checkout: (options) => RazorpayCheckout.open(options),
        });
        if (rentAutoOn && !paid.auto_pay) {
          showToast("AutoPay couldn't be set up this time. Your rental is paid; pay the later months to the store.");
        }
        autoPayPlaced = !!paid.auto_pay;
        r = { data: { order_id: paid.order_id, order_number: paid.order_number, grand_total: paid.grand_total } };
      } else {
        r = await createRentRequest();
      }
      setPlacedOrder({
        rent: !isPkgBuy, // a package buy opens its order, like a normal order
        parentId: null,
        orderId: r.data.order_id,
        number: r.data.order_number,
        total: Number(r.data.grand_total ?? r.data.quote?.sellers?.[0]?.pay_now ?? rentPayNow),
        method: payOnline ? 'online' : 'cod',
        autoPay: autoPayPlaced,
      });
    } catch (e) {
      // Online payment (Phase 1): the sheet was closed / failed -- the order was released, nothing
      // was placed. (Nothing goes "back to the cart": a rent order is never in the cart.)
      if (e.paymentCancelled) {
        return showToast('Payment was not completed, so the order was not placed. If any amount was deducted it will be confirmed automatically.');
      }
      if (e.afterPayment) {
        return showToast(e.message || 'There was a problem with your payment. Any amount deducted will be refunded.');
      }
      const code = e.payload?.code;
      if (code === 'coupon_invalid') {
        // Re-price so the coupon row says why it no longer applies.
        setRentRequote((n) => n + 1);
        showToast(e.message);
      } else if (code === 'delivery_slot_unavailable' || code === 'delivery_slot_required') {
        loadRentSlots();
        showToast(code === 'delivery_slot_required'
          ? 'Please choose a delivery slot.'
          : 'The delivery slot you picked is no longer available. Please choose another and try again.');
      } else if (code === 'RENT_UNAVAILABLE' && e.payload?.data) {
        setRentQuote(e.payload.data);
        showToast('This item changed – please review it');
      } else if (code === 'ADDRESS_LOCATION_MISSING') {
        showToast(e.message);
        if (selectedAddress) navigation.navigate('EcommerceAddressForm', { address: selectedAddress });
      } else {
        showToast(e.message || (isPkgBuy ? 'Could not place the order' : 'Could not place the rent order'));
      }
    } finally {
      setPlacing(false);
    }
  };

  // confirmed=false (the Place Order button): run every check, then ask "Place this order?".
  // confirmed=true (the modal's Confirm): the same checks again, then actually place it.
  const placeOrder = async (confirmed = false) => {
    if (placing) return;
    if (!cart.items.length) return showToast('Your cart is empty');
    if (!selectedAddressId) return setAddressModalOpen(true);
    if (checking) return showToast('Checking availability, please wait…');
    if (storeClosedBlocked) return showToast(storeClosedNote);
    if (addressLocationMissing) {
      return showToast('Set this address\'s location on the map so we can check delivery');
    }
    if (unserviceableItems.length) return showToast(NOT_DELIVERABLE);
    if (stockBlocked) return showToast(stockNoteFor(stockBlockedItems[0]));
    if (supermart && !supermart.cod_enabled && !supermart.online_payment_enabled) {
      return showToast('No payment method is currently available for this store');
    }
    if (slotsError) {
      loadSlots();
      return showToast('Could not load delivery slots. Please try again.');
    }
    if (!slotSections) return showToast('Loading delivery slots, please wait…');
    if (slotsMissing) return showToast('Choose a delivery slot for each section');
    if (confirmed !== true) return setConfirmOpen(true);
    setPlacing(true);
    try {
      const result = await placeEcommerceOrder({
        orgId: cartOrgId ?? undefined,
        addressId: selectedAddressId,
        deliverySlotId: selectedSlotId,
        couponCode: platformApplied ? platformCode : undefined,
        sellerCoupons: appliedSellerCoupons,
        sellerSlots: sellerSlotList,
        instructions: instruction,
        paymentMethod,
        useWallet: walletUsed > 0,
        api: {
          placeOrder: ecommerceApi.placeOrder,
          confirmPayment: paymentsApi.confirmPayment,
          releaseOrder: ecommerceApi.releaseUnpaidOrder,
        },
        checkout: (options) => RazorpayCheckout.open(options),
      });
      dispatch(fetchCart());
      // Success modal first (2026-10-03); "View Order" then opens the order as before. Total and
      // method captured now -- the cart (and so grandTotal) empties as fetchCart lands.
      setPlacedOrder({
        parentId: result.parent_order_id || null,
        orderId: result.order_id,
        number: result.parent_order_number || result.order_number,
        total: Number(result.grand_total ?? grandTotal),
        method: paymentMethod,
      });
    } catch (e) {
      // Paid but the server refused it (e.g. refunded) -- checkoutFlow turns every recoverable
      // after-payment failure into a success, so this is the server's real answer.
      if (e.afterPayment) {
        showToast(e.message || 'There was a problem with your payment. Any amount deducted will be refunded.');
        return;
      }
      // Nothing was ordered. The server refused it because something changed since the cart was
      // loaded (serviceability, or stock -- e.g. another buyer took the last units), or the
      // payment sheet was closed and the order released back into the cart: refresh so the
      // affected items show why, and stay on checkout.
      const code = e.payload?.code;
      if (
        e.paymentCancelled ||
        ['not_serviceable', 'address_location_required', 'insufficient_stock', 'out_of_stock', 'unavailable', 'coupon_invalid', 'store_closed', 'cod_only'].includes(code)
      ) {
        dispatch(fetchCart());
      }
      // A seller coupon stopped applying (expired, used up...): re-price so its section says why.
      if (code === 'coupon_invalid') setSellerCodes((cur) => ({ ...cur }));
      // A picked delivery slot filled up / closed (or a seller added slots) since the list was
      // loaded: nothing was ordered. Reload -- a pick no longer offered falls back to that
      // seller's earliest slot -- and let the buyer check the sections before placing again.
      const slotProblem = code === 'delivery_slot_unavailable' || code === 'delivery_slot_required';
      if (slotProblem) loadSlots();
      let message = e.message;
      if (slotProblem) {
        message = code === 'delivery_slot_required'
          ? 'Please choose a delivery slot for each section.'
          : 'A delivery slot you picked is no longer available. Please check your delivery slots and try again.';
      } else if (code === 'not_serviceable') {
        message = NOT_DELIVERABLE;
      } else if (!e.paymentCancelled && (!e.status || e.status >= 500)) {
        // Network failure or server error: no success is shown without the server's confirmation.
        // Retrying can't double-order -- if the first attempt did commit, it already emptied the
        // cart, so a retry is refused as an empty cart rather than ordering (and deducting) twice.
        message = 'Could not place your order right now. Please try again.';
      }
      showToast(message);
    } finally {
      setPlacing(false);
    }
  };

  // One checkout = one order for the buyer, whatever number of vendors fulfil it. `replace`, so
  // Back from the order (or the store) doesn't return to this now-empty checkout.
  const viewPlacedOrder = () => {
    const o = placedOrder;
    setPlacedOrder(null);
    // A rent order opens the orders list, as the rent checkout always did.
    if (o.rent) navigation.replace('EcommerceYourOrders');
    else if (o.parentId) navigation.replace('EcommerceOrderDetails', { parentId: o.parentId });
    else navigation.replace('EcommerceOrderDetails', { id: o.orderId });
  };

  // popTo (React Navigation 7): back to the store already under this screen, rather than
  // stacking a second copy of it; adds it if it isn't in the stack.
  const continueShopping = () => {
    setPlacedOrder(null);
    if (!backToContest(navigation)) navigation.popTo('Ecommerce');
  };

  // + respects the server's stock (2026-10-09). At the limit it stays tappable but dimmed, and says
  // why instead of calling the server; the server refuses an over-stock increase regardless.
  const increaseQty = (item) => {
    if (item.stock_status === 'unavailable') return showToast(`${item.name} is no longer available.`);
    if (item.stock_status === 'out_of_stock') return showToast(`${item.name} is out of stock.`);
    if (item.max_qty != null && item.qty >= item.max_qty) {
      return showToast(`Only ${item.max_qty} ${item.max_qty === 1 ? 'item is' : 'items are'} available in stock.`);
    }
    dispatch(updateCartItemThunk({ itemId: item.id, qty: item.qty + 1 }))
      .unwrap()
      .catch((message) => showToast(message || 'Could not update quantity. Please try again.'));
  };

  const renderCartItem = (item) => {
    const unit = item.variant_id ? Number(item.variant_price) : Number(item.product_price);
    const atStockLimit =
      (item.stock_status && item.stock_status !== 'ok') || (item.max_qty != null && item.qty >= item.max_qty);
    const lineTotal = unit * Number(item.qty || 0);
    const couponOff = lineTotal > 0 ? Number(quote?.item_discounts?.[item.id] || 0) : 0;
    const stockNote = stockNoteFor(item)
      || (item.max_qty != null && item.qty >= item.max_qty ? `Only ${item.max_qty} available` : null);
    return (
      <View
        key={item.id}
        style={[
          styles.cartItemCard,
          (isNotServiceable(item) || (item.stock_status && item.stock_status !== 'ok')) && styles.cartItemCardBlocked,
        ]}
      >
        <View style={styles.itemImageContainer}>
          <Image source={{ uri: resolveImage(item.image_url) }} style={styles.itemImage} />
        </View>

        <View style={styles.itemDetails}>
          <Text style={styles.itemTitle}>
            {item.name}
            {item.variant_name ? ` - ${item.variant_name}` : ''}
          </Text>
          <Text style={styles.itemWeight}>{item.weight_label}</Text>
          <NotServiceableBadge item={item} style={styles.itemBadge} />
          {stockNote ? (
            <Text style={[styles.stockNote, item.stock_status === 'ok' && styles.stockNoteSoft]}>{stockNote}</Text>
          ) : null}
          <TouchableOpacity
            style={styles.removeItemBtn}
            activeOpacity={0.7}
            onPress={() => dispatch(removeCartItemThunk(item.id))}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Feather name="trash-2" size={12} color="#B3402F" />
            <Text style={styles.removeItemText}>Remove</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.itemActionCol}>
          <View style={styles.qtyControl}>
            <TouchableOpacity
              style={styles.qtyBtn}
              onPress={() =>
                item.qty > 1
                  ? dispatch(updateCartItemThunk({ itemId: item.id, qty: item.qty - 1 }))
                  : dispatch(removeCartItemThunk(item.id))
              }
            >
              <Text style={styles.qtyBtnText}>-</Text>
            </TouchableOpacity>
            <Text style={styles.qtyText}>{item.qty}</Text>
            <TouchableOpacity
              style={[styles.qtyBtn, (isNotServiceable(item) || atStockLimit) && styles.qtyBtnDisabled]}
              disabled={isNotServiceable(item)}
              onPress={() => increaseQty(item)}
            >
              <Text style={styles.qtyBtnText}>+</Text>
            </TouchableOpacity>
          </View>
          {couponOff > 0 ? (
            // Coupon applied (Flipkart style): this line's total struck through, the price after
            // the coupon, and the % off. item_discounts is for the whole line (unit × qty).
            <View style={styles.couponPriceCol}>
              <View style={styles.priceContainer}>
                <Text style={styles.mrpText}>₹{money(lineTotal)}</Text>
                <Text style={styles.priceText}>₹{money(Math.max(0, lineTotal - couponOff))}</Text>
              </View>
              <Text style={styles.itemCouponNote}>{Math.round((couponOff / lineTotal) * 100)}% off</Text>
            </View>
          ) : (
            <View style={styles.priceContainer}>
              {item.mrp && Number(item.mrp) > unit ? <Text style={styles.mrpText}>₹{item.mrp}</Text> : null}
              <Text style={styles.priceText}>₹{unit}</Text>
            </View>
          )}
        </View>
      </View>
    );
  };

  // Under each seller's items: the applied coupon (with Remove), why a chosen one doesn't apply,
  // or "Apply coupon" when the seller has coupons.
  const renderSellerCoupon = (g) => {
    const chosen = sellerCodes[g.vendor_id];
    const q = quoteFor(g.vendor_id);
    const available = couponsFor(g.vendor_id);
    const usable = available.filter((c) => c.applicable).length;
    if (chosen) {
      const c = q?.coupon;
      const pending = !c || c.code !== chosen;
      const ok = !pending && c.applied;
      return (
        <View style={[styles.sellerCouponRow, ok ? styles.sellerCouponOk : !pending && styles.sellerCouponBad]}>
          <MaterialCommunityIcons name="ticket-percent-outline" size={18} color={ok ? COLORS.primaryGreen : pending ? COLORS.textLight : '#8C5A69'} />
          <View style={styles.sellerCouponTextCol}>
            <Text style={styles.sellerCouponTitle}>
              {chosen}
              {ok ? ' applied' : pending ? '' : ' not applied'}
            </Text>
            {pending ? (
              <Text style={styles.sellerCouponSub}>Checking…</Text>
            ) : ok ? (
              <Text style={styles.sellerCouponSub}>
                {c.offer_text ? `${c.offer_text} · ` : ''}
                {c.is_combo
                  ? `${c.sets} combo${c.sets === 1 ? '' : 's'} (${c.combo_text})`
                  : `on ₹${Number(c.eligible_subtotal).toFixed(2)} of eligible items`}
              </Text>
            ) : (
              <Text style={styles.sellerCouponReason}>{c.reason}</Text>
            )}
          </View>
          {ok ? <Text style={styles.sellerCouponSave}>-₹{Number(c.discount).toFixed(2)}</Text> : null}
          <TouchableOpacity onPress={() => removeSellerCoupon(g.vendor_id)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={styles.sellerCouponRemove}>Remove</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <TouchableOpacity style={styles.sellerCouponRow} activeOpacity={0.7} onPress={() => setCouponSheetVendor(g.vendor_id)}>
        <MaterialCommunityIcons name="ticket-percent-outline" size={18} color={COLORS.primaryGreen} />
        <View style={styles.sellerCouponTextCol}>
          <Text style={styles.sellerCouponApply}>Apply coupon</Text>
          <Text style={styles.sellerCouponSub}>
            {!couponsLoaded()
              ? 'View coupons from this seller'
              : usable
                ? `${usable} coupon${usable === 1 ? '' : 's'} available`
                : available.length
                  ? 'View coupons from this seller'
                  : 'No coupons from this seller right now'}
          </Text>
        </View>
        <Icon name="chevron-forward" size={18} color="#B3A6A1" />
      </TouchableOpacity>
    );
  };

  // Rent (2026-12-10): the one seller of the rent quote, in the same { vendor_id, vendor_name,
  // india, items } shape as a cart seller group -- used by the coupon sheet and the slot card.
  const rentGroups = isRent && rentSeller && rentLine
    ? [{ vendor_id: rentSeller.vendor_id, vendor_name: rentSeller.vendor_name, india: false, items: [{ name: rentLine.name }] }]
    : [];
  const couponGroups = isRent ? rentGroups : sellerGroups;
  const slotGroups = isRent ? rentGroups : sellerGroups;
  const sheetGroup = couponGroups.find((g) => g.vendor_id === couponSheetVendor) || null;
  const renderCouponSheet = () => (
    <Modal visible={!!sheetGroup} transparent animationType="slide" onRequestClose={() => setCouponSheetVendor(null)}>
      <Pressable style={styles.sheetBackdrop} onPress={() => setCouponSheetVendor(null)}>
        <Pressable style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]} onPress={() => {}}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle} numberOfLines={1}>Coupons from {sheetGroup?.vendor_name}</Text>
            <TouchableOpacity onPress={() => setCouponSheetVendor(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Icon name="close" size={22} color={COLORS.textDark} />
            </TouchableOpacity>
          </View>
          <Text style={styles.sheetNote}>These coupons apply only to this seller's items in your cart.</Text>
          <View style={styles.sheetCodeRow}>
            <TextInput
              style={styles.sheetCodeInput}
              placeholder="Enter coupon code"
              placeholderTextColor="#B3A6A1"
              value={sheetCode}
              onChangeText={(t) => setSheetCode(t.toUpperCase())}
              autoCapitalize="characters"
              onSubmitEditing={() => sheetCode.trim() && applySellerCoupon(couponSheetVendor, sheetCode)}
            />
            <TouchableOpacity
              disabled={!sheetCode.trim()}
              onPress={() => applySellerCoupon(couponSheetVendor, sheetCode)}
            >
              <Text style={[styles.applyText, !sheetCode.trim() && { opacity: 0.4 }]}>Apply</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.sheetList} showsVerticalScrollIndicator={false}>
            {!couponsLoaded() ? <ActivityIndicator color={COLORS.primaryGreen} style={{ marginVertical: 20 }} /> : null}
            {couponsLoaded() && sheetGroup && !couponsFor(sheetGroup.vendor_id).length ? (
              <Text style={styles.sheetEmpty}>This seller has no coupons right now.</Text>
            ) : null}
            {sheetGroup
              ? couponsFor(sheetGroup.vendor_id).map((c) => (
                <View key={c.id} style={[styles.couponCard, !c.applicable && styles.couponCardOff]}>
                  <View style={styles.couponCardTop}>
                    <View style={styles.couponCodeBox}>
                      <Text style={styles.couponCodeText}>{c.code}</Text>
                    </View>
                    <View style={{ flex: 1 }} />
                    {c.applicable ? (
                      <TouchableOpacity onPress={() => applySellerCoupon(sheetGroup.vendor_id, c.code)}>
                        <Text style={styles.applyText}>Apply</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  <Text style={styles.couponTitle}>{c.title}</Text>
                  <Text style={styles.couponOffer}>
                    {c.offer_text}
                    {c.min_order_amount ? ` · min ₹${Number(c.min_order_amount)}` : ''}
                  </Text>
                  {c.is_combo && c.combo_text ? <Text style={styles.couponDesc}>Combo: {c.combo_text}</Text> : null}
                  {c.description ? <Text style={styles.couponDesc}>{c.description}</Text> : null}
                  {c.applicable ? (
                    <Text style={styles.couponSave}>
                      You save ₹{Number(c.discount).toFixed(2)}
                      {c.is_combo ? ` on ${c.sets} combo${c.sets === 1 ? '' : 's'}` : ' on this cart'}
                    </Text>
                  ) : (
                    <Text style={styles.couponWhy}>{c.reason}</Text>
                  )}
                </View>
              ))
              : null}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );

  if (supermartLoading) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation?.goBack()}>
            <Icon name="arrow-back" size={20} color={COLORS.textDark} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Checkout</Text>
        </View>
        {!isRent ? <CartTypeSwitch navigation={navigation} value="cart" /> : null}
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <CheckoutSkeleton />
        </ScrollView>
      </View>
    );
  }

  if (supermart && !supermart.access_enabled) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation?.goBack()}>
            <Icon name="arrow-back" size={20} color={COLORS.textDark} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Checkout</Text>
        </View>
        <View style={[styles.centerFill, { padding: 24, gap: 8 }]}>
          <MaterialCommunityIcons name="storefront-outline" size={48} color="#B3A6A1" />
          <Text style={styles.blockedTitle}>Store Unavailable</Text>
          <Text style={styles.blockedSub}>Ordering is currently unavailable for this organisation.</Text>
        </View>
      </View>
    );
  }

  // The exhibition's bottom bar (Cart highlighted) when this checkout was opened from an exhibition.
  // `embedded`: Dress 2 Impress hosts this inside its own contest screen, which draws the one bottom bar.
  const exhibitionBar = route?.params?.exhibitionId && !isRent && !route?.params?.embedded ? (
    <ExhibitionTabBar navigation={navigation} exhibitionId={route.params.exhibitionId} active="Cart" contests={!!route.params.contests} />
  ) : null;

  // Empty cart: while the first fetch is still running show the checkout skeleton, afterwards the empty
  // state. (A placed order empties the cart too -- its success sheet below must still show, so skip then.)
  if (!isRent && !placedOrder && cart.items.length === 0) {
    const cartLoading = cartStatus !== 'succeeded' && cartStatus !== 'failed';
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <TouchableOpacity style={styles.backBtn} onPress={() => navigation?.goBack()}>
            <Icon name="arrow-back" size={20} color={COLORS.textDark} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Checkout</Text>
        </View>
        <CartTypeSwitch navigation={navigation} value="cart" />
        {cartLoading ? (
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            <CheckoutSkeleton />
          </ScrollView>
        ) : (
          <View style={styles.emptyCartWrap}>
            <View style={styles.emptyCartRingOuter}>
              <View style={styles.emptyCartRingInner}>
                <Icon name="cart-outline" size={42} color="#641E32" />
              </View>
            </View>
            <Text style={styles.emptyCartTitle}>Your Cart is Empty</Text>
            <Text style={styles.emptyCartSub}>Add something you love and it will show up here.</Text>
            <TouchableOpacity
              style={styles.emptyCartBtn}
              activeOpacity={0.85}
              // Same destination as "Add More Items": the exhibition's home when opened from one, else the store's products.
              onPress={() => (route?.params?.exhibitionId
                ? navigation.navigate('ExhibitionHome', { exhibitionId: route.params.exhibitionId })
                : backToContest(navigation) || navigation.navigate('Ecommerce'))}
            >
              <Text style={styles.emptyCartBtnText}>Continue Shopping</Text>
            </TouchableOpacity>
          </View>
        )}
        {exhibitionBar}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />

      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation?.goBack()}>
          <Icon name="arrow-back" size={20} color={COLORS.textDark} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Checkout</Text>
      </View>
      {/* Cart | Try at Home (2026-11-11): only switches screens -- the Try at Home list has its
          own state and never enters this cart, its coupons or its totals. */}
      {!isRent ? <CartTypeSwitch navigation={navigation} value="cart" /> : null}

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {isRent ? (
          // Rent: the one item being rented, from the server's quote (no cart), and its seller's
          // coupon row -- the same row and sheet as a cart seller (2026-12-10).
          <View style={styles.sellerSection}>
            {rentSeller?.vendor_name ? (
              <View style={styles.sellerHeader}>
                <MaterialCommunityIcons name="storefront-outline" size={16} color={COLORS.primaryGreen} />
                <Text style={styles.sellerName} numberOfLines={1}>{rentSeller.vendor_name}</Text>
              </View>
            ) : null}
            {isPackage ? (
              // Package (2026-12-23): every item of the package as the customer configured it.
              <View style={[styles.cartItemCard, styles.pkgCard]}>
                {!rentQuote && rentQuoting ? (
                  <ActivityIndicator color={COLORS.primaryGreen} style={styles.rentLoading} />
                ) : rentQuote ? (
                  <>
                    <View style={styles.pkgHeadRow}>
                      <View style={styles.itemDetails}>
                        <Text style={styles.itemTitle}>{pkgSummary?.name || pkgParams.name}</Text>
                        <Text style={styles.rentTag}>
                          {isPkgBuy ? 'Buy package' : `${rentLabel} package · ${tenureLabel(rentMonths)}`}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.removeItemBtn}
                        activeOpacity={0.7}
                        onPress={() => navigation.goBack()}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Feather name="trash-2" size={12} color="#B3402F" />
                        <Text style={styles.removeItemText}>Remove</Text>
                      </TouchableOpacity>
                    </View>
                    {pkgSummary?.removed_count ? (
                      <Text style={styles.pkgReplaced} numberOfLines={2}>
                        Removed: {(pkgSummary.removed || []).map((x) => x.name).filter(Boolean).join(', ')}
                      </Text>
                    ) : null}
                    {pkgLines.map((l) => (
                      <View key={l.key} style={styles.pkgLine}>
                        <View style={styles.pkgLineImage}>
                          {l.image_url ? (
                            <Image source={{ uri: resolveImage(l.image_url) }} style={styles.itemImage} />
                          ) : (
                            <Icon name="image-outline" size={20} color="#B3A6A1" />
                          )}
                        </View>
                        <View style={styles.itemDetails}>
                          <Text style={styles.pkgLineName} numberOfLines={2}>
                            {l.name}
                            {l.variant_name ? ` - ${l.variant_name}` : ''}
                          </Text>
                          <Text style={styles.itemWeight}>Qty: {l.qty}</Text>
                          {l.replaced && l.original?.name ? (
                            <Text style={styles.pkgReplaced} numberOfLines={1}>Replaces {l.original.name}</Text>
                          ) : null}
                        </View>
                      </View>
                    ))}
                  </>
                ) : rentQuoteError ? (
                  <Text style={styles.stockNote}>{rentQuoteError}</Text>
                ) : null}
              </View>
            ) : (
            <View style={[styles.cartItemCard, rentLine && !rentLine.available && styles.cartItemCardBlocked]}>
              {!rentQuote && rentQuoting ? (
                <ActivityIndicator color={COLORS.primaryGreen} style={styles.rentLoading} />
              ) : rentLine ? (
                <>
                  <View style={styles.itemImageContainer}>
                    {rentLine.image_url ? (
                      <Image source={{ uri: resolveImage(rentLine.image_url) }} style={styles.itemImage} />
                    ) : (
                      <Icon name="image-outline" size={24} color="#B3A6A1" />
                    )}
                  </View>
                  <View style={styles.itemDetails}>
                    <Text style={styles.itemTitle}>
                      {rentLine.name}
                      {rentLine.variant_name ? ` - ${rentLine.variant_name}` : ''}
                    </Text>
                    <Text style={styles.rentTag}>{rentLabel} · {tenureLabel(rentMonths)}</Text>
                    {!rentLine.available ? (
                      <Text style={styles.stockNote}>{rentLine.reason || `Not available on ${rentLabel.toLowerCase()}`}</Text>
                    ) : null}
                    <TouchableOpacity
                      style={styles.removeItemBtn}
                      activeOpacity={0.7}
                      onPress={() => navigation.goBack()}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Feather name="trash-2" size={12} color="#B3402F" />
                      <Text style={styles.removeItemText}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={styles.itemActionCol}>
                    <View style={styles.qtyControl}>
                      <TouchableOpacity style={styles.qtyBtn} disabled={placing} onPress={decreaseRentQty}>
                        <Text style={styles.qtyBtnText}>-</Text>
                      </TouchableOpacity>
                      <Text style={styles.qtyText}>{rentQtyPick}</Text>
                      <TouchableOpacity
                        style={[styles.qtyBtn, rentQtyPick >= RENT_MAX_QTY && styles.qtyBtnDisabled]}
                        disabled={placing}
                        onPress={increaseRentQty}
                      >
                        <Text style={styles.qtyBtnText}>+</Text>
                      </TouchableOpacity>
                    </View>
                    {rentLine.monthly_rent != null ? (
                      <View style={styles.priceContainer}>
                        <Text style={styles.priceText}>{formatRupees(rentLine.monthly_rent)}</Text>
                        <Text style={styles.itemWeight}>/month</Text>
                      </View>
                    ) : null}
                  </View>
                </>
              ) : rentQuoteError ? (
                <Text style={styles.stockNote}>{rentQuoteError}</Text>
              ) : null}
            </View>
            )}
            {rentGroups.length && rentLine?.available ? renderSellerCoupon(rentGroups[0]) : null}
          </View>
        ) : (
        <>
        {/* Grouped by seller (2026-11-19, was one flat list): each seller's coupon applies only to
            that seller's items, so the buyer sees which items it covers. */}
        {sellerGroups.map((g) => (
          <View key={g.vendor_id} style={styles.sellerSection}>
            <View style={styles.sellerHeader}>
              <MaterialCommunityIcons name="storefront-outline" size={16} color={COLORS.primaryGreen} />
              <Text style={styles.sellerName} numberOfLines={1}>{g.vendor_name || 'Seller'}</Text>
            </View>
            {g.closed ? (
              <StoreClosedNotice compact name={g.vendor_name} reopenAt={g.reopen_at} style={styles.sellerClosedNotice} />
            ) : null}
            <View style={[styles.cartList, g.closed && styles.cartListClosed]}>{g.items.map(renderCartItem)}</View>
            {renderSellerCoupon(g)}
          </View>
        ))}

        <TouchableOpacity
          style={styles.addMoreBtn}
          activeOpacity={0.7}
          // Opened from an exhibition: go back to that exhibition's home, not the store home.
          onPress={() => (route?.params?.exhibitionId
            ? navigation.navigate('ExhibitionHome', { exhibitionId: route.params.exhibitionId })
            : backToContest(navigation) || navigation.navigate('Ecommerce'))}
        >
          <Icon name="add" size={16} color={COLORS.primaryGreen} />
          <Text style={styles.addMoreText}>Add More Items</Text>
        </TouchableOpacity>
        </>
        )}

        {/* Seller delivery slots (2026-11-24): one section per seller, numbered -- no seller names.
            Each section lists that seller's items so the buyer knows which delivery it is. Rent
            (2026-12-10) shows its one seller's section here too (slotGroups). */}
        {slotGroups.length ? (
          <View style={styles.deliverySlotCard}>
            <View style={styles.slotHeader}>
              <MaterialCommunityIcons name="timer-outline" size={20} color={COLORS.primaryGreen} />
              <Text style={styles.slotTitle}>{slotGroups.every((g) => g.india) ? 'Delivery' : 'Delivery Slot'}</Text>
            </View>
            {slotsError ? (
              <TouchableOpacity style={styles.slotPickRow} activeOpacity={0.8} onPress={reloadSlots}>
                <Icon name="alert-circle-outline" size={18} color="#B3402F" />
                <Text style={[styles.slotPickSub, styles.slotPickFlex]}>Could not load delivery slots. Tap to retry.</Text>
              </TouchableOpacity>
            ) : slotSections === null ? (
              <ActivityIndicator color={COLORS.primaryGreen} style={styles.slotLoading} />
            ) : (
              slotGroups.map((g, i) => {
                const sec = slotSections[g.vendor_id];
                const pick = slotPicks[g.vendor_id];
                const itemNames = g.items.map((it) => it.name).join(', ');
                return (
                  <View key={g.vendor_id} style={[styles.slotSection, i > 0 && styles.slotSectionGap]}>
                    {slotGroups.length > 1 ? (
                      <Text style={styles.slotSectionTitle}>Delivery Slot – Section {i + 1}</Text>
                    ) : null}
                    <Text style={styles.slotSectionItems} numberOfLines={1}>For: {itemNames}</Text>
                    {g.india ? (
                      // Across India (2026-12-16, simplified 2026-12-18): no time slot -- the expected
                      // date (order date + 7 days) and the pincode-based charge, both from the server.
                      (() => {
                        const q = indiaQuoteFor(g.vendor_id);
                        if (!selectedAddressId || !q) {
                          return (
                            <Text style={styles.slotNone}>
                              Across India Delivery. Select a delivery address to see the delivery charge and expected date.
                            </Text>
                          );
                        }
                        if (!q.serviceable) {
                          return (
                            <View style={styles.slotPickRow}>
                              <Icon name="close-circle" size={18} color="#B3402F" />
                              <View style={styles.slotPickFlex}>
                                <Text style={[styles.slotPickDay, styles.indiaUnavailable]}>Delivery unavailable</Text>
                                <Text style={styles.slotPickSub}>
                                  {q.reason === 'no_charge'
                                    ? 'This seller hasn\'t set up Across India delivery yet.'
                                    : 'This seller cannot deliver to this pincode currently.'}
                                </Text>
                              </View>
                            </View>
                          );
                        }
                        return (
                          <View style={[styles.slotPickRow, styles.slotPickRowOn]}>
                            <MaterialCommunityIcons name="truck-delivery-outline" size={18} color={COLORS.primaryGreen} />
                            <View style={styles.slotPickFlex}>
                              <Text style={styles.slotPickDay}>Across India Delivery</Text>
                              <Text style={styles.slotPickSub}>Expected delivery: {expectedDateText(q.expected_date)}</Text>
                            </View>
                            <Text style={styles.slotPickChange}>
                              {Number(q.charge) > 0 ? `₹${Number(q.charge).toFixed(2)}` : 'FREE'}
                            </Text>
                          </View>
                        );
                      })()
                    ) : sec?.has_slots ? (
                      <TouchableOpacity
                        style={[styles.slotPickRow, pick && styles.slotPickRowOn]}
                        activeOpacity={0.8}
                        onPress={() => setSlotSheetVendor(g.vendor_id)}
                      >
                        <Icon name="time-outline" size={18} color={COLORS.primaryGreen} />
                        <View style={styles.slotPickFlex}>
                          {pick ? (
                            <>
                              <Text style={styles.slotPickDay}>{dayLabel(pick.date, sec.today)}</Text>
                              <Text style={styles.slotPickSub}>{pick.label}</Text>
                            </>
                          ) : (
                            <Text style={styles.slotPickSub}>Choose a delivery slot</Text>
                          )}
                        </View>
                        <Text style={styles.slotPickChange}>{pick ? 'Change' : 'Choose'}</Text>
                      </TouchableOpacity>
                    ) : (
                      <Text style={styles.slotNone}>No delivery slot available. These items will be delivered as usual.</Text>
                    )}
                  </View>
                );
              })
            )}
          </View>
        ) : null}

        {/* Delivery Slot section hidden (client, 2026-09-30) -- selectedSlotId still defaults to
            the first fetched slot and is sent as deliverySlotId in placeOrder below, just not
            user-selectable from this screen anymore.
        <View style={styles.deliverySlotCard}>
          <View style={styles.slotHeader}>
            <MaterialCommunityIcons name="timer-outline" size={20} color={COLORS.primaryGreen} />
            <Text style={styles.slotTitle}>Select Delivery Slot</Text>
          </View>
          <View style={styles.slotsRow}>
            {slots.map((slot) => (
              <TouchableOpacity
                key={slot.id}
                style={[styles.slotChip, selectedSlotId === slot.id && styles.slotChipActive]}
                onPress={() => setSelectedSlotId(slot.id)}
                activeOpacity={0.8}
              >
                <Text style={[styles.slotText, selectedSlotId === slot.id && styles.slotTextActive]}>
                  {slot.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.slotNote}>Please book bulk orders 1 day in advance</Text>
        </View>
        */}

        <View style={styles.instructionCard}>
          <View style={styles.iconCircleBg}>
            <MaterialCommunityIcons name="brightness-percent" size={16} color={COLORS.primaryGreen} />
          </View>
          <TextInput
            style={styles.instructionInput}
            placeholder="Have a coupon? Enter code"
            placeholderTextColor="#B3A6A1"
            value={couponCode}
            onChangeText={(t) => {
              setCouponCode(t);
              if (platformCode) setPlatformCode(null); // editing the code drops the old one
            }}
            onSubmitEditing={applyCoupon}
            autoCapitalize="characters"
          />
          <TouchableOpacity onPress={applyCoupon}>
            <Text style={styles.applyText}>Apply</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.instructionCard}>
          <View style={styles.iconCircleBg}>
            <Feather name="edit" size={14} color={COLORS.primaryGreen} />
          </View>
          <TextInput
            style={styles.instructionInput}
            placeholder="Write Instructions"
            placeholderTextColor="#B3A6A1"
            value={instruction}
            onChangeText={setInstruction}
          />
        </View>

        <TouchableOpacity
          style={styles.actionCard}
          activeOpacity={0.7}
          onPress={() => navigation.navigate('EcommerceAddresses', { selectMode: true, targetRoute: route?.params?.addressTarget || 'EcommerceCheckout' })}
        >
          <View style={styles.iconCircleBg}>
            <Icon name="home-outline" size={16} color={COLORS.primaryGreen} />
          </View>
          <View style={styles.actionTextCol}>
            <Text style={styles.actionTitle}>
              {selectedAddress ? `Delivering to ${selectedAddress.label}` : 'Add a delivery address'}
            </Text>
            {selectedAddress ? (
              <Text style={styles.actionSubTitle} numberOfLines={1}>
                {selectedAddress.address_line}, {selectedAddress.city}
              </Text>
            ) : null}
            {/* Across India (2026-12-16): judged on the pincode. */}
            {selectedAddress && codOnly && !isRent ? (
              <Text style={styles.actionSubTitle} numberOfLines={1}>
                {selectedAddress.state ? `${selectedAddress.state} · ` : ''}Pincode: {selectedAddress.pincode}
                {indiaAllAvailable && !checking ? '  ✓ Delivery available' : ''}
              </Text>
            ) : null}
          </View>
          <Icon name="chevron-forward" size={20} color="#B3A6A1" />
        </TouchableOpacity>

        {isPkgBuy ? (
          // Package buy (2026-12-11) -- every amount is the server's quote.
          rentAvailable ? (
            <View style={styles.billDetailsCard}>
              <View style={styles.billHeader}>
                <Text style={styles.billTitle}>Bill details</Text>
              </View>
              <RentBillRow label="Package" value={pkgSummary?.name || pkgParams.name} />
              {rentQuote.savings > 0 ? (
                <RentBillRow label="Items price" value={formatRupees(rentQuote.individual_total)} />
              ) : null}
              <RentBillRow label="Package price" value={formatRupees(rentQuote.items_total)} />
              {rentQuote.savings > 0 ? (
                <View style={styles.billRow}>
                  <View style={styles.billRowLeft}>
                    <MaterialCommunityIcons name="brightness-percent" size={14} color={COLORS.primaryGreen} />
                    <Text style={styles.discountLabel}>Package savings</Text>
                  </View>
                  <Text style={styles.discountValue}>-{formatRupees(rentQuote.savings)}</Text>
                </View>
              ) : null}
              <View style={styles.billRow}>
                <View style={styles.billRowLeft}>
                  <MaterialCommunityIcons name="bike" size={14} color={COLORS.textLight} />
                  <Text style={styles.billRowLabel}>Delivery charge</Text>
                </View>
                {Number(rentSeller.delivery_charge) > 0 ? (
                  <Text style={styles.billRowValue}>{formatRupees(rentSeller.delivery_charge)}</Text>
                ) : (
                  <Text style={styles.freeText}>FREE</Text>
                )}
              </View>
              {rentDiscount > 0 ? (
                <View style={styles.billRow}>
                  <View style={[styles.billRowLeft, styles.billRowLeftShrink]}>
                    <MaterialCommunityIcons name="brightness-percent" size={14} color={COLORS.primaryGreen} />
                    <Text style={styles.discountLabel} numberOfLines={2}>
                      {rentSeller.vendor_name} coupon ({rentCoupon.code})
                    </Text>
                  </View>
                  <Text style={styles.discountValue}>-₹{rentDiscount.toFixed(2)}</Text>
                </View>
              ) : null}
              <View style={styles.divider} />
              <View style={styles.grandTotalRow}>
                <Text style={styles.grandTotalLabel}>Total amount</Text>
                <Text style={styles.grandTotalValue}>{formatRupees(rentPayNow)}</Text>
              </View>
              <Text style={styles.rentNote}>Paid in cash on delivery.</Text>
            </View>
          ) : null
        ) : isRent ? (
          // Rental details -- every amount is the server's quote.
          rentAvailable ? (
            <View style={styles.billDetailsCard}>
              <View style={styles.billHeader}>
                <Text style={styles.billTitle}>Rental details</Text>
              </View>
              {pkgSummary ? (
                <>
                  <RentBillRow label="Package" value={pkgSummary.name} />
                  <RentBillRow label="Rental duration" value={tenureLabel(rentMonths)} />
                  <RentBillRow label="Package rent" value={`${formatRupees(pkgSummary.base_monthly_rent)}/month`} />
                  {pkgSummary.removed_count ? (
                    // Remove (2026-12-11): the items the customer took out, and what came off.
                    <>
                      {pkgSummary.replaced_count ? (
                        <RentBillRow
                          label="Replacement difference"
                          value={`${pkgSummary.replace_difference < 0 ? '−' : '+'}${formatRupees(Math.abs(pkgSummary.replace_difference))}/month`}
                        />
                      ) : null}
                      <RentBillRow
                        label={`Removed items (${pkgSummary.removed_count})`}
                        value={`−${formatRupees(Math.abs(pkgSummary.remove_difference))}/month`}
                      />
                      <RentBillRow label="Updated package rent" value={`${formatRupees(pkgSummary.monthly_rent)}/month`} />
                    </>
                  ) : pkgSummary.replaced_count ? (
                    <>
                      <RentBillRow
                        label="Replacement difference"
                        value={`${pkgSummary.rent_difference < 0 ? '−' : '+'}${formatRupees(Math.abs(pkgSummary.rent_difference))}/month`}
                      />
                      <RentBillRow label="Updated package rent" value={`${formatRupees(pkgSummary.monthly_rent)}/month`} />
                    </>
                  ) : null}
                </>
              ) : (
                <>
                  <RentBillRow label="Product" value={rentLine.name} />
                  <RentBillRow label="Rental duration" value={tenureLabel(rentMonths)} />
                  <RentBillRow label="Monthly rent" value={formatRupees(rentLine.monthly_rent)} />
                  <RentBillRow label="Quantity" value={String(rentQty)} />
                </>
              )}
              {rentTotal != null ? (
                <RentBillRow label={`Rental price (${tenureLabel(rentMonths)})`} value={formatRupees(rentTotal)} />
              ) : null}
              <View style={styles.divider} />
              <RentBillRow label="First month's rent" value={formatRupees(rentSeller.first_month_rent)} />
              <RentBillRow label="Refundable deposit" value={formatRupees(rentSeller.deposit_total)} />
              <View style={styles.billRow}>
                <View style={styles.billRowLeft}>
                  <MaterialCommunityIcons name="bike" size={14} color={COLORS.textLight} />
                  <Text style={styles.billRowLabel}>Delivery charge</Text>
                </View>
                {Number(rentSeller.delivery_charge) > 0 ? (
                  <Text style={styles.billRowValue}>{formatRupees(rentSeller.delivery_charge)}</Text>
                ) : (
                  <Text style={styles.freeText}>FREE</Text>
                )}
              </View>
              {rentDiscount > 0 ? (
                <View style={styles.billRow}>
                  <View style={[styles.billRowLeft, styles.billRowLeftShrink]}>
                    <MaterialCommunityIcons name="brightness-percent" size={14} color={COLORS.primaryGreen} />
                    <Text style={styles.discountLabel} numberOfLines={2}>
                      {rentSeller.vendor_name} coupon ({rentCoupon.code})
                    </Text>
                  </View>
                  <Text style={styles.discountValue}>-₹{rentDiscount.toFixed(2)}</Text>
                </View>
              ) : null}
              <View style={styles.divider} />
              <View style={styles.grandTotalRow}>
                <Text style={styles.grandTotalLabel}>Total amount</Text>
                <Text style={styles.grandTotalValue}>{formatRupees(rentPayNow)}</Text>
              </View>
              <Text style={styles.rentNote}>
                Total amount = first month's rent + refundable deposit{Number(rentSeller.delivery_charge) > 0 ? ' + delivery' : ''}
                {rentDiscount > 0 ? ' − coupon (on the rent only)' : ''},
                paid in cash on delivery. Later months are collected by the seller; the deposit is refunded when the
                item is returned.
              </Text>
            </View>
          ) : null
        ) : (
        <View style={styles.billDetailsCard}>
          <View style={styles.billHeader}>
            <Text style={styles.billTitle}>Bill details</Text>
          </View>

          <View style={styles.billRow}>
            <View style={styles.billRowLeft}>
              <MaterialCommunityIcons name="basket-outline" size={14} color={COLORS.textLight} />
              <Text style={styles.billRowLabel}>Items total</Text>
            </View>
            <Text style={styles.billRowValue}>₹{itemsTotal.toFixed(2)}</Text>
          </View>

          {/* One line per seller coupon, then the platform coupon, then the total when there's
              more than one -- each seller's discount is on that seller's items only. */}
          {appliedSellerLines.map((s) => (
            <View key={s.vendor_id} style={styles.billRow}>
              <View style={[styles.billRowLeft, styles.billRowLeftShrink]}>
                <MaterialCommunityIcons name="brightness-percent" size={14} color={COLORS.primaryGreen} />
                <Text style={styles.discountLabel} numberOfLines={2}>
                  {s.vendor_name} coupon ({s.coupon.code})
                </Text>
              </View>
              <Text style={styles.discountValue}>-₹{Number(s.discount).toFixed(2)}</Text>
            </View>
          ))}
          {platformDiscount > 0 ? (
            <View style={styles.billRow}>
              <View style={styles.billRowLeft}>
                <MaterialCommunityIcons name="brightness-percent" size={14} color={COLORS.primaryGreen} />
                <Text style={styles.discountLabel}>Coupon discount ({quote.platform_coupon.code})</Text>
              </View>
              <Text style={styles.discountValue}>-₹{platformDiscount.toFixed(2)}</Text>
            </View>
          ) : null}
          {appliedSellerLines.length + (platformDiscount > 0 ? 1 : 0) > 1 ? (
            <View style={styles.billRow}>
              <View style={styles.billRowLeft}>
                <Text style={styles.discountLabel}>Total discount</Text>
              </View>
              <Text style={styles.discountValue}>-₹{discount.toFixed(2)}</Text>
            </View>
          ) : null}

          <View style={styles.billRow}>
            <View style={styles.billRowLeft}>
              <MaterialCommunityIcons name="bike" size={14} color={COLORS.textLight} />
              <Text style={styles.billRowLabel}>Delivery charge</Text>
            </View>
            {deliveryCharge > 0 ? (
              <Text style={styles.billRowValue}>₹{deliveryCharge.toFixed(2)}</Text>
            ) : (
              <Text style={styles.freeText}>FREE</Text>
            )}
          </View>

          <View style={styles.divider} />

          <View style={styles.grandTotalRow}>
            <Text style={styles.grandTotalLabel}>Grand total</Text>
            <Text style={styles.grandTotalValue}>₹{grandTotal.toFixed(2)}</Text>
          </View>

          {walletBalance > 0 ? (
            <>
              <TouchableOpacity
                style={[styles.billRow, styles.walletRow]}
                activeOpacity={0.8}
                onPress={() => setUseWallet((v) => !v)}
              >
                <View style={styles.billRowLeft}>
                  <MaterialCommunityIcons
                    name={useWallet ? 'checkbox-marked' : 'checkbox-blank-outline'}
                    size={18}
                    color={COLORS.primaryGreen}
                  />
                  <Text style={styles.billRowLabel}>
                    Use coins ({Number(wallet.balance_coins).toFixed(2)} = ₹{walletBalance.toFixed(2)})
                  </Text>
                </View>
                {walletUsed > 0 ? <Text style={styles.discountValue}>-₹{walletUsed.toFixed(2)}</Text> : null}
              </TouchableOpacity>
              {walletUsed > 0 ? (
                <View style={styles.grandTotalRow}>
                  <Text style={styles.grandTotalLabel}>To pay</Text>
                  <Text style={styles.grandTotalValue}>₹{toPay.toFixed(2)}</Text>
                </View>
              ) : null}
            </>
          ) : null}
        </View>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: route?.params?.exhibitionId && !isRent ? 14 : Math.max(insets.bottom, 16) }]}>
        {isRent ? (
          // Rent footer: why it can't be placed (if so), Cash on Delivery, and the same Place Order button.
          <>
            {rentQuoting && rentQuote ? (
              <View style={styles.checkingRow}>
                <ActivityIndicator size="small" color={COLORS.primaryGreen} />
                <Text style={styles.checkingText}>Checking availability…</Text>
              </View>
            ) : rentQuoteError || (rentLine && !rentLine.available) ? (
              <View style={styles.serviceBanner}>
                <Icon name="alert-circle" size={18} color="#B3402F" />
                <View style={styles.serviceBannerBody}>
                  <Text style={styles.serviceBannerText}>
                    {rentQuoteError || rentLine.reason || `Not available on ${rentLabel.toLowerCase()}`}
                  </Text>
                  {selectedAddress ? (
                    <View style={styles.serviceBannerActions}>
                      <TouchableOpacity style={styles.serviceBannerBtn} activeOpacity={0.8} onPress={changeAddress}>
                        <Text style={styles.serviceBannerBtnText}>Change Address</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </View>
              </View>
            ) : null}
            {rentOnlineAvailable ? (
              <View style={styles.paymentToggleRow}>
                {['cod', 'online'].map((m) => (
                  <TouchableOpacity
                    key={m}
                    style={[styles.paymentOption, rentMethod === m && styles.paymentOptionActive]}
                    onPress={() => setPaymentMethod(m)}
                  >
                    <MaterialCommunityIcons
                      name={m === 'cod' ? 'cash' : 'credit-card-outline'}
                      size={16}
                      color={rentMethod === m ? '#FFFFFF' : COLORS.primaryGreen}
                    />
                    <Text style={[styles.paymentOptionText, rentMethod === m && styles.paymentOptionTextActive]}>
                      {m === 'cod' ? 'COD' : 'Pay Online'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <View style={styles.paymentSingleRow}>
                <MaterialCommunityIcons name="cash" size={16} color={COLORS.primaryGreen} />
                <Text style={styles.paymentSingleText}>Payment Method: Cash on Delivery</Text>
              </View>
            )}
            {rentAutoPayShown ? (
              <View style={styles.autoPayCard}>
                <View style={styles.autoPayIconBox}>
                  <MaterialCommunityIcons name="autorenew" size={17} color="#4E7D5B" />
                </View>
                <View style={styles.autoPayTextBox}>
                  <Text style={styles.autoPayTitle}>AutoPay</Text>
                  <Text style={styles.autoPaySubtitle}>
                    {rentAutoPay
                      ? `The rest of the monthly rent${rentMonthly ? ` (₹${rentMonthly.toFixed(2)})` : ''} is charged automatically every month for the remaining ${rentMonths - 1} ${rentMonths - 1 === 1 ? 'month' : 'months'}, starting one month after delivery. You approve a one-time UPI AutoPay / card mandate now. The deposit and delivery are paid only once.`
                      : 'You pay the first month, deposit and delivery now. Pay each later month to the store yourself.'}
                  </Text>
                </View>
                <Switch
                  value={rentAutoPay}
                  onValueChange={setRentAutoPay}
                  trackColor={{ false: '#B3A6A1', true: '#4E7D5B' }}
                  thumbColor={'#FFFFFF'}
                  ios_backgroundColor="#B3A6A1"
                  style={styles.autoPaySwitch}
                />
              </View>
            ) : null}
            <TouchableOpacity
              style={[styles.placeOrderBtn, rentOrderDisabled && { opacity: 0.6 }]}
              activeOpacity={0.8}
              onPress={placeRentOrder}
              disabled={rentOrderDisabled}
            >
              <View style={styles.placeOrderLeft}>
                <Text style={styles.placeOrderTotal}>{rentAvailable ? `₹${rentPayNow.toFixed(2)}` : '—'}</Text>
                <Text style={styles.placeOrderTotalLabel}>Total</Text>
              </View>
              <View style={styles.placeOrderRight}>
                {placing ? <ActivityIndicator size="small" color="#FFFFFF" style={{ marginRight: 6 }} /> : null}
                <Text style={styles.placeOrderText}>{placing ? 'Placing…' : 'Place Order'}</Text>
                {!placing ? <Icon name="caret-forward" size={12} color="#FFFFFF" style={{ marginLeft: 6 }} /> : null}
              </View>
            </TouchableOpacity>
          </>
        ) : (
        <>
        {/* Delivery serviceability (2026-10-03; banner 2026-10-09): why Place Order is blocked,
            which address it was judged against, and a way to pick another. Picking one re-runs the
            check straight away (fetchCart on selectedAddressId change). */}
        {checking && selectedAddressId ? (
          <View style={styles.checkingRow}>
            <ActivityIndicator size="small" color={COLORS.primaryGreen} />
            <Text style={styles.checkingText}>Checking availability…</Text>
          </View>
        ) : storeClosedBlocked ? (
          <View style={styles.serviceBanner}>
            <Icon name="time-outline" size={18} color="#8C5A69" />
            <View style={styles.serviceBannerBody}>
              <Text style={styles.serviceBannerText}>{storeClosedNote}</Text>
            </View>
          </View>
        ) : deliveryBlocked ? (
          <View style={styles.serviceBanner}>
            <Icon name="alert-circle" size={18} color="#B3402F" />
            <View style={styles.serviceBannerBody}>
              <Text style={styles.serviceBannerText}>
                {addressLocationMissing
                  ? 'This address has no map location, so delivery can\'t be checked.'
                  : unserviceableItems.length && unserviceableItems.every((it) => it.serviceability === 'pincode_not_serviceable')
                    ? 'Delivery unavailable. This seller cannot deliver to this pincode currently.'
                    : NOT_DELIVERABLE}
              </Text>
              {selectedAddress ? (
                <Text style={styles.serviceBannerAddress} numberOfLines={2}>
                  {selectedAddress.label}: {selectedAddress.address_line}, {selectedAddress.city}
                </Text>
              ) : null}
              {!addressLocationMissing && unserviceableItems.length < cart.items.length ? (
                <Text style={styles.serviceBannerAddress}>
                  {unserviceableItems.length === 1 ? '1 item' : `${unserviceableItems.length} items`} can't be
                  delivered here — or remove {unserviceableItems.length === 1 ? 'it' : 'them'} to continue.
                </Text>
              ) : null}
              <View style={styles.serviceBannerActions}>
                {addressLocationMissing ? (
                  <TouchableOpacity
                    style={styles.serviceBannerBtn}
                    activeOpacity={0.8}
                    onPress={() => navigation.navigate('EcommerceAddressForm', { address: selectedAddress })}
                  >
                    <Text style={styles.serviceBannerBtnText}>Set Location</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity style={styles.serviceBannerBtn} activeOpacity={0.8} onPress={changeAddress}>
                  <Text style={styles.serviceBannerBtnText}>Change Address</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ) : stockBlocked ? (
          <View style={styles.serviceBanner}>
            <Icon name="alert-circle" size={18} color="#B3402F" />
            <View style={styles.serviceBannerBody}>
              <Text style={styles.serviceBannerText}>{stockNoteFor(stockBlockedItems[0])}</Text>
              {stockBlockedItems.length > 1 ? (
                <Text style={styles.serviceBannerAddress}>
                  {stockBlockedItems.length - 1} more {stockBlockedItems.length === 2 ? 'item needs' : 'items need'} updating.
                </Text>
              ) : null}
            </View>
          </View>
        ) : null}
        {supermart && !supermart.cod_enabled && !supermart.online_payment_enabled ? (
          <Text style={styles.noPaymentText}>No payment method is currently available for this store</Text>
        ) : codOnly ? (
          // Across India (2026-12-16): Cash on Delivery only.
          codAvailable ? (
            <View style={styles.paymentSingleRow}>
              <MaterialCommunityIcons name="radiobox-marked" size={16} color={COLORS.primaryGreen} />
              <Text style={styles.paymentSingleText}>Cash on Delivery</Text>
              <Text style={styles.codOnlyNote}> · Customers will pay when the order is delivered.</Text>
            </View>
          ) : (
            <Text style={styles.noPaymentText}>Cash on Delivery isn't available for this store, so this order can't be placed.</Text>
          )
        ) : codAvailable !== onlineAvailable ? (
          // Only one mode is actually choosable -- a toggle with nothing to toggle between reads
          // as a button that does nothing when tapped, so this shows plain text instead (client,
          // 2026-10-01). paymentMethod itself is already forced to the single available mode by
          // the effect above; this is display only.
          <View style={styles.paymentSingleRow}>
            <MaterialCommunityIcons
              name={codAvailable ? 'cash' : 'credit-card-outline'}
              size={16}
              color={COLORS.primaryGreen}
            />
            <Text style={styles.paymentSingleText}>
              Payment Method: {codAvailable ? 'Cash on Delivery' : 'Pay Online'}
            </Text>
          </View>
        ) : (
          <View style={styles.paymentToggleRow}>
            {!supermart || supermart.cod_enabled ? (
              <TouchableOpacity
                style={[styles.paymentOption, paymentMethod === 'cod' && styles.paymentOptionActive]}
                onPress={() => setPaymentMethod('cod')}
              >
                <MaterialCommunityIcons
                  name="cash"
                  size={16}
                  color={paymentMethod === 'cod' ? '#FFFFFF' : COLORS.primaryGreen}
                />
                <Text style={[styles.paymentOptionText, paymentMethod === 'cod' && styles.paymentOptionTextActive]}>
                  COD
                </Text>
              </TouchableOpacity>
            ) : null}
            {supermart && supermart.online_payment_enabled ? (
              <TouchableOpacity
                style={[styles.paymentOption, paymentMethod === 'online' && styles.paymentOptionActive]}
                onPress={() => setPaymentMethod('online')}
              >
                <MaterialCommunityIcons
                  name="credit-card-outline"
                  size={16}
                  color={paymentMethod === 'online' ? '#FFFFFF' : COLORS.primaryGreen}
                />
                <Text
                  style={[styles.paymentOptionText, paymentMethod === 'online' && styles.paymentOptionTextActive]}
                >
                  Pay Online
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        )}

        <TouchableOpacity
          style={[styles.placeOrderBtn, orderDisabled && { opacity: 0.6 }]}
          activeOpacity={0.8}
          onPress={() => placeOrder()}
          disabled={orderDisabled}
        >
          <View style={styles.placeOrderLeft}>
            <Text style={styles.placeOrderTotal}>₹{toPay.toFixed(2)}</Text>
            <Text style={styles.placeOrderTotalLabel}>Total</Text>
          </View>
          <View style={styles.placeOrderRight}>
            {placing ? <ActivityIndicator size="small" color="#FFFFFF" style={{ marginRight: 6 }} /> : null}
            <Text style={styles.placeOrderText}>{placing ? 'Placing…' : codOnly ? 'Place COD Order' : 'Place Order'}</Text>
            {!placing ? <Icon name="caret-forward" size={12} color="#FFFFFF" style={{ marginLeft: 6 }} /> : null}
          </View>
        </TouchableOpacity>
        </>
        )}
      </View>

      {/* Confirm before placing -- nothing is charged or sent until "Confirm". */}
      <Modal visible={confirmOpen} transparent animationType="fade" onRequestClose={() => setConfirmOpen(false)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setConfirmOpen(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.modalIconCircle}>
              <Icon name="bag-check-outline" size={28} color={COLORS.primaryGreen} />
            </View>
            <Text style={styles.modalTitle}>Place this order?</Text>
            <Text style={styles.modalMessage}>
              {cart.items.length} item{cart.items.length === 1 ? '' : 's'} · ₹{toPay.toFixed(2)} ·{' '}
              {paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online payment'}
            </Text>
            <TouchableOpacity
              style={styles.modalPrimaryBtn}
              activeOpacity={0.8}
              onPress={() => {
                setConfirmOpen(false);
                placeOrder(true);
              }}
            >
              <Text style={styles.modalPrimaryText}>{paymentMethod === 'cod' ? 'Confirm Order' : 'Confirm & Pay'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.modalSecondaryBtn} activeOpacity={0.7} onPress={() => setConfirmOpen(false)}>
              <Text style={styles.modalSecondaryText}>Cancel</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={addressModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAddressModalOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setAddressModalOpen(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.modalIconCircle}>
              <Icon name="location-outline" size={28} color={COLORS.primaryGreen} />
            </View>
            <Text style={styles.modalTitle}>Delivery Address Required</Text>
            <Text style={styles.modalMessage}>
              Please add a delivery address to place your order.
            </Text>
            <TouchableOpacity
              style={styles.modalPrimaryBtn}
              activeOpacity={0.8}
              onPress={() => {
                setAddressModalOpen(false);
                navigation.navigate('EcommerceAddresses', { selectMode: true, targetRoute: route?.params?.addressTarget || 'EcommerceCheckout' });
              }}
            >
              <Text style={styles.modalPrimaryText}>Add Address</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.modalSecondaryBtn}
              activeOpacity={0.7}
              onPress={() => setAddressModalOpen(false)}
            >
              <Text style={styles.modalSecondaryText}>Cancel</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Order placed -- no backdrop dismiss: the order exists now, so the only ways out are
          into it or back to the store (hardware Back = View Order). */}
      <Modal visible={!!placedOrder} transparent animationType="fade" onRequestClose={viewPlacedOrder}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <SuccessBurst color={ECOM.success || '#4E7D5B'} />
            <Reveal delay={350}>
              <Text style={[styles.successTitle, { textAlign: 'center' }]}>Order Placed Successfully!</Text>
              <Text style={styles.modalMessage}>
                Thank you for your order. The store has been notified and will start preparing it soon.
              </Text>
            </Reveal>
            {placedOrder ? (
              <Reveal delay={550} style={{ alignSelf: 'stretch' }}>
              <View style={styles.successDetails}>
                {placedOrder.number ? (
                  <View style={styles.successRow}>
                    <Text style={styles.successLabel}>Order ID</Text>
                    <Text style={styles.successValue} numberOfLines={1}>#{placedOrder.number}</Text>
                  </View>
                ) : null}
                <View style={styles.successRow}>
                  <Text style={styles.successLabel}>Amount</Text>
                  <Text style={styles.successValue}>₹{placedOrder.total.toFixed(2)}</Text>
                </View>
                <View style={styles.successRow}>
                  <Text style={styles.successLabel}>Payment</Text>
                  <Text style={styles.successValue}>
                    {placedOrder.method === 'online' ? (placedOrder.autoPay ? 'Paid Online · AutoPay on' : 'Paid Online') : 'Cash on Delivery'}
                  </Text>
                </View>
              </View>
              </Reveal>
            ) : null}
            <Reveal delay={750} style={{ alignSelf: 'stretch' }}>
              <TouchableOpacity style={styles.modalPrimaryBtn} activeOpacity={0.8} onPress={viewPlacedOrder}>
                <Text style={styles.modalPrimaryText}>View Order</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSecondaryBtn} activeOpacity={0.7} onPress={continueShopping}>
                <Text style={[styles.modalSecondaryText, { color: COLORS.primaryGreen }]}>Continue Shopping</Text>
              </TouchableOpacity>
            </Reveal>
          </View>
          <Confetti originY={Dimensions.get('window').height / 2 - 150} />
        </View>
      </Modal>
      {exhibitionBar}
      {renderCouponSheet()}
      <DeliverySlotSheet
        visible={slotSheetVendor !== null}
        title={
          slotGroups.length > 1
            ? `Delivery Slot – Section ${slotGroups.findIndex((g) => g.vendor_id === slotSheetVendor) + 1}`
            : 'Choose a delivery slot'
        }
        section={slotSheetVendor !== null ? slotSections?.[slotSheetVendor] : null}
        pick={slotSheetVendor !== null ? slotPicks[slotSheetVendor] : null}
        onPick={(p) => {
          setSlotPicks((cur) => ({ ...cur, [slotSheetVendor]: p }));
          setSlotSheetVendor(null);
        }}
        onClose={() => setSlotSheetVendor(null)}
        onRefresh={reloadSlots}
      />
    </View>
  );
}

// One label / value line of the rent bill, in the Bill details card's style.
function RentBillRow({ label, value }) {
  return (
    <View style={styles.billRow}>
      <View style={[styles.billRowLeft, styles.billRowLeftShrink]}>
        <Text style={styles.billRowLabel}>{label}</Text>
      </View>
      <Text style={[styles.billRowValue, styles.rentBillValue]} numberOfLines={2}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // ---- rent mode (2026-12-10) ----
  rentLoading: { flex: 1, marginVertical: 12 },
  rentTag: { fontSize: 12, fontWeight: '700', color: ECOM.accentDark, marginTop: 4 },
  rentBillValue: { flexShrink: 1, textAlign: 'right' },
  rentNote: { fontSize: 11, color: COLORS.textLight, marginTop: 8, lineHeight: 16 },
  // ---- seller sections + coupons (2026-11-19) ----
  sellerSection: { marginBottom: 14 },
  sellerHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10, paddingHorizontal: 4 },
  sellerName: { flex: 1, fontSize: 15, fontWeight: '700', color: COLORS.textDark, letterSpacing: 0.1 },
  sellerClosedNotice: { marginBottom: 8 },
  cartListClosed: { opacity: 0.6 },
  sellerCouponRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: COLORS.border, borderStyle: 'dashed',
    borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12, marginTop: 8, backgroundColor: '#FFFFFF',
  },
  sellerCouponOk: { borderColor: COLORS.primaryGreen, backgroundColor: COLORS.lightGreenBg, borderStyle: 'solid' },
  sellerCouponBad: { borderColor: '#BD96A1', backgroundColor: '#F1E3E7', borderStyle: 'solid' },
  sellerCouponTextCol: { flex: 1 },
  sellerCouponTitle: { fontSize: 13, fontWeight: '700', color: COLORS.textDark },
  sellerCouponApply: { fontSize: 13, fontWeight: '700', color: COLORS.primaryGreen },
  sellerCouponSub: { fontSize: 11, color: COLORS.textLight, marginTop: 2 },
  sellerCouponReason: { fontSize: 11, color: '#8C5A69', marginTop: 2 },
  sellerCouponSave: { fontSize: 13, fontWeight: '700', color: COLORS.primaryGreen },
  sellerCouponRemove: { fontSize: 12, fontWeight: '700', color: '#B3402F' },
  itemCouponNote: { fontSize: 11, color: COLORS.primaryGreen, fontWeight: '600', marginTop: 2 },
  billRowLeftShrink: { flex: 1, paddingRight: 8 },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 18, paddingTop: 18, maxHeight: '80%' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sheetTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: COLORS.textDark },
  sheetNote: { fontSize: 12, color: COLORS.textLight, marginTop: 4, marginBottom: 12 },
  sheetCodeRow: {
    flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border, borderRadius: 12,
    paddingHorizontal: 12, marginBottom: 12,
  },
  sheetCodeInput: { flex: 1, paddingVertical: 10, fontSize: 14, color: COLORS.textDark },
  sheetList: { flexGrow: 0 },
  sheetEmpty: { fontSize: 13, color: COLORS.textLight, textAlign: 'center', marginVertical: 20 },
  couponCard: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, padding: 12, marginBottom: 10 },
  couponCardOff: { backgroundColor: '#F4ECDF' },
  couponCardTop: { flexDirection: 'row', alignItems: 'center' },
  couponCodeBox: {
    borderWidth: 1, borderStyle: 'dashed', borderColor: COLORS.primaryGreen, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3,
    backgroundColor: COLORS.lightGreenBg,
  },
  couponCodeText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryGreen, letterSpacing: 0.5 },
  couponTitle: { fontSize: 14, fontWeight: '700', color: COLORS.textDark, marginTop: 8 },
  couponOffer: { fontSize: 12, color: '#2B1A1F', marginTop: 2 },
  couponDesc: { fontSize: 12, color: COLORS.textLight, marginTop: 2 },
  couponSave: { fontSize: 12, fontWeight: '700', color: COLORS.primaryGreen, marginTop: 6 },
  couponWhy: { fontSize: 12, color: '#8C5A69', marginTop: 6 },

  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  centerFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockedTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textDark,
    marginTop: 8,
  },
  blockedSub: {
    fontSize: 12,
    color: COLORS.textLight,
    textAlign: 'center',
  },
  noPaymentText: {
    fontSize: 12,
    color: COLORS.textLight,
    textAlign: 'center',
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  headerTitle: {
    fontSize: 21,
    fontWeight: '700',
    color: COLORS.textDark,
    letterSpacing: 0.2,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 28,
  },

  cartList: {
    marginBottom: 12,
  },
  cartItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 22,
    padding: 14,
    marginBottom: 12,
    shadowColor: '#2B1A1F',
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  // Furniture rental package lines (2026-12-23)
  pkgCard: { flexDirection: 'column', alignItems: 'stretch' },
  pkgHeadRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 6 },
  pkgLine: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderTopWidth: 1, borderTopColor: COLORS.border },
  pkgLineImage: {
    width: 44,
    height: 44,
    backgroundColor: '#EADFD0',
    borderRadius: 8,
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  pkgLineName: { fontSize: 13, fontWeight: '600', color: COLORS.textDark },
  pkgReplaced: { fontSize: 11, color: '#8C5A69', marginTop: 2 },
  itemImageContainer: {
    width: 76,
    height: 76,
    backgroundColor: '#EEE4D6',
    borderRadius: 16,
    marginRight: 14,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  itemImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  itemDetails: {
    flex: 1,
    justifyContent: 'center',
  },
  itemTitle: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.textDark,
    marginBottom: 4,
    lineHeight: 18,
  },
  itemWeight: { fontSize: 11.5, color: COLORS.textLight },
  removeItemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
    alignSelf: 'flex-start',
  },
  removeItemText: {
    fontSize: 11,
    color: '#B3402F',
    fontWeight: '600',
  },
  itemActionCol: {
    alignItems: 'flex-end',
    width: 96,
  },
  // Quantity stepper, a little bigger than before (2026-12-09) so - / + are easier to tap.
  qtyControl: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 999,
    height: 34,
    width: 96,
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  qtyBtn: {
    paddingHorizontal: 8,
    height: '100%',
    justifyContent: 'center',
  },
  qtyBtnText: { color: '#F4ECDF', fontSize: 18, fontWeight: '600' },
  qtyText: { color: '#F4ECDF', fontSize: 14.5, fontWeight: '700' },
  priceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  couponPriceCol: {
    alignItems: 'flex-end',
  },
  mrpText: { fontSize: 11, color: COLORS.textLight, textDecorationLine: 'line-through', marginRight: 5 },
  priceText: { fontSize: 15, fontWeight: '700', color: '#641E32' },

  addMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1.5,
    borderColor: COLORS.primaryGreen,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
    backgroundColor: '#FFFFFF',
    marginBottom: 22,
  },
  addMoreText: { fontSize: 12.5, color: COLORS.primaryGreen, fontWeight: '600', marginLeft: 4, letterSpacing: 0.3 },

  deliverySlotCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 22,
    padding: 16,
    marginBottom: 16,
  },
  slotHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  slotTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textDark,
    marginLeft: 8,
  },
  slotsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  slotChip: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    paddingVertical: 8,
    alignItems: 'center',
    marginHorizontal: 4,
  },
  slotChipActive: {
    backgroundColor: COLORS.primaryGreen,
    borderColor: COLORS.primaryGreen,
  },
  slotText: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.textDark,
  },
  slotTextActive: {
    color: '#FFFFFF',
  },
  slotNote: {
    fontSize: 10,
    color: COLORS.textLight,
    marginLeft: 4,
  },
  // Seller delivery slot sections (2026-11-24).
  slotLoading: { marginVertical: 8 },
  slotSection: {},
  slotSectionGap: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#EEE4D6' },
  slotSectionTitle: { fontSize: 12.5, fontWeight: '700', color: COLORS.textDark, marginBottom: 2 },
  slotSectionItems: { fontSize: 11.5, color: COLORS.textLight, marginBottom: 8 },
  slotPickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  slotPickRowOn: { borderColor: COLORS.primaryGreen, backgroundColor: COLORS.lightGreenBg },
  slotPickFlex: { flex: 1 },
  slotPickDay: { fontSize: 13, fontWeight: '700', color: COLORS.textDark },
  slotPickSub: { fontSize: 12, color: COLORS.textDark, marginTop: 1 },
  slotPickChange: { fontSize: 12.5, fontWeight: '700', color: COLORS.primaryGreen },
  slotNone: { fontSize: 12, color: COLORS.textLight, lineHeight: 17 },
  indiaUnavailable: { color: '#B3402F' },
  codOnlyNote: { fontSize: 11.5, color: COLORS.textLight, flexShrink: 1 },

  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 22,
    padding: 14,
    marginBottom: 16,
  },
  iconCircleBg: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.lightGreenBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  actionTitle: {
    flex: 1,
    fontSize: 13,
    color: COLORS.textDark,
    fontWeight: '500',
  },
  actionTextCol: {
    flex: 1,
    justifyContent: 'center',
  },
  actionSubTitle: {
    fontSize: 11,
    color: COLORS.textLight,
    marginTop: 2,
  },
  applyText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primaryGreen,
  },

  instructionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 22,
    padding: 10,
    marginBottom: 16,
  },
  instructionInput: {
    flex: 1,
    height: 40,
    backgroundColor: '#F4ECDF',
    borderRadius: 999,
    paddingHorizontal: 16,
    fontSize: 12.5,
    color: COLORS.textDark,
    marginRight: 8,
  },

  billDetailsCard: {
    marginTop: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 22,
    padding: 18,
  },
  billHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  billTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textDark, letterSpacing: 0.1 },
  billRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  billRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  billRowLabel: {
    fontSize: 12,
    color: COLORS.textLight,
    marginLeft: 8,
  },
  billRowValue: {
    fontSize: 13,
    color: COLORS.textDark,
    fontWeight: '500',
  },
  discountLabel: {
    fontSize: 12,
    color: COLORS.primaryGreen,
    fontWeight: '600',
    marginLeft: 8,
  },
  discountValue: {
    fontSize: 13,
    color: COLORS.primaryGreen,
    fontWeight: '600',
  },
  freeText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.blueText,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 12,
  },
  walletRow: {
    marginTop: 10,
  },
  grandTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  grandTotalLabel: { fontSize: 15, fontWeight: '700', color: COLORS.textDark },
  grandTotalValue: { fontSize: 17, fontWeight: '700', color: '#641E32' },

  footer: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 24,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    shadowColor: '#2B1A1F',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: -6 },
    elevation: 10,
  },
  paymentToggleRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  // Rent AutoPay card -- the Subscription page's Auto-renew card look (PaymentSummary.jsx).
  autoPayCard: {
    backgroundColor: '#EAF1EA',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#4E7D5B',
    padding: 9,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  autoPayIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
  },
  autoPayTextBox: { flex: 1, paddingRight: 6 },
  autoPayTitle: { fontSize: 13, fontWeight: '700', color: '#2B1A1F', marginBottom: 1 },
  autoPaySubtitle: { fontSize: 10, color: '#7D6F70', lineHeight: 13 },
  autoPaySwitch: {
    transform: Platform.OS === 'ios' ? [{ scaleX: 0.75 }, { scaleY: 0.75 }] : [{ scaleX: 0.85 }, { scaleY: 0.85 }],
  },
  paymentSingleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 16,
  },
  paymentSingleText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textDark,
  },
  paymentOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingVertical: 11,
    backgroundColor: '#FFFFFF',
  },
  paymentOptionActive: {
    backgroundColor: COLORS.primaryGreen,
    borderColor: COLORS.primaryGreen,
  },
  paymentOptionText: { fontSize: 13, fontWeight: '600', color: COLORS.textDark, letterSpacing: 0.2 },
  paymentOptionTextActive: { color: '#F4ECDF' },
  placeOrderBtn: {
    flexDirection: 'row',
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 999,
    overflow: 'hidden',
    minHeight: 54,
  },
  placeOrderLeft: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    justifyContent: 'center',
    borderRightWidth: 1,
    borderColor: 'rgba(244,236,223,0.3)',
  },
  placeOrderTotal: { fontSize: 16, fontWeight: '700', color: '#F4ECDF' },
  placeOrderTotalLabel: { fontSize: 10.5, color: '#EADFD0' },
  placeOrderRight: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeOrderText: { fontSize: 14.5, fontWeight: '700', color: '#F4ECDF', letterSpacing: 0.3 },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 24,
    alignItems: 'center',
  },
  modalIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.lightGreenBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textDark,
    marginBottom: 6,
    textAlign: 'center',
  },
  modalMessage: {
    fontSize: 13,
    color: COLORS.textLight,
    textAlign: 'center',
    marginBottom: 20,
  },
  modalPrimaryBtn: {
    width: '100%',
    backgroundColor: COLORS.primaryGreen,
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
  },
  modalPrimaryText: { fontSize: 14.5, fontWeight: '700', color: '#F4ECDF', letterSpacing: 0.3 },
  modalSecondaryBtn: {
    width: '100%',
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  modalSecondaryText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textLight,
  },

  // Delivery serviceability (2026-10-03)
  cartItemCardBlocked: { borderColor: '#B3402F', backgroundColor: '#F8E9E6' },
  itemBadge: { marginTop: 4, marginBottom: 0 },
  // Not serviceable (2026-10-05): + is inert -- more of an item that can't be delivered helps nobody; − / Remove still work.
  qtyBtnDisabled: { opacity: 0.35 },
  serviceBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#F8E9E6',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  serviceBannerText: { flex: 1, fontSize: 12, lineHeight: 17, color: '#B3402F', fontWeight: '600' },
  serviceBannerBody: { flex: 1 },
  serviceBannerAddress: { fontSize: 11.5, lineHeight: 16, color: '#B3402F', marginTop: 4 },
  serviceBannerActions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  serviceBannerBtn: {
    borderWidth: 1,
    borderColor: COLORS.primaryGreen,
    backgroundColor: COLORS.background,
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  serviceBannerBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryGreen },
  checkingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  checkingText: { fontSize: 12, color: COLORS.textLight },
  // Stock (2026-10-09): red when the item blocks the order, softer when it's just at the limit.
  stockNote: { fontSize: 11, color: '#B3402F', fontWeight: '600', marginTop: 4 },
  stockNoteSoft: { color: '#8C5A69', fontWeight: '500' },

  successRing: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: COLORS.lightGreenBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  successCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COLORS.primaryGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textDark,
    marginBottom: 6,
    textAlign: 'center',
  },
  successDetails: {
    width: '100%',
    backgroundColor: '#EEE4D6',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 18,
  },
  successRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
  },
  successLabel: {
    fontSize: 12.5,
    color: COLORS.textLight,
  },
  successValue: {
    flexShrink: 1,
    marginLeft: 12,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textDark,
  },
  // ---- empty cart ----
  emptyCartWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingBottom: 80 },
  emptyCartRingOuter: { width: 132, height: 132, borderRadius: 66, backgroundColor: '#F3E6EA', alignItems: 'center', justifyContent: 'center', marginBottom: 26 },
  emptyCartRingInner: { width: 92, height: 92, borderRadius: 46, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5CBD2', alignItems: 'center', justifyContent: 'center' },
  emptyCartTitle: { fontSize: 24, fontWeight: '700', color: COLORS.textDark, letterSpacing: 0.2, textAlign: 'center' },
  emptyCartSub: { fontSize: 14, color: COLORS.textLight, textAlign: 'center', lineHeight: 21, marginTop: 8 },
  emptyCartBtn: { marginTop: 28, backgroundColor: COLORS.primaryGreen, borderRadius: 999, paddingVertical: 15, paddingHorizontal: 40, minWidth: 220, alignItems: 'center' },
  emptyCartBtnText: { fontSize: 15, fontWeight: '700', color: '#F4ECDF', letterSpacing: 0.4 },
});
