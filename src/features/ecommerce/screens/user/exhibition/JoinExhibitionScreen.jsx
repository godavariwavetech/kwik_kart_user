import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, StatusBar, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import * as exhibitionsApi from '../../../../../api/endpoints/exhibitions';
import { PHASE, fmtRange } from './exhibitionUi';
import AccessBadge from '../../../components/AccessBadge';

const GREEN = '#641E32';
const DARK_GREEN = '#4E7D5B';

// Join an Exhibition (static): members join with a code only. The exhibition admin shares a link;
// opening it lands here with the code already filled in (route.params.code) and the visitor just
// taps Find. A code from a link is only prefilled, never submitted -- the visitor confirms.
export default function JoinExhibitionScreen({ navigation, route }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [found, setFound] = useState(null); // the exhibition the code belongs to, awaiting confirmation
  const [fromLink, setFromLink] = useState(false);

  useEffect(() => {
    const invite = route?.params?.code;
    if (!invite) return;
    setCode(String(invite).toUpperCase());
    setFromLink(true);
    setError('');
    setFound(null);
  }, [route?.params?.code]);

  const [busy, setBusy] = useState(false);

  // The code is checked on the server; only an approved, open exhibition can be found.
  const find = async () => {
    const c = code.trim().toUpperCase();
    if (!c) return setError('Enter the exhibition code');
    setBusy(true);
    try {
      const res = await exhibitionsApi.resolveCode(c);
      setError('');
      setFound({ ...res.data.exhibition, stalls: res.data.stalls });
    } catch (e) {
      setFound(null);
      setError(e.message || 'Invalid exhibition code. Please check the code and try again.');
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    setBusy(true);
    try {
      const res = await exhibitionsApi.joinExhibition(found.code);
      navigation.replace('ExhibitionHome', { exhibitionId: res.data.exhibition.id });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const st = found ? PHASE[found.phase] || PHASE.LIVE : null;

  return (
    <SafeAreaView style={styles.bg} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.back} activeOpacity={0.7} onPress={() => navigation.goBack()}>
          <Icon name="chevron-back" size={20} color="#2B1A1F" />
        </TouchableOpacity>
        <View>
          <Text style={styles.headerTitle}>Join an Exhibition</Text>
          <Text style={styles.headerSub}>Use the code you were given</Text>
        </View>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.hero}>
            <View style={styles.heroIcon}>
              <MaterialCommunityIcons name="ticket-confirmation-outline" size={34} color={GREEN} />
            </View>
            <Text style={styles.heroTitle}>Enter exhibition code</Text>
            <Text style={styles.heroSub}>
              The organiser shares a link with a code. Open the link and the code fills in here, or type it yourself.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>Exhibition code</Text>
            <View style={[styles.inputRow, !!error && styles.inputRowError]}>
              <MaterialCommunityIcons name="link-variant" size={18} color="#B3A6A1" />
              <TextInput
                style={styles.input}
                value={code}
                onChangeText={(v) => {
                  setCode(v.toUpperCase().replace(/\s/g, ''));
                  if (error) setError('');
                  if (found) setFound(null);
                  if (fromLink) setFromLink(false);
                }}
                placeholder="e.g. EXPO27"
                placeholderTextColor="#B3A6A1"
                autoCapitalize="characters"
                autoCorrect={false}
                onSubmitEditing={find}
                returnKeyType="go"
                maxLength={20}
              />
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {fromLink && !error ? <Text style={styles.linkHint}>Code filled in from your invite link. Check it and tap Find.</Text> : null}

            <TouchableOpacity style={[styles.primary, busy && { opacity: 0.6 }]} activeOpacity={0.85} onPress={find} disabled={busy}>
              <Text style={styles.primaryText}>{busy ? 'Checking...' : 'Find exhibition'}</Text>
              <Icon name="arrow-forward" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {found ? (
            <View style={styles.preview}>
              <View style={styles.previewTop}>
                <View style={styles.thumb}>
                  <Icon name="storefront-outline" size={26} color={GREEN} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.pName} numberOfLines={2}>{found.title}</Text>
                  <Text style={styles.pOrg}>by {found.organizer_name}</Text>
                  <AccessBadge type={found.access_type} style={{ marginTop: 4 }} />
                </View>
                <View style={[styles.pill, { backgroundColor: st.bg }]}>
                  <View style={[styles.dot, { backgroundColor: st.color }]} />
                  <Text style={[styles.pillText, { color: st.color }]}>{st.label}</Text>
                </View>
              </View>
              <View style={styles.row}>
                <Icon name="calendar-outline" size={15} color="#7D6F70" />
                <Text style={styles.rowText}>{fmtRange(found.start_date, found.end_date)}</Text>
              </View>
              <View style={styles.row}>
                <Icon name="location-outline" size={15} color="#7D6F70" />
                <Text style={styles.rowText}>{found.venue_address || 'Venue to be announced'}</Text>
              </View>
              <View style={styles.row}>
                <Icon name="storefront-outline" size={15} color="#7D6F70" />
                <Text style={styles.rowText}>{found.stalls} stalls</Text>
              </View>
              <View style={styles.roleNote}>
                <Icon name="person-circle-outline" size={18} color="#4E7D5B" />
                <Text style={styles.roleText}>You'll join as a Member (visitor). You can request a stall later if you want to sell.</Text>
              </View>
              <TouchableOpacity style={[styles.primary, busy && { opacity: 0.6 }]} activeOpacity={0.85} onPress={confirm} disabled={busy}>
                <Text style={styles.primaryText}>{busy ? 'Joining...' : 'Join as Member'}</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          <View style={styles.help}>
            <Icon name="help-circle-outline" size={18} color="#7D6F70" />
            <Text style={styles.helpText}>Don't have a code? Ask the exhibition organiser to share their link or code with you.</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: '#EAF1EA' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: '#FFFFFF' },
  back: { width: 36, height: 36, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', elevation: 2, shadowColor: '#2B1A1F', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#2B1A1F' },
  headerSub: { fontSize: 12, color: '#7D6F70', marginTop: 1 },
  body: { padding: 16, paddingBottom: 32, gap: 16 },
  hero: { alignItems: 'center', paddingTop: 8 },
  heroIcon: { width: 68, height: 68, borderRadius: 34, backgroundColor: '#EAF1EA', alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontSize: 20, fontWeight: '700', color: '#2B1A1F', marginTop: 12 },
  heroSub: { fontSize: 13, color: '#7D6F70', textAlign: 'center', lineHeight: 19, marginTop: 6, paddingHorizontal: 12 },
  card: { backgroundColor: 'rgba(234, 245, 228, 0.92)', borderRadius: 20, padding: 16 },
  label: { fontSize: 13, fontWeight: '700', color: DARK_GREEN, marginBottom: 8 },
  inputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#EADFD0', paddingHorizontal: 12, height: 52 },
  inputRowError: { borderColor: '#B3402F' },
  input: { flex: 1, fontSize: 17, fontWeight: '700', letterSpacing: 2, color: '#2B1A1F', marginLeft: 10, padding: 0 },
  error: { fontSize: 12, color: '#B3402F', marginTop: 6 },
  linkHint: { fontSize: 12, color: '#4E7D5B', marginTop: 6 },
  primary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: GREEN, borderRadius: 14, height: 50, marginTop: 14 },
  primaryText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  preview: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 14, borderWidth: 1, borderColor: '#4E7D5B' },
  previewTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 8 },
  thumb: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#EAF1EA', alignItems: 'center', justifyContent: 'center' },
  pName: { fontSize: 16, fontWeight: '700', color: '#2B1A1F' },
  pOrg: { fontSize: 12, color: '#7D6F70', marginTop: 2 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 11, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 6 },
  rowText: { flex: 1, fontSize: 13, color: '#7D6F70' },
  roleNote: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#EAF1EA', borderRadius: 12, padding: 10, marginTop: 12 },
  roleText: { flex: 1, fontSize: 12.5, color: '#4E7D5B', lineHeight: 18 },
  help: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  helpText: { flex: 1, fontSize: 12.5, color: '#7D6F70', lineHeight: 18 },
});
