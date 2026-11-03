import React, { useCallback, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Switch, ActivityIndicator, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast, confirm } from '../../toast';
import * as rolesApi from '../../../../api/endpoints/roles';
import * as staffApi from '../../../../api/endpoints/staff';
import { ECOM } from '../../palette';
import { GreenHeader, initialOf } from './deliveryBoyUi';
import { PermissionSummary, Pill, ACTIVE_PILL, INACTIVE_PILL, RolePickerSheet, RoleCodeBox, formStyles } from './staffUi';

// Store admin "Staff & Access" (2026-10-31, roles & permissions 2026-11-02). Store owner only
// (route-guarded, and every call below is admin-only server-side).
//
//   Staff tab -- the store's staff (add by mobile, tap to change role / switch off / remove) and
//                pending requests from people who joined with a role's code (approve = confirm
//                that role, or pick another).
//   Roles tab -- the store's roles, each with its own join code: whoever joins with a role's code
//                gets only that role's modules. Create, edit permissions, switch off, delete.
//
// What a staff member can do comes only from their role's permissions; the backend checks them
// on every store-admin call.
export default function StaffAccessScreen() {
  const route = useRoute();
  const navigation = useNavigation();
  const orgId = route.params?.orgId;
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState(route.params?.tab || 'staff');
  const [roles, setRoles] = useState(null);
  const [staff, setStaff] = useState(null);
  const [catalogue, setCatalogue] = useState([]);
  const [requests, setRequests] = useState(null);
  const [busy, setBusy] = useState(null);
  const [approving, setApproving] = useState(null); // the request being approved (role picker open)

  const load = useCallback(() => {
    if (!orgId) return;
    staffApi
      .listRoles(orgId)
      .then((res) => setRoles(res.data.roles || []))
      .catch((e) => {
        setRoles([]);
        showToast(e.message);
      });
    staffApi.listStaff(orgId).then((res) => setStaff(res.data.staff || [])).catch(() => setStaff([]));
    staffApi.permissionCatalogue(orgId).then((res) => setCatalogue(res.data.modules || [])).catch(() => {});
    rolesApi
      .approvals(orgId)
      // Customer joins auto-approve and sellers have their own queue -- staff only here.
      .then((res) => setRequests((res.data.approvals || []).filter((a) => !['member', 'vendor'].includes(a.role_key))))
      .catch(() => setRequests([]));
  }, [orgId]);
  useFocusEffect(load);

  const setRoleCode = (roleId, code) =>
    setRoles((list) => list.map((r) => (r.id === roleId ? { ...r, invite_code: code } : r)));

  const getCode = async (role) => {
    setBusy(`code${role.id}`);
    try {
      const res = await staffApi.roleCode(orgId, role.id);
      setRoleCode(role.id, res.data.code);
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(null);
    }
  };

  const resetCode = async (role) => {
    const ok = await confirm({
      title: 'Make a new code?',
      message: `The current ${role.role_name} code stops working. Staff who already joined keep their access.`,
      confirmText: 'New code',
    });
    if (!ok) return;
    setBusy(`code${role.id}`);
    try {
      const res = await staffApi.resetRoleCode(orgId, role.id);
      setRoleCode(role.id, res.data.code);
      showToast('New code ready — share it again');
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(null);
    }
  };

  const reject = async (req) => {
    setBusy(`req${req.id}`);
    try {
      await rolesApi.decide(orgId, req.id, 'reject');
      setRequests((list) => list.filter((r) => r.id !== req.id));
      showToast('Request rejected');
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(null);
    }
  };

  const approveAs = async (roleId) => {
    const req = approving;
    setBusy(`req${req.id}`);
    try {
      await rolesApi.decide(orgId, req.id, 'approve', roleId);
      setApproving(null);
      showToast(`${req.name || 'Staff'} approved`);
      load();
    } catch (e) {
      showToast(e.message);
    } finally {
      setBusy(null);
    }
  };

  const toggleRole = async (role, next) => {
    setRoles((list) => list.map((r) => (r.id === role.id ? { ...r, is_active: next ? 1 : 0 } : r)));
    try {
      await staffApi.setRoleActive(orgId, role.id, next);
      showToast(next ? `${role.role_name} switched on` : `${role.role_name} switched off — its staff lose access`);
    } catch (e) {
      showToast(e.message);
      setRoles((list) => list.map((r) => (r.id === role.id ? { ...r, is_active: next ? 0 : 1 } : r)));
    }
  };

  const activeRoles = (roles || []).filter((r) => r.is_active);

  const renderStaffTab = () => (
    <>
      <TouchableOpacity
        style={styles.addButton}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('StaffMemberForm', { orgId })}
      >
        <Icon name="person-add-outline" size={18} color="#FFFFFF" />
        <Text style={styles.addButtonText}>Add staff</Text>
      </TouchableOpacity>

      {staff === null ? (
        <ActivityIndicator color={ECOM.primary} style={styles.loader} />
      ) : staff.length ? (
        staff.map((s) => (
          <TouchableOpacity
            key={s.id}
            style={styles.rowCard}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('StaffMemberForm', { orgId, member: s })}
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initialOf(s.name)}</Text>
            </View>
            <View style={styles.rowInfo}>
              <Text style={styles.rowName}>{s.name || 'New user'}</Text>
              <Text style={styles.rowMeta}>
                {s.role_name}
                {s.mobile ? ` · +91 ${String(s.mobile).slice(-10)}` : ''}
              </Text>
            </View>
            {s.active && s.role_active ? (
              <Pill text="Active" {...ACTIVE_PILL} />
            ) : (
              <Pill text={s.active ? 'Role off' : 'Inactive'} {...INACTIVE_PILL} />
            )}
            <Icon name="chevron-forward" size={16} color="#B0B0B0" style={styles.chevron} />
          </TouchableOpacity>
        ))
      ) : (
        <Text style={styles.empty}>No staff yet. Add someone by their mobile number, or share a role's join code (Roles tab).</Text>
      )}

      <Text style={formStyles.section}>Pending staff requests</Text>
      {requests === null ? (
        <ActivityIndicator color={ECOM.primary} />
      ) : requests.length ? (
        requests.map((req) => (
          <View key={req.id} style={styles.rowCard}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initialOf(req.name)}</Text>
            </View>
            <View style={styles.rowInfo}>
              <Text style={styles.rowName}>{req.name || 'New user'}</Text>
              <Text style={styles.rowMeta}>
                Joined with {req.role_name} code{req.mobile ? ` · +91 ${String(req.mobile).slice(-10)}` : ''}
              </Text>
            </View>
            {busy === `req${req.id}` ? (
              <ActivityIndicator color={ECOM.primary} />
            ) : (
              <>
                <TouchableOpacity onPress={() => reject(req)} hitSlop={6} style={styles.reqBtn}>
                  <Icon name="close-circle-outline" size={28} color="#C62828" />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setApproving(req)} hitSlop={6} style={styles.reqBtn}>
                  <Icon name="checkmark-circle" size={28} color={ECOM.primary} />
                </TouchableOpacity>
              </>
            )}
          </View>
        ))
      ) : (
        <Text style={styles.empty}>No pending requests.</Text>
      )}

    </>
  );

  const renderRolesTab = () => (
    <>
      <TouchableOpacity
        style={styles.addButton}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('StaffRoleForm', { orgId })}
      >
        <Icon name="add-circle-outline" size={18} color="#FFFFFF" />
        <Text style={styles.addButtonText}>Create role</Text>
      </TouchableOpacity>
      <Text style={[formStyles.help, styles.rolesHelp]}>
        A role is a set of permissions, with its own join code. Whoever joins with a role's code gets only that role's
        modules — you always have full access.
      </Text>

      {roles === null ? (
        <ActivityIndicator color={ECOM.primary} style={styles.loader} />
      ) : (
        roles.map((r) => (
          <TouchableOpacity
            key={r.id}
            style={[formStyles.card, !r.is_active && styles.cardOff]}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('StaffRoleForm', { orgId, role: r })}
          >
            <View style={styles.roleTop}>
              <View style={styles.rowInfo}>
                <Text style={styles.rowName}>{r.role_name}</Text>
                <Text style={styles.rowMeta}>
                  {r.staff_count} staff{r.is_builtin ? ' · Built-in (staff code)' : ''}
                </Text>
              </View>
              {r.is_builtin ? null : (
                <Switch
                  value={!!r.is_active}
                  onValueChange={(v) => toggleRole(r, v)}
                  trackColor={{ false: '#D6D6D6', true: ECOM.primary }}
                  thumbColor="#FFFFFF"
                />
              )}
            </View>
            {r.description ? <Text style={styles.roleDesc}>{r.description}</Text> : null}
            <View style={styles.roleCode}>
              <Text style={styles.roleCodeLabel}>
                Join code{r.auto_approve ? ' · joins straight in' : ' · you approve each join'}
              </Text>
              {r.is_active ? (
                <RoleCodeBox
                  roleName={r.role_name}
                  code={r.invite_code}
                  busy={busy === `code${r.id}`}
                  onGet={() => getCode(r)}
                  onReset={() => resetCode(r)}
                />
              ) : (
                <Text style={formStyles.help}>Switched off — its code doesn't work until you switch it back on.</Text>
              )}
            </View>
            <View style={styles.roleSummary}>
              <PermissionSummary permissions={r.permissions} catalogue={catalogue} empty="No permissions yet — tap to set them." />
            </View>
          </TouchableOpacity>
        ))
      )}
    </>
  );

  return (
    <View style={styles.container}>
      <GreenHeader title="Staff & Access" subtitle="Who can manage your store, and what they can do" />
      <View style={styles.tabs}>
        {[
          ['staff', `Staff${staff ? ` (${staff.length})` : ''}`],
          ['roles', `Roles${roles ? ` (${roles.length})` : ''}`],
        ].map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={[styles.tab, tab === key && styles.tabActive]}
            onPress={() => setTab(key)}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}>
        {tab === 'staff' ? renderStaffTab() : renderRolesTab()}
      </ScrollView>

      <RolePickerSheet
        visible={!!approving}
        title={`Approve ${approving?.name || 'staff'}`}
        subtitle={`They joined with the ${approving?.role_name || ''} code. Keep that role or pick another — you can change it any time.`}
        roles={activeRoles}
        initialRoleId={approving?.role_id}
        confirmText="Approve"
        busy={!!approving && busy === `req${approving.id}`}
        onConfirm={approveAs}
        onClose={() => setApproving(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { padding: 16 },
  loader: { marginTop: 24 },
  tabs: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 12, gap: 8 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: '#E3E3E3', alignItems: 'center' },
  tabActive: { backgroundColor: ECOM.primary, borderColor: ECOM.primary },
  tabText: { fontSize: 14, fontWeight: '600', color: '#555555' },
  tabTextActive: { color: '#FFFFFF' },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ECOM.primary,
    borderRadius: 10,
    paddingVertical: 12,
    marginBottom: 14,
  },
  addButtonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14, marginLeft: 8 },
  rolesHelp: { marginBottom: 12 },
  rowCard: {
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
  rowInfo: { flex: 1 },
  rowName: { fontSize: 14, fontWeight: '600', color: '#1A1A1A' },
  rowMeta: { fontSize: 12, color: '#8A8A8A', marginTop: 2 },
  chevron: { marginLeft: 6 },
  reqBtn: { marginLeft: 8 },
  empty: { fontSize: 13, color: '#8A8A8A', marginBottom: 12, lineHeight: 18 },
  cardOff: { opacity: 0.6 },
  roleTop: { flexDirection: 'row', alignItems: 'center' },
  roleDesc: { fontSize: 12, color: '#555555', marginTop: 6 },
  roleSummary: { marginTop: 8 },
  roleCode: { marginTop: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#EAEAEA' },
  roleCodeLabel: { fontSize: 12, color: '#8A8A8A', marginBottom: 4 },
});
