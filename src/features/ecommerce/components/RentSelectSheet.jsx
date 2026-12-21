import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, ScrollView, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { ECOM } from '../palette';
import { resolveImage } from '../imageUrl';

// Rent sheet (2026-12-16, Furniture): the product's rental durations, the price for the one picked,
// and a summary before Rent Now. Every number comes from the server's product.rent.plans
// ({ tenure_months, monthly_rent, deposit, save_percent }) -- nothing is hard-coded here.
// Total rent for a tenure = monthly_rent x tenure_months; the customer pays the first month's
// rent + the refundable deposit on delivery (server: utils/rental.totals).

export const RENT_LABEL = 'Rent';

// 3500 -> "₹3,500", 999.5 -> "₹999.5"
export const formatRupees = (n) =>
  `₹${(Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export const tenureLabel = (m) => `${m} ${Number(m) === 1 ? 'Month' : 'Months'}`;

export default function RentSelectSheet({ product, rent, imageUrl, onClose, onContinue, onVideoCall, onMyCalls }) {
  const insets = useSafeAreaInsets();
  const plans = rent?.plans || [];
  const [planId, setPlanId] = useState(null);
  const plan = plans.find((p) => p.id === planId) || null;
  const label = rent?.label || RENT_LABEL;
  const totalRent = plan ? Number(plan.monthly_rent) * Number(plan.tenure_months) : 0;
  const payNow = plan ? Number(plan.monthly_rent) + Number(plan.deposit) : 0;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.grabber} />

        <View style={styles.header}>
          <View style={styles.headImageWrap}>
            {imageUrl ? (
              <Image source={{ uri: resolveImage(imageUrl) }} style={styles.headImage} />
            ) : (
              <Icon name="image-outline" size={24} color="#B3A6A1" />
            )}
          </View>
          <View style={styles.headText}>
            <Text style={styles.headTitle} numberOfLines={2}>{product.name}</Text>
            <Text style={styles.headSub}>{label} this item · free delivery & installation</Text>
          </View>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Icon name="close" size={22} color="#7D6F70" />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
          <Text style={styles.sectionTitle}>Choose rental duration</Text>
          {plans.length ? (
            <View style={styles.planGrid}>
              {plans.map((p) => {
                const selected = p.id === planId;
                return (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.planCard, selected && styles.planCardSelected]}
                    activeOpacity={0.85}
                    onPress={() => setPlanId(p.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${tenureLabel(p.tenure_months)}, ${formatRupees(p.monthly_rent)} per month`}
                  >
                    {p.save_percent > 0 ? (
                      <View style={styles.saveTag}>
                        <Text style={styles.saveTagText}>Save {p.save_percent}%</Text>
                      </View>
                    ) : null}
                    <Text style={[styles.planTenure, selected && styles.planTenureSelected]}>
                      {tenureLabel(p.tenure_months)}
                    </Text>
                    <Text style={styles.planRent}>
                      {formatRupees(p.monthly_rent)}
                      <Text style={styles.planPerMonth}>/mo</Text>
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : (
            <Text style={styles.empty}>No rental durations are available for this item right now.</Text>
          )}

          {plan ? (
            <>
              <View style={styles.priceBox}>
                <Text style={styles.priceBoxLabel}>Rent for {tenureLabel(plan.tenure_months)}</Text>
                <Text style={styles.priceBoxValue}>{formatRupees(totalRent)}</Text>
                <Text style={styles.priceBoxHint}>
                  {formatRupees(plan.monthly_rent)} × {plan.tenure_months} {Number(plan.tenure_months) === 1 ? 'month' : 'months'}
                </Text>
              </View>

              <View style={styles.details}>
                <Text style={styles.sectionTitle}>Rental Details</Text>
                <Row label="Product" value={product.name} />
                <Row label="Duration" value={tenureLabel(plan.tenure_months)} />
                <Row label="Monthly rent" value={formatRupees(plan.monthly_rent)} />
                <Row label="Rent" value={formatRupees(totalRent)} strong />
                <Row label="Refundable deposit" value={formatRupees(plan.deposit)} />
                <View style={styles.divider} />
                <Row label="Pay on delivery" value={formatRupees(payNow)} strong />
                <Text style={styles.note}>
                  First month's rent + refundable deposit, paid in cash on delivery. Later months are
                  collected by the seller.
                </Text>
              </View>
            </>
          ) : null}
        </ScrollView>

        {onVideoCall ? (
          <TouchableOpacity style={styles.videoBtn} activeOpacity={0.85} onPress={onVideoCall}>
            <Icon name="videocam-outline" size={18} color={ECOM.primary} />
            <Text style={styles.videoText}>Video call with seller</Text>
          </TouchableOpacity>
        ) : null}
        {onVideoCall && onMyCalls ? (
          <TouchableOpacity style={styles.myCallsLink} activeOpacity={0.7} onPress={onMyCalls}>
            <Text style={styles.myCallsText}>My video calls</Text>
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity
          style={[styles.cta, !plan && styles.ctaOff]}
          activeOpacity={0.9}
          disabled={!plan}
          onPress={() => plan && onContinue(plan)}
        >
          <Text style={styles.ctaText}>
            {plan ? `${label} Now · ${tenureLabel(plan.tenure_months)}` : 'Select a duration'}
          </Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

function Row({ label, value, strong }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, strong && styles.rowStrong]}>{label}</Text>
      <Text style={[styles.rowValue, strong && styles.rowStrong]} numberOfLines={2}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '90%',
    paddingTop: 8,
  },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#EADFD0', marginBottom: 12 },
  header: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 18, marginBottom: 6 },
  headImageWrap: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: '#EADFD0',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    marginRight: 12,
  },
  headImage: { width: '100%', height: '100%' },
  headText: { flex: 1, marginRight: 8 },
  headTitle: { fontSize: 15, fontWeight: '700', color: '#2B1A1F' },
  headSub: { fontSize: 12, color: '#7D6F70', marginTop: 4 },
  body: { paddingHorizontal: 18, paddingBottom: 12 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#2B1A1F', marginTop: 14, marginBottom: 10 },
  planGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 },
  planCard: {
    width: '30%',
    flexGrow: 1,
    margin: 5,
    borderWidth: 1.5,
    borderColor: '#EADFD0',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  planCardSelected: { borderColor: ECOM.primary, backgroundColor: ECOM.primarySoft },
  planTenure: { fontSize: 13, fontWeight: '700', color: '#2B1A1F' },
  planTenureSelected: { color: ECOM.accentDark },
  planRent: { fontSize: 14, fontWeight: '700', color: '#2B1A1F', marginTop: 4 },
  planPerMonth: { fontSize: 11, fontWeight: '400', color: '#7D6F70' },
  saveTag: {
    position: 'absolute',
    top: -9,
    backgroundColor: ECOM.primary,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  saveTagText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  empty: { fontSize: 13, color: '#7D6F70' },
  priceBox: {
    marginTop: 16,
    borderRadius: 14,
    backgroundColor: ECOM.primarySoft,
    paddingVertical: 14,
    alignItems: 'center',
  },
  priceBoxLabel: { fontSize: 13, color: '#2B1A1F', fontWeight: '600' },
  priceBoxValue: { fontSize: 24, fontWeight: '700', color: ECOM.accentDark, marginTop: 2 },
  priceBoxHint: { fontSize: 11, color: '#7D6F70', marginTop: 2 },
  details: { marginTop: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  rowLabel: { fontSize: 13, color: '#7D6F70', flex: 1, marginRight: 12 },
  rowValue: { fontSize: 13, color: '#2B1A1F', flexShrink: 1, textAlign: 'right' },
  rowStrong: { fontWeight: '700', color: '#2B1A1F' },
  divider: { height: 1, backgroundColor: '#EADFD0', marginVertical: 6 },
  note: { fontSize: 11, color: '#7D6F70', marginTop: 6, lineHeight: 16 },
  cta: {
    marginHorizontal: 18,
    marginTop: 8,
    backgroundColor: ECOM.primary,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  ctaOff: { backgroundColor: '#B3A6A1' },
  videoBtn: {
    marginHorizontal: 18,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: ECOM.primary,
    borderRadius: 12,
    paddingVertical: 12,
  },
  myCallsLink: { alignSelf: 'center', paddingVertical: 6, marginTop: 2 },
  myCallsText: { color: ECOM.primary, fontWeight: '600', fontSize: 13, textDecorationLine: 'underline' },
  videoText: { color: ECOM.primary, fontWeight: '700', fontSize: 14.5 },
  ctaText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
