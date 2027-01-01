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
import { SHARE_ACCENT } from './sharedTryBuyUi';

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
          <Icon name="arrow-back" size={22} color="#2B1A1F" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Join shared Try & Buy</Text>
      </View>

      <View style={styles.body}>
        <View style={styles.iconCircle}>
          <Icon name="people-outline" size={30} color={SHARE_ACCENT} />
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
          placeholderTextColor="#B3A6A1"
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
  container: { flex: 1, backgroundColor: '#F4ECDF' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12 },
  back: { marginRight: 12 },
  headerTitle: { fontSize: 17, fontWeight: '700', color: '#2B1A1F' },
  body: { paddingHorizontal: 22, paddingTop: 24, alignItems: 'center' },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#F1E3E7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 18, fontWeight: '700', color: '#2B1A1F', marginTop: 16, textAlign: 'center' },
  sub: { fontSize: 13, color: '#7D6F70', marginTop: 8, textAlign: 'center', lineHeight: 19 },
  input: {
    alignSelf: 'stretch',
    marginTop: 24,
    borderWidth: 1,
    borderColor: '#EADFD0',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 4,
    textAlign: 'center',
    color: '#2B1A1F',
  },
  error: { alignSelf: 'stretch', fontSize: 13, fontWeight: '600', color: '#B3402F', marginTop: 8, textAlign: 'center' },
  btn: {
    alignSelf: 'stretch',
    marginTop: 18,
    height: 50,
    borderRadius: 14,
    backgroundColor: SHARE_ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnOff: { opacity: 0.5 },
  btnText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
});
