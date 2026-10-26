import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { isTrial, planPricing, planPeriod, parseYmd, planBenefits, rupees } from '../../subscriptionPlans';

// One plan from Subscriptions_List (route.params.plan, features included).
export default function PlanDetailsScreen({ navigation, route }) {
  const { plan, orgId, startDate, role } = route?.params || {};
  if (!plan) return null;

  const trial = isTrial(plan);
  const price = planPricing(plan);
  const period = planPeriod(plan, parseYmd(startDate) || new Date());
  const unit = price.unit;
  const benefits = planBenefits(plan);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Icon name="chevron-back" size={24} color="#1F2937" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{plan.name}</Text>
        <View style={styles.headerRightPlaceholder} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Header Card */}
        <View style={styles.topCard}>
          <View style={styles.topCardLeft}>
            <View style={styles.crownIconBox}>
              <MaterialCommunityIcons name={trial ? 'calendar-outline' : 'crown'} size={24} color="#057A38" />
            </View>
            <View style={styles.topCardTextContainer}>
              <View style={styles.topCardTitleRow}>
                <Text style={styles.planTitle}>{plan.name}</Text>
                {plan.badge_text ? (
                  <View style={styles.popularBadge}>
                    <View style={styles.badgeDot} />
                    <Text style={styles.popularBadgeText}>{plan.badge_text}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.planSubtitle}>{price.cycleLabel}</Text>
            </View>
          </View>
        </View>

        {/* Pricing Comparison Card */}
        <View style={styles.card}>
          <View style={styles.pricingSplitRow}>
            {price.savings > 0 ? (
              <>
                <View style={styles.priceColumn}>
                  <Text style={styles.struckPrice}>{rupees(price.original)}{unit}</Text>
                  <Text style={styles.priceCaption}>Actual price</Text>
                </View>
                <View style={styles.verticalDivider} />
              </>
            ) : null}
            <View style={styles.priceColumn}>
              <Text style={styles.discountedPrice}>{trial ? 'Free' : `${rupees(price.total)}${unit}`}</Text>
              <Text style={styles.priceCaption}>Your price</Text>
            </View>
          </View>

          {price.savings > 0 ? (
            <View style={styles.savingsBanner}>
              <MaterialCommunityIcons name="tag" size={15} color="#057A38" style={styles.tagIcon} />
              <Text style={styles.savingsBannerText}>
                You save {rupees(price.savings)}
                {price.freeMonths ? ` (${price.freeMonths} month${price.freeMonths > 1 ? 's' : ''} free)` : ''}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Billing Details Summary Card */}
        <View style={styles.card}>
          <DetailRow label="Billing cycle" value={price.cycleLabel} />
          <DetailRow label="Total amount" value={trial ? '₹0' : `${rupees(price.total)} ${unit.replace('/', '/ ')}`} />
          <DetailRow label="Start date" value={period.fmt(period.start)} />
          <DetailRow label="End date" value={period.fmt(period.end)} />
          <DetailRow label="Plan type" value={price.typeLabel} isLast />
        </View>

        {/* Plan Features Inclusions Card */}
        {benefits.length ? (
          <View style={styles.featuresCard}>
            <View style={styles.featuresHeaderRow}>
              <MaterialCommunityIcons name="package-variant-closed" size={20} color="#057A38" />
              <Text style={styles.featuresHeaderTitle}>Plan includes</Text>
            </View>

            <View style={styles.featuresList}>
              {benefits.map((b) => (
                <FeatureCheckItem key={b.key} text={b.text} highlight={b.highlight} />
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* Bottom Sticky CTA Button Container */}
      <View style={styles.bottomBar}>
        <TouchableOpacity
          activeOpacity={0.88}
          style={styles.continueButton}
          onPress={() => navigation.navigate('SubscriptionPaymentSummary', { plan, orgId, startDate, role })}
        >
          <Text style={styles.continueButtonText}>{trial ? 'Continue' : 'Continue to Payment'}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

// Reusable Detail Row
function DetailRow({ label, value, isLast = false }) {
  return (
    <View style={[styles.detailRow, isLast && styles.detailRowNoMargin]}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

// Reusable Feature Checkmark Item -- star for is_highlight features.
function FeatureCheckItem({ text, highlight = false }) {
  return (
    <View style={styles.featureItem}>
      <Icon
        name={highlight ? 'star' : 'checkmark'}
        size={16}
        color={highlight ? '#F59E0B' : '#057A38'}
        style={styles.checkIcon}
      />
      <Text style={styles.featureText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: '#F9FAFB',
  },
  backButton: {
    padding: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    color: '#111827',
  },
  headerRightPlaceholder: {
    width: 36,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 24,
  },

  // Top Plan Banner Card
  topCard: {
    backgroundColor: '#ECFDF3',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#D1FADF',
  },
  topCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  crownIconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
      },
      android: {
        elevation: 1,
      },
    }),
  },
  topCardTextContainer: {
    flex: 1,
  },
  topCardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  planTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  popularBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#057A38',
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
  },
  badgeDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#FFFFFF',
    marginRight: 5,
  },
  popularBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  planSubtitle: {
    fontSize: 12,
    color: '#6B7280',
  },

  // Base White Cards
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1.5 },
        shadowOpacity: 0.03,
        shadowRadius: 4,
      },
      android: {
        elevation: 1,
      },
    }),
  },

  // Pricing Card Split
  pricingSplitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 4,
  },
  priceColumn: {
    flex: 1,
    alignItems: 'center',
  },
  verticalDivider: {
    width: 1,
    height: 48,
    backgroundColor: '#F3F4F6',
  },
  struckPrice: {
    fontSize: 22,
    fontWeight: '800',
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
    marginBottom: 4,
  },
  discountedPrice: {
    fontSize: 22,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 4,
  },
  priceCaption: {
    fontSize: 12,
    color: '#6B7280',
    fontWeight: '500',
  },
  savingsBanner: {
    marginTop: 18,
    backgroundColor: '#ECFDF3',
    borderRadius: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagIcon: {
    marginRight: 6,
    transform: [{ rotate: '90deg' }],
  },
  savingsBannerText: {
    color: '#057A38',
    fontSize: 13,
    fontWeight: '700',
  },

  // Detail Items
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  detailRowNoMargin: {
    marginBottom: 0,
  },
  detailLabel: {
    fontSize: 13.5,
    color: '#6B7280',
    fontWeight: '400',
  },
  detailValue: {
    fontSize: 13.5,
    color: '#111827',
    fontWeight: '600',
  },

  // Features Card (Warm Cream / Peach tint)
  featuresCard: {
    backgroundColor: '#FFF8EE',
    borderRadius: 16,
    padding: 18,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#FEF08A33',
  },
  featuresHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  featuresHeaderTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#111827',
    marginLeft: 8,
  },
  featuresList: {
    gap: 10,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkIcon: {
    marginRight: 8,
  },
  featureText: {
    fontSize: 13,
    color: '#374151',
    fontWeight: '500',
  },

  // Bottom Fixed Button Bar
  bottomBar: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 8 : 14,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  continueButton: {
    backgroundColor: '#057A38',
    borderRadius: 12,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});