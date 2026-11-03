import React from 'react';
import { View, Text, TouchableOpacity, Modal, Pressable, ScrollView, Share, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { ECOM } from '../../palette';
import { showToast } from '../../toast';

// Shared bits of the Staff & Roles screens (2026-11-02): StaffAccessScreen, StaffRoleFormScreen,
// StaffMemberFormScreen.

// ['products.view', 'products.add'] + catalogue -> [{ label: 'Products', actions: 'View, Add' }]
export function summarize(permissions, catalogue) {
  const keys = new Set(permissions || []);
  return (catalogue || [])
    .map((m) => ({
      key: m.module_key,
      label: m.label,
      actions: m.actions.filter((a) => keys.has(`${m.module_key}.${a.key}`)).map((a) => a.label),
    }))
    .filter((m) => m.actions.length)
    .map((m) => ({ key: m.key, label: m.label, actions: m.actions.join(', ') }));
}

export function PermissionSummary({ permissions, catalogue, empty = 'No permissions' }) {
  const rows = summarize(permissions, catalogue);
  if (!rows.length) return <Text style={styles.muted}>{empty}</Text>;
  return (
    <View>
      {rows.map((r) => (
        <Text key={r.key} style={styles.summaryRow}>
          <Text style={styles.summaryModule}>{r.label}: </Text>
          {r.actions}
        </Text>
      ))}
    </View>
  );
}

export function Checkbox({ checked, label, onPress, disabled }) {
  return (
    <TouchableOpacity style={styles.checkRow} onPress={onPress} disabled={disabled} activeOpacity={0.7}>
      <Icon
        name={checked ? 'checkbox' : 'square-outline'}
        size={22}
        color={disabled ? '#C6C6C6' : checked ? ECOM.primary : '#9E9E9E'}
      />
      <Text style={[styles.checkLabel, disabled && styles.muted]}>{label}</Text>
    </TouchableOpacity>
  );
}

export function Pill({ text, color, bg }) {
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      <Text style={[styles.pillText, { color }]}>{text}</Text>
    </View>
  );
}

export const ACTIVE_PILL = { color: '#2E7D32', bg: '#EAF8EE' };
export const INACTIVE_PILL = { color: '#6B6B6B', bg: '#F0F0F0' };

// Radio list of roles. roles: [{ id, role_name, is_active }]
export function RoleOptions({ roles, value, onChange, excludeId }) {
  const list = (roles || []).filter((r) => r.id !== excludeId);
  if (!list.length) return <Text style={styles.muted}>Create a role first (Roles tab).</Text>;
  return (
    <View>
      {list.map((r) => {
        const selected = value === r.id;
        return (
          <TouchableOpacity key={r.id} style={styles.radioRow} onPress={() => onChange(r.id)} activeOpacity={0.7}>
            <Icon name={selected ? 'radio-button-on' : 'radio-button-off'} size={20} color={selected ? ECOM.primary : '#9E9E9E'} />
            <Text style={styles.radioLabel}>{r.role_name}</Text>
            {!r.is_active ? <Pill text="Inactive" {...INACTIVE_PILL} /> : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

// A role's join code: copy, share, and (optionally) reset. code null = not created yet.
export function RoleCodeBox({ roleName, code, busy, onGet, onReset }) {
  const copy = () => {
    try {
      require('@react-native-clipboard/clipboard').default.setString(code);
      showToast('Code copied');
    } catch (e) {
      showToast('Copy not available — use Share instead');
    }
  };
  const share = async () => {
    try {
      await Share.share({
        message:
          `Join our store team on Kwik Kart as ${roleName}.\n\n` +
          `Open Kwik Kart → Join Super Mart → enter code *${code}*`,
      });
    } catch {
      // dismissed
    }
  };
  if (!code) {
    return (
      <TouchableOpacity style={styles.codeGet} onPress={onGet} disabled={busy} activeOpacity={0.8}>
        <Icon name="key-outline" size={16} color={ECOM.primary} />
        <Text style={styles.codeGetText}>{busy ? 'Creating…' : 'Get join code'}</Text>
      </TouchableOpacity>
    );
  }
  return (
    <View style={styles.codeRow}>
      <Text style={styles.code} selectable>{code}</Text>
      <TouchableOpacity onPress={copy} hitSlop={8} style={styles.codeBtn}>
        <Icon name="copy-outline" size={19} color={ECOM.primary} />
      </TouchableOpacity>
      <TouchableOpacity onPress={share} hitSlop={8} style={styles.codeBtn}>
        <Icon name="share-social-outline" size={19} color={ECOM.primary} />
      </TouchableOpacity>
      {onReset ? (
        <TouchableOpacity onPress={onReset} hitSlop={8} style={styles.codeBtn} disabled={busy}>
          <Icon name="refresh-outline" size={19} color="#8A8A8A" />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

// Bottom sheet asking for a role, e.g. when approving a staff request or moving staff off a role
// that is being deleted. initialRoleId preselects one (the role whose code they joined with).
export function RolePickerSheet({ visible, title, subtitle, roles, excludeId, initialRoleId, confirmText, busy, onConfirm, onClose }) {
  const insets = useSafeAreaInsets();
  const [roleId, setRoleId] = React.useState(null);
  React.useEffect(() => {
    if (visible) setRoleId(initialRoleId || null);
  }, [visible, initialRoleId]);
  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}>
        <Text style={styles.sheetTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sheetSub}>{subtitle}</Text> : null}
        <ScrollView style={styles.sheetList}>
          <RoleOptions roles={roles} value={roleId} onChange={setRoleId} excludeId={excludeId} />
        </ScrollView>
        <TouchableOpacity
          style={[styles.button, (!roleId || busy) && styles.dim]}
          disabled={!roleId || busy}
          onPress={() => onConfirm(roleId)}
        >
          <Text style={styles.buttonText}>{busy ? 'Please wait…' : confirmText}</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

export const formStyles = StyleSheet.create({
  label: { fontSize: 13, color: '#555555', marginTop: 14, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#E3E3E3',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#1A1A1A',
    backgroundColor: '#FFFFFF',
  },
  readonly: { backgroundColor: '#F5F6F8', color: '#6B6B6B' },
  section: { fontSize: 14, fontWeight: 'bold', color: '#1A1A1A', marginTop: 20, marginBottom: 8 },
  card: { borderWidth: 1, borderColor: '#EAEAEA', borderRadius: 12, padding: 14, marginBottom: 12 },
  help: { fontSize: 12, color: '#6B6B6B', lineHeight: 17 },
});

const styles = StyleSheet.create({
  muted: { fontSize: 13, color: '#8A8A8A' },
  summaryRow: { fontSize: 12, color: '#555555', lineHeight: 18 },
  summaryModule: { fontWeight: '600', color: '#1A1A1A' },
  checkRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, width: '50%' },
  checkLabel: { fontSize: 13, color: '#1A1A1A', marginLeft: 8, flexShrink: 1 },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start', marginLeft: 8 },
  pillText: { fontSize: 11, fontWeight: '600' },
  radioRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  radioLabel: { fontSize: 14, color: '#1A1A1A', marginLeft: 10, flexShrink: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 18,
    maxHeight: '75%',
  },
  sheetTitle: { fontSize: 16, fontWeight: 'bold', color: '#1A1A1A' },
  sheetSub: { fontSize: 12, color: '#6B6B6B', marginTop: 4 },
  sheetList: { marginVertical: 8 },
  button: { backgroundColor: ECOM.primary, borderRadius: 10, paddingVertical: 13, alignItems: 'center', marginTop: 8 },
  buttonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
  dim: { opacity: 0.5 },
  codeRow: { flexDirection: 'row', alignItems: 'center' },
  code: { flex: 1, fontSize: 18, fontWeight: 'bold', letterSpacing: 2, color: '#1A1A1A' },
  codeBtn: { padding: 6, marginLeft: 6 },
  codeGet: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingVertical: 4 },
  codeGetText: { color: ECOM.primary, fontWeight: '600', fontSize: 13, marginLeft: 6 },
});
