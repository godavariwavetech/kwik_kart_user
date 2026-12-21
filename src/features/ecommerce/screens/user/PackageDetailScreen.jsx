import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, TouchableOpacity, ActivityIndicator, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { ECOM } from '../../palette';
import { resolveImage } from '../../imageUrl';
import { showToast } from '../../toast';
import { formatRupees, tenureLabel } from '../../components/RentSelectSheet';
import PackageReplaceSheet from '../../components/PackageReplaceSheet';
import * as packagesApi from '../../../../api/endpoints/packages';

const signed = (n) => {
  const v = Number(n) || 0;
  if (v > 0) return `+${formatRupees(v)}`;
  if (v < 0) return `−${formatRupees(-v)}`;
  return formatRupees(0);
};

// A Furniture rental package, customer side (2026-12-23). Flow: pick a rental duration ->
// Replace any item that allows it (with another EXISTING similar product of the store) ->
// see the updated rent and deposit -> Rent Now, which opens the EXISTING rent checkout
// (EcommerceCheckout, package mode: address, delivery slot, seller coupon, cash on delivery).
// Replacements are kept in this screen and sent with the quote / order; the package itself is
// never changed, so every other customer still sees the package as the store built it.
// Every amount shown comes from the server's quote (POST /ecommerce/packages/:id/quote).
export default function PackageDetailScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const packageId = route.params?.packageId;

  const [pkg, setPkg] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [tenure, setTenure] = useState(null);
  // { [item_id]: { product_id, variant_id, name, variant_name, image_url, rent_difference } }, or
  // { remove: true } for an item the customer took out (Remove, 2026-12-11) -- this order only.
  const [swaps, setSwaps] = useState({});
  const [replacing, setReplacing] = useState(null); // the item whose sheet is open
  const [quote, setQuote] = useState(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState(null);
  const seq = useRef(0);

  const load = useCallback(() => {
    setLoadError(null);
    packagesApi
      .detail(packageId)
      .then((r) => {
        setPkg(r.data);
        const plans = r.data?.rent?.plans || [];
        setTenure((t) => (plans.some((p) => p.tenure_months === t) ? t : plans[0]?.tenure_months ?? null));
      })
      .catch((e) => setLoadError(e.message || 'Could not load this package'));
  }, [packageId]);
  useEffect(load, [load]);

  const replacements = useMemo(
    () =>
      Object.entries(swaps).map(([itemId, s]) =>
        s.remove
          ? { item_id: Number(itemId), remove: true }
          : { item_id: Number(itemId), product_id: s.product_id, variant_id: s.variant_id || null },
      ),
    [swaps],
  );

  // Re-price on every duration / replacement change.
  useEffect(() => {
    if (!pkg?.rent?.available || !tenure) return;
    const n = ++seq.current;
    setQuoting(true);
    setQuoteError(null);
    packagesApi
      .rentQuote(packageId, { tenureMonths: tenure, replacements })
      .then((r) => n === seq.current && setQuote(r.data))
      .catch((e) => {
        if (n !== seq.current) return;
        setQuote(null);
        setQuoteError(e.message || 'Could not work out the rent');
      })
      .finally(() => n === seq.current && setQuoting(false));
  }, [pkg, packageId, tenure, replacements]);

  const summary = quote?.package || null;
  const plan = (pkg?.rent?.plans || []).find((p) => p.tenure_months === tenure) || null;

  const confirmReplacement = (item, choice) => {
    setReplacing(null);
    setSwaps((prev) => {
      const next = { ...prev };
      if (choice) next[item.item_id] = choice;
      else delete next[item.item_id];
      return next;
    });
  };

  // Remove (2026-12-11): take an item out of the customer's package (at least one must stay).
  const removeItem = (item) => {
    if (!tenure) return showToast('Choose a rental duration');
    const left = (pkg?.items || []).filter((it) => !swaps[it.item_id]?.remove).length;
    if (left <= 1) return showToast('Keep at least one item in the package');
    setSwaps((prev) => ({ ...prev, [item.item_id]: { remove: true } }));
  };

  const rentNow = () => {
    if (!tenure) return showToast('Choose a rental duration');
    if (quoting) return showToast('Working out the rent, please wait…');
    if (quoteError || !quote) return showToast(quoteError || 'Could not work out the rent');
    // push: always a fresh checkout for this package (same as a product's Rent Now).
    navigation.push('EcommerceCheckout', {
      pkgRent: { packageId, name: pkg.name, tenureMonths: tenure, replacements },
    });
  };

  // Buy (2026-12-11): the package as the store built it -> the EXISTING checkout (package buy
  // mode: address, cash on delivery). Replacements are a rent feature and are not sent.
  const buyNow = () => {
    navigation.push('EcommerceCheckout', { pkgBuy: { packageId, name: pkg.name } });
  };

  if (!pkg) {
    return (
      <View style={[styles.root, styles.center, { paddingTop: insets.top }]}>
        {loadError ? (
          <>
            <Text style={styles.errorText}>{loadError}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={load}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </>
        ) : (
          <ActivityIndicator color={ECOM.primary} />
        )}
      </View>
    );
  }

  const rentable = !!pkg.rent?.available;
  const buyable = !!pkg.buy?.available;

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      <ScrollView contentContainerStyle={{ paddingBottom: 170 + insets.bottom }} showsVerticalScrollIndicator={false}>
        <View>
          {pkg.image_url ? (
            <Image source={{ uri: resolveImage(pkg.image_url) }} style={styles.hero} />
          ) : (
            <View style={[styles.hero, styles.heroFallback]}>
              <MaterialCommunityIcons name="sofa-outline" size={56} color={ECOM.accent} />
            </View>
          )}
          <TouchableOpacity
            style={[styles.backBtn, { top: insets.top + 8 }]}
            onPress={() => navigation.goBack()}
            hitSlop={8}
          >
            <Icon name="arrow-back" size={20} color={ECOM.ink} />
          </TouchableOpacity>
        </View>

        <View style={styles.body}>
          <Text style={styles.name}>{pkg.name}</Text>
          {pkg.vendor_name ? <Text style={styles.vendor}>by {pkg.vendor_name}</Text> : null}
          {pkg.description ? <Text style={styles.description}>{pkg.description}</Text> : null}

          {!rentable ? <Text style={styles.errorText}>{pkg.reason || 'This package is not available on rent right now.'}</Text> : null}

          {/* Rental duration */}
          {rentable ? (
            <>
              <Text style={styles.sectionTitle}>Rental Duration</Text>
              <View style={styles.planRow}>
                {pkg.rent.plans.map((p) => {
                  const on = p.tenure_months === tenure;
                  return (
                    <TouchableOpacity
                      key={p.tenure_months}
                      style={[styles.planChip, on && styles.planChipOn]}
                      activeOpacity={0.85}
                      onPress={() => setTenure(p.tenure_months)}
                    >
                      <Text style={[styles.planMonths, on && styles.planTextOn]}>{tenureLabel(p.tenure_months)}</Text>
                      <Text style={[styles.planRent, on && styles.planTextOn]}>{formatRupees(p.monthly_rent)}/mo</Text>
                      {p.save_percent ? <Text style={[styles.planSave, on && styles.planTextOn]}>Save {p.save_percent}%</Text> : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          ) : null}

          {/* Included products */}
          <Text style={styles.sectionTitle}>Included Products ({pkg.items.length})</Text>
          {pkg.items.map((it) => {
            const removed = !!swaps[it.item_id]?.remove;
            const s = removed ? null : swaps[it.item_id];
            const removedInfo = removed ? (summary?.removed || []).find((x) => x.item_id === it.item_id) : null;
            return (
              <View key={it.item_id} style={[styles.itemCard, removed && styles.itemCardRemoved]}>
                <Image
                  source={{ uri: resolveImage(s ? s.image_url : it.image_url) || undefined }}
                  style={styles.itemImage}
                />
                <View style={styles.itemInfo}>
                  <Text style={styles.itemName} numberOfLines={2}>{s ? s.name : it.product_name}</Text>
                  {(s ? s.variant_name : it.variant_name) ? (
                    <Text style={styles.itemMeta} numberOfLines={1}>{s ? s.variant_name : it.variant_name}</Text>
                  ) : null}
                  <Text style={styles.itemMeta}>Qty: {it.quantity}</Text>
                  {s ? (
                    <Text style={styles.replacedText} numberOfLines={1}>
                      Replaced {it.product_name} • {signed(s.rent_difference)}/mo
                    </Text>
                  ) : null}
                  {removed ? (
                    <Text style={styles.removedText} numberOfLines={1}>
                      Removed from your package{removedInfo ? ` • ${signed(removedInfo.rent_difference)}/mo` : ''}
                    </Text>
                  ) : null}
                </View>
                {it.can_replace && rentable ? (
                  <View style={styles.itemActions}>
                    {removed ? (
                      <TouchableOpacity onPress={() => confirmReplacement(it, null)} hitSlop={6}>
                        <Text style={styles.undoText}>Undo</Text>
                      </TouchableOpacity>
                    ) : (
                      <>
                        <TouchableOpacity
                          style={styles.replaceBtn}
                          activeOpacity={0.85}
                          onPress={() => (tenure ? setReplacing(it) : showToast('Choose a rental duration'))}
                        >
                          <Text style={styles.replaceText}>Replace</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.removeBtn} activeOpacity={0.85} onPress={() => removeItem(it)}>
                          <Text style={styles.removeText}>Remove</Text>
                        </TouchableOpacity>
                        {s ? (
                          <TouchableOpacity onPress={() => confirmReplacement(it, null)} hitSlop={6}>
                            <Text style={styles.undoText}>Undo</Text>
                          </TouchableOpacity>
                        ) : null}
                      </>
                    )}
                  </View>
                ) : null}
              </View>
            );
          })}

          {/* Price */}
          {rentable ? (
            <View style={styles.priceCard}>
              {quoting && !summary ? (
                <ActivityIndicator color={ECOM.primary} />
              ) : quoteError ? (
                <>
                  <Text style={styles.errorText}>{quoteError}</Text>
                  {Object.keys(swaps).length ? (
                    <TouchableOpacity onPress={() => setSwaps({})}>
                      <Text style={styles.undoText}>Undo all changes</Text>
                    </TouchableOpacity>
                  ) : null}
                </>
              ) : summary ? (
                <>
                  <PriceRow label="Original Package Rent" value={`${formatRupees(summary.base_monthly_rent)}/month`} />
                  {summary.replaced_count ? (
                    <PriceRow
                      label="Replacement Difference"
                      value={`${signed(summary.removed_count ? summary.replace_difference : summary.rent_difference)}/month`}
                    />
                  ) : null}
                  {summary.removed_count ? (
                    <PriceRow label={`Removed Items (${summary.removed_count})`} value={`${signed(summary.remove_difference)}/month`} />
                  ) : null}
                  {summary.replaced_count || summary.removed_count ? (
                    <PriceRow label="Updated Package Rent" value={`${formatRupees(summary.monthly_rent)}/month`} strong />
                  ) : null}
                  <PriceRow
                    label="Security Deposit (refundable)"
                    value={formatRupees(summary.deposit)}
                    note={
                      summary.deposit_difference
                        ? `${signed(summary.deposit_difference)} after ${summary.removed_count ? 'changes' : 'replacement'}`
                        : null
                    }
                  />
                  <PriceRow label={`Rent for ${tenureLabel(summary.tenure_months)}`} value={formatRupees(summary.total_rent)} />
                  <View style={styles.divider} />
                  <PriceRow label="Pay on delivery" value={formatRupees(quote.pay_now)} strong />
                  <Text style={styles.note}>First month's rent + refundable deposit. Free delivery & installation.</Text>
                </>
              ) : plan ? (
                <PriceRow label="Package Rent" value={`${formatRupees(plan.monthly_rent)}/month`} />
              ) : null}
            </View>
          ) : null}
        </View>
      </ScrollView>

      {rentable || buyable ? (
        <View style={[styles.footer, { paddingBottom: 12 + insets.bottom }]}>
          <View style={styles.footerInfo}>
            {rentable ? (
              <View style={styles.flex}>
                <Text style={styles.footerPrice}>
                  {formatRupees(summary ? summary.monthly_rent : plan?.monthly_rent)}
                  <Text style={styles.footerPer}>/month</Text>
                </Text>
                {tenure ? <Text style={styles.footerSub}>{tenureLabel(tenure)}</Text> : null}
              </View>
            ) : null}
            {buyable ? (
              <View style={rentable ? styles.footerBuyInfo : styles.flex}>
                <Text style={styles.footerBuyPrice}>{formatRupees(pkg.buy.price)}</Text>
                <Text style={styles.footerSub}>to buy</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.footerBtns}>
            {buyable ? (
              <TouchableOpacity style={styles.buyBtn} activeOpacity={0.85} onPress={buyNow}>
                <Text style={styles.buyText}>Buy</Text>
              </TouchableOpacity>
            ) : null}
            {rentable ? (
              <TouchableOpacity
                style={[styles.rentBtn, (quoting || !!quoteError) && styles.disabled]}
                activeOpacity={0.85}
                onPress={rentNow}
              >
                <Text style={styles.rentText}>Rent Now</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      ) : null}

      {replacing ? (
        <PackageReplaceSheet
          packageId={packageId}
          item={replacing}
          tenureMonths={tenure}
          current={swaps[replacing.item_id] || null}
          onClose={() => setReplacing(null)}
          onConfirm={(choice) => confirmReplacement(replacing, choice)}
        />
      ) : null}
    </View>
  );
}

function PriceRow({ label, value, strong, note }) {
  return (
    <View style={styles.priceRow}>
      <View style={styles.flex}>
        <Text style={[styles.priceLabel, strong && styles.priceStrong]}>{label}</Text>
        {note ? <Text style={styles.priceNote}>{note}</Text> : null}
      </View>
      <Text style={[styles.priceValue, strong && styles.priceStrong]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F7F4EF' },
  center: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  flex: { flex: 1 },
  hero: { width: '100%', height: 280, backgroundColor: ECOM.primarySoft },
  heroFallback: { alignItems: 'center', justifyContent: 'center' },
  backBtn: {
    position: 'absolute',
    left: 16,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  body: { padding: 16 },
  name: { fontSize: 20, fontWeight: '700', color: ECOM.ink },
  vendor: { fontSize: 12, color: '#77736D', marginTop: 2 },
  description: { fontSize: 13, color: '#77736D', marginTop: 8, lineHeight: 19 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: ECOM.ink, marginTop: 20, marginBottom: 10 },
  planRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  planChip: {
    minWidth: 96,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EAE3D8',
    alignItems: 'center',
  },
  planChipOn: { backgroundColor: ECOM.primary, borderColor: ECOM.primary },
  planMonths: { fontSize: 13, fontWeight: '700', color: ECOM.ink },
  planRent: { fontSize: 12, color: '#77736D', marginTop: 2 },
  planSave: { fontSize: 10, fontWeight: '700', color: ECOM.accentDark, marginTop: 2 },
  planTextOn: { color: '#FFFFFF' },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#EAE3D8',
    marginBottom: 8,
  },
  itemImage: { width: 60, height: 60, borderRadius: 12, backgroundColor: ECOM.primarySoft },
  itemInfo: { flex: 1, marginLeft: 10 },
  itemName: { fontSize: 14, fontWeight: '700', color: ECOM.ink },
  itemMeta: { fontSize: 12, color: '#77736D', marginTop: 2 },
  replacedText: { fontSize: 11, color: '#8A6D3B', marginTop: 3, fontWeight: '600' },
  itemActions: { alignItems: 'center', marginLeft: 8 },
  replaceBtn: {
    borderWidth: 1,
    borderColor: ECOM.primary,
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  replaceText: { color: ECOM.accentDark, fontWeight: '700', fontSize: 12 },
  undoText: { color: '#77736D', fontSize: 12, marginTop: 6, textDecorationLine: 'underline' },
  removeBtn: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#B3402F',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  removeText: { color: '#B3402F', fontWeight: '700', fontSize: 12 },
  itemCardRemoved: { opacity: 0.55, borderStyle: 'dashed' },
  removedText: { fontSize: 11, color: '#B3402F', marginTop: 3, fontWeight: '600' },
  priceCard: { marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: '#F7F4EF', borderWidth: 1, borderColor: '#EAE3D8' },
  priceRow: { flexDirection: 'row', alignItems: 'flex-start', marginVertical: 4 },
  priceLabel: { fontSize: 13, color: '#77736D' },
  priceValue: { fontSize: 13, color: ECOM.ink, fontWeight: '600' },
  priceStrong: { fontWeight: '700', color: ECOM.ink, fontSize: 14 },
  priceNote: { fontSize: 11, color: '#A8A39B' },
  divider: { height: 1, backgroundColor: '#EAE3D8', marginVertical: 6 },
  note: { fontSize: 11, color: '#77736D', marginTop: 4 },
  errorText: { color: '#B3402F', fontSize: 13, marginTop: 8, textAlign: 'center' },
  retryBtn: { marginTop: 12, backgroundColor: ECOM.primary, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 18 },
  retryText: { color: '#FFFFFF', fontWeight: '700' },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EAE3D8',
  },
  footerPrice: { fontSize: 18, fontWeight: '700', color: ECOM.accentDark },
  footerPer: { fontSize: 12, fontWeight: '600', color: '#77736D' },
  footerSub: { fontSize: 12, color: '#77736D' },
  footerInfo: { flexDirection: 'row', alignItems: 'center' },
  footerBuyInfo: { alignItems: 'flex-end' },
  footerBuyPrice: { fontSize: 16, fontWeight: '700', color: ECOM.ink },
  footerBtns: { flexDirection: 'row', gap: 10 },
  buyBtn: {
    flex: 1,
    alignItems: 'center',
    borderRadius: 14,
    paddingVertical: 14,
    borderWidth: 1.5,
    borderColor: ECOM.primary,
    backgroundColor: '#FFFFFF',
  },
  buyText: { color: ECOM.primary, fontSize: 15, fontWeight: '700' },
  rentBtn: { flex: 1, alignItems: 'center', backgroundColor: ECOM.primary, borderRadius: 14, paddingVertical: 14 },
  rentText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.5 },
});
