import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Platform,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import { addDays, format } from 'date-fns';
import {
  isTrial, isAnnual, planCycle, planPricing, perDayPrice, planSubtitle, planBenefits, nextPlanStart, rupees, parseYmd, fmtDate,
} from '../../subscriptionPlans';
import { showToast } from '../../toast';
import SubscriptionStatusCard from '../../components/SubscriptionStatusCard';
import Skeleton from '../../../../components/ui/Skeleton';

// Card colour per plan kind -- trial blue, annual green, the rest (monthly/quarterly/half-yearly)
// amber. A plan with a badge (Popular, Best Value...) gets the highlighted card.
const THEME = {
  trial: { color: '#2563EB', soft: '#EFF6FF', icon: 'calendar-outline' },
  annual: { color: '#057A38', soft: '#E2F8EC', icon: 'crown' },
  monthly: { color: '#B45309', soft: '#FEF3C7', icon: 'calendar-month-outline' },
};
export const themeFor = (plan) => (isTrial(plan) ? THEME.trial : isAnnual(plan) ? THEME.annual : THEME.monthly);

// Plans and their features come from supermart_subscription_plans_t /
// supermart_subscription_plan_features_t (GET /ecommerce/subscription-plans, audience 1).
export default function SubscriptionPlansScreen({ navigation, route }) {
  const orgId = route?.params?.orgId;
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState(null); // free trial / plan state, for the banner + start date

  const load = useCallback(async () => {
    try {
      setError(null);
      // Status first: its role says whose plans these are -- the store admin's (audience 1) or a
      // seller's own (audience 2); supermart_subscription_plans_t.target_audience 3 shows to both.
      // The axios interceptor already unwraps to the response body.
      const st = orgId ? await ecommerceApi.getSubscriptionStatusFresh(orgId).catch(() => null) : null;
      const res = await ecommerceApi.listSubscriptionPlans(st?.data?.role === 'vendor' ? 2 : 1);
      setPlans(res?.plans || []);
      setStatus(st?.data || null);
    } catch (e) {
      setError(e?.message || 'Could not load plans');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [orgId]);

  useEffect(() => {
    load();
  }, [load]);

  // A plan bought now starts the day after the free trial / current plan ends (the server does the
  // same), so every screen after this one shows the real start and end dates.
  const startDate = format(nextPlanStart(status), 'yyyy-MM-dd');
  // role ('admin' | 'vendor') rides along so the success screen returns to the right Home.
  const role = status?.role || 'admin';
  const openPlan = (plan) => navigation.navigate('SubscriptionPlanDetails', { plan, orgId, startDate, role });

  // Auto-renew (2026-10-15): shown only for a plan a real Razorpay mandate renews.
  const sub = status?.state === 'active' ? status.subscription : null;
  const renewing = !!Number(sub?.auto_renew_linked);
  const nextCharge = renewing && parseYmd(sub.end_date) ? fmtDate(addDays(parseYmd(sub.end_date), 1)) : null;
  const retrying = renewing && sub?.razorpay_subscription_status === 'pending';
  const [turningOff, setTurningOff] = useState(false);
  const turnOffAutoRenew = () => {
    Alert.alert(
      'Turn off auto-renew?',
      `Your plan stays active till ${fmtDate(parseYmd(sub.end_date))}. After that you'll need to renew it yourself.`,
      [
        { text: 'Keep it on', style: 'cancel' },
        {
          text: 'Turn off',
          style: 'destructive',
          onPress: async () => {
            setTurningOff(true);
            try {
              await ecommerceApi.setAutoRenew(orgId, false);
              showToast('Auto-renew turned off');
              load();
            } catch (e) {
              showToast(e.message || 'Could not turn off auto-renew');
            } finally {
              setTurningOff(false);
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          activeOpacity={0.7}
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Icon name="chevron-back" size={24} color="#1F2937" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Subscription Plans</Text>
        <View style={styles.headerRightPlaceholder} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }
      >
        {/* Where the store stands: trial days left / trial ended / current plan. Skeleton while
            the first load is in flight (2026-11-06). */}
        {loading ? (
          <Skeleton width="100%" height={64} radius={14} style={[SK_TONE, styles.statusSkeleton]} />
        ) : (
          <SubscriptionStatusCard status={status} compact />
        )}

        {renewing ? (
          <View style={styles.autoRenewCard}>
            <MaterialCommunityIcons name="autorenew" size={22} color="#057A38" />
            <View style={styles.autoRenewText}>
              <Text style={styles.autoRenewTitle}>Auto-renew is on</Text>
              <Text style={styles.autoRenewBody}>
                Next charge {rupees(sub.amount)} on {nextCharge}, then every {planCycle(sub).every}
              </Text>
              {retrying ? (
                <Text style={styles.autoRenewWarn}>
                  Last renewal payment failed — Razorpay is retrying. Keep your UPI / card active.
                </Text>
              ) : null}
            </View>
            <TouchableOpacity onPress={turnOffAutoRenew} disabled={turningOff} activeOpacity={0.7}>
              {turningOff ? (
                <ActivityIndicator size="small" color="#DC2626" />
              ) : (
                <Text style={styles.autoRenewOff}>Turn off</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Banner Section */}
        <View style={styles.bannerContainer}>
          <View style={styles.bannerTextWrapper}>
            <Text style={styles.bannerTitle}>
              Grow your business{'\n'}with Super Mart
            </Text>
            <Text style={styles.bannerSubtitle}>
              Choose a plan that fits your store and start selling to more customers.
            </Text>
          </View>

          <View style={styles.bannerIllustrationWrapper}>
            <View style={styles.storeIconBox}>
              <MaterialCommunityIcons name="lightning-bolt" size={20} color="#FBBF24" style={styles.zapIcon} />
              <MaterialCommunityIcons name="storefront-outline" size={44} color="#15803D" />
              <View style={styles.storeMiniBadge}>
                <Text style={styles.storeMiniBadgeText}>Super Mart</Text>
              </View>
            </View>
          </View>
        </View>

        {loading ? (
          <PlanCardsSkeleton />
        ) : error ? (
          <View style={styles.stateBox}>
            <Text style={styles.stateText}>{error}</Text>
            <TouchableOpacity style={[styles.outlineButton, styles.retryButton]} onPress={load}>
              <Text style={styles.outlineButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : plans.length === 0 ? (
          <View style={styles.stateBox}>
            <Text style={styles.stateText}>No plans available right now.</Text>
          </View>
        ) : (
          plans.map((plan) => (
            <PlanCard key={plan.id} plan={plan} start={parseYmd(startDate)} onPress={() => openPlan(plan)} />
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function PlanCard({ plan, start, onPress }) {
  const theme = themeFor(plan);
  const trial = isTrial(plan);
  const highlighted = !!plan.badge_text || isAnnual(plan);
  const price = planPricing(plan);
  const perDay = perDayPrice(plan, start || new Date());
  // Actual price per day over the same days, struck through beside the real one.
  const perDayActual = price.savings > 0 ? perDayPrice(plan, start || new Date(), price.original) : null;

  return (
    <View style={[styles.card, highlighted && styles.popularCard]}>
      <View style={styles.cardTopRow}>
        <View style={[styles.pillBadge, { backgroundColor: theme.color }]}>
          <MaterialCommunityIcons name={highlighted ? 'crown' : 'calendar'} size={12} color="#FFFFFF" />
          <Text style={styles.pillBadgeText}>
            {trial ? `${Number(plan.trial_days) || 0} Days Free Trial` : plan.badge_text || plan.name}
          </Text>
        </View>

        {trial ? (
          <View style={styles.freeBadge}>
            <View style={[styles.dotIndicator, { backgroundColor: theme.color }]} />
            <Text style={styles.freeBadgeText}>Free</Text>
          </View>
        ) : null}
      </View>

      {trial ? (
        <Text style={styles.largePrice}>₹0</Text>
      ) : (
        <>
          <View style={styles.planHeaderRow}>
            <View style={[styles.planIconWrapper, { backgroundColor: theme.soft }]}>
              <MaterialCommunityIcons name={theme.icon} size={22} color={theme.color} />
            </View>
            <View style={styles.planHeaderDetails}>
              <Text style={styles.planHeaderTitle}>{plan.name}</Text>
              <Text style={styles.planHeaderSubtitle}>{planSubtitle(plan)}</Text>
            </View>
          </View>

          {/* ~~₹9.99/day~~ ₹6.66 /day, then ~~₹899~~ ₹599/3 months. The per-day figure is the
              headline; plans with no per-day price fall back to the total as the headline. */}
          <View style={styles.priceRow}>
            {perDay ? (
              <>
                {perDayActual ? <Text style={styles.originalPrice}>₹{perDayActual.toFixed(2)}</Text> : null}
                <Text style={styles.currentPrice}>
                  ₹{perDay.toFixed(2)}
                  <Text style={styles.priceUnit}> /day</Text>
                </Text>
              </>
            ) : (
              <>
                {price.savings > 0 ? <Text style={styles.originalPrice}>{rupees(price.original)}</Text> : null}
                <Text style={styles.currentPrice}>
                  {rupees(price.total)}
                  <Text style={styles.priceUnit}> {price.unit}</Text>
                </Text>
              </>
            )}
            {price.savings > 0 ? (
              <View style={[styles.savePill, { backgroundColor: theme.soft }]}>
                <View style={[styles.dotIndicator, { backgroundColor: theme.color }]} />
                <Text style={[styles.savePillText, { color: theme.color }]}>
                  Save {rupees(price.savings)}
                </Text>
              </View>
            ) : null}
          </View>
          {perDay ? (
            <Text style={styles.perDayText}>
              {price.savings > 0 ? <Text style={styles.perDayStruck}>{rupees(price.original)}</Text> : null}
              {price.savings > 0 ? '   ' : ''}
              <Text style={[styles.perDayValue, { color: theme.color }]}>{rupees(price.total)}</Text>{price.unit}
            </Text>
          ) : null}
        </>
      )}

      <View style={styles.featuresList}>
        {trial ? <FeatureItem text={planSubtitle(plan)} /> : null}
        {planBenefits(plan).map((b) => (
          <FeatureItem key={b.key} text={b.text} highlight={b.highlight} />
        ))}
      </View>

      <TouchableOpacity
        activeOpacity={0.85}
        style={highlighted ? styles.filledButton : styles.outlineButton}
        onPress={onPress}
      >
        <Text style={highlighted ? styles.filledButtonText : styles.outlineButtonText}>
          {trial ? 'Start Free Trial' : 'Buy Now'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

// Plan cards drawn empty while the plans load (2026-11-06) -- same card surface, badge, plan
// header, price, feature lines and button as PlanCard, so nothing jumps when they land.
const SK_TONE = { backgroundColor: '#EBEBEB' };
function PlanCardsSkeleton({ count = 3 }) {
  return (
    <View>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.card}>
          <View style={styles.cardTopRow}>
            <Skeleton width={120} height={22} radius={6} style={SK_TONE} />
            {i === 0 ? <Skeleton width={52} height={20} radius={10} style={SK_TONE} /> : null}
          </View>
          <View style={styles.planHeaderRow}>
            <Skeleton width={44} height={44} radius={10} style={[SK_TONE, styles.skIcon]} />
            <View style={styles.planHeaderDetails}>
              <Skeleton width="45%" height={15} style={SK_TONE} />
              <Skeleton width="60%" height={11} style={[SK_TONE, styles.skGap]} />
            </View>
          </View>
          <Skeleton width={150} height={26} style={[SK_TONE, styles.skPrice]} />
          <View style={styles.featuresList}>
            {['70%', '55%', '62%'].map((w, j) => (
              <Skeleton key={j} width={w} height={12} style={[SK_TONE, styles.skFeature]} />
            ))}
          </View>
          <Skeleton width="100%" height={44} radius={10} style={SK_TONE} />
        </View>
      ))}
    </View>
  );
}

// Checklist row -- star for features flagged is_highlight, plain check otherwise.
function FeatureItem({ text, highlight = false }) {
  return (
    <View style={styles.featureItemContainer}>
      <Icon
        name={highlight ? 'star' : 'checkmark'}
        size={16}
        color={highlight ? '#F59E0B' : '#15803D'}
        style={styles.featureIcon}
      />
      <Text style={styles.featureItemText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  autoRenewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1FAE5',
    borderRadius: 14,
    padding: 12,
    marginBottom: 16,
  },
  autoRenewText: { flex: 1 },
  autoRenewTitle: { fontSize: 14, fontWeight: '700', color: '#057A38' },
  autoRenewBody: { fontSize: 12.5, color: '#4B5563', marginTop: 2 },
  autoRenewWarn: { fontSize: 12, color: '#C2410C', marginTop: 4 },
  autoRenewOff: { fontSize: 13, fontWeight: '700', color: '#DC2626' },
  safeArea: {
    flex: 1,
    backgroundColor: '#FAFAFA',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FAFAFA',
  },
  backButton: {
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1F2937',
    textAlign: 'center',
  },
  headerRightPlaceholder: {
    width: 32,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 28,
  },

  // Promo Banner
  bannerContainer: {
    backgroundColor: '#EAF7EE',
    borderRadius: 16,
    padding: 16,
    marginVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bannerTextWrapper: {
    flex: 1,
    paddingRight: 10,
  },
  bannerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
    lineHeight: 23,
    marginBottom: 6,
  },
  bannerSubtitle: {
    fontSize: 12,
    color: '#4B5563',
    lineHeight: 16,
  },
  bannerIllustrationWrapper: {
    width: 90,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeIconBox: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 8,
    borderWidth: 1,
    borderColor: '#D1FAE5',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  zapIcon: {
    position: 'absolute',
    top: -6,
    right: -6,
  },
  storeMiniBadge: {
    marginTop: 4,
    backgroundColor: '#15803D',
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  storeMiniBadgeText: {
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '700',
  },

  // Cards Base
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 3,
      },
      android: {
        elevation: 1,
      },
    }),
  },
  popularCard: {
    borderColor: '#057A38',
    borderWidth: 1.5,
  },

  // Badge Header Row
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  pillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4.5,
  },
  pillBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 5,
  },
  freeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
  },
  freeBadgeText: {
    color: '#2563EB',
    fontSize: 11,
    fontWeight: '600',
    marginLeft: 5,
  },
  dotIndicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },

  // Price (Large)
  largePrice: {
    fontSize: 28,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 10,
  },

  // Plan Row Header (Annual & 6 Months)
  planHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  planIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  planHeaderDetails: {
    flex: 1,
  },
  planHeaderTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  planHeaderSubtitle: {
    fontSize: 11.5,
    color: '#6B7280',
    marginTop: 2,
  },

  // Pricing details
  originalPrice: {
    fontSize: 18,
    fontWeight: '600',
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
    marginRight: 8,
  },
  priceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    rowGap: 6,
    marginBottom: 12,
  },
  currentPrice: {
    fontSize: 24,
    fontWeight: '800',
    color: '#111827',
    marginRight: 10,
  },
  priceUnit: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  savePill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  savePillText: {
    fontSize: 11,
    fontWeight: '600',
    marginLeft: 5,
  },
  perDayText: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: -6,
    marginBottom: 12,
  },
  perDayValue: {
    fontWeight: '700',
  },
  perDayStruck: {
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
  },

  // Checklist
  featuresList: {
    marginBottom: 16,
    marginTop: 4,
  },
  featureItemContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  featureIcon: {
    marginRight: 8,
  },
  featureItemText: {
    fontSize: 12.5,
    color: '#374151',
    flexShrink: 1,
  },

  // Buttons
  outlineButton: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#057A38',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#057A38',
  },
  filledButton: {
    height: 44,
    borderRadius: 10,
    backgroundColor: '#057A38',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filledButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // Skeleton spacing (PlanCardsSkeleton / status card)
  statusSkeleton: { marginBottom: 4 },
  skIcon: { marginRight: 12 },
  skGap: { marginTop: 6 },
  skPrice: { marginBottom: 12 },
  skFeature: { marginBottom: 8 },

  // Loading / error / empty
  stateBox: {
    marginTop: 40,
    alignItems: 'center',
  },
  stateText: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 14,
    paddingHorizontal: 32,
  },
});
