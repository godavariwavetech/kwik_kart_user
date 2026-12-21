import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { fmtDate, parseYmd } from '../subscriptionPlans';

// The caller's free trial / plan state (GET /ecommerce/subscriptions/status) -- the store admin's
// plan or a seller's own -- shared by the admin Home, the seller Home and the Subscription Plans
// screen (`compact` drops the button there -- the plans are right below it). Renders nothing
// until the status has loaded.
const TONES = {
  green: { bg: '#ECFDF3', fg: '#057A38', btn: '#057A38' },
  amber: { bg: '#FFF7ED', fg: '#C2410C', btn: '#EA580C' },
  red: { bg: '#FEECEC', fg: '#DC2626', btn: '#DC2626' },
};

const dayWord = (n) => `${n} day${n === 1 ? '' : 's'}`;

// Same flow for the store admin and a seller (status.role) -- each pays for their own plan. Customers
// can always order (client, 2026-10-15); without a plan new orders arrive locked until they subscribe,
// so the prompts are about accepting orders, with a button to the plans.
export function subscriptionMessage(status) {
  if (!status) return null;
  const { state, trial, subscription: sub } = status;
  if (state === 'active' && sub) {
    const left = Number(sub.days_left) || 0;
    const until = fmtDate(parseYmd(sub.end_date));
    // auto_renew_linked (2026-10-15): a Razorpay mandate really renews it -- nothing to do.
    const renewing = !!Number(sub.auto_renew_linked);
    if (left <= 7 && renewing) {
      return {
        tone: 'green', icon: 'autorenew', button: 'View Plans',
        title: `${sub.plan_name || 'Your plan'} renews automatically`,
        body: `Valid till ${until}. Your next payment will be charged automatically.`,
      };
    }
    if (left <= 7) {
      return {
        tone: 'amber', icon: 'clock-alert-outline', button: 'Renew Now',
        title: `Your plan ends in ${dayWord(left)}`,
        body: `${sub.plan_name || 'Your plan'} is valid till ${until}. Renew to keep accepting orders without a break.`,
      };
    }
    return {
      tone: 'green', icon: 'check-decagram', button: 'View Plans',
      title: `${sub.plan_name || 'Subscription'} active`,
      body: `Valid till ${until} · Auto-renew ${renewing ? 'on' : 'off'}`,
    };
  }
  if (state === 'trial') {
    const left = Number(trial?.days_left) || 0;
    const until = fmtDate(parseYmd(trial?.end));
    // The day count only appears in the last 5 days (client, 2026-10-14); before that it's just
    // "on a free trial", with the end date in the body.
    if (left <= 5) {
      return {
        tone: 'amber', icon: 'clock-alert-outline', button: 'Subscribe Now',
        title: left === 1 ? 'Your free trial ends today' : `Your free trial ends in ${dayWord(left)}`,
        body: `Subscribe before ${until} to keep accepting customer orders.`,
      };
    }
    return {
      tone: 'green', icon: 'gift-outline', button: 'View Plans',
      title: "You're on a free trial",
      body: `Your free trial is active till ${until}. Subscribe anytime to keep selling after it ends.`,
    };
  }
  // Trial/plan over: customers still order, but those orders wait locked (status.missed_orders).
  const missed = Number(status.missed_orders) || 0;
  if (missed > 0) {
    return {
      tone: 'red', icon: 'cart-off', button: 'Subscribe to Accept Orders',
      title: `You're missing ${missed} order${missed === 1 ? '' : 's'}!`,
      body: `Customers are ordering from you, but your free trial has ended. Subscribe now to accept ${missed === 1 ? 'it' : 'them'}.`,
    };
  }
  return {
    tone: 'red', icon: 'alert-circle', button: 'Subscribe Now',
    title: 'Your free trial has ended',
    body: "Customers can still order from you, but you can't accept new orders until you subscribe.",
  };
}

export default function SubscriptionStatusCard({ status, onPress, compact = false }) {
  const msg = subscriptionMessage(status);
  if (!msg) return null;
  const tone = TONES[msg.tone];
  return (
    <View style={[styles.card, { backgroundColor: tone.bg }, compact && styles.cardCompact]}>
      <View style={styles.row}>
        <View style={styles.iconBox}>
          <MaterialCommunityIcons name={msg.icon} size={26} color={tone.fg} />
        </View>
        <View style={styles.textBox}>
          <Text style={[styles.title, { color: tone.fg }]}>{msg.title}</Text>
          <Text style={styles.body}>{msg.body}</Text>
        </View>
      </View>
      {!compact && onPress && msg.button ? (
        <TouchableOpacity style={[styles.button, { backgroundColor: tone.btn }]} activeOpacity={0.85} onPress={onPress}>
          <Text style={styles.buttonText}>{msg.button}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    padding: 12,
    marginBottom: 14,
  },
  cardCompact: {
    marginBottom: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  textBox: {
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  body: {
    fontSize: 13,
    color: '#555555',
    lineHeight: 18,
  },
  button: {
    marginTop: 12,
    borderRadius: 12,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
