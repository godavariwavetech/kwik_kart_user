import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  StatusBar,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import RazorpayCheckout from 'react-native-razorpay';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { showToast } from '../../toast';
import { isTrial, planCycle, planPricing, planPeriod, parseYmd, planBenefits, rupees } from '../../subscriptionPlans';
import { purchaseSubscription } from '../../subscriptionFlow';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import * as paymentsApi from '../../../../api/endpoints/payments';

const PaymentSummary = ({ navigation, route }) => {
  // startDate: YYYY-MM-DD the plan begins (day after the free trial / current plan), from the list.
  const { plan, orgId, startDate, role } = route?.params || {};
  const [autoRenew, setAutoRenew] = useState(true);
  const [paying, setPaying] = useState(false);
  if (!plan) return null;

  const trial = isTrial(plan);
  const price = planPricing(plan);
  const period = planPeriod(plan, parseYmd(startDate) || new Date());
  const unit = price.unit;

  const pay = async () => {
    setPaying(true);
    try {
      const result = await purchaseSubscription({
        orgId,
        plan,
        autoRenew: !trial && autoRenew,
        api: {
          startSubscription: ecommerceApi.startSubscription,
          confirmPayment: paymentsApi.confirmPayment,
          reconcilePayments: paymentsApi.reconcilePayments,
          getSubscriptionStatus: ecommerceApi.getSubscriptionStatus,
        },
        checkout: (options) => RazorpayCheckout.open(options),
      });
      // result.auto_renew: what the server actually set up (2026-10-15) -- it falls back to a
      // one-off payment if Razorpay couldn't create the mandate, so say so rather than claim it's on.
      const renewing = !trial && !!result.auto_renew;
      if (!trial && autoRenew && !renewing) {
        showToast("Auto-renew couldn't be set up this time — your plan is active, renew it manually when it ends.");
      }
      // result.pending: paid, server still recording it -- the success screen says "activating".
      navigation.replace('SubscriptionActivated', {
        plan, autoRenew: renewing, subscription: result, pending: !!result.pending, orgId, role,
      });
    } catch (e) {
      // Only reached when nothing was paid or the server refused this payment (subscriptionFlow).
      Alert.alert(
        e.paymentCancelled ? 'Payment not completed' : 'Payment issue',
        e.message || 'Could not complete payment. Please try again.',
      );
    } finally {
      setPaying(false);
    }
  };

  // Confirm before anything is charged (or a trial started) -- spells out amount and auto-renew.
  const onPay = () => {
    if (paying) return;
    if (!orgId) return showToast('Store not found — please reopen Subscription');
    const message = trial
      ? `Start the ${plan.name} free trial (${price.cycleLabel}) for your store?`
      : `You will be charged ${rupees(price.total)} for ${plan.name} (${price.cycleLabel}).

Valid ${period.fmt(period.start)} – ${period.fmt(period.end)}.

Auto-renew: ${
          // The mandate's first automatic charge is the day after this period ends (2026-10-15).
          autoRenew
            ? `On — next ${rupees(price.total)} charged automatically on ${period.fmt(period.firstRenewal)}, then every ${planCycle(plan).every}. You'll approve a one-time UPI AutoPay / card mandate now.`
            : 'Off'
        }`;
    Alert.alert(trial ? 'Start free trial?' : 'Confirm payment', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: trial ? 'Start Trial' : `Pay ${rupees(price.total)}`, onPress: pay },
    ]);
  };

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
        <Text style={styles.headerTitle}>Payment Summary</Text>
        <View style={styles.headerRightPlaceholder} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Selected Plan Header Card -- tap to go back and change plan */}
        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.planCard}
          onPress={() => navigation.navigate('SubscriptionPlans', { orgId })}
        >
          <View style={styles.planCardLeft}>
            <View style={styles.crownIconBox}>
              <MaterialCommunityIcons name={trial ? 'calendar-outline' : 'crown'} size={24} color="#057A38" />
            </View>
            <View style={styles.planDetailsText}>
              <Text style={styles.planTitle}>{plan.name}</Text>
              <Text style={styles.planSubtitle}>{price.cycleLabel}</Text>
            </View>
          </View>
          <Icon name="chevron-forward" size={20} color="#9CA3AF" />
        </TouchableOpacity>

        {/* 2. Pricing Comparison & Savings Card */}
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
              <Text style={styles.savingsBannerText}>You save {rupees(price.savings)}</Text>
            </View>
          ) : null}
        </View>

        {/* 3. Billing Details Summary Card */}
        <View style={styles.card}>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Billing cycle</Text>
            <Text style={styles.detailValue}>{price.cycleLabel}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Start date</Text>
            <Text style={styles.detailValue}>{period.fmt(period.start)}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Expiry date</Text>
            <Text style={styles.detailValue}>{period.fmt(period.end)}</Text>
          </View>

          {!trial && autoRenew ? (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Next renewal</Text>
              <Text style={styles.detailValue}>{period.fmt(period.firstRenewal)}</Text>
            </View>
          ) : null}

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Plan type</Text>
            <Text style={styles.detailValue}>{price.typeLabel}</Text>
          </View>

          {/* Thin separator line before final total */}
          <View style={styles.detailDivider} />

          <View style={[styles.detailRow, styles.detailRowNoMargin]}>
            <Text style={styles.detailLabel}>Amount payable</Text>
            <Text style={styles.amountPayableValue}>{rupees(price.total)}</Text>
          </View>
        </View>

        {/* 4. Auto-Renew Card -- paid plans only */}
        {!trial ? (
          <View style={styles.autoRenewCard}>
            <View style={styles.autoRenewIconBox}>
              <MaterialCommunityIcons name="autorenew" size={19} color="#057A38" />
            </View>
            <View style={styles.autoRenewTextBox}>
              <Text style={styles.autoRenewTitle}>Auto-renew</Text>
              <Text style={styles.autoRenewSubtitle}>
                Renews automatically on {period.fmt(period.firstRenewal)} for {rupees(price.total)}, then every {planCycle(plan).every}. Turn off or cancel anytime from Subscription.
              </Text>
            </View>
            <Switch
              value={autoRenew}
              onValueChange={setAutoRenew}
              trackColor={{ false: '#D1D5DB', true: '#057A38' }}
              thumbColor={'#FFFFFF'}
              ios_backgroundColor="#D1D5DB"
              style={styles.switchStyle}
            />
          </View>
        ) : null}

        {/* 5. Plan Includes / Feature Card */}
        {planBenefits(plan).length ? (
          <View style={styles.featuresCard}>
            <View style={styles.featuresHeaderRow}>
              <MaterialCommunityIcons name="package-variant-closed" size={20} color="#057A38" />
              <Text style={styles.featuresHeaderTitle}>Plan includes</Text>
            </View>

            <View style={styles.featuresList}>
              {planBenefits(plan).map((b) => (
                <View key={b.key} style={styles.featureItem}>
                  <Icon
                    name={b.highlight ? 'star' : 'checkmark'}
                    size={16}
                    color={b.highlight ? '#F59E0B' : '#057A38'}
                    style={styles.checkIcon}
                  />
                  <Text style={styles.featureText}>{b.text}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* Bottom Sticky Payment CTA Bar */}
      <View style={styles.bottomBar}>
        <TouchableOpacity
          activeOpacity={0.88}
          style={[styles.payButton, paying && styles.payButtonDisabled]}
          onPress={onPay}
          disabled={paying}
        >
          {paying ? (
            <View style={styles.payingRow}>
              <ActivityIndicator color="#FFFFFF" />
              <Text style={styles.payButtonText}>{trial ? 'Starting trial…' : 'Confirming payment…'}</Text>
            </View>
          ) : (
            <Text style={styles.payButtonText}>{trial ? 'Start Free Trial' : `Pay ${rupees(price.total)}`}</Text>
          )}
        </TouchableOpacity>

        {/* Security / Encryption Label */}
        <View style={styles.securityRow}>
          <MaterialCommunityIcons name="shield-check-outline" size={15} color="#6B7280" style={styles.shieldIcon} />
          <Text style={styles.securityText}>Secure and encrypted payment</Text>
        </View>
      </View>
    </SafeAreaView>
  );
};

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
    paddingBottom: 20,
  },

  // Top Plan Header
  planCard: {
    backgroundColor: '#ECFDF3',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  planCardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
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
  planDetailsText: {
    flex: 1,
  },
  planTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 2,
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

  // Details Card
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  detailRowNoMargin: {
    marginBottom: 0,
  },
  detailDivider: {
    height: 1,
    backgroundColor: '#F3F4F6',
    marginVertical: 10,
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
  amountPayableValue: {
    fontSize: 14.5,
    color: '#057A38',
    fontWeight: '700',
  },

  // Auto-renew Card
  autoRenewCard: {
    backgroundColor: '#F0FDF4',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#4ADE80',
    padding: 16,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  autoRenewIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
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
  autoRenewTextBox: {
    flex: 1,
    paddingRight: 8,
  },
  autoRenewTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 3,
  },
  autoRenewSubtitle: {
    fontSize: 11,
    color: '#4B5563',
    lineHeight: 15,
  },
  switchStyle: {
    transform: Platform.OS === 'ios' ? [{ scaleX: 0.85 }, { scaleY: 0.85 }] : [],
  },

  // Features Card
  featuresCard: {
    backgroundColor: '#ECFDF3',
    borderRadius: 16,
    padding: 18,
    marginBottom: 12,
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

  // Bottom Floating Bar
  bottomBar: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 8 : 14,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  payButton: {
    backgroundColor: '#057A38',
    borderRadius: 12,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payButtonDisabled: {
    opacity: 0.7,
  },
  payingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  payButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  securityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  shieldIcon: {
    marginRight: 5,
  },
  securityText: {
    fontSize: 11.5,
    color: '#6B7280',
    fontWeight: '500',
  },
});

export default PaymentSummary;