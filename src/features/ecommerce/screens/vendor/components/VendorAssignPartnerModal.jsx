import React, { useCallback, useEffect, useState } from 'react';
import {
  Modal, View, Text, TouchableOpacity, Pressable, ScrollView, StyleSheet, TextInput,
  Keyboard, Platform, ActivityIndicator, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { VENDOR_GREEN } from '../vendorMock';
import { showToast } from '../../../toast';
import * as vendorPortalApi from '../../../../../api/endpoints/vendorPortal';

const C = {
  ink: '#1A1A1A',
  gray: '#8A8A8A',
  line: '#EEEEEE',
  soft: '#F6F8F4',
  greenTint: '#EEF7E8',
  amber: '#DB8827',
  amberTint: '#FFF6EA',
  red: '#DC2626',
  redTint: '#FEECEC',
};

// Same lift-over-the-keyboard as VendorEditQtyModal -- an RN Modal isn't resized by adjustResize.
function useKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => setHeight(e.endCoordinates?.height || 0));
    const hide = Keyboard.addListener(hideEvt, () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

// Why a partner can't be picked right now, from GET /my/vendor/delivery_partners -- the server
// refuses the same cases (deliveryModel.assign).
function partnerState(p) {
  if (!p.is_active) return { label: 'Deactivated', bg: C.redTint, fg: C.red };
  if (!p.has_app) return { label: 'Not signed in to app', bg: C.amberTint, fg: C.amber };
  // Signed in but the delivery account isn't active: not registered yet, waiting for Kwik Kart
  // approval, rejected or suspended (deliveryBoysModel). Older backends don't send the field.
  if (p.account_active === false) return { label: 'Not approved yet', bg: C.amberTint, fg: C.amber };
  if (!p.is_available) return { label: 'Offline', bg: '#EFEFEF', fg: '#6B6B6B' };
  return { label: 'Online', bg: C.greenTint, fg: VENDOR_GREEN };
}

// Assign Delivery Partner sheet (2026-10-30), from VendorOrderTrackingScreen. Lists this seller's
// delivery partners; tapping an online one offers them the order (they accept or reject in the
// Delivery Partner app). "Add delivery partner" adds a name + mobile to the roster -- that number
// then signs in to the Delivery Partner app with OTP and goes online. Activate/Deactivate is the
// seller's switch: a deactivated partner can't be assigned or accept.
export default function VendorAssignPartnerModal({ visible, orderId, onClose, onAssigned }) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const keyboard = useKeyboardHeight();
  const [partners, setPartners] = useState(null);
  const [busyId, setBusyId] = useState(null); // partner id being assigned / toggled
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    return vendorPortalApi
      .myDeliveryPartners()
      .then((res) => setPartners(res.data.partners || []))
      .catch((e) => {
        setPartners((prev) => prev || []);
        showToast(e.message);
      });
  }, []);

  useEffect(() => {
    if (!visible) return;
    setPartners(null);
    setAdding(false);
    load();
  }, [visible, load]);

  const assign = async (p) => {
    if (busyId || !p.eligible) return;
    setBusyId(p.id);
    try {
      const res = await vendorPortalApi.assignDeliveryPartner(orderId, p.id);
      showToast(`Order sent to ${p.name}. Waiting for them to accept.`);
      onAssigned(res.data.assignment);
    } catch (e) {
      showToast(e.message);
      load(); // availability may have changed since the list loaded
    } finally {
      setBusyId(null);
    }
  };

  const toggleActive = async (p) => {
    if (busyId) return;
    setBusyId(p.id);
    try {
      await vendorPortalApi.updateDeliveryPartner(p.id, { is_active: !p.is_active });
      await load();
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const add = async () => {
    const digits = mobile.replace(/\D/g, '');
    if (!name.trim()) return showToast('Enter the delivery partner\'s name');
    if (!/^[6-9]\d{9}$/.test(digits)) return showToast('Enter a valid 10-digit mobile number');
    setSaving(true);
    try {
      await vendorPortalApi.addDeliveryPartner({ name: name.trim(), mobile: digits });
      showToast('Delivery partner added. Ask them to sign in to the Delivery Partner app with this number.');
      setName('');
      setMobile('');
      setAdding(false);
      await load();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View
        style={[
          styles.sheet,
          { paddingBottom: 16 + (keyboard || insets.bottom), maxHeight: windowHeight * 0.85 - keyboard },
        ]}
      >
        <View style={styles.handle} />
        <View style={styles.headRow}>
          <Text style={styles.title}>Assign Delivery Partner</Text>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Icon name="close" size={22} color={C.ink} />
          </TouchableOpacity>
        </View>
        <Text style={styles.sub}>Only online partners can be assigned. They accept or reject in the Delivery Partner app.</Text>

        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {partners === null ? (
            <ActivityIndicator color={VENDOR_GREEN} style={styles.loader} />
          ) : partners.length === 0 && !adding ? (
            <Text style={styles.empty}>No delivery partners yet. Add one below.</Text>
          ) : (
            partners.map((p) => {
              const st = partnerState(p);
              const busy = busyId === p.id;
              return (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.row, !p.eligible && styles.rowDim]}
                  activeOpacity={p.eligible ? 0.8 : 1}
                  disabled={!!busyId}
                  onPress={() => (p.eligible ? assign(p) : showToast(`${p.name} is ${st.label.toLowerCase()}`))}
                >
                  <View style={styles.avatar}>
                    <Icon name="bicycle" size={18} color={VENDOR_GREEN} />
                  </View>
                  <View style={styles.rowInfo}>
                    <Text style={styles.name} numberOfLines={1}>{p.name}</Text>
                    <Text style={styles.meta}>
                      +91 {p.mobile}
                      {p.open_assignments > 0 ? ` · ${p.open_assignments} open order${p.open_assignments > 1 ? 's' : ''}` : ''}
                    </Text>
                    <View style={styles.rowFoot}>
                      <View style={[styles.pill, { backgroundColor: st.bg }]}>
                        <Text style={[styles.pillText, { color: st.fg }]}>{st.label}</Text>
                      </View>
                      <TouchableOpacity onPress={() => toggleActive(p)} disabled={!!busyId} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                        <Text style={[styles.link, p.is_active && styles.linkRed]}>{p.is_active ? 'Deactivate' : 'Activate'}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                  {busy ? (
                    <ActivityIndicator color={VENDOR_GREEN} />
                  ) : p.eligible ? (
                    <View style={styles.assignBtn}>
                      <Text style={styles.assignText}>Assign</Text>
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })
          )}

          {adding ? (
            <View style={styles.addBox}>
              <Text style={styles.addTitle}>Add delivery partner</Text>
              <TextInput
                style={styles.input}
                placeholder="Name"
                placeholderTextColor={C.gray}
                value={name}
                onChangeText={setName}
                maxLength={120}
              />
              <TextInput
                style={styles.input}
                placeholder="10-digit mobile number"
                placeholderTextColor={C.gray}
                value={mobile}
                onChangeText={(t) => setMobile(t.replace(/\D/g, '').slice(0, 10))}
                keyboardType="number-pad"
                maxLength={10}
              />
              <View style={styles.addBtnRow}>
                <TouchableOpacity style={[styles.btn, styles.btnOutline]} onPress={() => setAdding(false)} disabled={saving}>
                  <Text style={[styles.btnText, styles.btnTextOutline]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.btn} onPress={add} disabled={saving}>
                  {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.btnText}>Add</Text>}
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <TouchableOpacity style={styles.addLink} onPress={() => setAdding(true)} disabled={!!busyId}>
              <Icon name="person-add-outline" size={18} color={VENDOR_GREEN} />
              <Text style={styles.addLinkText}>Add delivery partner</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: '#D9D9D9', marginBottom: 12 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 16, fontWeight: '700', color: C.ink },
  sub: { fontSize: 12, color: C.gray, marginTop: 4, marginBottom: 12, lineHeight: 17 },
  loader: { marginVertical: 24 },
  empty: { fontSize: 13, color: C.gray, textAlign: 'center', paddingVertical: 20 },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  rowDim: { backgroundColor: '#FAFAFA' },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: C.greenTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  rowInfo: { flex: 1, marginRight: 8 },
  name: { fontSize: 14, fontWeight: '700', color: C.ink },
  meta: { fontSize: 12, color: C.gray, marginTop: 2 },
  rowFoot: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  pill: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  pillText: { fontSize: 11, fontWeight: '700' },
  link: { fontSize: 12, fontWeight: '600', color: VENDOR_GREEN },
  linkRed: { color: C.red },
  assignBtn: { backgroundColor: VENDOR_GREEN, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
  assignText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },

  addLink: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14, justifyContent: 'center' },
  addLinkText: { fontSize: 14, fontWeight: '700', color: VENDOR_GREEN },
  addBox: { backgroundColor: C.soft, borderRadius: 12, padding: 12, marginTop: 4, marginBottom: 8 },
  addTitle: { fontSize: 13, fontWeight: '700', color: C.ink, marginBottom: 8 },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    fontSize: 14,
    color: C.ink,
    marginBottom: 8,
  },
  addBtnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  btn: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    backgroundColor: VENDOR_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnOutline: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: VENDOR_GREEN },
  btnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  btnTextOutline: { color: VENDOR_GREEN },
});
