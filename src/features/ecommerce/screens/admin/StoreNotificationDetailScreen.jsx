import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Image, Alert, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import useStoreAccess from '../../../../hooks/useStoreAccess';
import { showToast } from '../../toast';
import * as notificationsApi from '../../../../api/endpoints/notifications';
import { STATUS, PUSH } from '../../../../api/endpoints/notifications';
import { ECOM } from '../../palette';
import { OrderCardsSkeleton } from '../../components/StoreSkeletons';
import { GreenHeader } from './deliveryBoyUi';
import { StatusChip, AUDIENCE_LABEL, ACTION_LABEL, whenLine, formatTs } from './notificationUi';

// One store notification (2026-11-06): content, who it went to and how delivery went --
// recipients, delivered (>= 1 device accepted), failed (every device refused), no device
// (in-app only), read. Edit / Cancel while it is still scheduled (Notifications > Send).
const PUSH_UI = {
  [PUSH.PENDING]: { label: 'Pending', color: '#D9730D' },
  [PUSH.SENT]: { label: 'Delivered', color: '#2E7D32' },
  [PUSH.FAILED]: { label: 'Failed', color: '#C62828' },
  [PUSH.NO_DEVICE]: { label: 'In-app only', color: '#6B7280' },
};

function Stat({ label, value, color }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, color && { color }]}>{value ?? 0}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export default function StoreNotificationDetailScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const { orgId, id } = route.params || {};
  const { can } = useStoreAccess(orgId);
  const [data, setData] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const poll = useRef(null);

  const load = useCallback(
    () =>
      notificationsApi
        .get(orgId, id, { limit: 100 })
        .then((res) => setData(res.data))
        .catch((e) => showToast(e.message)),
    [orgId, id],
  );
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // While it is still going out, refresh every few seconds so the counts fill in.
  const sending = data?.notification?.status === STATUS.SENDING;
  useEffect(() => {
    if (!sending) return undefined;
    poll.current = setInterval(load, 4000);
    return () => clearInterval(poll.current);
  }, [sending, load]);

  const n = data?.notification;
  const scheduled = n?.status === STATUS.SCHEDULED;
  const canSend = can('notifications', 'send');

  const cancel = () =>
    Alert.alert('Cancel this notification?', 'It will not be sent.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Cancel it',
        style: 'destructive',
        onPress: () =>
          notificationsApi
            .cancel(orgId, id)
            .then(() => {
              showToast('Notification cancelled');
              load();
            })
            .catch((e) => showToast(e.message)),
      },
    ]);

  return (
    <View style={styles.container}>
      <GreenHeader title="Notification" subtitle={n ? whenLine(n) : ''} />
      {!n ? (
        <OrderCardsSkeleton />
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await load();
                setRefreshing(false);
              }}
              colors={[ECOM.primary]}
            />
          }
        >
          <View style={styles.card}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>{n.title}</Text>
              <StatusChip status={n.status} />
            </View>
            <Text style={styles.body}>{n.body}</Text>
            {n.image_url ? <Image source={{ uri: n.image_url }} style={styles.image} resizeMode="cover" /> : null}
            <View style={styles.metaRow}>
              <Icon name="people-outline" size={14} color="#6B7280" />
              <Text style={styles.meta}>{AUDIENCE_LABEL[n.audience]}</Text>
            </View>
            {n.action_type ? (
              <View style={styles.metaRow}>
                <Icon name="open-outline" size={14} color="#6B7280" />
                <Text style={styles.meta}>{ACTION_LABEL[n.action_type]}</Text>
              </View>
            ) : null}
            <View style={styles.metaRow}>
              <Icon name="person-outline" size={14} color="#6B7280" />
              <Text style={styles.meta}>
                Created by {n.created_by_name || 'store'} · {formatTs(n.created_ts, { withYear: true })}
              </Text>
            </View>
            {n.status_note && n.status !== STATUS.CANCELLED ? <Text style={styles.note}>{n.status_note}</Text> : null}
          </View>

          {scheduled ? (
            canSend ? (
              <View style={styles.actions}>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.edit]}
                  activeOpacity={0.85}
                  onPress={() => navigation.navigate('StoreNotificationForm', { orgId, notification: n })}
                >
                  <Icon name="create-outline" size={16} color={ECOM.primary} />
                  <Text style={[styles.actionText, { color: ECOM.primary }]}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.actionBtn, styles.cancel]} activeOpacity={0.85} onPress={cancel}>
                  <Icon name="close-circle-outline" size={16} color="#C62828" />
                  <Text style={[styles.actionText, { color: '#C62828' }]}>Cancel</Text>
                </TouchableOpacity>
              </View>
            ) : null
          ) : n.status !== STATUS.CANCELLED ? (
            <>
              <Text style={styles.section}>Delivery</Text>
              <View style={styles.stats}>
                <Stat label="Recipients" value={n.recipient_count} />
                <Stat label="Delivered" value={n.sent_count} color="#2E7D32" />
                <Stat label="Read" value={n.read_count} color={ECOM.primary} />
              </View>
              <View style={styles.stats}>
                <Stat label="Failed" value={n.failed_count} color="#C62828" />
                <Stat label="In-app only" value={n.no_device_count} color="#6B7280" />
              </View>
              <Text style={styles.hint}>
                Delivered = at least one of the customer's phones accepted it. In-app only = no phone
                registered; they still see it in their notifications.
              </Text>

              <Text style={styles.section}>Recipients</Text>
              <View style={styles.card}>
                {(data.recipients || []).map((r) => {
                  const p = PUSH_UI[r.push_status] || PUSH_UI[PUSH.PENDING];
                  return (
                    <View key={r.id} style={styles.recipient}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rName} numberOfLines={1}>{r.name || 'Customer'}</Text>
                        <Text style={styles.rMobile}>{r.mobile_masked}</Text>
                      </View>
                      <Text style={[styles.rStatus, { color: p.color }]}>{p.label}</Text>
                      {r.is_read ? <Icon name="checkmark-done" size={16} color={ECOM.primary} style={{ marginLeft: 8 }} /> : null}
                    </View>
                  );
                })}
                {n.recipient_count > (data.recipients || []).length ? (
                  <Text style={styles.hint}>Showing the first {(data.recipients || []).length} of {n.recipient_count}.</Text>
                ) : null}
              </View>
            </>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FA' },
  scroll: { padding: 16 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: '#EEF0F3' },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontSize: 16, fontWeight: '800', color: ECOM.ink },
  body: { fontSize: 14, color: '#374151', marginTop: 6, lineHeight: 20 },
  image: { width: '100%', height: 180, borderRadius: 10, marginTop: 12, backgroundColor: '#EEE' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
  meta: { fontSize: 12.5, color: '#6B7280' },
  note: { fontSize: 12.5, color: '#C62828', marginTop: 10 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 10, borderWidth: 1 },
  edit: { borderColor: ECOM.primary, backgroundColor: ECOM.primarySoft },
  cancel: { borderColor: '#F3B4B4', backgroundColor: '#FDECEC' },
  actionText: { fontWeight: '700', fontSize: 14 },
  section: { fontSize: 13, fontWeight: '800', color: ECOM.ink, marginTop: 20, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.4 },
  stats: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  stat: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 12, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: '#EEF0F3' },
  statValue: { fontSize: 20, fontWeight: '800', color: ECOM.ink },
  statLabel: { fontSize: 11.5, color: '#6B7280', marginTop: 2 },
  hint: { fontSize: 11.5, color: '#8A8F98', lineHeight: 16, marginTop: 4 },
  recipient: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  rName: { fontSize: 13.5, color: ECOM.ink, fontWeight: '600' },
  rMobile: { fontSize: 12, color: '#6B7280', marginTop: 1 },
  rStatus: { fontSize: 12, fontWeight: '700' },
});
