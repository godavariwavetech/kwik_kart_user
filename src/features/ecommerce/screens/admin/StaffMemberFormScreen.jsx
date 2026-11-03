import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, Switch, ActivityIndicator, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { showToast, confirm } from '../../toast';
import * as staffApi from '../../../../api/endpoints/staff';
import { ECOM } from '../../palette';
import { GreenHeader } from './deliveryBoyUi';
import { RoleOptions, PermissionSummary, formStyles } from './staffUi';

// Add a staff member, or manage one (2026-11-02). Store owner only.
//   Add  -- name, mobile, email (contact detail only; login stays OTP on the mobile) and role.
//           A mobile already on Kwik Kart is linked to that account; their own name/email are
//           kept, only blanks are filled.
//   Edit -- change role, switch staff access off/on, or remove them from staff (they stay a
//           customer of the store). Every change applies to their next action in the app.
const MOBILE_RE = /^[6-9]\d{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function StaffMemberFormScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const { orgId, member } = route.params || {};
  const isEdit = !!member;

  const [name, setName] = useState(member?.name || '');
  const [mobile, setMobile] = useState(member?.mobile ? String(member.mobile).slice(-10) : '');
  const [email, setEmail] = useState(member?.email || '');
  const [roleId, setRoleId] = useState(member?.role_id || null);
  const [active, setActive] = useState(member ? !!member.active : true);
  const [roles, setRoles] = useState(null);
  const [catalogue, setCatalogue] = useState([]);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    staffApi
      .listRoles(orgId)
      // Inactive roles can't be handed out, but the member's current one is still shown.
      .then((res) => setRoles((res.data.roles || []).filter((r) => r.is_active || r.id === member?.role_id)))
      .catch((e) => {
        setRoles([]);
        showToast(e.message);
      });
    staffApi.permissionCatalogue(orgId).then((res) => setCatalogue(res.data.modules || [])).catch(() => {});
  }, [orgId, member]);

  const selectedRole = (roles || []).find((r) => r.id === roleId);
  const errors = {
    name: !name.trim() ? 'Enter their name' : null,
    mobile: !MOBILE_RE.test(mobile) ? 'Enter a valid 10-digit mobile number' : null,
    email: email.trim() && !EMAIL_RE.test(email.trim()) ? 'Enter a valid email address' : null,
    role: !roleId ? 'Pick a role' : null,
  };

  const add = async () => {
    setTried(true);
    if (errors.name || errors.mobile || errors.email || errors.role) return;
    setSaving(true);
    try {
      const res = await staffApi.addStaff(orgId, {
        name: name.trim(),
        mobile,
        email: email.trim() || undefined,
        role_id: roleId,
      });
      showToast(
        res.data.existing_user
          ? 'Staff added — they can sign in to Kwik Kart with this number'
          : 'Staff added — they sign in to Kwik Kart with this number (OTP)',
      );
      navigation.goBack();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  const saveRole = async () => {
    if (!roleId || roleId === member.role_id) return navigation.goBack();
    setSaving(true);
    try {
      await staffApi.changeRole(orgId, member.id, roleId);
      showToast(`Role changed to ${selectedRole?.role_name || 'the new role'}`);
      navigation.goBack();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (next) => {
    setActive(next);
    try {
      await staffApi.setStaffActive(orgId, member.id, next);
      showToast(next ? 'Staff access switched on' : 'Staff access switched off');
    } catch (e) {
      setActive(!next);
      showToast(e.message);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Remove from staff?',
      message: `${member.name || 'This person'} will lose all store access. They stay a customer of your store.`,
      confirmText: 'Remove',
      destructive: true,
    });
    if (!ok) return;
    setSaving(true);
    try {
      await staffApi.removeStaff(orgId, member.id);
      showToast('Removed from staff');
      navigation.goBack();
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <GreenHeader title={isEdit ? 'Staff member' : 'Add staff'} subtitle={isEdit ? member.name || undefined : 'They sign in with this mobile number'} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={formStyles.label}>Name</Text>
        <TextInput
          style={[formStyles.input, isEdit && formStyles.readonly]}
          value={name}
          onChangeText={setName}
          placeholder="Full name"
          placeholderTextColor="#A0A0A0"
          maxLength={100}
          editable={!isEdit}
        />
        {tried && errors.name ? <Text style={styles.error}>{errors.name}</Text> : null}

        <Text style={formStyles.label}>Mobile number</Text>
        <TextInput
          style={[formStyles.input, isEdit && formStyles.readonly]}
          value={mobile}
          onChangeText={(v) => setMobile(v.replace(/\D/g, '').slice(0, 10))}
          placeholder="10-digit mobile"
          placeholderTextColor="#A0A0A0"
          keyboardType="number-pad"
          editable={!isEdit}
        />
        {tried && errors.mobile ? <Text style={styles.error}>{errors.mobile}</Text> : null}

        <Text style={formStyles.label}>Email (optional)</Text>
        <TextInput
          style={[formStyles.input, isEdit && formStyles.readonly]}
          value={email}
          onChangeText={setEmail}
          placeholder="name@example.com"
          placeholderTextColor="#A0A0A0"
          keyboardType="email-address"
          autoCapitalize="none"
          editable={!isEdit}
        />
        {tried && errors.email ? <Text style={styles.error}>{errors.email}</Text> : null}

        <Text style={formStyles.section}>Role</Text>
        {roles === null ? (
          <ActivityIndicator color={ECOM.primary} />
        ) : (
          <RoleOptions roles={roles} value={roleId} onChange={setRoleId} />
        )}
        {tried && errors.role ? <Text style={styles.error}>{errors.role}</Text> : null}

        {selectedRole ? (
          <View style={[formStyles.card, styles.permCard]}>
            <Text style={styles.permTitle}>What {selectedRole.role_name} can do</Text>
            <PermissionSummary permissions={selectedRole.permissions} catalogue={catalogue} />
          </View>
        ) : null}

        {isEdit ? (
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.switchTitle}>Staff access</Text>
              <Text style={formStyles.help}>Off = they keep their role but can't manage anything.</Text>
            </View>
            <Switch
              value={active}
              onValueChange={toggleActive}
              trackColor={{ false: '#D6D6D6', true: ECOM.primary }}
              thumbColor="#FFFFFF"
            />
          </View>
        ) : null}

        <TouchableOpacity style={[styles.primary, saving && styles.dim]} onPress={isEdit ? saveRole : add} disabled={saving}>
          {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>{isEdit ? 'Save' : 'Add staff'}</Text>}
        </TouchableOpacity>

        {isEdit ? (
          <TouchableOpacity style={[styles.danger, saving && styles.dim]} onPress={remove} disabled={saving}>
            <Text style={styles.dangerText}>Remove from staff</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { padding: 16 },
  error: { fontSize: 12, color: '#C62828', marginTop: 4 },
  permCard: { marginTop: 8 },
  permTitle: { fontSize: 13, fontWeight: '600', color: '#1A1A1A', marginBottom: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  switchText: { flex: 1, paddingRight: 12 },
  switchTitle: { fontSize: 14, fontWeight: '600', color: '#1A1A1A', marginBottom: 2 },
  primary: { backgroundColor: ECOM.primary, borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginTop: 20 },
  primaryText: { color: '#FFFFFF', fontWeight: '600', fontSize: 15 },
  danger: { borderWidth: 1.2, borderColor: '#C62828', borderRadius: 10, paddingVertical: 13, alignItems: 'center', marginTop: 12 },
  dangerText: { color: '#C62828', fontWeight: '600', fontSize: 14 },
  dim: { opacity: 0.6 },
});
