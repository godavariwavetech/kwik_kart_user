import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Modal, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../../../toast';
import { MOCK_EXHIBITIONS, MOCK_REQUESTS } from './exhibitionData';
import { Btn, Page, Pill, X, inputStyle } from './exhibitionUi';

// Approvals (static): approve with a stall number, or reject with a reason (shown to the seller, who can apply again).
export default function ExhibitionApprovalsScreen({ navigation, route }) {
  const exhibition = MOCK_EXHIBITIONS.find((x) => x.id === route?.params?.exhibitionId) || MOCK_EXHIBITIONS[0];
  const [items, setItems] = useState(MOCK_REQUESTS);
  const [stallNo, setStallNo] = useState({}); // request id -> stall number typed
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');
  const [tab, setTab] = useState('pending');

  const shown = items.filter((r) => r.status === tab);
  const count = (s) => items.filter((r) => r.status === s).length;

  const approve = (r) => {
    if (!String(stallNo[r.id] || '').trim()) return showToast('Enter a stall number first');
    setItems((p) => p.map((x) => (x.id === r.id ? { ...x, status: 'approved', stallNo: stallNo[r.id].trim() } : x)));
    showToast(`${r.shop} approved. Stall ${stallNo[r.id].trim()}`);
  };
  const reject = () => {
    if (!reason.trim()) return showToast('Give a reason so the seller knows what to fix');
    setItems((p) => p.map((x) => (x.id === rejecting.id ? { ...x, status: 'rejected', reason: reason.trim() } : x)));
    showToast(`${rejecting.shop} rejected`);
    setRejecting(null);
    setReason('');
  };

  return (
    <Page navigation={navigation} title="Approvals" subtitle={exhibition.name}>
      <View style={styles.tabs}>
        {[['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected']].map(([k, l]) => (
          <TouchableOpacity key={k} style={[styles.tab, tab === k && styles.tabOn]} activeOpacity={0.85} onPress={() => setTab(k)}>
            <Text style={[styles.tabText, tab === k && { color: '#FFFFFF' }]}>{l} ({count(k)})</Text>
          </TouchableOpacity>
        ))}
      </View>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {shown.length === 0 ? (
          <View style={styles.empty}>
            <Icon name="checkmark-done-outline" size={40} color="#A8A39B" />
            <Text style={styles.emptyText}>Nothing here</Text>
          </View>
        ) : null}
        {shown.map((r) => (
          <View key={r.id} style={styles.card}>
            <View style={styles.top}>
              <View style={{ flex: 1 }}>
                <Text style={styles.shop}>{r.shop}</Text>
                <Text style={styles.meta}>Store type: {r.type}</Text>
                <Text style={styles.meta}>Owner: {r.owner} · {r.phone}</Text>
              </View>
              {r.status === 'approved' ? <Pill label={`Stall ${r.stallNo}`} color="#4E7D5B" bg="#EAF1EA" icon="checkmark-circle" /> : null}
              {r.status === 'rejected' ? <Pill label="Rejected" color="#B3402F" bg="#F8E9E6" icon="close-circle" /> : null}
            </View>
            {r.note ? <Text style={styles.note}>{r.note}</Text> : null}
            {r.status === 'rejected' ? <Text style={styles.reason}>Reason: {r.reason}</Text> : null}
            {r.status === 'pending' ? (
              <View>
                <Text style={styles.label}>Stall number</Text>
                <TextInput
                  style={inputStyle}
                  value={stallNo[r.id] || ''}
                  onChangeText={(v) => setStallNo((p) => ({ ...p, [r.id]: v }))}
                  placeholder="e.g. 12"
                  placeholderTextColor="#A8A39B"
                  keyboardType="default"
                />
                <View style={styles.actions}>
                  <Btn label="Approve" color={X.green} style={{ flex: 1, height: 44 }} onPress={() => approve(r)} />
                  <Btn label="Reject" color="#B3402F" outline style={{ flex: 1, height: 44 }} onPress={() => setRejecting(r)} />
                </View>
              </View>
            ) : null}
          </View>
        ))}
      </ScrollView>

      <Modal visible={!!rejecting} transparent animationType="slide" onRequestClose={() => setRejecting(null)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Reject {rejecting?.shop}</Text>
            <Text style={styles.sheetSub}>The seller sees this reason and can apply again.</Text>
            <TextInput
              style={[inputStyle, { height: 96, paddingTop: 12 }]}
              value={reason}
              onChangeText={setReason}
              placeholder="e.g. Stalls for this category are full"
              placeholderTextColor="#A8A39B"
              multiline
              textAlignVertical="top"
            />
            <View style={styles.actions}>
              <Btn label="Cancel" color="#77736D" outline style={{ flex: 1, height: 44 }} onPress={() => { setRejecting(null); setReason(''); }} />
              <Btn label="Reject" color="#B3402F" style={{ flex: 1, height: 44 }} onPress={reject} />
            </View>
          </View>
        </View>
      </Modal>
    </Page>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10, backgroundColor: '#FFFFFF' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 34, borderRadius: 999, backgroundColor: X.orangeBg, borderWidth: 1, borderColor: X.orangeBorder },
  tabOn: { backgroundColor: X.orange, borderColor: X.orange },
  tabText: { fontSize: 12, fontWeight: '800', color: '#8A6D3B' },
  body: { padding: 16, paddingBottom: 32, gap: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: X.border, padding: 14 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  shop: { fontSize: 16, fontWeight: '800', color: X.ink },
  meta: { fontSize: 12.5, color: X.gray, marginTop: 2 },
  note: { fontSize: 13, color: '#77736D', marginTop: 10, lineHeight: 19 },
  reason: { fontSize: 12.5, color: '#B3402F', marginTop: 8 },
  label: { fontSize: 12.5, fontWeight: '700', color: '#262522', marginTop: 12, marginBottom: 6 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  empty: { alignItems: 'center', paddingTop: 50 },
  emptyText: { fontSize: 14, color: X.gray, marginTop: 10 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18 },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: X.ink },
  sheetSub: { fontSize: 12.5, color: X.gray, marginTop: 2, marginBottom: 12 },
});
