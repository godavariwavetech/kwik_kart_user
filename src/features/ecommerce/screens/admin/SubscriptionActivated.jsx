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
import { addDays } from 'date-fns';
import { planPricing, planPeriod, rupees } from '../../subscriptionPlans';

const SubscriptionActivated = ({ navigation, route }) => {
  // route.params.plan -- the plan just activated; subscription -- the server's activated row.
  // pending (2026-10-15): Razorpay says paid but the server hasn't recorded it yet -- still a
  // success screen, worded "activating" (reconcile on the next Home load finishes it).
  const { plan, autoRenew = true, subscription, orgId, role, pending = false } = route?.params || {};
  const price = plan ? planPricing(plan) : null;
  const period = plan ? planPeriod(plan) : null;
  // Server dates win: a plan bought while another is active starts the day after it ends.
  // Built from YYYY-MM-DD parts so it stays the same calendar day in any timezone.
  const ymd = (s) => {
    const [y, m, d] = String(s || '').split('-').map(Number);
    return y && m && d ? new Date(y, m - 1, d) : null;
  };
  if (period && ymd(subscription?.start_date)) period.start = ymd(subscription.start_date);
  if (period && ymd(subscription?.end_date)) period.end = ymd(subscription.end_date);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F9FAFB" />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Celebration & Success Graphic */}
        <View style={styles.animationContainer}>
          {/* Confetti Elements */}
          <View style={[styles.confetti, styles.confettiRedTopLeft]} />
          <View style={[styles.confetti, styles.confettiOrangeLeft]} />
          <View style={[styles.confetti, styles.confettiGreenLeft]} />
          <View style={[styles.confetti, styles.confettiDarkGreenBottomLeft]} />

          <View style={[styles.confetti, styles.confettiGreenTopRight]} />
          <View style={[styles.confetti, styles.confettiGreenMidRight]} />
          <View style={[styles.confetti, styles.confettiBrownRight]} />
          <View style={[styles.confetti, styles.confettiBlueBottomRight]} />

          {/* Outer Soft Mint Circle */}
          <View style={styles.outerCircle}>
            {/* Inner Solid Green Circle */}
            <View style={styles.innerCircle}>
              <Icon name="checkmark" size={48} color="#FFFFFF" />
            </View>
          </View>
        </View>

        {/* Headings */}
        <Text style={styles.headingTitle}>{pending ? 'Payment Successful' : 'Subscription Activated'}</Text>
        <Text style={styles.headingSubtitle}>
          {pending
            ? "We've received your payment. Your plan is being activated and will show as active in a few minutes."
            : 'Your subscription has been successfully activated.'}
        </Text>

        {/* Receipt / Details Card */}
        <View style={styles.card}>
          {/* Plan Header */}
          <View style={styles.planHeaderRow}>
            <View style={styles.crownIconBox}>
              <MaterialCommunityIcons name="crown" size={22} color="#057A38" />
            </View>
            <View style={styles.planHeaderDetails}>
              <Text style={styles.planTitle}>{plan?.name || 'Subscription'}</Text>
              <Text style={styles.planSubtitle}>{price?.cycleLabel || ''}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          {/* Key-Value Breakdown */}
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Amount paid</Text>
            <Text style={styles.detailValue}>{rupees(price?.total)}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Start date</Text>
            <Text style={styles.detailValue}>{period ? period.fmt(period.start) : '-'}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Valid until</Text>
            <Text style={styles.detailValue}>{period ? period.fmt(period.end) : '-'}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Status</Text>
            <View style={[styles.statusBadge, pending && styles.statusBadgePending]}>
              <View style={[styles.statusDot, pending && styles.statusDotPending]} />
              <Text style={[styles.statusBadgeText, pending && styles.statusTextPending]}>
                {pending ? 'Activating' : 'Active'}
              </Text>
            </View>
          </View>

          {autoRenew && period ? (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Next renewal</Text>
              <Text style={styles.detailValue}>{period.fmt(addDays(period.end, 1))}</Text>
            </View>
          ) : null}

          <View style={[styles.detailRow, styles.detailRowNoMargin]}>
            <Text style={styles.detailLabel}>Auto-renew</Text>
            <Text style={styles.autoRenewValue}>{autoRenew ? 'On' : 'Off'}</Text>
          </View>
        </View>
      </ScrollView>

      {/* Bottom Sticky Action Button */}
      <View style={styles.bottomBar}>
        <TouchableOpacity
          activeOpacity={0.88}
          style={styles.actionButton}
          onPress={() => {
            if (!navigation?.navigate) return;
            // A seller bought their own plan -- back to the seller Home, not the admin's.
            if (role === 'vendor') navigation.navigate('VendorHome', { orgId });
            else navigation.navigate('EcommerceAdmin', { screen: 'StoreAdminHome' });
          }}
        >
          <Text style={styles.actionButtonText}>Go to Store Home</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 36,
    paddingBottom: 24,
    alignItems: 'center',
  },

  // Celebration / Success Check Graphic
  animationContainer: {
    width: 220,
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    position: 'relative',
  },
  outerCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: '#E8F8EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#057A38',
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#057A38',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
    }),
  },

  // Confetti Pills
  confetti: {
    position: 'absolute',
    width: 6,
    height: 14,
    borderRadius: 3,
  },
  confettiRedTopLeft: {
    backgroundColor: '#EF4444',
    top: 14,
    left: 78,
    transform: [{ rotate: '20deg' }],
  },
  confettiOrangeLeft: {
    backgroundColor: '#D97706',
    top: 42,
    left: 65,
    transform: [{ rotate: '-35deg' }],
  },
  confettiGreenLeft: {
    backgroundColor: '#057A38',
    top: 130,
    left: 60,
    transform: [{ rotate: '35deg' }],
  },
  confettiDarkGreenBottomLeft: {
    backgroundColor: '#065F46',
    bottom: 8,
    left: 72,
    transform: [{ rotate: '-25deg' }],
  },
  confettiGreenTopRight: {
    backgroundColor: '#057A38',
    top: 12,
    right: 78,
    transform: [{ rotate: '-20deg' }],
  },
  confettiGreenMidRight: {
    backgroundColor: '#10B981',
    top: 38,
    right: 62,
    transform: [{ rotate: '30deg' }],
  },
  confettiBrownRight: {
    backgroundColor: '#B45309',
    top: 140,
    right: 56,
    transform: [{ rotate: '-40deg' }],
  },
  confettiBlueBottomRight: {
    backgroundColor: '#2563EB',
    bottom: 12,
    right: 72,
    transform: [{ rotate: '25deg' }],
  },

  // Headers
  headingTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 8,
  },
  headingSubtitle: {
    fontSize: 13.5,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 24,
    paddingHorizontal: 20,
  },

  // Card
  card: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1.5 },
        shadowOpacity: 0.04,
        shadowRadius: 5,
      },
      android: {
        elevation: 1,
      },
    }),
  },
  planHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  crownIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#E8F8EE',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  planHeaderDetails: {
    flex: 1,
  },
  planTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 2,
  },
  planSubtitle: {
    fontSize: 12,
    color: '#6B7280',
  },
  divider: {
    height: 1,
    backgroundColor: '#F3F4F6',
    marginVertical: 14,
  },

  // Detail Rows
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
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF3',
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 3.5,
  },
  statusDot: {
    width: 5.5,
    height: 5.5,
    borderRadius: 3,
    backgroundColor: '#057A38',
    marginRight: 5,
  },
  statusBadgeText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#057A38',
  },
  statusBadgePending: { backgroundColor: '#FFF7ED' },
  statusDotPending: { backgroundColor: '#EA580C' },
  statusTextPending: { color: '#C2410C' },
  autoRenewValue: {
    fontSize: 13.5,
    color: '#057A38',
    fontWeight: '600',
  },

  // Bottom CTA Bar
  bottomBar: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 8 : 16,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  actionButton: {
    backgroundColor: '#057A38',
    borderRadius: 12,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});

export default SubscriptionActivated;