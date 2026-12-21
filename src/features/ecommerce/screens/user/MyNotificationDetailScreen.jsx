import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Image, StatusBar, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useDispatch, useSelector } from 'react-redux';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../../toast';
import * as notificationsApi from '../../../../api/endpoints/notifications';
import { ECOM } from '../../palette';
import { formatTs } from '../admin/notificationUi';
import { hasAction, actionLabel, openNotificationAction } from '../../notificationActions';

// One notification a store sent this customer (2026-11-06). Opening it marks it read. Also the
// landing screen when a push is tapped -- in any app state (RootNavigator's tap handler).
export default function MyNotificationDetailScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const activeOrgId = useSelector((s) => s.auth.activeOrgId);
  const id = route.params?.id;
  const [n, setN] = useState(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    notificationsApi
      .getMine(id)
      .then((res) => {
        if (cancelled) return;
        setN(res.data.notification);
        if (!res.data.notification.is_read) notificationsApi.markRead(id).catch(() => {});
      })
      .catch((e) => {
        if (cancelled) return;
        setMissing(true);
        showToast(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const close = () => (navigation.canGoBack() ? navigation.goBack() : navigation.replace('MyNotifications'));

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity onPress={close} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Icon name="arrow-back" size={22} color={ECOM.ink} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{n?.org_name || 'Notification'}</Text>
      </View>

      {!n ? (
        missing ? (
          <Text style={styles.missing}>This notification is no longer available.</Text>
        ) : (
          <ActivityIndicator style={{ marginTop: 60 }} color={ECOM.primary} />
        )
      ) : (
        <>
          <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 100 }]}>
            {n.image_url ? <Image source={{ uri: n.image_url }} style={styles.image} resizeMode="cover" /> : null}
            <Text style={styles.store}>{n.org_name}</Text>
            <Text style={styles.title}>{n.title}</Text>
            <Text style={styles.date}>{formatTs(n.sent_ts, { withYear: true })}</Text>
            <Text style={styles.body}>{n.body}</Text>
          </ScrollView>
          {hasAction(n) ? (
            <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
              <TouchableOpacity
                style={styles.cta}
                activeOpacity={0.85}
                onPress={() => openNotificationAction(navigation, dispatch, activeOrgId, n)}
              >
                <Text style={styles.ctaText}>{actionLabel(n)}</Text>
                <Icon name="arrow-forward" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4ECDF' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  headerTitle: { flex: 1, fontSize: 16, fontWeight: '700', color: ECOM.ink },
  scroll: { padding: 16 },
  image: { width: '100%', height: 220, borderRadius: 16, backgroundColor: '#EEE4D6', marginBottom: 16 },
  store: { fontSize: 12, fontWeight: '700', color: ECOM.accentDark },
  title: { fontSize: 20, fontWeight: '700', color: ECOM.ink, marginTop: 4 },
  date: { fontSize: 12, color: '#B3A6A1', marginTop: 6 },
  body: { fontSize: 15, color: '#2B1A1F', marginTop: 14, lineHeight: 22 },
  missing: { textAlign: 'center', color: '#7D6F70', marginTop: 60, paddingHorizontal: 32 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 10, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#EEE4D6' },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: ECOM.primary, borderRadius: 14, paddingVertical: 14 },
  ctaText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
