import React, { useCallback, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { format } from 'date-fns';
import { PURPLE, shareEntry } from './fashionContestUserUi';

// Participation confirmation (after Submit): "Entry Submitted!" with the entry's details, its
// approval status and what happens next. params.entry is the server's
// { id, entry_code, status, photo_url, submitted_at? }.
const STATUS = {
  approved: { label: 'Approved', color: '#4E7D5B', bg: '#EAF1EA' },
  pending: { label: 'Pending Review', color: '#8A6D3B', bg: '#B69562' },
  awaiting_photo: { label: 'Awaiting Photo', color: '#262522', bg: '#F4ECDD' },
  rejected: { label: 'Not Approved', color: '#B3402F', bg: '#F8E9E6' },
};

export default function ContestResultScreen() {
  const navigation = useNavigation();
  const { orgId, id, title, entry, productName } = useRoute().params || {};
  const insets = useSafeAreaInsets();
  const st = STATUS[entry?.status] || STATUS.pending;

  // Back (arrow / hardware / gesture) from the confirmation goes to the contest list, not back
  // through the participate steps. Our own navigations below pass through untouched.
  const leaving = useRef(false);
  const toContestList = useCallback(() => {
    leaving.current = true;
    const names = navigation.getState().routes.map((r) => r.name);
    if (names.includes('UserFashionContests')) navigation.navigate('UserFashionContests', { orgId });
    else navigation.navigate('Ecommerce', { screen: 'StoreContests', params: { orgId, tab: true } });
  }, [navigation, orgId]);
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        const t = e.data.action.type;
        if (leaving.current || (t !== 'GO_BACK' && t !== 'POP')) return;
        e.preventDefault();
        toContestList();
      }),
    [navigation, toContestList],
  );
  const when = entry?.submitted_at && !Number.isNaN(new Date(entry.submitted_at).getTime()) ? new Date(entry.submitted_at) : new Date();

  const headline =
    entry?.status === 'awaiting_photo'
      ? 'Your Try & Buy booking is placed and your entry is saved. Upload your photo after delivery to become a participant.'
      : entry?.status === 'approved'
      ? 'Your entry is live! Members can vote for it now.'
      : 'Your contest entry has been received and is under review.';
  const info =
    entry?.status === 'awaiting_photo'
      ? 'Once your product is delivered, wear it and upload your photo from My Entries on the scoreboard.'
      : entry?.status === 'approved'
      ? 'Share your link so friends can vote for your look.'
      : 'Your entry will be reviewed by the contest administrator. You will receive a notification once it is approved.';

  const rows = [
    ['Contest', title],
    ['Entry ID', entry?.entry_code],
    ['Selected outfit', productName],
    ['Submitted on', format(when, 'dd MMM yyyy, h:mm a')],
  ].filter(([, v]) => v);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <ScrollView contentContainerStyle={[styles.body, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 150 }]}>
        <View style={styles.halo}>
          <View style={styles.doneIcon}><Icon name="checkmark" size={48} color="#FFFFFF" /></View>
        </View>
        <Text style={styles.doneTitle}>Entry Submitted!</Text>
        <Text style={styles.doneText}>{headline}</Text>

        <View style={styles.card}>
          {rows.map(([k, v]) => (
            <View key={k} style={styles.row}>
              <Text style={styles.label}>{k}</Text>
              <Text style={styles.val} numberOfLines={1}>{v}</Text>
            </View>
          ))}
          <View style={[styles.row, styles.rowLast]}>
            <Text style={styles.label}>Approval status</Text>
            <View style={[styles.pill, { backgroundColor: st.bg }]}>
              <Text style={[styles.pillText, { color: st.color }]}>{st.label}</Text>
            </View>
          </View>
        </View>

        <View style={styles.infoBox}>
          <Icon name="information-circle-outline" size={18} color={PURPLE} />
          <Text style={styles.infoText}>{info}</Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity style={styles.cta} activeOpacity={0.9} onPress={() => navigation.replace('UserContestLeaderboard', { orgId, id, title })}>
          <Text style={styles.ctaText}>View My Entry</Text>
        </TouchableOpacity>
        <View style={styles.links}>
          {entry?.entry_code ? (
            <TouchableOpacity onPress={() => shareEntry(entry.entry_code, title)}><Text style={styles.link}>Share my entry</Text></TouchableOpacity>
          ) : null}
          <TouchableOpacity onPress={() => navigation.popToTop()}><Text style={styles.link}>Back to store</Text></TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F4EF' },
  body: { alignItems: 'center', paddingHorizontal: 16 },
  halo: { width: 120, height: 120, borderRadius: 60, backgroundColor: '#EAF1EA', alignItems: 'center', justifyContent: 'center' },
  doneIcon: { width: 82, height: 82, borderRadius: 41, backgroundColor: '#4E7D5B', alignItems: 'center', justifyContent: 'center' },
  doneTitle: { fontSize: 24, fontWeight: '800', color: '#262522', marginTop: 18 },
  doneText: { fontSize: 13.5, color: '#77736D', textAlign: 'center', marginTop: 8, lineHeight: 20, paddingHorizontal: 12 },
  card: { alignSelf: 'stretch', marginTop: 22, backgroundColor: '#F3E6EA', borderRadius: 14, borderWidth: 1, borderColor: '#F3E6EA', paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: '#F3E6EA' },
  rowLast: { borderBottomWidth: 0 },
  label: { fontSize: 13, color: '#77736D' },
  val: { flex: 1, textAlign: 'right', fontSize: 13.5, fontWeight: '800', color: '#262522' },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 11.5, fontWeight: '800' },
  infoBox: { alignSelf: 'stretch', flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 16, backgroundColor: '#F3E6EA', borderRadius: 12, padding: 14 },
  infoText: { flex: 1, fontSize: 12.5, color: '#641E32', lineHeight: 18 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#F3E6EA' },
  cta: { alignItems: 'center', justifyContent: 'center', backgroundColor: PURPLE, borderRadius: 14, paddingVertical: 16 },
  ctaText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 28, marginTop: 12 },
  link: { color: PURPLE, fontWeight: '800', fontSize: 13.5 },
});
