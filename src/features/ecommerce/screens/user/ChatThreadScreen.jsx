import React, { useCallback, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList, TextInput, KeyboardAvoidingView,
  ActivityIndicator, Platform, StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { showToast } from '../../toast';
import * as chatApi from '../../../../api/endpoints/chat';
import { useSelector } from 'react-redux';
import { watchChats } from '../../../../lib/chatSocket';
import { setOpenChat } from '../../../../lib/push';
import { ECOM } from '../../palette';
import { chatTime } from './chatTime';

// One chat, seen as the customer (with a seller, then the Store Admin and Kwikkart support as it
// is escalated), or -- route.params.as -- as the 'seller' or the Store 'admin'. New messages arrive over the socket; the slow
// re-read covers a socket that cannot connect.
const REFRESH_MS = 30000;
const SUPPORT_TAGS = ['App Bug', 'Payment Issue', 'Account Help', 'General Enquiry'];
const ROLE = { customer: 'Customer', seller: 'Seller', admin: 'Store Admin', support: 'Kwikkart Support', note: 'Internal note' };
// Levels: 0 seller, 1 Store Admin (or Exhibition Organiser), 2 Super Admin.
const levelName = (level, adminLabel) => ['Seller', adminLabel, 'Super Admin'][level];

const merge = (list, more) => {
  const byId = new Map([...list, ...more].map((m) => [m.id, m]));
  return [...byId.values()].sort((a, b) => a.id - b.id);
};

// The screen keeps its own messages, so a tap on a notification for another chat while this one is
// open (same route, new params) has to start over.
export default function ChatThreadScreen({ route }) {
  const { as, chatId, vendorId, orderId } = route.params || {};
  return <Thread key={`${as}:${chatId}:${vendorId}:${orderId}`} route={route} />;
}

function Thread({ route }) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const as = route.params?.as || 'customer';
  const isCustomer = as === 'customer';
  const [level, setLevel] = useState(0);
  // From the server: the admin's title, where the customer can move the chat, and whether it waits on
  // this side. next/back stay undefined against a server that does not send them.
  const [options, setOptions] = useState({});
  const [readOnly, setReadOnly] = useState(false);
  const [escalating, setEscalating] = useState(false);
  const [asNote, setAsNote] = useState(false); // Store Admin only
  const [vendorId, setVendorId] = useState(route.params?.vendorId ?? null);
  // Kwikkart support is seller 0 (also how a support chat opened from a notification is told apart).
  const isSupport = !!route.params?.support || vendorId === 0;
  // The order this chat is about, 0 for the general one. Unknown (null) until an existing chat is read.
  const [orderId, setOrderId] = useState(route.params?.orderId ?? (route.params?.chatId ? null : 0));
  const [orderNumber, setOrderNumber] = useState(null);
  // A seller's thread with their own admin (thread number -1), seen from either side.
  const isSellerThread = !!route.params?.sellerThread || orderId === -1;
  const [tag, setTag] = useState(null);
  const token = useSelector((s) => s.auth.token);
  // A new chat has no id until its first message is sent.
  const [chatId, setChatId] = useState(route.params?.chatId || null);
  const [storeName, setStoreName] = useState(route.params?.storeName || 'Chat');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const errorShown = useRef(false);

  const load = useCallback(() => {
    if (!chatId) {
      // A first message to the admin: there is no earlier chat to look for among the customer chats.
      if (route.params?.sellerThread) {
        setLoading(false);
        return;
      }
      // Opened by seller (e.g. from a contest stall): continue the earlier chat, if there is one.
      chatApi
        .listMine()
        .then((res) => {
          const chat = (res.data || []).find((c) => c.vendor_id === vendorId && (c.thread_order_id || 0) === orderId);
          if (chat) setChatId(chat.chat_id);
          else setLoading(false);
        })
        .catch(() => setLoading(false));
      return;
    }
    const request =
      as === 'admin' ? chatApi.adminOpen(chatId)
      : as === 'seller' ? chatApi.sellerOpen(chatId, route.params?.vendorId)
      : chatApi.open(chatId);
    request
      .then((res) => {
        errorShown.current = false;
        setStoreName((as === 'customer' ? res.data.store_name : res.data.customer_name) || 'Chat');
        setLevel(res.data.level || 0);
        setOptions({
          adminLabel: res.data.admin_label,
          next: res.data.next_level,
          back: res.data.back_levels,
          ownStore: res.data.own_store,
          waiting: res.data.waiting,
        });
        setReadOnly(!!res.data.read_only);
        setVendorId(res.data.vendor_id);
        setOrderId(res.data.thread_order_id || 0);
        setOrderNumber(res.data.order_number);
        setMessages((prev) => merge(prev, res.data.messages || []));
      })
      .catch((e) => {
        // Once per outage, not on every refresh.
        if (!errorShown.current) showToast(e.message);
        errorShown.current = true;
      })
      .finally(() => setLoading(false));
  }, [chatId, vendorId, orderId, as, route.params?.vendorId, route.params?.sellerThread]);

  useFocusEffect(
    useCallback(() => {
      setOpenChat(chatId);
      return () => setOpenChat(null);
    }, [chatId]),
  );

  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(load, REFRESH_MS);
      // Re-reading (rather than appending the payload) also marks the message as read.
      const stop = watchChats(token, (event) => { if (!chatId || event.chat_id === chatId) load(); }, load);
      return () => {
        clearInterval(timer);
        stop();
      };
    }, [load, token, chatId]),
  );

  const send = () => {
    const message = text.trim();
    if (!message || sending) return;
    // Without knowing the order, the message could land in the general chat.
    if (isCustomer && !isSupport && orderId === null) return;
    setSending(true);
    const request =
      as === 'admin' ? (asNote ? chatApi.adminNote : chatApi.adminReply)(chatId, message)
      : as === 'seller' ? chatApi.sellerReply(chatId, vendorId, message)
      : chatApi.send({
          message,
          // From an order, the server takes the seller from the order itself.
          ...(isSupport ? { support: true, tag }
            : isSellerThread ? { seller_thread: true, vendor_id: vendorId }
              : { vendor_id: vendorId, order_id: orderId || undefined }),
          app_platform: Platform.OS === 'ios' ? 'iOS' : 'Android',
        });
    request
      .then((res) => {
        setText('');
        setChatId(res.data.chat_id);
        setMessages((prev) => merge(prev, [res.data.message]));
        if (!isCustomer && !asNote) setOptions((o) => ({ ...o, waiting: false }));
      })
      .catch((e) => {
        showToast(e.message);
        // The server refuses a chat with your own store.
        if (isCustomer && !isSupport && !isSellerThread && e.status === 409) setOptions((o) => ({ ...o, ownStore: true }));
      })
      .finally(() => setSending(false));
  };

  // request: chatApi.escalate (up a level) or chatApi.moveBack (down).
  const moveTo = (request, to) => {
    setEscalating(true);
    request(chatId, to)
      .then((res) => {
        setLevel(res.data.level);
        load();
      })
      .catch((e) => showToast(e.message))
      .finally(() => setEscalating(false));
  };

  const resolve = () => {
    setEscalating(true);
    (as === 'admin' ? chatApi.adminResolve(chatId) : chatApi.sellerResolve(chatId, vendorId))
      .then(() => load())
      .catch((e) => showToast(e.message))
      .finally(() => setEscalating(false));
  };

  const adminLabel = options.adminLabel || 'Store Admin';
  const next = options.next !== undefined ? options.next : level < 2 ? level + 1 : null;
  const back = options.back || [0, 1].slice(0, level);
  const ownStore = isCustomer && !!options.ownStore;

  const renderItem = ({ item }) => {
    if (item.sender === 'system') return <Text style={styles.system}>{item.body.replace('Store Admin', adminLabel)}</Text>;
    const note = item.sender === 'note';
    const mine = item.sender === as || note;
    // With more than one person on the other side, say who wrote each message.
    const who = note || (!mine && (level > 0 || !isCustomer || item.sender !== 'seller')) ? (item.sender === 'admin' ? adminLabel : isSellerThread && item.sender === 'customer' ? 'Seller' : ROLE[item.sender]) : null;
    return (
      <View style={[styles.bubble, mine ? styles.mine : styles.theirs, note && styles.note]}>
        {who ? <Text style={[styles.who, note && styles.noteText]}>{who}</Text> : null}
        <Text style={[styles.body, mine && styles.bodyMine, note && styles.noteText]}>{item.body}</Text>
        <Text style={[styles.time, mine && styles.timeMine, note && styles.noteText]}>{chatTime(item.sent_at)}</Text>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView style={[styles.container, { paddingTop: insets.top }]} behavior="padding">
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Icon name="arrow-back" size={22} color={ECOM.ink} />
        </TouchableOpacity>
        <View style={styles.flex}>
          <Text style={styles.headerTitle} numberOfLines={1}>{storeName}</Text>
          {orderNumber ? <Text style={styles.headerSub}>Order #{orderNumber}</Text> : null}
          {isCustomer && level === 1 ? <Text style={styles.headerSub}>With the {adminLabel}</Text> : null}
          {isCustomer && level === 2 ? <Text style={styles.headerSub}>With Kwikkart Support</Text> : null}
        </View>
      </View>

      {loading ? (
        <ActivityIndicator style={styles.flex} color={ECOM.primary} />
      ) : messages.length ? (
        // Inverted, so the newest message stays at the bottom as they arrive.
        <FlatList
          style={styles.flex}
          inverted
          data={[...messages].reverse()}
          keyExtractor={(m) => String(m.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
        />
      ) : (
        <View style={[styles.flex, styles.hint]}>
          <Text style={styles.hintText}>Send a message to {storeName}.</Text>
        </View>
      )}

      {isSupport ? (
        <View style={styles.tags}>
          {SUPPORT_TAGS.map((t) => (
            <TouchableOpacity
              key={t}
              style={[styles.tag, tag === t && styles.tagOn]}
              onPress={() => setTag(tag === t ? null : t)}
              accessibilityRole="button"
              accessibilityState={{ selected: tag === t }}
            >
              <Text style={[styles.tagText, tag === t && styles.tagTextOn]}>{t}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      {isCustomer && !isSupport && chatId && messages.length ? (
        <View style={styles.levels}>
          {next ? (
            <TouchableOpacity
              style={[styles.pill, styles.nextPill]}
              disabled={escalating}
              onPress={() => moveTo(chatApi.escalate, next)}
              accessibilityRole="button"
            >
              <Icon name="warning-outline" size={16} color={ECOM.primary} />
              <Text style={styles.nextText}>Not Solved? Contact {levelName(next, adminLabel)}</Text>
            </TouchableOpacity>
          ) : null}
          {back.length ? (
            <View style={styles.backRow}>
              {back.map((to) => (
                <TouchableOpacity
                  key={to}
                  style={styles.pill}
                  disabled={escalating}
                  onPress={() => moveTo(chatApi.moveBack, to)}
                  accessibilityRole="button"
                >
                  <Icon name="return-up-back-outline" size={16} color={ECOM.ink} />
                  <Text style={styles.backText}>Back to {levelName(to, adminLabel)}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {!isCustomer && !readOnly && options.waiting ? (
        <TouchableOpacity style={styles.escalate} onPress={resolve} disabled={escalating} accessibilityRole="button">
          <Text style={styles.escalateText}>Mark as resolved</Text>
        </TouchableOpacity>
      ) : null}

      {as === 'admin' && !readOnly ? (
        <TouchableOpacity style={styles.escalate} onPress={() => setAsNote((v) => !v)} accessibilityRole="switch" accessibilityState={{ checked: asNote }}>
          <Text style={styles.escalateText}>
            {asNote ? 'Writing an internal note. Tap to reply to the customer' : 'Add an internal note'}
          </Text>
        </TouchableOpacity>
      ) : null}

      {readOnly ? (
        <Text style={[styles.closed, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          This chat was escalated. You can read it up to that point.
        </Text>
      ) : ownStore ? (
        <View style={{ paddingBottom: Math.max(insets.bottom, 14) }}>
          <Text style={styles.closed}>This is your own store, so there is no seller to chat with.</Text>
          <TouchableOpacity
            style={styles.escalate}
            onPress={() => navigation.push('ChatThread', { support: true, vendorId: 0, storeName: 'Kwikkart Support' })}
            accessibilityRole="button"
          >
            <Text style={styles.escalateText}>Contact Kwikkart Support</Text>
          </TouchableOpacity>
        </View>
      ) : (
      <View style={[styles.inputBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder={asNote ? 'Note (the customer cannot see it)' : 'Type a message'}
          placeholderTextColor="#7D6F70"
          multiline
          maxLength={1000}
        />
        <TouchableOpacity
          style={[styles.send, (!text.trim() || sending) && styles.sendOff]}
          onPress={send}
          disabled={!text.trim() || sending}
          accessibilityLabel="Send message"
        >
          {sending ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Icon name="send" size={18} color="#FFFFFF" />}
        </TouchableOpacity>
      </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: ECOM.bg },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 14, backgroundColor: '#FFFFFF' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: ECOM.ink },
  headerSub: { fontSize: 12, color: ECOM.accentDark },
  who: { fontSize: 11, fontWeight: '700', color: ECOM.accentDark, marginBottom: 2 },
  system: { alignSelf: 'center', fontSize: 12, fontWeight: '600', color: ECOM.accentDark, backgroundColor: ECOM.primarySoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, marginTop: 12, overflow: 'hidden' },
  note: { backgroundColor: '#FFF4CC', borderWidth: 1, borderColor: '#E5C85C' },
  noteText: { color: '#6B5200' },
  escalate: { alignItems: 'center', paddingVertical: 10 },
  escalateText: { fontSize: 13, fontWeight: '700', color: ECOM.primary },
  levels: { alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  backRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, borderRadius: 999, borderWidth: 1, borderColor: '#CDB9BC', backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingVertical: 7 },
  nextPill: { borderColor: ECOM.primary, backgroundColor: ECOM.primarySoft },
  nextText: { fontSize: 13, fontWeight: '700', color: ECOM.primary },
  backText: { fontSize: 13, fontWeight: '600', color: ECOM.ink },
  closed: { textAlign: 'center', fontSize: 13, color: '#7D6F70', paddingHorizontal: 20, paddingTop: 14, backgroundColor: '#FFFFFF' },
  list: { padding: 14 },
  bubble: { maxWidth: '80%', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, marginTop: 8 },
  mine: { alignSelf: 'flex-end', backgroundColor: ECOM.primary, borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderBottomLeftRadius: 4 },
  body: { fontSize: 14, color: ECOM.ink },
  bodyMine: { color: '#FFFFFF' },
  time: { fontSize: 10, color: '#7D6F70', marginTop: 3, alignSelf: 'flex-end' },
  timeMine: { color: '#E6CFD5' },
  hint: { alignItems: 'center', justifyContent: 'center', padding: 24 },
  hintText: { fontSize: 13, color: '#7D6F70', textAlign: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  tag: { borderRadius: 999, borderWidth: 1, borderColor: '#EADFD0', backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 7 },
  tagOn: { backgroundColor: ECOM.primary, borderColor: ECOM.primary },
  tagText: { fontSize: 12, fontWeight: '600', color: ECOM.ink },
  tagTextOn: { color: '#FFFFFF' },
  inputBar: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: 12, paddingTop: 10, backgroundColor: '#FFFFFF' },
  input: {
    flex: 1, maxHeight: 110, minHeight: 44, borderRadius: 22, borderWidth: 1, borderColor: '#EADFD0',
    paddingHorizontal: 16, paddingVertical: 10, fontSize: 14, color: ECOM.ink,
  },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: ECOM.primary, alignItems: 'center', justifyContent: 'center' },
  sendOff: { opacity: 0.45 },
});
