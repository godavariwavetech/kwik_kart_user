import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import * as exhibitionsApi from '../../../../../api/endpoints/exhibitions';
import { clearStoredInvite } from '../../../../../lib/deepLink';

const ORANGE = '#E0600F';
const GREEN = '#2E7D32';

// Exhibition Mode on the Join Store screen: customers only join an existing exhibition with a code.
// The code input lives right here (no separate screen). Tapping Join Exhibition reveals it; a code from
// an invite link (initialCode, from RootNavigator via lib/deepLink -- also after a Play install + login)
// opens it already filled in. A link only PREFILLS: the visitor taps Join Exhibition themselves.
export default function ExhibitionModeSection({ navigation, initialCode }) {
  const [open, setOpen] = useState(!!initialCode);
  const [code, setCode] = useState(initialCode ? String(initialCode).toUpperCase() : '');
  const [fromLink, setFromLink] = useState(!!initialCode);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false); // one join request at a time, even on a double tap

  useEffect(() => {
    if (!initialCode) return;
    setCode(String(initialCode).toUpperCase());
    setOpen(true);
    setFromLink(true);
    setError('');
  }, [initialCode]);

  const join = async () => {
    if (inFlight.current) return;
    const c = code.trim().toUpperCase();
    if (!c) return setError('Enter the exhibition code');
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      // Same endpoint as before. It looks the code up (only an approved, open exhibition matches) and
      // records the membership idempotently, so a repeat never makes a duplicate.
      const res = await exhibitionsApi.joinExhibition(c);
      clearStoredInvite(); // joined: the held invite has done its job
      navigation.navigate('ExhibitionHome', { exhibitionId: res.data.exhibition.id });
    } catch (e) {
      if (e.status === 404) {
        clearStoredInvite(); // an invalid / expired code should not keep coming back
        setError('Invalid or expired exhibition code. Please check it or ask the organiser for a new one.');
      } else {
        setError(e.message || 'Could not join the exhibition. Please try again.');
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <View>

      <View style={[styles.card, styles.joinCard]}>
        <View style={styles.head}>
          <View style={[styles.icon, { backgroundColor: '#DDEFD5' }]}>
            <MaterialCommunityIcons name="storefront-outline" size={24} color={GREEN} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Join Existing Exhibition</Text>
            <Text style={styles.sub}>Join with the code or link shared by the exhibition organiser.</Text>
          </View>
        </View>
        {[
          ['Open the link or enter the code', 'link-outline'],
          ['Try products with Virtual Try-On', 'shirt-outline'],
          ['Want to sell? Request your own stall', 'add-circle-outline'],
        ].map(([t, ic]) => (
          <View key={t} style={styles.point}>
            <Icon name={ic} size={16} color={GREEN} />
            <Text style={styles.pointText}>{t}</Text>
          </View>
        ))}

        {open ? (
          <View style={styles.codeBox}>
            <Text style={styles.label}>Exhibition code</Text>
            <View style={[styles.inputRow, !!error && styles.inputRowError]}>
              <MaterialCommunityIcons name="link-variant" size={18} color="#9AA4B2" />
              <TextInput
                style={styles.input}
                value={code}
                onChangeText={(v) => {
                  setCode(v.toUpperCase().replace(/\s/g, ''));
                  if (error) setError('');
                  if (fromLink) setFromLink(false);
                }}
                placeholder="e.g. EXPO27"
                placeholderTextColor="#9AA4B2"
                autoCapitalize="characters"
                autoCorrect={false}
                onSubmitEditing={join}
                returnKeyType="go"
                maxLength={20}
              />
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {fromLink && !error ? <Text style={styles.linkHint}>Code filled in from your invite link. Check it and tap Join Exhibition.</Text> : null}
          </View>
        ) : null}

        <TouchableOpacity
          style={[styles.btn, { backgroundColor: '#44A114' }, busy && { opacity: 0.6 }]}
          activeOpacity={0.85}
          onPress={open ? join : () => setOpen(true)}
          disabled={busy}
        >
          <Text style={styles.btnText}>{busy ? 'Joining...' : 'Join Exhibition'}</Text>
          <Icon name="arrow-forward" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* "My exhibitions" link hidden for now -- uncomment to restore.
      <TouchableOpacity style={styles.mineRow} activeOpacity={0.85} onPress={() => navigation.navigate('MyExhibitions')}>
        <MaterialCommunityIcons name="calendar-check-outline" size={20} color={ORANGE} />
        <Text style={styles.mineText}>My exhibitions</Text>
        <Icon name="chevron-forward" size={18} color="#9AA4B2" />
      </TouchableOpacity>
      */}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, padding: 16 },
  createCard: { backgroundColor: 'rgba(255, 244, 232, 0.95)', borderWidth: 1, borderColor: '#FBE3C8' },
  joinCard: { backgroundColor: 'rgba(234, 245, 228, 0.92)' },
  head: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 },
  icon: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  title: { fontSize: 17, fontWeight: '700', color: '#1A1A1A' },
  sub: { fontSize: 12, color: '#6B7280', marginTop: 2, lineHeight: 17 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
  pointText: { fontSize: 13, color: '#374151', flex: 1 },
  codeBox: { marginTop: 12 },
  label: { fontSize: 13, fontWeight: '700', color: '#1E5B2E', marginBottom: 8 },
  inputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 12, borderWidth: 1, borderColor: '#E3E8E0', paddingHorizontal: 12, height: 52 },
  inputRowError: { borderColor: '#D93025' },
  input: { flex: 1, fontSize: 17, fontWeight: '700', letterSpacing: 2, color: '#1A1A1A', marginLeft: 10, padding: 0 },
  error: { fontSize: 12, color: '#D93025', marginTop: 6 },
  linkHint: { fontSize: 12, color: '#2E7D32', marginTop: 6 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 12, marginTop: 14 },
  btnText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  note: { fontSize: 11.5, color: '#9A5B1F', textAlign: 'center', marginTop: 10 },
  orRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 14, gap: 10 },
  orLine: { flex: 1, height: 1, backgroundColor: '#E3E8E0' },
  orText: { fontSize: 12, fontWeight: '700', color: '#9AA4B2' },
  mineRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E3E8E0', paddingHorizontal: 14, height: 50, marginTop: 14 },
  mineText: { flex: 1, fontSize: 14, fontWeight: '700', color: '#1A1A1A' },
});
