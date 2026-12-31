import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  StatusBar,
  Modal,
  Pressable,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import * as tryBuyApi from '../../../../api/endpoints/tryBuy';
import { resolveImage } from '../../imageUrl';
import { showToast, confirm } from '../../toast';
import { useDispatch, useStore } from 'react-redux';
import { addTryAtHomeItem, lineIdOf } from '../../../../store/slices/tryAtHomeSlice';
import { dayLabel } from '../../tryBuySlots';
import {
  SHARE_ACCENT,
  Avatar,
  AvatarStack,
  firstNameOf,
  rupees,
  feeText,
  shareTryBuyInvite,
  shareAddClosed,
  SHARE_CUTOFF_MESSAGE,
} from './sharedTryBuyUi';

const MAX_QTY = 5; // same bound the server checks (utils/tryBuy MAX_QTY)
const SLOT_OFF_TEXT = { full: 'Fully booked', closed: 'Booking closed', ended: 'Ended', disabled: 'Unavailable' };

const ago = (ts) => {
  const t = new Date(ts).getTime();
  if (!t) return '';
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  return `${Math.round(h / 24)} d ago`;
};

const REQUEST_STATUS = {
  requested: 'Waiting for the seller to accept',
  accepted: 'Accepted by the seller',
  rejected: 'Declined by the seller',
  cancelled: 'Cancelled',
};

// Shared Try & Buy cart (2026-11-17, client mock). Everyone in the share sees every member's
// items; each person changes only their own (the owner may change any). The owner sets the
// slot / address and confirms ONE booking for everyone; guests tap "Done · notify <owner>".
// Once booked the same screen shows the confirmation and the cart is locked.
export default function SharedTryBuyCartScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const dispatch = useDispatch();
  const store = useStore();
  const shareId = route?.params?.shareId;
  const [share, setShare] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(null); // item id / 'notify' / 'book' / 'details'
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [slotOpen, setSlotOpen] = useState(false);

  const load = useCallback(async () => {
    if (!shareId) return;
    try {
      const r = await tryBuyApi.getShare(shareId);
      // One Try & Buy cart (2026-11-18): the owner's open share lives in their own Try & Buy
      // cart (friends' items show there too), so the owner never gets a separate shared cart.
      // Their items are put back first -- shares made before this kept them only here.
      if (r.data.is_owner && r.data.status === 'open') {
        restoreOwnItems(r.data, r.data.members.find((m) => m.is_you)?.items || []);
        navigation.replace('EcommerceTryAtHomeCart');
        return;
      }
      setShare(r.data);
      setError(null);
    } catch (e) {
      setError(e.message || 'Could not load the shared Try & Buy');
    } finally {
      setRefreshing(false);
    }
    // restoreOwnItems only reads the store and dispatches -- stable for this screen's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shareId, navigation]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // The owner picked a different address (AddressList selectMode -> selectedAddressId).
  useEffect(() => {
    const id = route?.params?.selectedAddressId;
    if (!id || !share?.is_owner) return;
    navigation.setParams({ selectedAddressId: undefined });
    setBusy('details');
    tryBuyApi
      .updateShare(shareId, { address_id: id })
      .then((r) => setShare(r.data))
      .catch((e) => showToast(e.message))
      .finally(() => setBusy(null));
  }, [route?.params?.selectedAddressId, share?.is_owner, shareId, navigation]);

  const ownerFirst = firstNameOf(share?.owner?.name);
  const label = share?.label || 'Try & Buy';

  const setQty = async (item, qty) => {
    if (qty > MAX_QTY) return showToast(`Up to ${MAX_QTY} per item`);
    // Share from a placed order (2026-11-18): nothing more can be added past the cutoff.
    if (qty > item.qty && shareAddClosed(share)) return showToast(SHARE_CUTOFF_MESSAGE);
    if (qty < 1) {
      const ok = await confirm({
        title: 'Remove item?',
        message: `${item.name} will be removed from this shared ${label}.`,
        confirmText: 'Remove',
        destructive: true,
      });
      if (!ok) return;
    }
    setBusy(item.id);
    try {
      const r =
        qty < 1
          ? await tryBuyApi.removeShareItem(shareId, item.id)
          : await tryBuyApi.updateShareItem(shareId, item.id, qty);
      setShare(r.data);
    } catch (e) {
      showToast(e.message);
      load();
    } finally {
      setBusy(null);
    }
  };

  const notifyOwner = async () => {
    setBusy('notify');
    try {
      await tryBuyApi.notifyShareOwner(shareId);
      showToast(`${ownerFirst} has been notified`);
      if (navigation.canGoBack()) navigation.goBack();
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(null);
    }
  };

  const book = async () => {
    setBusy('book');
    try {
      const r = await tryBuyApi.bookShare(shareId);
      setShare(r.data);
    } catch (e) {
      showToast(e.message);
      if (e.payload?.code === 'ADDRESS_LOCATION_MISSING') navigation.navigate('EcommerceAddresses', { selectMode: true, targetRoute: 'SharedTryBuyCart' });
      load();
    } finally {
      setBusy(null);
    }
  };

  const shareAgain = () =>
    shareTryBuyInvite({
      code: share.code,
      ownerName: share.owner?.name,
      storeName: share.vendor_name,
      slotText: share.slot?.text,
      fee: share.summary?.delivery_charge,
    }).catch((e) => showToast(e.message));

  const leave = async () => {
    const ok = await confirm({
      title: `Leave ${ownerFirst}'s ${label}?`,
      message: 'Your items will be removed from this booking.',
      confirmText: 'Leave',
      destructive: true,
    });
    if (!ok) return;
    try {
      await tryBuyApi.leaveShare(shareId);
      setPeopleOpen(false);
      navigation.popToTop();
    } catch (e) {
      showToast(e.message);
    }
  };

  const goHome = () => navigation.popToTop();

  // Owner stops sharing (2026-11-17): the link stops working, friends' items go, and the owner's
  // own items come back into their personal Try & Buy cart.
  // A line already in the cart (the cart keeps its products while shared, 2026-11-18) is not
  // added again -- that would double its quantity.
  function restoreOwnItems(sh, items) {
    const have = new Set(store.getState().tryAtHome.items.map((l) => l.lineId));
    items
      .filter((it) => !have.has(lineIdOf(it.product_id, it.variant_id ?? null, it.color ?? null)))
      .forEach((it) =>
        dispatch(
          addTryAtHomeItem({
            qty: it.qty,
            productId: it.product_id,
            variantId: it.variant_id ?? null,
            variantName: it.variant_name || null,
            color: it.color ?? null,
            vendorId: sh.vendor_id,
            vendorName: sh.vendor_name,
            orgId: sh.org_id,
            name: it.name,
            brand: it.brand,
            image: it.image_url,
            price: it.price,
            mrp: it.mrp,
            sizeOptions: [],
            colors: it.color ? [it.color] : [],
          }),
        ),
      );
  }

  const cancelSharing = async () => {
    const ok = await confirm({
      title: `Cancel shared ${label}?`,
      message: 'The link will stop working and friends\' items will be removed. Your own items go back to your Try & Buy cart.',
      confirmText: 'Cancel sharing',
      cancelText: 'Keep',
      destructive: true,
    });
    if (!ok) return;
    try {
      const r = await tryBuyApi.cancelShare(shareId);
      setPeopleOpen(false);
      restoreOwnItems(share, r.data.items || []);
      showToast('Sharing cancelled');
      navigation.replace('EcommerceTryAtHomeCart');
    } catch (e) {
      showToast(e.message);
    }
  };

  // Expired (owner): share it again -- same booking and code, link valid for another 7 days.
  const reshare = async () => {
    const mine = share.members.find((m) => m.is_you)?.items || [];
    if (!mine.length) return showToast('Add an item first');
    setBusy('reshare');
    try {
      await tryBuyApi.createShare({
        items: mine.map((it) => ({ product_id: it.product_id, variant_id: it.variant_id, color: it.color, qty: it.qty })),
      });
      await load();
      shareAgain();
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(null);
    }
  };

  if (!share) {
    return (
      <View style={[styles.container, styles.center, { paddingTop: insets.top }]}>
        {error ? (
          <TouchableOpacity onPress={load} style={styles.center}>
            <Text style={styles.errorText}>{error}</Text>
            <Text style={styles.retry}>Tap to retry</Text>
          </TouchableOpacity>
        ) : (
          <ActivityIndicator color={SHARE_ACCENT} />
        )}
      </View>
    );
  }

  if (share.status === 'booked') return <Booked share={share} insets={insets} onHome={goHome} navigation={navigation} />;
  if (share.status !== 'open') {
    return (
      <Closed
        share={share}
        insets={insets}
        onBack={() => (navigation.canGoBack() ? navigation.goBack() : goHome())}
        onReshare={reshare}
        resharing={busy === 'reshare'}
        onCancel={cancelSharing}
      />
    );
  }

  const isOwner = share.is_owner;
  const s = share.summary;
  const blocker = !isOwner
    ? null
    : !s.items_count
    ? 'Add at least one item'
    : s.unavailable_count
    ? 'Remove the unavailable items to continue'
    : !share.address
    ? 'Choose a delivery address'
    : !share.slot
    ? 'Choose a delivery slot'
    : null;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={10}>
          <Icon name="arrow-back" size={22} color="#2B1A1F" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Shared {label}</Text>
        <TouchableOpacity style={styles.peopleBtn} onPress={() => setPeopleOpen(true)} hitSlop={8}>
          <Icon name="people-outline" size={17} color={SHARE_ACCENT} />
          <Text style={styles.peopleBtnText}>People</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
      >
        <View style={styles.infoBanner}>
          <Icon name="checkmark-circle" size={16} color={SHARE_ACCENT} />
          <Text style={styles.infoText}>
            {isOwner
              ? 'Friends add their own items here. Review everything and confirm the booking when ready.'
              : `${ownerFirst} will review and confirm this booking. You can add or remove only your items.`}
          </Text>
        </View>

        {/* Booking details */}
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>Booking details</Text>
            {!isOwner ? (
              <View style={styles.setBy}>
                <Icon name="lock-closed-outline" size={12} color="#7D6F70" />
                <Text style={styles.setByText}>Set by owner</Text>
              </View>
            ) : busy === 'details' ? (
              <ActivityIndicator size="small" color={SHARE_ACCENT} />
            ) : null}
          </View>
          <DetailRow icon="storefront-outline" text={share.vendor_name} />
          <DetailRow
            icon="calendar-outline"
            text={share.slot ? share.slot.text : isOwner ? 'Choose a delivery slot' : 'Slot not chosen yet'}
            muted={!share.slot}
            action={isOwner ? (share.slot ? 'Change' : 'Choose') : null}
            onPress={isOwner ? () => setSlotOpen(true) : null}
          />
          <DetailRow
            icon="location-outline"
            text={
              share.address
                ? isOwner
                  ? [share.address.contact_name, share.address.address_line, share.address.city].filter(Boolean).join(' · ')
                  : `${firstNameOf(share.address.contact_name || share.owner.name)}'s address · ${share.address.area}`
                : isOwner
                ? 'Choose a delivery address'
                : 'Address not chosen yet'
            }
            muted={!share.address}
            action={isOwner ? (share.address ? 'Change' : 'Choose') : null}
            onPress={
              isOwner
                ? () => navigation.navigate('EcommerceAddresses', { selectMode: true, targetRoute: 'SharedTryBuyCart' })
                : null
            }
            last
          />
        </View>

        {/* Members and their items */}
        {share.members.map((m) => (
          <View key={String(m.user_id)} style={[styles.section, m.is_you && styles.sectionMine]}>
            <View style={styles.memberHead}>
              <Avatar name={m.name} userId={m.user_id} size={34} />
              <View style={styles.flex1}>
                <View style={styles.memberNameRow}>
                  <Text style={styles.memberName} numberOfLines={1}>
                    {m.name}
                    {m.is_you ? ' (you)' : ''}
                  </Text>
                  {m.role === 'owner' ? (
                    <View style={[styles.badge, styles.badgeOwner]}>
                      <Icon name="star" size={10} color={SHARE_ACCENT} />
                      <Text style={styles.badgeOwnerText}>Owner</Text>
                    </View>
                  ) : m.is_you ? (
                    <View style={[styles.badge, styles.badgeYou]}>
                      <Text style={styles.badgeYouText}>You</Text>
                    </View>
                  ) : (
                    <View style={[styles.badge, styles.badgeJoined]}>
                      <Text style={styles.badgeJoinedText}>Joined</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.memberSub}>
                  {m.items.length
                    ? `${m.items_count} ${m.items_count === 1 ? 'item' : 'items'} · ${
                        m.role === 'owner' ? 'booking owner' : m.is_you ? 'added by you' : `added by ${firstNameOf(m.name)}`
                      }`
                    : `Joined ${ago(m.joined_at)}`}
                </Text>
              </View>
            </View>

            {m.items.length ? (
              m.items.map((it) => (
                <View key={String(it.id)} style={styles.itemRow}>
                  <Image source={{ uri: resolveImage(it.image_url) }} style={[styles.itemImage, !it.available && styles.dim]} />
                  <View style={styles.flex1}>
                    <Text style={styles.itemBrand} numberOfLines={1}>
                      {it.brand ? String(it.brand).toUpperCase() : it.name}
                    </Text>
                    <Text style={styles.itemMeta} numberOfLines={1}>
                      {[it.brand ? it.name : null, it.color, it.variant_name ? `Size ${it.variant_name}` : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                    {it.available ? (
                      <Text style={styles.itemPrice}>{rupees(it.price)}</Text>
                    ) : (
                      <Text style={styles.itemOff}>{it.reason || 'No longer available'}</Text>
                    )}
                  </View>
                  {it.can_edit ? (
                    busy === it.id ? (
                      <ActivityIndicator color={SHARE_ACCENT} style={styles.stepperBusy} />
                    ) : (
                      <View style={styles.stepper}>
                        <TouchableOpacity style={styles.stepBtn} onPress={() => setQty(it, it.qty - 1)} hitSlop={6}>
                          <Icon name="remove" size={16} color="#FFFFFF" />
                        </TouchableOpacity>
                        <Text style={styles.stepQty}>{it.qty}</Text>
                        <TouchableOpacity style={styles.stepBtn} onPress={() => setQty(it, it.qty + 1)} hitSlop={6}>
                          <Icon name="add" size={16} color="#FFFFFF" />
                        </TouchableOpacity>
                      </View>
                    )
                  ) : (
                    <View style={styles.lockedQty}>
                      {it.qty > 1 ? <Text style={styles.lockedQtyText}>×{it.qty}</Text> : null}
                      <Icon name="lock-closed-outline" size={14} color="#B3A6A1" />
                    </View>
                  )}
                </View>
              ))
            ) : (
              <View style={styles.noItems}>
                <Text style={styles.noItemsText}>No items added yet</Text>
              </View>
            )}
          </View>
        ))}

        {/* Summary */}
        <View style={styles.section}>
          <Text style={styles.summaryTitle}>SUMMARY</Text>
          <View style={styles.sumRow}>
            <Text style={styles.sumLabel}>Items value ({s.items_count}) · pay after trial</Text>
            <Text style={styles.sumValue}>{rupees(s.items_value)}</Text>
          </View>
          <View style={styles.feeBox}>
            <MaterialCommunityIcons name="truck-outline" size={20} color={SHARE_ACCENT} />
            <View style={styles.flex1}>
              <Text style={styles.feeTitle}>One delivery charge · {feeText(s.delivery_charge)}</Text>
              <Text style={styles.feeSub}>Paid by {isOwner ? 'you' : ownerFirst} for everyone</Text>
            </View>
            <Text style={styles.feeYou}>You pay {isOwner ? feeText(s.delivery_charge) : '₹0'}</Text>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {shareAddClosed(share) ? <Text style={styles.blocker}>{SHARE_CUTOFF_MESSAGE}</Text> : null}
        {blocker ? <Text style={styles.blocker}>{blocker}</Text> : null}
        <View style={styles.footerRow}>
          <TouchableOpacity
            style={styles.outlineBtn}
            activeOpacity={0.9}
            onPress={() =>
              shareAddClosed(share) ? showToast(SHARE_CUTOFF_MESSAGE) : navigation.navigate('SharedTryBuyStore', { shareId })
            }
          >
            <Text style={[styles.outlineBtnText, shareAddClosed(share) && styles.btnOff]}>Add more</Text>
          </TouchableOpacity>
          {isOwner ? (
            <TouchableOpacity
              style={[styles.primaryBtn, (!!blocker || busy === 'book') && styles.btnOff]}
              activeOpacity={0.9}
              disabled={!!blocker || busy === 'book'}
              onPress={book}
            >
              {busy === 'book' ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryBtnText}>Confirm booking</Text>}
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.primaryBtn, busy === 'notify' && styles.btnOff]}
              activeOpacity={0.9}
              disabled={busy === 'notify'}
              onPress={notifyOwner}
            >
              {busy === 'notify' ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText} numberOfLines={1}>
                  Done · notify {ownerFirst}
                </Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* People */}
      <Modal visible={peopleOpen} transparent animationType="slide" onRequestClose={() => setPeopleOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setPeopleOpen(false)} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.grabber} />
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>People in this booking</Text>
            <TouchableOpacity onPress={() => setPeopleOpen(false)} hitSlop={8}>
              <Icon name="close" size={22} color="#2B1A1F" />
            </TouchableOpacity>
          </View>
          {share.members.map((m) => (
            <View key={String(m.user_id)} style={styles.personRow}>
              <Avatar name={m.name} userId={m.user_id} size={34} />
              <View style={styles.flex1}>
                <Text style={styles.memberName}>
                  {m.name}
                  {m.is_you ? ' (you)' : ''}
                </Text>
                <Text style={styles.memberSub}>
                  {m.role === 'owner' ? 'Owner' : `Joined ${ago(m.joined_at)}`} · {m.items_count}{' '}
                  {m.items_count === 1 ? 'item' : 'items'}
                </Text>
              </View>
            </View>
          ))}
          <View style={styles.codeBox}>
            <Text style={styles.codeLabel}>Join code</Text>
            <Text style={styles.codeValue}>{share.code}</Text>
          </View>
          <TouchableOpacity style={[styles.primaryBtn, styles.sheetBtn]} onPress={shareAgain} activeOpacity={0.9}>
            <Text style={styles.primaryBtnText}>Invite more people</Text>
          </TouchableOpacity>
          {!isOwner ? (
            <TouchableOpacity style={styles.leaveBtn} onPress={leave}>
              <Text style={styles.leaveText}>Leave this booking</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.leaveBtn} onPress={cancelSharing}>
              <Text style={styles.leaveText}>Cancel sharing</Text>
            </TouchableOpacity>
          )}
          {share.expires_at ? (
            <Text style={styles.expiryNote}>Link works until {expiryText(share.expires_at)}</Text>
          ) : null}
        </View>
      </Modal>

      {isOwner ? (
        <SlotSheet
          visible={slotOpen}
          share={share}
          insets={insets}
          onClose={() => setSlotOpen(false)}
          onPicked={(r) => {
            setShare(r);
            setSlotOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

function DetailRow({ icon, text, muted, action, onPress, last }) {
  const Wrap = onPress ? TouchableOpacity : View;
  return (
    <Wrap style={[styles.detailRow, !last && styles.detailRowLine]} onPress={onPress} activeOpacity={0.8}>
      <Icon name={icon} size={17} color="#7D6F70" />
      <Text style={[styles.detailText, muted && styles.detailMuted]} numberOfLines={2}>
        {text}
      </Text>
      {action ? <Text style={styles.detailAction}>{action}</Text> : null}
    </Wrap>
  );
}

// Owner's slot picker -- the seller's slots, server-decided states; picking saves it on the share.
function SlotSheet({ visible, share, insets, onClose, onPicked }) {
  const [data, setData] = useState(null);
  const [day, setDay] = useState(null);
  const [saving, setSaving] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    if (!visible) return;
    setData(null);
    setErr(null);
    tryBuyApi
      .vendorSlots(share.vendor_id)
      .then((r) => {
        setData(r.data);
        const days = r.data.days || [];
        const pick =
          (share.slot && days.find((d) => d.date === share.slot.date)) ||
          days.find((d) => d.slots.some((x) => x.state === 'available')) ||
          days[0];
        setDay(pick?.date || null);
      })
      .catch((e) => setErr(e.message || 'Could not load slots'));
  }, [visible, share.vendor_id, share.slot]);

  const pickSlot = async (slot) => {
    setSaving(slot.slot_id);
    try {
      const r = await tryBuyApi.updateShare(share.id, { slot_id: slot.slot_id, slot_date: day });
      onPicked(r.data);
    } catch (e) {
      setErr(e.message);
    } finally {
      setSaving(null);
    }
  };

  const current = (data?.days || []).find((d) => d.date === day);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={styles.grabber} />
        <View style={styles.sheetHead}>
          <Text style={styles.sheetTitle}>Choose a delivery slot</Text>
          <TouchableOpacity onPress={onClose} hitSlop={8}>
            <Icon name="close" size={22} color="#2B1A1F" />
          </TouchableOpacity>
        </View>
        {err ? <Text style={styles.errorText}>{err}</Text> : null}
        {!data ? (
          err ? null : <ActivityIndicator color={SHARE_ACCENT} style={styles.sheetLoader} />
        ) : !data.days.length ? (
          <Text style={styles.memberSub}>This seller has no delivery slots open right now.</Text>
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayRow}>
              {data.days.map((d) => {
                const on = d.date === day;
                return (
                  <TouchableOpacity key={d.date} style={[styles.dayChip, on && styles.dayChipOn]} onPress={() => setDay(d.date)}>
                    <Text style={[styles.dayChipText, on && styles.dayChipTextOn]}>{dayLabel(d.date, data.today)}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <ScrollView style={styles.slotList}>
              {(current?.slots || []).map((x) => {
                const ok = x.state === 'available';
                const on = share.slot && share.slot.slot_id === x.slot_id && share.slot.date === day;
                return (
                  <TouchableOpacity
                    key={String(x.slot_id)}
                    style={[styles.slotRow, on && styles.slotRowOn, !ok && styles.slotRowOff]}
                    disabled={!ok || !!saving}
                    onPress={() => pickSlot(x)}
                  >
                    <Icon name={on ? 'radio-button-on' : 'radio-button-off'} size={19} color={on ? SHARE_ACCENT : '#B3A6A1'} />
                    <Text style={[styles.slotText, !ok && styles.detailMuted]}>{x.label}</Text>
                    {saving === x.slot_id ? (
                      <ActivityIndicator size="small" color={SHARE_ACCENT} />
                    ) : (
                      <Text style={[styles.slotLeft, !ok && styles.detailMuted]}>
                        {ok ? `${x.remaining} left` : SLOT_OFF_TEXT[x.state] || 'Unavailable'}
                      </Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </>
        )}
      </View>
    </Modal>
  );
}

// Booked: the confirmation (client mock) -- the shared cart is locked from here on.
function Booked({ share, insets, onHome, navigation }) {
  const isOwner = share.is_owner;
  const with_ = share.members.filter((m) => m.items_count > 0);
  const breakdown = with_.map((m) => `${firstNameOf(m.name)} ${m.items_count}`).join(' · ');
  const others = share.members.filter((m) => m.role !== 'owner').map((m) => firstNameOf(m.name));
  const othersText = others.length > 1 ? `${others.slice(0, -1).join(', ')} and ${others[others.length - 1]}` : others[0];
  const s = share.summary;
  const items = share.members.reduce((n, m) => n + m.items_count, 0);
  const req = share.request;
  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#F1E3E7" />
      <ScrollView contentContainerStyle={styles.bookedScroll}>
        <View style={styles.bookedTop}>
          <View style={styles.bookedCheck}>
            <Icon name="checkmark" size={34} color="#FFFFFF" />
          </View>
          <Text style={styles.bookedTitle}>
            {req && req.status !== 'requested' && req.status !== 'accepted' ? REQUEST_STATUS[req.status] : 'Shared booking confirmed!'}
          </Text>
          <Text style={styles.bookedSub}>
            One combined order has been sent to {share.vendor_name}. Everyone has been notified.
          </Text>
        </View>

        <View style={styles.bookedCard}>
          <View style={styles.bookedIdRow}>
            <View style={styles.flex1}>
              <Text style={styles.bookedIdLabel}>Shared order ID</Text>
              <Text style={styles.bookedId}>#{req?.order_number || share.code}</Text>
            </View>
            <View style={styles.sharedPill}>
              <View style={styles.sharedDot} />
              <Text style={styles.sharedPillText}>Shared · {share.members.length} people</Text>
            </View>
          </View>
          <View style={styles.bookedPeople}>
            <AvatarStack members={share.members} size={26} max={4} />
            <Text style={styles.bookedPeopleText} numberOfLines={1}>
              {items} {items === 1 ? 'item' : 'items'}
              {breakdown ? ` · ${breakdown}` : ''}
            </Text>
          </View>
          {req ? <Text style={styles.reqStatus}>{REQUEST_STATUS[req.status] || req.status}</Text> : null}
          <BookedRow label="Delivery slot" value={share.slot ? share.slot.text : '—'} />
          <BookedRow
            label="Deliver to"
            value={
              share.address
                ? isOwner
                  ? [share.address.contact_name, share.address.city, share.address.pincode].filter(Boolean).join(' · ')
                  : `${firstNameOf(share.address.contact_name || share.owner.name)} · ${share.address.area}`
                : '—'
            }
          />
          <BookedRow label="Delivery charge · one for everyone" value={feeText(s.delivery_charge)} green />
          <BookedRow label="Items value · pay after trial" value={rupees(s.items_value)} last />
        </View>

        <View style={styles.lockNote}>
          <Icon name="lock-closed-outline" size={15} color="#7D6F70" />
          <Text style={styles.lockNoteText}>
            Shared cart is locked.{' '}
            {othersText
              ? isOwner
                ? `${othersText} can track the order but can no longer add items.`
                : 'You can track the order but can no longer add items.'
              : 'Items can no longer be added.'}
          </Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, styles.footerRow, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <TouchableOpacity style={styles.outlineBtn} onPress={onHome} activeOpacity={0.9}>
          <Text style={styles.outlineBtnText}>Back to home</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => navigation.navigate('EcommerceTryBuyRequests')}
          activeOpacity={0.9}
        >
          <Text style={styles.primaryBtnText}>Track order</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// Expired or cancelled (2026-11-17): nothing can be added or changed. An expired one's owner can
// share it again (same booking, link valid for another 7 days) or cancel it.
function Closed({ share, insets, onBack, onReshare, resharing, onCancel }) {
  const expired = share.status === 'expired';
  const ownerFirst = firstNameOf(share.owner?.name);
  return (
    <View style={[styles.container, styles.center, styles.closedWrap, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#EEE4D6" />
      <View style={styles.closedIcon}>
        <Icon name={expired ? 'time-outline' : 'close'} size={32} color="#7D6F70" />
      </View>
      <Text style={styles.closedTitle}>
        {expired ? 'This shared Try & Buy has expired' : 'This shared Try & Buy was cancelled'}
      </Text>
      <Text style={styles.closedText}>
        {share.is_owner
          ? expired
            ? 'Share it again to keep adding items — friends can use the same link for another 7 days.'
            : 'The link no longer works.'
          : expired
          ? `Ask ${ownerFirst} to share it again.`
          : `${ownerFirst} stopped sharing this booking.`}
      </Text>
      {share.is_owner && expired ? (
        <>
          <TouchableOpacity style={[styles.primaryBtn, styles.closedBtn]} onPress={onReshare} disabled={resharing}>
            {resharing ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryBtnText}>Share again</Text>}
          </TouchableOpacity>
          <TouchableOpacity style={styles.leaveBtn} onPress={onCancel}>
            <Text style={styles.leaveText}>Cancel sharing</Text>
          </TouchableOpacity>
        </>
      ) : null}
      <TouchableOpacity style={styles.leaveBtn} onPress={onBack}>
        <Text style={styles.retry}>Go back</Text>
      </TouchableOpacity>
    </View>
  );
}

const expiryText = (ts) => {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

function BookedRow({ label, value, green, last }) {
  return (
    <View style={[styles.bookedRow, !last && styles.detailRowLine]}>
      <Text style={styles.bookedRowLabel}>{label}</Text>
      <Text style={[styles.bookedRowValue, green && styles.green]} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#EEE4D6' },
  center: { alignItems: 'center', justifyContent: 'center' },
  flex1: { flex: 1 },
  dim: { opacity: 0.45 },
  green: { color: SHARE_ACCENT },
  errorText: { fontSize: 13, fontWeight: '600', color: '#B3402F', textAlign: 'center', marginVertical: 8 },
  retry: { fontSize: 13, fontWeight: '700', color: SHARE_ACCENT },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
  },
  headerTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: '#2B1A1F' },
  peopleBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  peopleBtnText: { fontSize: 13.5, fontWeight: '700', color: SHARE_ACCENT },
  scroll: { paddingBottom: 130 },

  infoBanner: {
    flexDirection: 'row',
    gap: 8,
    margin: 12,
    marginBottom: 4,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#F1E3E7',
    borderWidth: 1,
    borderColor: '#641E32',
  },
  infoText: { flex: 1, fontSize: 12.5, color: '#641E32', lineHeight: 17 },

  section: { backgroundColor: '#FFFFFF', paddingHorizontal: 14, paddingVertical: 12, marginTop: 8 },
  sectionMine: { borderLeftWidth: 3, borderLeftColor: SHARE_ACCENT },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  sectionTitle: { fontSize: 14.5, fontWeight: '700', color: '#2B1A1F' },
  setBy: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  setByText: { fontSize: 11.5, color: '#7D6F70' },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  detailRowLine: { borderBottomWidth: 1, borderBottomColor: '#EEE4D6' },
  detailText: { flex: 1, fontSize: 13.5, color: '#2B1A1F' },
  detailMuted: { color: '#7D6F70' },
  detailAction: { fontSize: 13, fontWeight: '700', color: SHARE_ACCENT },

  memberHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 6 },
  memberNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  memberName: { fontSize: 14, fontWeight: '700', color: '#2B1A1F', flexShrink: 1 },
  memberSub: { fontSize: 12, color: '#7D6F70', marginTop: 1 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 12, paddingHorizontal: 7, paddingVertical: 2 },
  badgeOwner: { backgroundColor: '#F1E3E7' },
  badgeOwnerText: { fontSize: 11, fontWeight: '700', color: SHARE_ACCENT },
  badgeYou: { backgroundColor: '#F1E3E7' },
  badgeYouText: { fontSize: 11, fontWeight: '700', color: '#2B1A1F' },
  badgeJoined: { backgroundColor: '#EEE4D6' },
  badgeJoinedText: { fontSize: 11, fontWeight: '700', color: '#7D6F70' },

  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#EEE4D6' },
  itemImage: { width: 54, height: 64, borderRadius: 6, backgroundColor: '#EADFD0' },
  itemBrand: { fontSize: 13.5, fontWeight: '700', color: '#2B1A1F' },
  itemMeta: { fontSize: 12, color: '#7D6F70', marginTop: 1 },
  itemPrice: { fontSize: 14, fontWeight: '700', color: '#2B1A1F', marginTop: 3 },
  itemOff: { fontSize: 12, fontWeight: '600', color: '#B3402F', marginTop: 3 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: SHARE_ACCENT,
    borderRadius: 8,
    height: 36,
    paddingHorizontal: 4,
  },
  stepperBusy: { width: 92 },
  stepBtn: { paddingHorizontal: 8, height: '100%', justifyContent: 'center' },
  stepQty: { minWidth: 20, textAlign: 'center', fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  lockedQty: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lockedQtyText: { fontSize: 12.5, fontWeight: '600', color: '#7D6F70' },
  noItems: { marginTop: 4, padding: 12, borderRadius: 8, backgroundColor: '#EEE4D6', alignItems: 'center' },
  noItemsText: { fontSize: 12.5, color: '#7D6F70' },

  summaryTitle: { fontSize: 12, fontWeight: '700', color: '#7D6F70', letterSpacing: 0.5, marginBottom: 6 },
  sumRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  sumLabel: { flex: 1, fontSize: 13, color: '#2B1A1F' },
  sumValue: { fontSize: 14, fontWeight: '700', color: '#2B1A1F' },
  feeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F1E3E7',
  },
  feeTitle: { fontSize: 13.5, fontWeight: '700', color: SHARE_ACCENT },
  feeSub: { fontSize: 11.5, color: '#7D6F70', marginTop: 1 },
  feeYou: { fontSize: 13, fontWeight: '700', color: '#2B1A1F' },

  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#EADFD0',
    elevation: 6,
  },
  footerRow: { flexDirection: 'row', gap: 10 },
  blocker: { fontSize: 12, fontWeight: '600', color: '#8C5A69', textAlign: 'center', marginBottom: 8 },
  outlineBtn: {
    flex: 1,
    height: 50,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: SHARE_ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: { fontSize: 15, fontWeight: '700', color: SHARE_ACCENT },
  primaryBtn: {
    flex: 1.3,
    height: 50,
    borderRadius: 12,
    backgroundColor: SHARE_ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  primaryBtnText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  btnOff: { opacity: 0.5 },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 8,
    maxHeight: '80%',
  },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#EADFD0', marginBottom: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sheetTitle: { fontSize: 17, fontWeight: '700', color: '#2B1A1F' },
  sheetLoader: { marginVertical: 20 },
  sheetBtn: { flex: 0, marginTop: 14 },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  codeBox: {
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#641E32',
    alignItems: 'center',
  },
  codeLabel: { fontSize: 12, color: '#7D6F70' },
  codeValue: { fontSize: 22, fontWeight: '700', letterSpacing: 4, color: SHARE_ACCENT, marginTop: 2 },
  leaveBtn: { alignSelf: 'center', marginTop: 14 },
  leaveText: { fontSize: 13.5, fontWeight: '700', color: '#B3402F' },

  dayRow: { gap: 8, paddingBottom: 10 },
  dayChip: { borderWidth: 1, borderColor: '#EADFD0', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  dayChipOn: { backgroundColor: SHARE_ACCENT, borderColor: SHARE_ACCENT },
  dayChipText: { fontSize: 13, fontWeight: '700', color: '#2B1A1F' },
  dayChipTextOn: { color: '#FFFFFF' },
  slotList: { maxHeight: 320 },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#EADFD0',
    borderRadius: 12,
    padding: 13,
    marginBottom: 8,
  },
  slotRowOn: { borderColor: SHARE_ACCENT, backgroundColor: '#F1E3E7' },
  slotRowOff: { backgroundColor: '#EEE4D6', borderColor: '#EADFD0' },
  slotText: { flex: 1, fontSize: 14, fontWeight: '600', color: '#2B1A1F' },
  slotLeft: { fontSize: 12, fontWeight: '600', color: SHARE_ACCENT },

  bookedScroll: { paddingBottom: 120, backgroundColor: '#FFFFFF', flexGrow: 1 },
  bookedTop: { alignItems: 'center', paddingHorizontal: 24, paddingTop: 28, paddingBottom: 22, backgroundColor: '#F1E3E7' },
  bookedCheck: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: SHARE_ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookedTitle: { fontSize: 19, fontWeight: '700', color: '#2B1A1F', marginTop: 14, textAlign: 'center' },
  bookedSub: { fontSize: 13, color: '#7D6F70', marginTop: 6, textAlign: 'center', lineHeight: 18 },
  bookedCard: { margin: 14, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: '#EADFD0', backgroundColor: '#FFFFFF' },
  bookedIdRow: { flexDirection: 'row', alignItems: 'center' },
  bookedIdLabel: { fontSize: 12, color: '#7D6F70' },
  bookedId: { fontSize: 17, fontWeight: '700', color: '#2B1A1F', marginTop: 2 },
  sharedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F1E3E7',
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  sharedDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: SHARE_ACCENT },
  sharedPillText: { fontSize: 11.5, fontWeight: '700', color: SHARE_ACCENT },
  bookedPeople: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, marginBottom: 6 },
  bookedPeopleText: { flex: 1, fontSize: 12.5, color: '#7D6F70' },
  reqStatus: { fontSize: 12, fontWeight: '700', color: '#8C5A69', marginBottom: 4 },
  bookedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 11 },
  bookedRowLabel: { flex: 1, fontSize: 13, color: '#7D6F70' },
  bookedRowValue: { flexShrink: 1, fontSize: 13.5, fontWeight: '700', color: '#2B1A1F', textAlign: 'right' },
  lockNote: {
    flexDirection: 'row',
    gap: 8,
    marginHorizontal: 14,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#EEE4D6',
  },
  expiryNote: { fontSize: 12, color: '#7D6F70', textAlign: 'center', marginTop: 10 },
  closedWrap: { paddingHorizontal: 28 },
  closedIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EADFD0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closedTitle: { fontSize: 18, fontWeight: '700', color: '#2B1A1F', marginTop: 14, textAlign: 'center' },
  closedText: { fontSize: 13.5, color: '#7D6F70', marginTop: 8, textAlign: 'center', lineHeight: 19 },
  closedBtn: { flex: 0, alignSelf: 'stretch', marginTop: 22 },
  lockNoteText: { flex: 1, fontSize: 12.5, color: '#7D6F70', lineHeight: 18 },
});
