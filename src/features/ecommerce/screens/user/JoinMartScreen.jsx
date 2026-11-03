import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch } from 'react-redux';
import Button from '../../../../components/ui/Button';
// Green variants, not the shared join-people-icon.svg/join-hash-icon.svg (those are maroon,
// still used by JoinUtsavScreen's Temple/Utsav modal) -- this is the Super Mart join modal.
import JoinPeopleIcon from '../../../../assets/join-people-icon-green.svg';
import JoinHashIcon from '../../../../assets/join-hash-icon-green.svg';
import { spacing, radius } from '../../../../theme';
import { ECOM } from '../../palette';
import { showToast } from '../../toast';
import { setActiveEvent } from '../../../../store/slices/authSlice';
import * as rolesApi from '../../../../api/endpoints/roles';
import { normalizeCode } from '../../../onboarding/screens/JoinUtsavScreen';

// Reached from MyMarts' "Join with a Code" tile — but the code itself isn't Mart-specific:
// role_invites_t codes exist for any org type, and rolesCtrl.redeem returns an `event` only
// when the org it names has one (a Temple/Utsav org does; a Super Mart org never does). So
// this screen is really the generic "join by role code" entry point, same as JoinUtsavScreen's
// redeem branch — it just lives off the Mart chooser and defaults to the Mart landing when the
// code turns out to name a Mart org (client, 2026-09-25: previously assumed every redeem here
// was a Mart join and ignored `event`, which would have silently mis-routed a Temple/Utsav code
// redeemed from this screen).
export default function JoinMartScreen({ navigation, route }) {
  const dispatch = useDispatch();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const autoSubmitted = useRef(null);

  const join = async (value) => {
    const c = value ?? code;
    if (!c) return showToast('Enter the code');
    if (busy) return;
    setBusy(true);
    try {
      const res = await rolesApi.redeem(c);
      const { org_id, org_name, role_name, membership_status, event, is_staff } = res.data;
      showToast(
        membership_status === 2
          ? `You've joined ${org_name} as ${role_name}`
          : `Request sent — pending approval as ${role_name}`,
      );
      if (event) {
        // A Temple/Utsav org — land in its hub, not the Mart home. RootNavigator's own
        // NavigationContainer remount (keyed on activeEventId) picks the right screen once
        // this dispatches, same as JoinUtsavScreen's redeem branch.
        dispatch(setActiveEvent(event.id));
        return navigation.goBack();
      }
      if (membership_status !== 2) return navigation.goBack(); // pending — not a member yet
      // SuccessFullyJoined sets activeOrgId on "Continue" — dispatching it here remounted the
      // navigator (activeOrgId is in its key) before the success screen could show.
      // A store staff role's code: land on the store dashboard with that role's modules.
      navigation.replace(
        'SuccessFullyJoined',
        is_staff
          ? { org: { id: org_id, org_name }, staff: true, roleName: role_name }
          : { org: { id: org_id, org_name } },
      );
    } catch (e) {
      // A Vendor-role code (rolesCtrl.redeem's martUserCodeMismatch) is deliberately refused
      // here — joining as a vendor also needs a vendors_t row, which only the dedicated vendor
      // form/martInvitesCtrl path creates. Hand the code straight to that screen instead of
      // just dead-ending on the error (2026-09-30) — it pre-fills and validates the same code.
      if (e.payload?.reason === 'role_mismatch' && /vendors only/i.test(e.message)) {
        return navigation.replace('VendorRegistrationForm', { code: c });
      }
      showToast(e.message);
    } finally {
      setBusy(false);
    }
  };

  // A code scanned on ScanCodeScreen comes back via route.params.scanned (popTo/merge) —
  // fill the input and auto-submit once per scanned value.
  useEffect(() => {
    const scanned = route?.params?.scanned;
    if (scanned && autoSubmitted.current !== scanned) {
      autoSubmitted.current = scanned;
      setCode(scanned);
      join(scanned);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params?.scanned]);

  // Scan option hidden (client, 2026-09-30) -- code entry only. Re-enable by restoring this
  // alongside the "Scan QR Code" button below and Platform/PermissionsAndroid imports above.
  // const openScanner = async () => {
  //   if (Platform.OS === 'android') {
  //     const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
  //     if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
  //       showToast('Camera permission denied');
  //       return;
  //     }
  //   }
  //   navigation.navigate('ScanCode', { target: 'JoinMart' });
  // };

  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={styles.backdrop} behavior="padding">
      <Pressable style={styles.scrim} onPress={() => navigation.goBack()} />
      <View style={[styles.sheet, { paddingBottom: spacing.l + insets.bottom }]}>
        <View style={styles.handle} />

        <View style={styles.introGroup}>
          <View style={styles.badge}>
            <JoinPeopleIcon width={32} height={32} />
          </View>
          <View style={styles.textGroup}>
            <Text style={styles.title}>Join a Super Mart</Text>
            <Text style={styles.subtitle}>Enter the code your mart shared with you</Text>
          </View>
        </View>

        <View style={styles.formGroup}>
          <View style={styles.inputRow}>
            <JoinHashIcon width={30.685} height={32} />
            <TextInput
              style={styles.input}
              placeholder="Enter code"
              placeholderTextColor="#7B7B7B"
              autoCapitalize="characters"
              value={code}
              onChangeText={(v) => setCode(normalizeCode(v))}
            />
          </View>
          <Button
            title="Join"
            onPress={() => join()}
            loading={busy}
            style={styles.joinBtn}
            textStyle={styles.joinBtnLabel}
          />
        </View>

        {/* Scan option hidden (client, 2026-09-30) -- see openScanner above to restore.
        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>OR</Text>
          <View style={styles.dividerLine} />
        </View>

        <Press style={styles.scanBtn} scale={0.97} onPress={openScanner}>
          <View style={styles.scanBadge}>
            <ScanQrIcon width={16.941} height={16.942} />
          </View>
          <Text style={styles.scanText}>Scan QR Code</Text>
        </Press>
        */}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  scrim: { flex: 1 },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 10,
    paddingHorizontal: spacing.m,
    gap: 20,
  },
  handle: {
    alignSelf: 'center',
    width: 64,
    height: 4,
    backgroundColor: '#7B7B7B',
    borderRadius: 2.5,
  },
  introGroup: { alignItems: 'center', gap: 12 },
  badge: {
    backgroundColor: '#E7F7ED',
    borderRadius: 32,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textGroup: { gap: 4, alignItems: 'center' },
  title: { fontSize: 24, fontWeight: '700', color: '#000000', textAlign: 'center' },
  subtitle: { fontSize: 14, color: '#7B7B7B', textAlign: 'center' },
  formGroup: { gap: 16 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    borderWidth: 0.5,
    borderColor: ECOM.primary,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
  },
  input: { flex: 1, fontSize: 14, color: '#1F1F1F' },
  joinBtn: { borderRadius: radius.m, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: ECOM.primary },
  joinBtnLabel: { fontSize: 16, fontWeight: '700' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#D9D9D9' },
  dividerText: { fontSize: 14, color: '#A7A7A7' },
  scanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    borderWidth: 0.5,
    borderColor: ECOM.primary,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
  },
  scanBadge: {
    backgroundColor: '#E7F7ED',
    borderRadius: 15.059,
    padding: 7.529,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanText: { fontSize: 14, fontWeight: '600', color: ECOM.primary },
});
