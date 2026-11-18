import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import * as tryBuyApi from '../../../../api/endpoints/tryBuy';
import { normalizeCode } from '../../../onboarding/screens/JoinUtsavScreen';
import { SHARE_GREEN } from './sharedTryBuyUi';

// Join a friend's shared Try & Buy (2026-11-17). Opened by the link (route.params.code, after
// sign-in -- RootNavigator) and joins straight away, or from Switch organization -> "Join shared
// Try & Buy", where the code is typed. Joining gives Try & Buy access in that store when the
// person isn't in it yet (server: try_buy_guest role), then opens the share's store page.
export default function SharedTryBuyJoinScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState(normalizeCode(route?.params?.code || ''));
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState(null);
  const autoTried = useRef(false);

  const join = async (raw) => {
    const c = normalizeCode(raw);
    if (!c) return setError('Enter the code your friend shared');
    setJoining(true);
    setError(null);
    try {
      const r = await tryBuyApi.joinShare(c);
      const d = r.data;
      if (d.status !== 'open') {
        // Booked -> its confirmation; expired / cancelled -> what happened (shared cart screen).
        navigation.replace('SharedTryBuyCart', { shareId: d.share_id });
      } else {
        navigation.replace('SharedTryBuyStore', { shareId: d.share_id, orgId: d.org_id });
      }
    } catch (e) {
      setError(e.message || 'Could not join');
    } finally {
      setJoining(false);
    }
  };

  useEffect(() => {
    if (route?.params?.code && !autoTried.current) {
      autoTried.current = true;
      join(route.params.code);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params?.code]);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={10} style={styles.back}>
          <Icon name="arrow-back" size={22} color="#1A1A1A" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Join shared Try & Buy</Text>
      </View>

      <View style={styles.body}>
        <View style={styles.iconCircle}>
          <Icon name="people-outline" size={30} color={SHARE_GREEN} />
        </View>
        <Text style={styles.title}>Try together with friends & family</Text>
        <Text style={styles.sub}>
          Enter the code from your friend's Try & Buy link. You'll add your own items to their booking — one
          delivery for everyone, and you pay only for what you keep.
        </Text>

        <TextInput
          style={styles.input}
          value={code}
          onChangeText={(t) => {
            setCode(normalizeCode(t));
            setError(null);
          }}
          placeholder="e.g. 7KQ2MXP4"
          placeholderTextColor="#A8A8A8"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={10}
          returnKeyType="go"
          onSubmitEditing={() => join(code)}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <TouchableOpacity
          style={[styles.btn, (!code || joining) && styles.btnOff]}
          activeOpacity={0.9}
          disabled={!code || joining}
          onPress={() => join(code)}
        >
          {joining ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.btnText}>Join</Text>}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12 },
  back: { marginRight: 12 },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#1A1A1A' },
  body: { paddingHorizontal: 22, paddingTop: 24, alignItems: 'center' },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EEF8F1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 18, fontWeight: '700', color: '#1A1A1A', marginTop: 16, textAlign: 'center' },
  sub: { fontSize: 13, color: '#6B6B6B', marginTop: 8, textAlign: 'center', lineHeight: 19 },
  input: {
    alignSelf: 'stretch',
    marginTop: 24,
    borderWidth: 1,
    borderColor: '#D9D9D9',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 4,
    textAlign: 'center',
    color: '#1A1A1A',
  },
  error: { alignSelf: 'stretch', fontSize: 13, fontWeight: '600', color: '#C62828', marginTop: 8, textAlign: 'center' },
  btn: {
    alignSelf: 'stretch',
    marginTop: 18,
    height: 50,
    borderRadius: 12,
    backgroundColor: SHARE_GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnOff: { opacity: 0.5 },
  btnText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
});
