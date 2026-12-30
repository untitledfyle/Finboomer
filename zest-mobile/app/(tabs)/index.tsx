import { useRouter } from 'expo-router';
import {
  ArrowLeftRight,
  Landmark,
  Minus,
  Plus,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AccountModal } from '@/components/AccountModal';
import { AmountText } from '@/components/AmountText';
import { EditTransactionModal } from '@/components/EditTransactionModal';
import { TopBar } from '@/components/TopBar';
import { TransferModal } from '@/components/TransferModal';
import { useApp } from '@/context/AppContext';
import {
  convertCurrency,
  formatShortDate,
  getCurrentMonthYear,
} from '@/lib/currencies';
import { spacing, useTheme } from '@/theme/colors';
import type { Transaction } from '@/types/finance';

export default function OverviewScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const {
    netWorth,
    totalAssets,
    totalLiabilities,
    baseCurrency,
    exchangeRates,
    transactions,
    syncState,
    syncNow,
    getCategoryById,
    setMoneySubTab,
    setWealthSubTab,
  } = useApp();

  const [transferOpen, setTransferOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const monthYear = getCurrentMonthYear();
  const monthStats = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of transactions) {
      if (!tx.date.startsWith(monthYear)) continue;
      if (tx.type === 'transfer' || tx.isInternalTransfer) continue;
      const cat = getCategoryById(tx.categoryId);
      if (cat?.excludedFromTotals) continue;
      const amt = convertCurrency(tx.amount, tx.currency, baseCurrency, exchangeRates);
      if (tx.type === 'income') income += amt;
      else if (tx.type === 'expense') expense += amt;
    }
    return {
      income: Math.round(income * 100) / 100,
      expense: Math.round(expense * 100) / 100,
      net: Math.round((income - expense) * 100) / 100,
    };
  }, [baseCurrency, exchangeRates, getCategoryById, monthYear, transactions]);

  const recentTransactions = transactions.slice(0, 5);
  const totalSum = totalAssets + totalLiabilities;
  const assetPct = totalSum > 0 ? Math.round((totalAssets / totalSum) * 100) : 100;
  const liabPct = totalSum > 0 ? 100 - assetPct : 0;

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={['top']}
    >
      <TopBar title="Overview" />

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={syncState === 'syncing'}
            onRefresh={() => {
              void syncNow();
            }}
            tintColor={colors.primary}
          />
        }
      >
        {/* Net Worth Card */}
        <Pressable
          onPress={() => {
            setWealthSubTab('assets');
            router.push('/(tabs)/wealth');
          }}
          style={({ pressed }) => [
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              opacity: pressed ? 0.92 : 1,
            },
          ]}
        >
          <Text style={[styles.cardLabel, { color: colors.textMuted }]}>
            Net Worth
          </Text>
          <AmountText
            amount={netWorth}
            currency={baseCurrency}
            style={[styles.netWorthValue, { color: colors.text }]}
          />
        </Pressable>

        {/* Quick Add 4-Tile Row */}
        <View style={styles.quickGrid}>
          {[
            {
              label: 'Expense',
              icon: <Minus size={18} color={colors.expense} strokeWidth={2.4} />,
              bg: colors.expenseSoft,
              onPress: () => router.push('/add-expense'),
            },
            {
              label: 'Income',
              icon: <Plus size={18} color={colors.income} strokeWidth={2.4} />,
              bg: colors.incomeSoft,
              onPress: () => router.push('/add-income'),
            },
            {
              label: 'Transfer',
              icon: (
                <ArrowLeftRight size={17} color={colors.primary} strokeWidth={2.2} />
              ),
              bg: colors.primarySoft,
              onPress: () => setTransferOpen(true),
            },
            {
              label: 'Accounts',
              icon: <Landmark size={17} color={colors.amber} strokeWidth={2.1} />,
              bg: colors.amberSoft,
              onPress: () => setAccountOpen(true),
            },
          ].map((tile) => (
            <Pressable
              key={tile.label}
              onPress={tile.onPress}
              style={({ pressed }) => [
                styles.quickTile,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <View style={[styles.quickIcon, { backgroundColor: tile.bg }]}>
                {tile.icon}
              </View>
              <Text style={[styles.quickLabel, { color: colors.text }]}>
                {tile.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* This Month Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              This Month
            </Text>
            <Pressable
              onPress={() => {
                setMoneySubTab('insights');
                router.push('/(tabs)/money');
              }}
              hitSlop={8}
            >
              <Text style={[styles.link, { color: colors.primary }]}>
                Insights →
              </Text>
            </Pressable>
          </View>

          <View style={styles.monthRow}>
            <View style={styles.monthCol}>
              <Text style={[styles.monthTag, { color: colors.textSubtle }]}>IN</Text>
              <AmountText
                amount={monthStats.income}
                currency={baseCurrency}
                hideDecimalsIfWhole
                style={[styles.monthVal, { color: colors.income }]}
              />
            </View>
            <View style={styles.monthCol}>
              <Text style={[styles.monthTag, { color: colors.textSubtle }]}>OUT</Text>
              <AmountText
                amount={monthStats.expense}
                currency={baseCurrency}
                hideDecimalsIfWhole
                style={[styles.monthVal, { color: colors.expense }]}
              />
            </View>
            <View style={styles.monthCol}>
              <Text style={[styles.monthTag, { color: colors.textSubtle }]}>
                {monthStats.net >= 0 ? 'NET' : 'OVER'}
              </Text>
              <AmountText
                amount={monthStats.net}
                currency={baseCurrency}
                showSign
                hideDecimalsIfWhole
                style={[
                  styles.monthVal,
                  { color: monthStats.net >= 0 ? colors.income : colors.expense },
                ]}
              />
            </View>
          </View>

          <Pressable
            onPress={() => {
              setMoneySubTab('budget');
              router.push('/(tabs)/money');
            }}
            style={[styles.inlineCta, { borderTopColor: colors.border }]}
          >
            <Text style={[styles.link, { color: colors.primary }]}>
              Set a budget →
            </Text>
          </Pressable>
        </View>

        {/* Recent Activity Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Recent Activity
            </Text>
            <Pressable
              onPress={() => {
                setMoneySubTab('transactions');
                router.push('/(tabs)/money');
              }}
              hitSlop={8}
            >
              <Text style={[styles.link, { color: colors.primary }]}>All →</Text>
            </Pressable>
          </View>

          {recentTransactions.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              No transactions yet. Tap + to add your first entry.
            </Text>
          ) : (
            <View>
              {recentTransactions.map((tx, idx) => {
                const cat = getCategoryById(tx.categoryId);
                const isTransfer = tx.type === 'transfer';
                const isIncome = tx.type === 'income';
                const amountColor = isTransfer
                  ? colors.textMuted
                  : isIncome
                  ? colors.income
                  : colors.expense;

                return (
                  <Pressable
                    key={tx.id}
                    onPress={() => setEditingTx(tx)}
                    style={({ pressed }) => [
                      styles.txRow,
                      idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <View style={styles.txLeft}>
                      <Text
                        style={[styles.txTitle, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {isTransfer ? tx.description : cat?.name ?? tx.description}
                      </Text>
                      <Text style={[styles.txMeta, { color: colors.textSubtle }]}>
                        {formatShortDate(tx.date)}
                        {tx.pendingSync ? ' · Pending' : ''}
                      </Text>
                    </View>
                    <AmountText
                      amount={isTransfer ? tx.amount : isIncome ? tx.amount : -tx.amount}
                      currency={tx.currency}
                      showSign={!isTransfer}
                      style={[styles.txAmount, { color: amountColor }]}
                    />
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {/* Wealth Summary Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Wealth Summary
            </Text>
            <Pressable
              onPress={() => router.push('/(tabs)/accounts')}
              hitSlop={8}
            >
              <Text style={[styles.link, { color: colors.primary }]}>
                Accounts →
              </Text>
            </Pressable>
          </View>

          <View style={[styles.barTrack, { backgroundColor: colors.surfaceMuted }]}>
            <View
              style={[
                styles.barFill,
                { width: `${assetPct}%`, backgroundColor: colors.income },
              ]}
            />
            {liabPct > 0 ? (
              <View
                style={[
                  styles.barFill,
                  { width: `${liabPct}%`, backgroundColor: colors.expense },
                ]}
              />
            ) : null}
          </View>

          <View style={styles.summarySplit}>
            <Pressable
              onPress={() => {
                setWealthSubTab('assets');
                router.push('/(tabs)/wealth');
              }}
              style={[
                styles.splitBox,
                {
                  backgroundColor: colors.incomeSoft,
                  borderColor: colors.incomeBorder,
                },
              ]}
            >
              <Text style={[styles.splitLabel, { color: colors.income }]}>
                Assets ({assetPct}%)
              </Text>
              <AmountText
                amount={totalAssets}
                currency={baseCurrency}
                hideDecimalsIfWhole
                style={[styles.splitValue, { color: colors.text }]}
              />
              <Text style={[styles.splitLink, { color: colors.income }]}>
                All assets →
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setWealthSubTab('liabilities');
                router.push('/(tabs)/wealth');
              }}
              style={[
                styles.splitBox,
                {
                  backgroundColor: colors.expenseSoft,
                  borderColor: colors.expenseBorder,
                },
              ]}
            >
              <Text style={[styles.splitLabel, { color: colors.expense }]}>
                Liabilities ({liabPct}%)
              </Text>
              <AmountText
                amount={totalLiabilities}
                currency={baseCurrency}
                hideDecimalsIfWhole
                style={[styles.splitValue, { color: colors.text }]}
              />
              <Text style={[styles.splitLink, { color: colors.expense }]}>
                All liabilities →
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      <TransferModal
        visible={transferOpen}
        onClose={() => setTransferOpen(false)}
      />
      <AccountModal
        visible={accountOpen}
        onClose={() => setAccountOpen(false)}
      />
      <EditTransactionModal
        transaction={editingTx}
        onClose={() => setEditingTx(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: {
    paddingHorizontal: spacing.screenX,
    paddingTop: 4,
    paddingBottom: 100,
    gap: spacing.cardGap,
  },
  card: {
    borderRadius: spacing.radius,
    borderWidth: 1,
    padding: spacing.cardPad,
    gap: 12,
  },
  cardLabel: { fontSize: 13, fontWeight: '500' },
  netWorthValue: {
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -0.8,
  },
  quickGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  quickTile: {
    flex: 1,
    borderRadius: spacing.radiusSm,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 6,
  },
  quickIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  link: { fontSize: 13, fontWeight: '600' },
  monthRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  monthCol: { flex: 1, gap: 4 },
  monthTag: { fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
  monthVal: { fontSize: 15, fontWeight: '700' },
  inlineCta: {
    borderTopWidth: 1,
    paddingTop: 10,
  },
  emptyText: { fontSize: 13, paddingVertical: 6 },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    gap: 10,
  },
  txLeft: { flex: 1, gap: 2 },
  txTitle: { fontSize: 14, fontWeight: '600' },
  txMeta: { fontSize: 12 },
  txAmount: { fontSize: 14, fontWeight: '700' },
  barTrack: {
    height: 8,
    borderRadius: 99,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  barFill: { height: '100%' },
  summarySplit: { flexDirection: 'row', gap: 10 },
  splitBox: {
    flex: 1,
    borderRadius: spacing.radiusSm,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  splitLabel: { fontSize: 12, fontWeight: '600' },
  splitValue: { fontSize: 16, fontWeight: '700' },
  splitLink: { fontSize: 11, fontWeight: '600', marginTop: 2 },
});
