import React from 'react';
import { View, Text, Share, ScrollView, StyleSheet } from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../../../toast';
import { EXHIBITION_STATUS, MOCK_EXHIBITIONS, shareLinkOf } from './exhibitionData';
import { Btn, Page, Pill, X } from './exhibitionUi';

// Share with customers (static): link + code + QR placeholder. Opening the link lands on the Join screen
// with the code filled in.
export default function ExhibitionShareScreen({ navigation, route }) {
  const exhibition = MOCK_EXHIBITIONS.find((x) => x.id === route?.params?.exhibitionId) || MOCK_EXHIBITIONS[0];
  const st = EXHIBITION_STATUS[exhibition.status];
  const link = shareLinkOf(exhibition);

  return (
    <Page navigation={navigation} title="Share with customers" subtitle={exhibition.name}>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <View style={styles.qr}>
            <Icon name="qr-code-outline" size={110} color="#A8A39B" />
            <Text style={styles.qrText}>QR code</Text>
          </View>
          <Text style={styles.label}>Exhibition code</Text>
          <Text style={styles.code}>{exhibition.code}</Text>
          <Text style={styles.label}>Exhibition link</Text>
          <View style={styles.linkBox}><Text style={styles.linkText} numberOfLines={1}>{link}</Text></View>
          <View style={styles.row}>
            <Text style={styles.label}>Status</Text>
            <Pill label={st.label} color={st.color} bg={st.bg} />
          </View>
        </View>
        <Btn label="Copy link" icon="copy-outline" color={X.orange} onPress={() => { Clipboard.setString(link); showToast('Link copied'); }} />
        <Btn
          label="Share link"
          icon="share-social-outline"
          color={X.orange}
          outline
          style={{ marginTop: 10 }}
          onPress={() => Share.share({ message: `Join ${exhibition.name} on KwikKart: ${link} (code ${exhibition.code})` }).catch(() => {})}
        />
        <Text style={styles.hint}>Visitors who open the link land on "Join an exhibition" with the code already filled in.</Text>
      </ScrollView>
    </Page>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, paddingBottom: 32 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: X.border, padding: 16, marginBottom: 16, alignItems: 'center' },
  qr: { width: 170, height: 170, borderRadius: 14, backgroundColor: '#F3F3F1', alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  qrText: { fontSize: 11, color: X.gray, marginTop: 2 },
  label: { fontSize: 12, fontWeight: '700', color: X.gray, marginTop: 10, alignSelf: 'flex-start' },
  code: { fontSize: 26, fontWeight: '800', letterSpacing: 4, color: X.ink, alignSelf: 'flex-start', marginTop: 2 },
  linkBox: { alignSelf: 'stretch', backgroundColor: '#F3F3F1', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, marginTop: 6 },
  linkText: { fontSize: 13, color: '#262522' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch', marginTop: 4 },
  hint: { fontSize: 12.5, color: X.gray, textAlign: 'center', marginTop: 14, lineHeight: 18 },
});
