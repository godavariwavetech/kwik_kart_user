import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { MOCK_EXHIBITIONS } from './exhibitionData';
import { Btn, Page, Pill, X } from './exhibitionUi';

// My stall request (static): Request sent -> Admin reviewing -> Approved (stall number) or Rejected
// (reason shown, can apply again). The state chips at the top are a demo switch, to preview each outcome.
export default function ExhibitionRequestStatusScreen({ navigation, route }) {
  const { exhibitionId, shop = 'Lakshmi Sarees', type = 'Sarees' } = route?.params || {};
  const exhibition = MOCK_EXHIBITIONS.find((x) => x.id === exhibitionId) || MOCK_EXHIBITIONS[0];
  const [status, setStatus] = useState(route?.params?.status || 'pending');

  const steps = [
    { label: 'Request sent', done: true },
    { label: 'Admin reviewing', done: status !== 'pending' || false, active: status === 'pending' },
    status === 'rejected'
      ? { label: 'Rejected', done: true, bad: true }
      : { label: status === 'approved' ? 'Approved: Stall 12' : 'Approved', done: status === 'approved' },
  ];

  return (
    <Page navigation={navigation} title="My stall request" subtitle={exhibition.name}>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.demo}>
          <Text style={styles.demoLabel}>Preview state</Text>
          {['pending', 'approved', 'rejected'].map((s) => (
            <Text key={s} style={[styles.demoChip, status === s && styles.demoOn]} onPress={() => setStatus(s)}>{s}</Text>
          ))}
        </View>

        <View style={styles.card}>
          <View style={{ flex: 1 }}>
            <Text style={styles.shop}>{shop}</Text>
            <Text style={styles.sub}>{type}</Text>
          </View>
          {status === 'pending' ? <Pill label="Pending" color="#B7791F" bg="#FFF4D6" icon="time-outline" /> : null}
          {status === 'approved' ? <Pill label="Approved" color="#2E7D32" bg="#EAF8EE" icon="checkmark-circle" /> : null}
          {status === 'rejected' ? <Pill label="Rejected" color="#B42318" bg="#FDECEA" icon="close-circle" /> : null}
        </View>

        <View style={styles.timeline}>
          {steps.map((s, i) => (
            <View key={s.label} style={styles.step}>
              <View style={styles.rail}>
                <View style={[styles.dot, s.done && { backgroundColor: s.bad ? '#B42318' : X.green, borderColor: s.bad ? '#B42318' : X.green }, s.active && { borderColor: '#B7791F' }]}>
                  {s.done ? <Icon name={s.bad ? 'close' : 'checkmark'} size={12} color="#FFFFFF" /> : null}
                </View>
                {i < steps.length - 1 ? <View style={styles.line} /> : null}
              </View>
              <Text style={[styles.stepText, !s.done && !s.active && { color: '#9AA4B2' }]}>{s.label}</Text>
            </View>
          ))}
        </View>

        {status === 'approved' ? (
          <View>
            <View style={[styles.box, { backgroundColor: '#EAF8EE' }]}>
              <Text style={[styles.boxText, { color: '#1E5B2E' }]}>Your stall is approved. It now shows as "My stall" in the visitor view, and your seller dashboard is open.</Text>
            </View>
            <Btn label="Open seller dashboard" color={X.purple} onPress={() => navigation.replace('ExhibitionSeller', { exhibitionId: exhibition.id })} />
          </View>
        ) : null}
        {status === 'rejected' ? (
          <View>
            <View style={[styles.box, { backgroundColor: '#FDECEA' }]}>
              <Text style={[styles.boxText, { color: '#B42318' }]}>Reason: Stalls for this category are full. You can apply again with different details.</Text>
            </View>
            <Btn label="Apply again" color={X.orange} onPress={() => navigation.replace('ExhibitionAddStall', { exhibitionId: exhibition.id })} />
          </View>
        ) : null}
        {status === 'pending' ? (
          <View style={[styles.box, { backgroundColor: '#FFF4D6' }]}>
            <Text style={[styles.boxText, { color: '#7A4B00' }]}>The Exhibition Admin is reviewing your request. We'll notify you once it's decided.</Text>
          </View>
        ) : null}
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 32 },
  demo: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  demoLabel: { fontSize: 11.5, color: X.gray, fontWeight: '700' },
  demoChip: { fontSize: 12, fontWeight: '700', color: '#374151', backgroundColor: '#EEF0F2', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, overflow: 'hidden', textTransform: 'capitalize' },
  demoOn: { backgroundColor: '#1F2937', color: '#FFFFFF' },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: X.border, padding: 14 },
  shop: { fontSize: 16, fontWeight: '800', color: X.ink },
  sub: { fontSize: 12.5, color: X.gray, marginTop: 2 },
  timeline: { backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: X.border, padding: 16, marginVertical: 14 },
  step: { flexDirection: 'row', gap: 12 },
  rail: { alignItems: 'center' },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#D1D5DB', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  line: { width: 2, flex: 1, minHeight: 22, backgroundColor: '#E5E7EB', marginVertical: 2 },
  stepText: { fontSize: 14, fontWeight: '700', color: X.ink, paddingTop: 2, paddingBottom: 18 },
  box: { borderRadius: 12, padding: 12, marginBottom: 14 },
  boxText: { fontSize: 13, lineHeight: 19 },
});
