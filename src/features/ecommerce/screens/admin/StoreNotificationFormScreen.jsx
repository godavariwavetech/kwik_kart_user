import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Image,
  Alert,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { launchImageLibrary } from 'react-native-image-picker';
import { format } from 'date-fns';
import { showToast } from '../../toast';
import * as notificationsApi from '../../../../api/endpoints/notifications';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import { ECOM } from '../../palette';
import { GreenHeader } from './deliveryBoyUi';

// Create / edit a store notification (2026-11-06). Who receives it is decided by the backend from
// THIS store's customers only -- the picker here just chooses among them. Edit is for a
// still-scheduled notification (route.params.notification).
const MAX_TITLE = 150;
const MAX_BODY = 500;
const AUDIENCES = [
  { key: 'all', label: 'All customers', icon: 'people-outline' },
  { key: 'active', label: 'Active customers', icon: 'pulse-outline' },
  { key: 'selected', label: 'Selected', icon: 'checkbox-outline' },
];
const ACTIONS = [
  { key: null, label: 'Just open it' },
  { key: 'store', label: 'Store home' },
  { key: 'product', label: 'A product' },
  { key: 'category', label: 'A category' },
];

const roundUp = (d) => {
  const x = new Date(d);
  x.setSeconds(0, 0);
  x.setMinutes(Math.ceil((x.getMinutes() + 1) / 5) * 5);
  return x;
};

export default function StoreNotificationFormScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const orgId = route.params?.orgId;
  const editing = route.params?.notification || null;

  const [title, setTitle] = useState(editing?.title || '');
  const [body, setBody] = useState(editing?.body || '');
  const [image, setImage] = useState(editing?.image_url || null);
  const [audience, setAudience] = useState(editing?.audience || 'all');
  // id -> { id, name, mobile_masked }. Editing re-ticks the ids picked earlier.
  const [selected, setSelected] = useState(() =>
    Object.fromEntries((editing?.selected_user_ids || []).map((id) => [id, { id }])),
  );
  const [counts, setCounts] = useState(null);
  const [activeDays, setActiveDays] = useState(30);
  const [people, setPeople] = useState([]);
  const [query, setQuery] = useState('');
  const [actionType, setActionType] = useState(editing?.action_type || null);
  const [target, setTarget] = useState(editing?.action_id ? { id: editing.action_id, name: `#${editing.action_id}` } : null);
  const [targetQuery, setTargetQuery] = useState('');
  const [targetOptions, setTargetOptions] = useState([]);
  const [schedule, setSchedule] = useState(!!editing);
  const [sendAt, setSendAt] = useState(
    editing?.scheduled_ts ? new Date(editing.scheduled_ts * 1000) : roundUp(Date.now() + 60 * 60 * 1000),
  );
  const [picker, setPicker] = useState(null); // 'date' | 'time' | null
  const [saving, setSaving] = useState(false);
  const searchTimer = useRef(null);

  // Audience counts + member search (debounced).
  const loadAudience = useCallback(
    (q) =>
      notificationsApi
        .audience(orgId, q)
        .then((res) => {
          setCounts(res.data.counts);
          setActiveDays(res.data.active_days || 30);
          setPeople(res.data.people || []);
        })
        .catch((e) => showToast(e.message)),
    [orgId],
  );
  useEffect(() => {
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => loadAudience(query.trim()), query ? 300 : 0);
    return () => clearTimeout(searchTimer.current);
  }, [query, loadAudience]);

  // Tap-target options (customer-visible products of this store / categories).
  useEffect(() => {
    if (actionType !== 'product' && actionType !== 'category') return undefined;
    let cancelled = false;
    const t = setTimeout(() => {
      const req =
        actionType === 'product'
          ? ecommerceApi.searchProducts({ org_id: orgId, q: targetQuery.trim() || undefined, limit: 30 })
          : ecommerceApi.listCategories(orgId);
      req
        .then((res) => {
          if (cancelled) return;
          const rows = actionType === 'product' ? res.data.products || [] : res.data.categories || [];
          const q = targetQuery.trim().toLowerCase();
          setTargetOptions(
            rows
              .map((r) => ({ id: r.id, name: r.name || r.category_name || `#${r.id}` }))
              .filter((r) => (actionType === 'category' && q ? r.name.toLowerCase().includes(q) : true))
              .slice(0, 30),
          );
        })
        .catch((e) => !cancelled && showToast(e.message));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [actionType, targetQuery, orgId]);

  const selectedIds = useMemo(() => Object.keys(selected).map(Number), [selected]);
  const reach =
    audience === 'selected' ? selectedIds.length : counts ? (audience === 'active' ? counts.active : counts.all) : null;

  const pickImage = async () => {
    const r = await launchImageLibrary({ mediaType: 'photo', includeBase64: true, maxWidth: 1200, maxHeight: 1200, quality: 0.8 });
    const asset = r.assets?.[0];
    if (asset?.base64) setImage(`data:${asset.type || 'image/jpeg'};base64,${asset.base64}`);
  };

  const togglePerson = (p) =>
    setSelected((s) => {
      const next = { ...s };
      if (next[p.id]) delete next[p.id];
      else next[p.id] = p;
      return next;
    });

  const onPick = (event, value) => {
    const mode = picker;
    setPicker(Platform.OS === 'ios' ? mode : null);
    if (event?.type === 'dismissed' || !value) return;
    const d = new Date(sendAt);
    if (mode === 'date') d.setFullYear(value.getFullYear(), value.getMonth(), value.getDate());
    else d.setHours(value.getHours(), value.getMinutes(), 0, 0);
    setSendAt(d);
    // Android: date first, then straight on to the time.
    if (Platform.OS !== 'ios' && mode === 'date') setTimeout(() => setPicker('time'), 50);
  };

  const validate = () => {
    if (!title.trim()) return 'Add a title';
    if (!body.trim()) return 'Add a message';
    if (audience === 'selected' && !selectedIds.length) return 'Pick at least one customer';
    if ((actionType === 'product' || actionType === 'category') && !target) return `Pick the ${actionType} to open`;
    if (schedule && sendAt.getTime() < Date.now() + 60 * 1000) return 'Pick a time at least a minute from now';
    if (!schedule && reach === 0) return 'There is no one in this audience yet';
    return null;
  };

  const submit = async () => {
    const payload = {
      title: title.trim(),
      body: body.trim(),
      image_url: image || null,
      audience,
      user_ids: audience === 'selected' ? selectedIds : undefined,
      send_at: schedule ? sendAt.getTime() : null,
      action: actionType ? { type: actionType, id: target?.id } : null,
    };
    setSaving(true);
    try {
      const res = editing
        ? await notificationsApi.update(orgId, editing.id, payload)
        : await notificationsApi.create(orgId, payload);
      showToast(schedule ? 'Notification scheduled' : 'Notification sent');
      navigation.replace('StoreNotificationDetail', { orgId, id: res.data.notification.id });
    } catch (e) {
      showToast(e.message);
    } finally {
      setSaving(false);
    }
  };

  const confirm = () => {
    const err = validate();
    if (err) return showToast(err);
    const who = reach == null ? 'your customers' : `${reach} customer${reach === 1 ? '' : 's'}`;
    Alert.alert(
      schedule ? 'Schedule notification?' : 'Send notification now?',
      schedule ? `It will go to ${who} on ${format(sendAt, 'dd MMM, h:mm a')}.` : `It will go to ${who} right away.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: schedule ? 'Schedule' : 'Send', onPress: submit },
      ],
    );
  };

  const audienceHint =
    audience === 'all'
      ? 'Everyone who has joined your store as a customer.'
      : audience === 'active'
        ? `Customers who opened the app in the last ${activeDays} days.`
        : 'Only the customers you tick below.';

  return (
    <View style={styles.container}>
      <GreenHeader title={editing ? 'Edit Notification' : 'Create Notification'} subtitle="Sent only to your store's customers" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 100 }]} keyboardShouldPersistTaps="handled">
          {/* Content */}
          <Text style={styles.section}>Message</Text>
          <View style={styles.labelRow}>
            <Text style={styles.label}>Title</Text>
            <Text style={styles.counter}>{title.length}/{MAX_TITLE}</Text>
          </View>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            maxLength={MAX_TITLE}
            placeholder="e.g. Fresh mangoes are in!"
            placeholderTextColor="#9CA3AF"
          />
          <View style={styles.labelRow}>
            <Text style={styles.label}>Message</Text>
            <Text style={styles.counter}>{body.length}/{MAX_BODY}</Text>
          </View>
          <TextInput
            style={[styles.input, styles.multiline]}
            value={body}
            onChangeText={setBody}
            maxLength={MAX_BODY}
            multiline
            placeholder="Tell your customers what's new…"
            placeholderTextColor="#9CA3AF"
          />

          <Text style={styles.label}>Image (optional)</Text>
          {image ? (
            <View>
              <Image source={{ uri: image }} style={styles.image} resizeMode="cover" />
              <View style={styles.imageActions}>
                <TouchableOpacity onPress={pickImage}><Text style={styles.link}>Change</Text></TouchableOpacity>
                <TouchableOpacity onPress={() => setImage(null)}><Text style={[styles.link, styles.danger]}>Remove</Text></TouchableOpacity>
              </View>
            </View>
          ) : (
            <TouchableOpacity style={styles.imagePick} activeOpacity={0.8} onPress={pickImage}>
              <Icon name="image-outline" size={22} color={ECOM.primary} />
              <Text style={styles.imagePickText}>Add an image</Text>
            </TouchableOpacity>
          )}

          {/* Audience */}
          <Text style={styles.section}>Who gets it</Text>
          <View style={styles.segment}>
            {AUDIENCES.map((a) => (
              <TouchableOpacity
                key={a.key}
                style={[styles.segBtn, audience === a.key && styles.segOn]}
                activeOpacity={0.8}
                onPress={() => setAudience(a.key)}
              >
                <Icon name={a.icon} size={16} color={audience === a.key ? '#FFFFFF' : '#4B5563'} />
                <Text style={[styles.segText, audience === a.key && styles.segTextOn]}>{a.label}</Text>
                {a.key !== 'selected' && counts ? (
                  <Text style={[styles.segCount, audience === a.key && styles.segTextOn]}>
                    {a.key === 'all' ? counts.all : counts.active}
                  </Text>
                ) : null}
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.hint}>{audienceHint}</Text>

          {audience === 'selected' ? (
            <View style={styles.pickerBox}>
              <View style={styles.searchRow}>
                <Icon name="search-outline" size={16} color="#9CA3AF" />
                <TextInput
                  style={styles.search}
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search customers by name or number"
                  placeholderTextColor="#9CA3AF"
                />
              </View>
              {selectedIds.length ? (
                <Text style={styles.selectedLine}>{selectedIds.length} selected</Text>
              ) : null}
              {people.length === 0 ? (
                <Text style={styles.hint}>No customers found.</Text>
              ) : (
                people.map((p) => {
                  const on = !!selected[p.id];
                  return (
                    <TouchableOpacity key={p.id} style={styles.person} activeOpacity={0.7} onPress={() => togglePerson(p)}>
                      <Icon name={on ? 'checkbox' : 'square-outline'} size={20} color={on ? ECOM.primary : '#9CA3AF'} />
                      <Text style={styles.personName} numberOfLines={1}>{p.name || 'Customer'}</Text>
                      <Text style={styles.personMobile}>{p.mobile_masked}</Text>
                    </TouchableOpacity>
                  );
                })
              )}
            </View>
          ) : null}

          {/* Tap action */}
          <Text style={styles.section}>When tapped</Text>
          <View style={styles.chips}>
            {ACTIONS.map((a) => (
              <TouchableOpacity
                key={String(a.key)}
                style={[styles.chip, actionType === a.key && styles.chipOn]}
                activeOpacity={0.8}
                onPress={() => {
                  setActionType(a.key);
                  setTarget(null);
                  setTargetQuery('');
                }}
              >
                <Text style={[styles.chipText, actionType === a.key && styles.chipTextOn]}>{a.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {actionType === 'product' || actionType === 'category' ? (
            <View style={styles.pickerBox}>
              {target ? (
                <View style={styles.person}>
                  <Icon name="checkmark-circle" size={20} color={ECOM.primary} />
                  <Text style={styles.personName} numberOfLines={1}>{target.name}</Text>
                  <TouchableOpacity onPress={() => setTarget(null)}><Text style={styles.link}>Change</Text></TouchableOpacity>
                </View>
              ) : (
                <>
                  <View style={styles.searchRow}>
                    <Icon name="search-outline" size={16} color="#9CA3AF" />
                    <TextInput
                      style={styles.search}
                      value={targetQuery}
                      onChangeText={setTargetQuery}
                      placeholder={`Search ${actionType === 'product' ? 'products' : 'categories'}`}
                      placeholderTextColor="#9CA3AF"
                    />
                  </View>
                  {/* Scrolls inside the box (2026-12-08) so a long product/category list stays usable. */}
                  <ScrollView style={styles.targetList} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                    {targetOptions.map((o) => (
                      <TouchableOpacity key={o.id} style={styles.person} activeOpacity={0.7} onPress={() => setTarget(o)}>
                        <Icon name="ellipse-outline" size={18} color="#9CA3AF" />
                        <Text style={styles.personName} numberOfLines={1}>{o.name}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </>
              )}
            </View>
          ) : null}

          {/* When */}
          <Text style={styles.section}>When to send</Text>
          <View style={styles.segment}>
            {!editing ? (
              <TouchableOpacity style={[styles.segBtn, !schedule && styles.segOn]} activeOpacity={0.8} onPress={() => setSchedule(false)}>
                <Icon name="send-outline" size={16} color={!schedule ? '#FFFFFF' : '#4B5563'} />
                <Text style={[styles.segText, !schedule && styles.segTextOn]}>Send now</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={[styles.segBtn, schedule && styles.segOn]} activeOpacity={0.8} onPress={() => setSchedule(true)}>
              <Icon name="time-outline" size={16} color={schedule ? '#FFFFFF' : '#4B5563'} />
              <Text style={[styles.segText, schedule && styles.segTextOn]}>Schedule</Text>
            </TouchableOpacity>
          </View>
          {schedule ? (
            <TouchableOpacity style={[styles.input, styles.whenInput]} activeOpacity={0.8} onPress={() => setPicker('date')}>
              <View style={styles.whenRow}>
                <Text style={styles.whenText}>{format(sendAt, 'EEE, dd MMM yyyy · h:mm a')}</Text>
                <Icon name="calendar-outline" size={18} color="#6B7280" />
              </View>
            </TouchableOpacity>
          ) : null}
          {picker ? (
            <DateTimePicker
              value={sendAt}
              mode={picker}
              minimumDate={new Date()}
              maximumDate={new Date(Date.now() + 30 * 86400000)}
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={onPick}
            />
          ) : null}

          {/* Preview */}
          <Text style={styles.section}>Preview</Text>
          <View style={styles.preview}>
            <View style={styles.previewHead}>
              <View style={styles.previewIcon}><Icon name="cart" size={12} color="#FFFFFF" /></View>
              <Text style={styles.previewApp}>Kwik Kart · now</Text>
            </View>
            <Text style={styles.previewTitle} numberOfLines={1}>{title || 'Your title'}</Text>
            <Text style={styles.previewBody} numberOfLines={3}>{body || 'Your message'}</Text>
            {image ? <Image source={{ uri: image }} style={styles.previewImage} resizeMode="cover" /> : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Text style={styles.reach}>
          {reach == null ? 'Counting…' : `Will reach ${reach} customer${reach === 1 ? '' : 's'}`}
        </Text>
        <TouchableOpacity style={[styles.submit, saving && { opacity: 0.6 }]} activeOpacity={0.85} disabled={saving} onPress={confirm}>
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.submitText}>{editing ? 'Save changes' : schedule ? 'Schedule' : 'Send now'}</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FA' },
  scroll: { padding: 16 },
  section: { fontSize: 13, fontWeight: '800', color: ECOM.ink, marginTop: 18, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.4 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6, marginTop: 6 },
  counter: { fontSize: 11, color: '#9CA3AF' },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 12 : 9,
    fontSize: 14,
    color: ECOM.ink,
    marginBottom: 6,
  },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  imagePick: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: ECOM.primary,
    borderRadius: 10,
    paddingVertical: 18,
    backgroundColor: ECOM.primarySoft,
    gap: 8,
  },
  imagePickText: { color: ECOM.primary, fontWeight: '700' },
  image: { width: '100%', height: 170, borderRadius: 10, backgroundColor: '#EEE' },
  imageActions: { flexDirection: 'row', gap: 18, marginTop: 8 },
  link: { color: ECOM.primary, fontWeight: '700', fontSize: 13 },
  danger: { color: '#C62828' },
  segment: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  segBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DADDE2',
    backgroundColor: '#FFFFFF',
  },
  segOn: { backgroundColor: ECOM.primary, borderColor: ECOM.primary },
  segText: { fontSize: 13, fontWeight: '600', color: '#4B5563' },
  segTextOn: { color: '#FFFFFF' },
  segCount: { fontSize: 12, fontWeight: '800', color: '#4B5563' },
  hint: { fontSize: 12, color: '#6B7280', marginTop: 8 },
  pickerBox: { backgroundColor: '#FFFFFF', borderRadius: 10, borderWidth: 1, borderColor: '#E5E7EB', padding: 10, marginTop: 10 },
  searchRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F3F4F6', borderRadius: 8, paddingHorizontal: 10, gap: 6 },
  search: { flex: 1, paddingVertical: Platform.OS === 'ios' ? 9 : 6, fontSize: 13, color: ECOM.ink },
  selectedLine: { fontSize: 12, fontWeight: '700', color: ECOM.accentDark, marginTop: 8 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  personName: { flex: 1, fontSize: 13.5, color: ECOM.ink },
  personMobile: { fontSize: 12, color: '#6B7280' },
  targetList: { maxHeight: 260, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: '#DADDE2', paddingHorizontal: 12, paddingVertical: 6, backgroundColor: '#FFFFFF' },
  chipOn: { backgroundColor: ECOM.primary, borderColor: ECOM.primary },
  chipText: { fontSize: 12, color: '#4B5563', fontWeight: '600' },
  chipTextOn: { color: '#FFFFFF' },
  // A little space between the Send now / Schedule buttons and the date box (2026-12-08).
  whenInput: { marginTop: 10 },
  whenRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  whenText: { fontSize: 14, color: ECOM.ink, fontWeight: '600' },
  preview: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  previewHead: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  previewIcon: { width: 18, height: 18, borderRadius: 9, backgroundColor: ECOM.primary, alignItems: 'center', justifyContent: 'center' },
  previewApp: { fontSize: 11, color: '#6B7280' },
  previewTitle: { fontSize: 14, fontWeight: '700', color: ECOM.ink },
  previewBody: { fontSize: 13, color: '#4B5563', marginTop: 2, lineHeight: 18 },
  previewImage: { width: '100%', height: 140, borderRadius: 8, marginTop: 8, backgroundColor: '#EEE' },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  reach: { fontSize: 12, color: '#6B7280', marginBottom: 8, textAlign: 'center' },
  submit: { backgroundColor: ECOM.primary, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  submitText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
