import React, { useEffect, useState } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, ActivityIndicator, StyleSheet, KeyboardAvoidingView, Platform } from 'react-native';
import * as exhibitionsApi from '../../api/endpoints/exhibitions';
import * as rolesApi from '../../api/endpoints/roles';
import { normalizeCode } from '../onboarding/screens/JoinUtsavScreen';
import { showToast } from '../ecommerce/toast';
import { C } from './DiscoverUi';

// Invite-only join, in place: Discovery Home opens this instead of another screen. `target` is
// { kind: 'exhibition' | 'org', item }. Calls onJoined() after a successful join so the home refreshes
// (the card then reads "Joined"). target.onlyThis: refuse a code that belongs to another store.
export default function CodeJoinModal({ target, onClose, onJoined }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { setCode(''); setError(''); setBusy(false); }, [target]);
  if (!target) return null;
  const { kind, item } = target;
  const name = kind === 'org' ? item.org_name : item.title;

  const submit = async () => {
    const c = normalizeCode(code);
    if (!c) return setError('Enter the code');
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (kind === 'exhibition') {
        // The code must belong to THIS exhibition, not just any exhibition.
        const found = await exhibitionsApi.resolveCode(c);
        if (String(found.data?.exhibition?.id) !== String(item.id)) {
          setError('This code is not for this exhibition.');
          return;
        }
        await exhibitionsApi.joinExhibition(c);
        showToast(`You joined ${name}`);
      } else {
        const res = await rolesApi.redeem(c, target.onlyThis ? item.id : undefined);
        if (String(res.data?.org_id) !== String(item.id)) {
          showToast(`You joined ${res.data?.org_name || 'a store'}`);
        } else {
          showToast(res.data?.membership_status === 2 ? `You joined ${name}` : `Request sent to ${name}`);
        }
      }
      onJoined?.();
      onClose();
    } catch (e) {
      setError(e.message || 'Invalid code. Please check it and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.wrap} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
        <View style={styles.card}>
          <Text style={styles.title}>Enter invite code</Text>
          <Text style={styles.sub} numberOfLines={2}>{name} is invite-only. Enter the code the {kind === 'org' ? 'store' : 'organiser'} gave you.</Text>
          <TextInput
            style={styles.input}
            value={code}
            onChangeText={(v) => { setCode(normalizeCode(v)); setError(''); }}
            placeholder="CODE"
            placeholderTextColor={C.slate}
            autoCapitalize="characters"
            autoCorrect={false}
            autoFocus
            maxLength={10}
            returnKeyType="done"
            onSubmitEditing={submit}
          />
          {error ? <Text style={styles.err}>{error}</Text> : null}
          <View style={styles.row}>
            <TouchableOpacity style={[styles.btn, styles.cancel]} onPress={onClose} activeOpacity={0.8}>
              <Text style={[styles.btnText, { color: C.ink }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, { backgroundColor: C.invite }, busy && { opacity: 0.6 }]} onPress={submit} disabled={busy} activeOpacity={0.85}>
              {busy ? <ActivityIndicator size="small" color="#fff" /> : <Text style={[styles.btnText, { color: '#fff' }]}>{kind === 'org' ? 'Join Store' : 'Join Exhibition'}</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: C.white, borderRadius: 20, padding: 20 },
  title: { fontSize: 18, fontWeight: '800', color: C.ink },
  sub: { fontSize: 13, color: C.slate, marginTop: 4 },
  input: { marginTop: 14, borderWidth: 1.5, borderColor: C.invite, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 18, fontWeight: '700', letterSpacing: 3, color: C.ink, textAlign: 'center' },
  err: { color: C.rejected, fontSize: 12.5, marginTop: 8 },
  row: { flexDirection: 'row', gap: 10, marginTop: 16 },
  btn: { flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  cancel: { backgroundColor: C.surface, borderWidth: 1, borderColor: C.mist },
  btnText: { fontSize: 14, fontWeight: '700' },
});
