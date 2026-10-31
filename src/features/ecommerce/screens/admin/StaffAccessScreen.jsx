import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Switch, ActivityIndicator, Share, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../../toast';
import * as rolesApi from '../../../../api/endpoints/roles';
import * as deliveryBoysApi from '../../../../api/endpoints/deliveryBoys';
import { ECOM } from '../../palette';
import { GreenHeader, initialOf } from './deliveryBoyUi';

// Store admin "Staff & Access" (2026-10-31). Staff join the Super Mart with the Staff code
// (Join Super Mart -> enter code, the existing /roles/redeem flow), land as a pending request,
// and the admin approves them here (/orgs/:id/approvals). What staff may do is per role: the
// Delivery Boys switch lets that role add and manage the store's delivery boys -- enforced by
// the backend on every Delivery Boys call. Only the store admin can open this screen's data.
const STAFF_ROLE = 'security_staff';

export default function StaffAccessScreen() {
  const route = useRoute();
  const orgId = route.params?.orgId;
  const insets = useSafeAreaInsets();
  const [staffRole, setStaffRole] = useState(null);
  const [code, setCode] = useState(null);
  const [requests, setRequests] = useState(null);
  const [roles, setRoles] = useState(null);
  const [busy, setBusy] = useState(null);

  const load = useCallback(() => {
    if (!orgId) return;
    rolesApi
      .listRoles(orgId)
      .then((res) => {
        const role = (res.data.roles || []).find((r) => r.role_key === STAFF_ROLE) || null;
        setStaffRole(role);
        setCode(role?.invite_code || null);
      })
      .catch((e) => showToast(e.message));
    rolesApi
      .approvals(orgId)
      // Customer (Member) joins auto-approve and sellers have their own queue -- staff only here.
      .then((res) => setRequests((res.data.approvals || []).filter((a) => !['member', 'vendor'].includes(a.role_key))))
      .catch(() => setRequests([]));
    deliveryBoysApi
      .permissions(orgId)
      .then((res) => {
        const list = res.data.roles || [];
        // Staff first; the rest keep the server's order.
        setRoles([...list.filter((r) => r.role_key === STAFF_ROLE), ...list.filter((r) => r.role_key !== STAFF_ROLE)]);
      })
      .catch((e) => {
        showToast(e.message);
        setRoles([]);
      });
  }, [orgId]);
  useFocusEffect(load);

  const generate = async () => {
    if (!staffRole) return;
    setBusy('code');
    try {
      const res = await rolesApi.generateInvite(orgId, staffRole.id);
      setCode(res.data.code);
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(null);
    }
  };

  const shareCode = async () => {
    try {
      await Share.share({
        message:
          `Join our store team on Kwik Kart.\n\n` +
          `Open Kwik Kart → Join Super Mart → enter staff code *${code}*\n\n` +
          `Your request comes to us for approval.`,
      });
    } catch {
      // dismissed
    }
  };

  const copyCode = () => {
    try {
      require('@react-native-clipboard/clipboard').default.setString(code);
      showToast('Staff code copied');
    } catch (e) {
      showToast('Copy not available — use Share instead');
    }
  };

  const decide = async (req, action) => {
    setBusy(`req${req.id}`);
    try {
      await rolesApi.decide(orgId, req.id, action);
      setRequests((list) => list.filter((r) => r.id !== req.id));
      showToast(action === 'approve' ? `${req.name || 'Staff'} approved` : 'Request rejected');
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(null);
    }
  };

  const toggle = async (role, next) => {
    setRoles((list) => list.map((r) => (r.role_id === role.role_id ? { ...r, can_manage: next } : r)));
    try {
      await deliveryBoysApi.setPermission(orgId, role.role_id, next);
    } catch (e) {
      showToast(e.message);
      setRoles((list) => list.map((r) => (r.role_id === role.role_id ? { ...r, can_manage: !next } : r)));
    }
  };

  return (
    <View style={styles.container}>
      <GreenHeader title="Staff & Access" subtitle="Who can manage your store" />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}>
        <Text style={styles.section}>Staff invite code</Text>
        <View style={styles.card}>
          <Text style={styles.cardSub}>
            Staff enter this code in Kwik Kart → Join Super Mart. Their request comes to you below for approval.
          </Text>
          {code ? (
            <View style={styles.codeRow}>
              <Text style={styles.code}>{code}</Text>
              <TouchableOpacity onPress={copyCode} hitSlop={8} style={styles.codeBtn}>
                <Icon name="copy-outline" size={20} color={ECOM.primary} />
              </TouchableOpacity>
              <TouchableOpacity onPress={shareCode} hitSlop={8} style={styles.codeBtn}>
                <Icon name="share-social-outline" size={20} color={ECOM.primary} />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={styles.button} onPress={generate} disabled={!staffRole || busy === 'code'}>
              {busy === 'code' ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Generate staff code</Text>}
            </TouchableOpacity>
          )}
        </View>

        <Text style={styles.section}>Pending staff requests</Text>
        {requests === null ? (
          <ActivityIndicator color={ECOM.primary} />
        ) : requests.length ? (
          requests.map((req) => (
            <View key={req.id} style={styles.reqCard}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initialOf(req.name)}</Text>
              </View>
              <View style={styles.reqInfo}>
                <Text style={styles.reqName}>{req.name || 'New user'}</Text>
                <Text style={styles.reqMeta}>
                  {req.role_name}
                  {req.mobile ? ` · +91 ${String(req.mobile).slice(-10)}` : ''}
                </Text>
              </View>
              {busy === `req${req.id}` ? (
                <ActivityIndicator color={ECOM.primary} />
              ) : (
                <>
                  <TouchableOpacity onPress={() => decide(req, 'reject')} hitSlop={6} style={styles.reqBtn}>
                    <Icon name="close-circle-outline" size={28} color="#C62828" />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => decide(req, 'approve')} hitSlop={6} style={styles.reqBtn}>
                    <Icon name="checkmark-circle" size={28} color={ECOM.primary} />
                  </TouchableOpacity>
                </>
              )}
            </View>
          ))
        ) : (
          <Text style={styles.empty}>No pending requests.</Text>
        )}

        <Text style={styles.section}>Can manage delivery boys</Text>
        <View style={styles.card}>
          <Text style={styles.cardSub}>
            Roles switched on can add, register, suspend and re-activate your delivery boys. You always can.
          </Text>
          {roles === null ? (
            <ActivityIndicator color={ECOM.primary} />
          ) : (
            roles.map((r) => (
              <View key={r.role_id} style={styles.permRow}>
                <Text style={styles.permName}>{r.role_name}</Text>
                <Switch
                  value={!!r.can_manage}
                  onValueChange={(v) => toggle(r, v)}
                  trackColor={{ false: '#D6D6D6', true: ECOM.primary }}
                  thumbColor="#FFFFFF"
                />
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { padding: 16 },
  section: { fontSize: 14, fontWeight: 'bold', color: '#1A1A1A', marginTop: 8, marginBottom: 10 },
  card: { borderWidth: 1, borderColor: '#EAEAEA', borderRadius: 12, padding: 14, marginBottom: 16 },
  cardSub: { fontSize: 12, color: '#6B6B6B', lineHeight: 17, marginBottom: 12 },
  codeRow: { flexDirection: 'row', alignItems: 'center' },
  code: { flex: 1, fontSize: 22, fontWeight: 'bold', letterSpacing: 2, color: '#1A1A1A' },
  codeBtn: { padding: 6, marginLeft: 8 },
  button: { backgroundColor: ECOM.primary, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  buttonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
  reqCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EAEAEA',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: ECOM.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: { fontSize: 16, fontWeight: 'bold', color: ECOM.primary },
  reqInfo: { flex: 1 },
  reqName: { fontSize: 14, fontWeight: '600', color: '#1A1A1A' },
  reqMeta: { fontSize: 12, color: '#8A8A8A', marginTop: 2 },
  reqBtn: { marginLeft: 8 },
  empty: { fontSize: 13, color: '#8A8A8A', marginBottom: 16 },
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#EAEAEA',
  },
  permName: { fontSize: 14, color: '#1A1A1A' },
});
