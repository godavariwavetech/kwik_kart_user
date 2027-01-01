import React, { useCallback, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import * as aiApi from '../../api/endpoints/aiCustomer';
import { D, ctxOf, dateRange } from './d2i';

// What a visitor wants to know about a contest -- what they can win, how long is left, how many are in, the rules --
// and their try-on credits. Shared by Visitor Home, Contest Details and Virtual Try-On.

const rupees = (n) => `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
const DAY = 24 * 60 * 60 * 1000;
const dayNo = (t) => { const d = new Date(t); return Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / DAY); };
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

// "5 days left" / "Ends today" / "Starts in 2 days" / "Ended"; '' when the dates are missing.
export function timeLabel(c) {
  const start = new Date(c?.start_date).getTime();
  const end = new Date(c?.end_date).getTime();
  const now = Date.now();
  if (c?.winner_declared || c?.status === 'completed' || c?.status === 'voting_closed' || end < now) return 'Ended';
  if (start > now) { const n = dayNo(start) - dayNo(now); return n <= 0 ? 'Starts today' : `Starts in ${plural(n, 'day')}`; }
  if (Number.isNaN(end)) return '';
  const n = dayNo(end) - dayNo(now);
  return n <= 0 ? 'Ends today' : `${plural(n, 'day')} left`;
}

// "Win ₹7,000 in prizes" / "Win Gift Voucher"; '' when the contest has no prizes.
export function prizeLabel(c) {
  const list = c?.prizes || [];
  if (!list.length) return '';
  const total = list.reduce((sum, p) => sum + (p.value || 0), 0);
  if (!total) return `Win ${list[0].title}`;
  // The title often says the amount already ("5000 voucher"): not repeated then.
  if (list.length === 1 && list[0].title.replace(/\D/g, '') === String(total)) return `Win ${list[0].title}`;
  return list.length > 1 ? `Win ${rupees(total)} in prizes` : `Win ${list[0].title} worth ${rupees(total)}`;
}

// Try-on credits usable in this contest, read again each time the screen is opened or returned to.
export function useContestCredits(contest) {
  const [info, setInfo] = useState(null);
  const id = contest?.id;
  const orgId = contest ? ctxOf(contest).orgId : null;
  const refresh = useCallback(() => (id ? aiApi.getPlans(undefined, undefined, { contestId: id, orgId })
    .then((r) => { setInfo(r.data); return r.data; }).catch(() => null) : Promise.resolve(null)), [id, orgId]);
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));
  return { info, balance: info?.usable_total ?? info?.balance?.total ?? null, refresh };
}

// The credit packs. The plans screen goes back to the page it was opened from once a plan is bought.
export const goPlans = (navigation, contest) => navigation.navigate('VirtualTryOnPlans', { productName: contest.title, contestId: contest.id, orgId: ctxOf(contest).orgId, showPacks: true });

// Header chip: the try-on count, and a + to buy more.
export function CreditPill({ balance, onPress }) {
  return (
    <TouchableOpacity style={s.pill} onPress={onPress} activeOpacity={0.85} hitSlop={{ top: 8, bottom: 8, left: 8, right: 4 }} accessibilityRole="button" accessibilityLabel={`${balance ?? ''} try-on credits, buy more`}>
      <Icon name="sparkles" size={14} color={D.burgundy} />
      <Text style={s.pillNum}>{balance ?? '-'}</Text>
      <View style={s.plus}><Icon name="add" size={14} color="#FFFFFF" /></View>
    </TouchableOpacity>
  );
}

const MEDAL = ['#D9A52B', '#9AA0A6', '#B87333'];
const GOLD = '#F2D38A';
const PLACE = ['1st', '2nd', '3rd'];

// "5000 voucher" worth 5000 -> "voucher": the amount is shown before it, so it is not said twice.
const prizeName = (p) => {
  if (!p.value) return p.title;
  const rest = p.title.replace(/(₹|rs\.?)?\s*[\d,]+/i, (m) => (Number(m.replace(/\D/g, '')) === p.value ? '' : m)).replace(/\s+/g, ' ').trim();
  return rest ? rest[0].toUpperCase() + rest.slice(1) : 'Prize';
};

// The top of Contest Details: everything about the contest in one panel -- name, description, dates, time left,
// participants and prizes. The banner picture is not shown here (Visitor Home has it).
export function ContestBanner({ contest }) {
  // Contest rules hidden (2026-12-26). Uncomment here and below to restore.
  // const [open, setOpen] = useState(false);
  const prizes = (contest.prizes || []).slice(0, 3);
  // const rules = String(contest.rules || '').split(/\r?\n/).map((r) => r.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);
  const time = timeLabel(contest);
  const n = Number(contest.entries_count) || 0;
  const facts = [
    ['calendar-outline', dateRange(contest.start_date, contest.end_date)],
    ['time-outline', time],
    ['people-outline', n ? plural(n, 'participant') : ''],
  ].filter((x) => x[1]);
  return (
    <View style={s.banner}>
      <View style={s.panel}>
        <Text style={s.name}>{contest.title}</Text>
        {contest.description ? <Text style={s.about} numberOfLines={2}>{contest.description}</Text> : null}
        <View style={s.meta}>
          {facts.map(([icon, text]) => (
            <View key={icon} style={s.metaItem}><Icon name={icon} size={14} color={GOLD} /><Text style={s.metaText}>{text}</Text></View>
          ))}
        </View>
        {prizes.length ? (
          <View style={s.prizes}>
            {prizes.map((p) => (
              <View key={p.id} style={s.prize}>
                <MaterialCommunityIcons name="medal" size={15} color={MEDAL[p.rank - 1] || D.rose} />
                <Text style={s.prizeText}>
                  {prizes.length === 1 ? 'Winner gets' : PLACE[p.rank - 1] || `${p.rank}th`} {p.value ? <Text style={s.amount}>{rupees(p.value)} </Text> : null}{prizeName(p)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {/* Contest rules hidden (2026-12-26). Uncomment to restore.
        {rules.length ? (
          <View style={s.rules}>
            <TouchableOpacity style={s.rulesHead} onPress={() => setOpen((o) => !o)} activeOpacity={0.8} hitSlop={{ top: 8, bottom: 8 }} accessibilityRole="button" accessibilityState={{ expanded: open }}>
              <Text style={s.rulesTitle}>Contest rules</Text>
              <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={GOLD} />
            </TouchableOpacity>
            {open ? rules.map((r, i) => <Text key={r} style={s.rule}>{i + 1}. {r}</Text>) : null}
          </View>
        ) : null}
        */}
      </View>
    </View>
  );
}

// Virtual Try-On: one line saying what the look is for.
export function ContestStrip({ contest }) {
  const prize = prizeLabel(contest);
  const time = timeLabel(contest);
  return (
    <View style={s.strip}>
      <MaterialCommunityIcons name={prize ? 'trophy' : 'crown'} size={18} color={D.gold} />
      <View style={s.prizeBody}>
        <Text style={s.stripTitle} numberOfLines={1}>{contest.title}</Text>
        {prize ? <Text style={s.stripPrize} numberOfLines={1}>{prize}</Text> : null}
      </View>
      {time ? <View style={s.time}><Text style={s.timeText}>{time}</Text></View> : null}
    </View>
  );
}

const s = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: D.white, borderRadius: 99, borderWidth: 1, borderColor: D.border, paddingVertical: 4, paddingLeft: 9, paddingRight: 4 },
  pillNum: { color: D.burgundy, fontWeight: '800', fontSize: 14 },
  plus: { width: 20, height: 20, borderRadius: 10, backgroundColor: D.burgundy, alignItems: 'center', justifyContent: 'center' },
  banner: { borderRadius: 22, overflow: 'hidden', marginTop: 4, backgroundColor: D.deep },
  panel: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14 },
  name: { color: '#FFFFFF', fontSize: 21, fontWeight: '800' },
  about: { color: 'rgba(255,255,255,0.82)', fontSize: 13, lineHeight: 18, marginTop: 3 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 5, marginTop: 8 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  prizes: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 5, marginTop: 8 },
  prize: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  prizeText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '600', flexShrink: 1 },
  amount: { color: GOLD, fontWeight: '800' },
  rules: { marginTop: 9 },
  rulesHead: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rulesTitle: { color: GOLD, fontWeight: '700', fontSize: 12.5 },
  rule: { color: '#FFFFFF', fontSize: 13, lineHeight: 19, marginTop: 6 },
  prizeBody: { flexShrink: 1, flexGrow: 1 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginBottom: 10, backgroundColor: '#FDF6E6', borderRadius: 14, borderWidth: 1, borderColor: '#EFDDB4', paddingHorizontal: 12, paddingVertical: 8 },
  stripTitle: { color: D.ink, fontWeight: '800', fontSize: 13.5 },
  stripPrize: { color: D.crimson, fontWeight: '700', fontSize: 12.5, marginTop: 1 },
  time: { backgroundColor: D.burgundy, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  timeText: { color: '#FFFFFF', fontWeight: '800', fontSize: 11.5 },
});
