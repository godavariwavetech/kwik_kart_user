import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, ActivityIndicator, Switch, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { showToast, confirm } from '../../toast';
import * as staffApi from '../../../../api/endpoints/staff';
import { ECOM } from '../../palette';
import { GreenHeader } from './deliveryBoyUi';
import { Checkbox, RolePickerSheet, RoleCodeBox, formStyles } from './staffUi';

// Create or edit a store staff role (2026-11-02): name, description, which actions of each
// module it allows, and its join code -- whoever joins with the code gets exactly this role
// (after your approval, or straight away with "Approve joins automatically"). Store owner only. Edit mode also lists the role's staff and offers delete --
// which, while staff are still in the role, asks which role to move them to.
//
// Ticking any action also ticks that module's View (the backend adds it anyway); unticking View
// clears the module.
export default function StaffRoleFormScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const { orgId, role } = route.params || {};
  const isEdit = !!role;
  const builtin = !!role?.is_builtin;

  const [name, setName] = useState(role?.role_name || '');
  const [description, setDescription] = useState(role?.description || '');
  const [selected, setSelected] = useState(() => new Set(role?.permissions || []));
  const [autoApprove, setAutoApprove] = useState(!!role?.auto_approve);
  const [code, setCode] = useState(role?.invite_code || null);
  const [codeBusy, setCodeBusy] = useState(false);
  const [catalogue, setCatalogue] = useState(null);
  const [members, setMembers] = useState(null);
  const [otherRoles, setOtherRoles] = useState([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    staffApi
      .permissionCatalogue(orgId)
      .then((res) => setCatalogue(res.data.modules || []))
      .catch((e) => {
        setCatalogue([]);
        showToast(e.message);
      });
    if (isEdit) {
      staffApi.listStaff(orgId, role.id).then((res) => setMembers(res.data.staff || [])).catch(() => setMembers([]));
      staffApi
        .listRoles(orgId)
        .then((res) => setOtherRoles((res.data.roles || []).filter((r) => r.id !== role.id && r.is_active)))
        .catch(() => {});
    }
  }, [orgId, isEdit, role]);

  const toggle = (moduleKey, action) => {
    setSelected((cur) => {
      const next = new Set(cur);
      const key = `${moduleKey}.${action}`;
      if (next.has(key)) {
        next.delete(key);
        // No View = nothing in the module.
        if (action === 'view') [...next].forEach((k) => k.startsWith(`${moduleKey}.`) && next.delete(k));
      } else {
        next.add(key);
        next.add(`${moduleKey}.view`);
      }
      return next;
    });
  };

  const nameError = !builtin && !name.trim() ? 'Enter a role name' : null;
  const permError = selected.size === 0 ? 'Tick at least one permission' : null;
  const count = useMemo(() => selected.size, [selected]);

  const save = async () => {
    setTried(true);
    if (nameError || permError) return;
    setSaving(true);
    const permissions = [...selected];
    try {
      if (isEdit) {
        await staffApi.updateRole(
          orgId,
          role.id,
          builtin
            ? { permissions }
            : { name: name.trim(), description: description.trim(), auto_approve: autoApprove, permissions },
        );
        showToast('Role updated — staff in this role have the new permissions now');
      } else {
        const res = await staffApi.createRole(orgId, {
          name: name.trim(),
          description: description.trim(),
          auto_approve: autoApprove,
          permissions,
        });
        // Its join code right away, so the admin can share it from the Roles tab.
        await staffApi.roleCode(orgId, res.data.role.id).catch(() => {});
        showToast('Role created — share its join code from the Roles tab');
      }
      navigation.goBack();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  const getCode = async (reset) => {
    if (reset) {
      const ok = await confirm({
        title: 'Make a new code?',
        message: 'The current code stops working. Staff who already joined keep their access.',
        confirmText: 'New code',
      });
      if (!ok) return;
    }
    setCodeBusy(true);
    try {
      const res = reset ? await staffApi.resetRoleCode(orgId, role.id) : await staffApi.roleCode(orgId, role.id);
      setCode(res.data.code);
    } catch (e) {
      showToast(e.message);
    } finally {
      setCodeBusy(false);
    }
  };

  const doDelete = async (reassignTo) => {
    setDeleting(true);
    try {
      const res = await staffApi.deleteRole(orgId, role.id, reassignTo);
      setReassignOpen(false);
      showToast(res.data.moved ? `Role deleted — ${res.data.moved} staff moved` : 'Role deleted');
      navigation.goBack();
    } catch (e) {
      if (e.payload?.code === 'ROLE_IN_USE') setReassignOpen(true);
      else showToast(e.message);
    } finally {
      setDeleting(false);
    }
  };

  const askDelete = async () => {
    if (members && members.length) {
      setReassignOpen(true);
      return;
    }
    const ok = await confirm({
      title: 'Delete role?',
      message: `"${role.role_name}" will be removed. This can't be undone.`,
      confirmText: 'Delete',
      destructive: true,
    });
    if (ok) doDelete(null);
  };

  return (
    <View style={styles.container}>
      <GreenHeader title={isEdit ? 'Edit role' : 'Create role'} subtitle={isEdit ? role.role_name : 'Choose what this role can do'} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={formStyles.label}>Role name</Text>
        <TextInput
          style={[formStyles.input, builtin && formStyles.readonly]}
          value={name}
          onChangeText={setName}
          placeholder="e.g. Product Manager"
          placeholderTextColor="#A0A0A0"
          maxLength={60}
          editable={!builtin}
        />
        {tried && nameError ? <Text style={styles.error}>{nameError}</Text> : null}

        <Text style={formStyles.label}>Description (optional)</Text>
        <TextInput
          style={[formStyles.input, styles.multiline, builtin && formStyles.readonly]}
          value={description}
          onChangeText={setDescription}
          placeholder="What is this role for?"
          placeholderTextColor="#A0A0A0"
          maxLength={255}
          multiline
          editable={!builtin}
        />
        {builtin ? (
          <Text style={[formStyles.help, styles.builtinNote]}>
            Built-in role for staff who join with your staff code. You can change its permissions; its name stays.
          </Text>
        ) : null}

        {!builtin ? (
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.switchTitle}>Approve joins automatically</Text>
              <Text style={formStyles.help}>
                On: anyone with this role's code gets its access straight away. Off: you approve each one in Staff.
              </Text>
            </View>
            <Switch
              value={autoApprove}
              onValueChange={setAutoApprove}
              trackColor={{ false: '#D6D6D6', true: ECOM.primary }}
              thumbColor="#FFFFFF"
            />
          </View>
        ) : null}

        {isEdit ? (
          <>
            <Text style={formStyles.section}>Join code</Text>
            <View style={formStyles.card}>
              <Text style={[formStyles.help, styles.codeHelp]}>
                Share it with people who should be {role.role_name}. They enter it in Kwik Kart → Join Super Mart and get
                only this role's modules.
              </Text>
              {role.is_active ? (
                <RoleCodeBox
                  roleName={role.role_name}
                  code={code}
                  busy={codeBusy}
                  onGet={() => getCode(false)}
                  onReset={() => getCode(true)}
                />
              ) : (
                <Text style={formStyles.help}>This role is switched off, so its code doesn't work.</Text>
              )}
            </View>
          </>
        ) : null}

        <Text style={formStyles.section}>Permissions{count ? ` (${count})` : ''}</Text>
        {tried && permError ? <Text style={styles.error}>{permError}</Text> : null}
        {catalogue === null ? (
          <ActivityIndicator color={ECOM.primary} />
        ) : (
          catalogue.map((m) => (
            <View key={m.module_key} style={formStyles.card}>
              <Text style={styles.moduleTitle}>{m.label}</Text>
              <View style={styles.actions}>
                {m.actions.map((a) => (
                  <Checkbox
                    key={a.key}
                    label={a.label}
                    checked={selected.has(`${m.module_key}.${a.key}`)}
                    onPress={() => toggle(m.module_key, a.key)}
                  />
                ))}
              </View>
            </View>
          ))
        )}
        <Text style={formStyles.help}>
          Staff & Access, subscription and store settings are always yours alone — they can't be given to a role.
        </Text>

        <TouchableOpacity style={[styles.primary, saving && styles.dim]} onPress={save} disabled={saving}>
          {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>{isEdit ? 'Save changes' : 'Create role'}</Text>}
        </TouchableOpacity>

        {isEdit ? (
          <>
            <Text style={formStyles.section}>Staff in this role</Text>
            {members === null ? (
              <ActivityIndicator color={ECOM.primary} />
            ) : members.length ? (
              members.map((s) => (
                <TouchableOpacity
                  key={s.id}
                  style={styles.memberRow}
                  onPress={() => navigation.navigate('StaffMemberForm', { orgId, member: s })}
                >
                  <Text style={styles.memberName}>{s.name || 'New user'}</Text>
                  <Text style={styles.memberMeta}>+91 {String(s.mobile).slice(-10)}{s.active ? '' : ' · Inactive'}</Text>
                </TouchableOpacity>
              ))
            ) : (
              <Text style={formStyles.help}>Nobody has this role yet.</Text>
            )}

            {!builtin ? (
              <TouchableOpacity style={[styles.danger, deleting && styles.dim]} onPress={askDelete} disabled={deleting}>
                {deleting ? <ActivityIndicator color="#C62828" /> : <Text style={styles.dangerText}>Delete role</Text>}
              </TouchableOpacity>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      <RolePickerSheet
        visible={reassignOpen}
        title={`Move ${members?.length || ''} staff first`}
        subtitle={`Staff in "${role?.role_name || ''}" need another role before it can be deleted. Pick the role to move them to.`}
        roles={otherRoles}
        confirmText="Move staff & delete role"
        busy={deleting}
        onConfirm={(roleId) => doDelete(roleId)}
        onClose={() => setReassignOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { padding: 16 },
  multiline: { minHeight: 64, textAlignVertical: 'top' },
  builtinNote: { marginTop: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  switchText: { flex: 1, paddingRight: 12 },
  switchTitle: { fontSize: 14, fontWeight: '600', color: '#1A1A1A', marginBottom: 2 },
  codeHelp: { marginBottom: 10 },
  error: { fontSize: 12, color: '#C62828', marginTop: 4 },
  moduleTitle: { fontSize: 14, fontWeight: '600', color: '#1A1A1A', marginBottom: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap' },
  primary: { backgroundColor: ECOM.primary, borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 18 },
  primaryText: { color: '#FFFFFF', fontWeight: '600', fontSize: 15 },
  danger: { borderWidth: 1.2, borderColor: '#C62828', borderRadius: 10, paddingVertical: 13, alignItems: 'center', marginTop: 20 },
  dangerText: { color: '#C62828', fontWeight: '600', fontSize: 14 },
  dim: { opacity: 0.6 },
  memberRow: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#EAEAEA' },
  memberName: { fontSize: 14, color: '#1A1A1A', fontWeight: '500' },
  memberMeta: { fontSize: 12, color: '#8A8A8A', marginTop: 2 },
});
