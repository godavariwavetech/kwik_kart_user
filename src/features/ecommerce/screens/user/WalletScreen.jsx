import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, StatusBar, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import PremiumEmpty from '../../../../components/ui/PremiumEmpty';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { showToast } from '../../toast';
import * as ecommerceApi from '../../../../api/endpoints/ecommerce';
import { ECOM } from '../../palette';
import { fmtMoney } from '../../orderQty';

// Super Mart wallet coins (2026-10-22): balance + transaction history. Coins are credited when a
// store cuts an order the buyer already paid for (or returns coins of a cancelled order) and can
// be used at checkout with any store. Read-only; GET /ecommerce/wallet.
const COLORS = {
  primary: ECOM.primary,
  textDark: '#641E32',
  textGray: '#7D6F70',
  borderColor: '#EADFD0',
  credit: ECOM.primary,
  debit: '#B3402F',
};

const SOURCE_LABEL = {
  order_modification: 'Order updated by the store',
  order_cancel_coins: 'Coins returned (order cancelled)',
  checkout_redeem: 'Used at checkout',
};

export default function WalletScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [wallet, setWallet] = useState(null);

  useFocusEffect(
    useCallback(() => {
      ecommerceApi
        .getWallet()
        .then((res) => setWallet(res.data))
        .catch((e) => showToast(e.message));
    }, []),
  );

  const renderTxn = ({ item }) => {
    const credit = item.txn_type === 1;
    return (
      <View style={styles.txnRow}>
        <View style={[styles.txnIcon, credit ? styles.txnIconCredit : styles.txnIconDebit]}>
          <MaterialCommunityIcons
            name={credit ? 'arrow-down-bold' : 'arrow-up-bold'}
            size={16}
            color={credit ? COLORS.credit : COLORS.debit}
          />
        </View>
        <View style={styles.txnBody}>
          <Text style={styles.txnTitle}>{SOURCE_LABEL[item.source] || item.source}</Text>
          {item.order_number ? <Text style={styles.txnMeta}>Order #{item.order_number}</Text> : null}
          <Text style={styles.txnMeta}>{new Date(item.i_ts).toLocaleString()}</Text>
        </View>
        <View style={styles.txnRight}>
          <Text style={[styles.txnCoins, { color: credit ? COLORS.credit : COLORS.debit }]}>
            {credit ? '+' : '-'}{Number(item.coins).toFixed(2)}
          </Text>
          <Text style={styles.txnMeta}>{fmtMoney(item.amount)}</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <TouchableOpacity style={styles.backButton} activeOpacity={0.8} onPress={() => navigation?.goBack()}>
          <Icon name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Wallet</Text>
      </View>

      {!wallet ? (
        <ActivityIndicator style={styles.loader} color={COLORS.primary} />
      ) : (
        <FlatList
          data={wallet.transactions}
          keyExtractor={(t) => String(t.id)}
          renderItem={renderTxn}
          contentContainerStyle={[styles.list, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}
          ListHeaderComponent={
            <View style={styles.balanceCard}>
              <Text style={styles.balanceLabel}>Coin balance</Text>
              <Text style={styles.balanceCoins}>{Number(wallet.balance_coins).toFixed(2)}</Text>
              <Text style={styles.balanceValue}>
                Worth {fmtMoney(wallet.balance_amount)} · 1 coin = {fmtMoney(wallet.coin_value)}
              </Text>
              <Text style={styles.balanceHint}>Use your coins at checkout on your next order, from any store.</Text>
            </View>
          }
          ListEmptyComponent={<PremiumEmpty icon="wallet-outline" title="No transactions yet" text="Coins you earn and spend will show up here." />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4ECDF' },
  header: {
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  backButton: { marginRight: 12 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#FFFFFF' },
  loader: { marginTop: 40 },
  balanceCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.borderColor,
    padding: 16,
    marginBottom: 16,
    alignItems: 'center',
  },
  balanceLabel: { fontSize: 12, color: COLORS.textGray },
  balanceCoins: { fontSize: 32, fontWeight: '700', color: COLORS.primary, marginTop: 4 },
  balanceValue: { fontSize: 13, fontWeight: '600', color: COLORS.textDark, marginTop: 2 },
  balanceHint: { fontSize: 11, color: COLORS.textGray, marginTop: 8, textAlign: 'center' },
  txnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderColor,
  },
  list: { padding: 16 },
  txnIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  txnIconCredit: { backgroundColor: 'rgba(100, 30, 50, 0.12)' },
  txnIconDebit: { backgroundColor: 'rgba(220,38,38,0.1)' },
  txnBody: { flex: 1 },
  txnTitle: { fontSize: 13, fontWeight: '600', color: COLORS.textDark },
  txnMeta: { fontSize: 11, color: COLORS.textGray, marginTop: 2 },
  txnRight: { alignItems: 'flex-end' },
  txnCoins: { fontSize: 15, fontWeight: '700' },
  empty: { textAlign: 'center', color: COLORS.textGray, marginTop: 24 },
});
