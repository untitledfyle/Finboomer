import { ChevronLeft, ChevronRight, Plus, Search, X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmountText } from '@/components/AmountText';
import { EditTransactionModal } from '@/components/EditTransactionModal';
import { SheetModal } from '@/components/SheetModal';
import { TopBar } from '@/components/TopBar';
import { useApp } from '@/context/AppContext';
import {
  convertCurrency,
  formatMonthLabel,
  formatShortDate,
  getCurrentMonthYear,
  sanitizeDecimalInput,
  shiftMonth,
} from '@/lib/currencies';
import { spacing, useTheme } from '@/theme/colors';
import type { BudgetItem, Transaction, TransactionType } from '@/types/finance';

type TxFilter = 'expense' | 'income' | 'transfer' | 'all';

export default function MoneyScreen() {
  const { colors } = useTheme();
  const {
    moneySubTab,
    setMoneySubTab,
    transactions,
    accounts,
    categories,
    budgets,
    baseCurrency,
    exchangeRates,
    getCategoryById,
    saveBudget,
    deleteBudget,
  } = useApp();

  const [monthYear, setMonthYear] = useState(getCurrentMonthYear());
  const [filter, setFilter] = useState<TxFilter>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<BudgetItem | null>(null);
  const [budgetCatId, setBudgetCatId] = useState<string>('');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [budgetError, setBudgetError] = useState<string | null>(null);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories]
  );

  const monthTransactions = useMemo(
    () => transactions.filter((t) => t.date.startsWith(monthYear)),
    [monthYear, transactions]
  );

  const baseFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthTransactions.filter((tx) => {
      if (filter !== 'all' && tx.type !== filter) return false;
      if (accountFilter !== 'all') {
        const match =
          tx.accountId === accountFilter ||
          tx.fromAccountId === accountFilter ||
          tx.toAccountId === accountFilter;
        if (!match) return false;
      }
      if (q) {
        const catName = getCategoryById(tx.categoryId)?.name?.toLowerCase() ?? '';
        const desc = tx.description.toLowerCase();
        const note = tx.notes?.toLowerCase() ?? '';
        if (!catName.includes(q) && !desc.includes(q) && !note.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [accountFilter, filter, getCategoryById, monthTransactions, searchQuery]);

  const categorySummary = useMemo(() => {
    const map: Record<string, { id: string; name: string; total: number }> = {};
    for (const tx of baseFiltered) {
      if (tx.type === 'transfer' || !tx.categoryId) continue;
      const name = getCategoryById(tx.categoryId)?.name ?? 'Other';
      const val = convertCurrency(tx.amount, tx.currency, baseCurrency, exchangeRates);
      if (!map[tx.categoryId]) {
        map[tx.categoryId] = { id: tx.categoryId, name, total: 0 };
      }
      map[tx.categoryId].total += val;
    }
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [baseCurrency, baseFiltered, exchangeRates, getCategoryById]);

  const visibleTransactions = useMemo(() => {
    if (!categoryFilter) return baseFiltered;
    return baseFiltered.filter((tx) => tx.categoryId === categoryFilter);
  }, [baseFiltered, categoryFilter]);

  const monthBudgets = useMemo(
    () => budgets.filter((b) => b.monthYear === monthYear),
    [budgets, monthYear]
  );

  const spentByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tx of monthTransactions) {
      if (tx.type !== 'expense' || tx.isInternalTransfer || !tx.categoryId) continue;
      const cat = getCategoryById(tx.categoryId);
      if (cat?.excludedFromTotals) continue;
      map[tx.categoryId] =
        (map[tx.categoryId] ?? 0) +
        convertCurrency(tx.amount, tx.currency, baseCurrency, exchangeRates);
    }
    return map;
  }, [baseCurrency, exchangeRates, getCategoryById, monthTransactions]);

  const monthTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of monthTransactions) {
      if (tx.type === 'transfer' || tx.isInternalTransfer) continue;
      const cat = getCategoryById(tx.categoryId);
      if (cat?.excludedFromTotals) continue;
      const amt = convertCurrency(tx.amount, tx.currency, baseCurrency, exchangeRates);
      if (tx.type === 'income') income += amt;
      else if (tx.type === 'expense') expense += amt;
    }
    return { income, expense };
  }, [baseCurrency, exchangeRates, getCategoryById, monthTransactions]);

  const rankedExpenses = useMemo(() => {
    return Object.entries(spentByCategory)
      .map(([id, total]) => ({
        id,
        name: getCategoryById(id)?.name ?? 'Other',
        total,
        pct: monthTotals.expense > 0 ? (total / monthTotals.expense) * 100 : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [getCategoryById, monthTotals.expense, spentByCategory]);

  const openNewBudget = () => {
    setEditingBudget(null);
    setBudgetCatId(expenseCategories[0]?.id ?? '');
    setBudgetAmount('');
    setBudgetError(null);
    setBudgetModalOpen(true);
  };

  const openEditBudget = (b: BudgetItem) => {
    setEditingBudget(b);
    setBudgetCatId(b.categoryId);
    setBudgetAmount(String(b.plannedAmount));
    setBudgetError(null);
    setBudgetModalOpen(true);
  };

  const handleSaveBudget = async () => {
    const amount = Number.parseFloat(budgetAmount) || 0;
    if (!budgetCatId || amount <= 0) {
      setBudgetError('Choose a category and enter a limit greater than 0.');
      return;
    }
    const duplicate = monthBudgets.some(
      (b) => b.categoryId === budgetCatId && b.id !== editingBudget?.id
    );
    if (duplicate) {
      setBudgetError('This category already has a budget this month. Tap that budget to edit it.');
      return;
    }
    await saveBudget({
      id: editingBudget?.id,
      monthYear,
      categoryId: budgetCatId,
      plannedAmount: amount,
    });
    setBudgetModalOpen(false);
  };

  const handleDeleteBudget = () => {
    if (!editingBudget) return;
    Alert.alert('Delete budget', 'Remove this category budget?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteBudget(editingBudget.id);
          setBudgetModalOpen(false);
        },
      },
    ]);
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={['top']}
    >
      <TopBar
        title="Money"
        rightExtra={
          moneySubTab === 'transactions' ? (
            <Pressable
              onPress={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) setSearchQuery('');
              }}
              style={[
                styles.iconBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {searchOpen ? (
                <X size={16} color={colors.textMuted} />
              ) : (
                <Search size={16} color={colors.textMuted} />
              )}
            </Pressable>
          ) : moneySubTab === 'budget' ? (
            <Pressable
              onPress={openNewBudget}
              style={[
                styles.iconBtn,
                { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
              ]}
            >
              <Plus size={16} color={colors.primary} strokeWidth={2.4} />
            </Pressable>
          ) : null
        }
      />

      {/* Top underline sub-tabs */}
      <View style={[styles.tabRow, { borderBottomColor: colors.border }]}>
        {(['transactions', 'budget', 'insights'] as const).map((tab) => {
          const active = moneySubTab === tab;
          return (
            <Pressable
              key={tab}
              onPress={() => setMoneySubTab(tab)}
              style={[
                styles.subTab,
                active && { borderBottomColor: colors.primary, borderBottomWidth: 2 },
              ]}
            >
              <Text
                style={[
                  styles.subTabText,
                  { color: active ? colors.primary : colors.textMuted },
                ]}
              >
                {tab === 'transactions' ? 'Transactions' : tab === 'budget' ? 'Budget' : 'Insights'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Month selector */}
        <View
          style={[
            styles.monthNav,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Pressable onPress={() => setMonthYear((m) => shiftMonth(m, -1))} hitSlop={10}>
            <ChevronLeft size={18} color={colors.textMuted} />
          </Pressable>
          <Text style={[styles.monthLabel, { color: colors.text }]}>
            {formatMonthLabel(monthYear)}
          </Text>
          <Pressable onPress={() => setMonthYear((m) => shiftMonth(m, 1))} hitSlop={10}>
            <ChevronRight size={18} color={colors.textMuted} />
          </Pressable>
        </View>

        {moneySubTab === 'transactions' ? (
          <>
            {searchOpen ? (
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search title, category, or note..."
                placeholderTextColor={colors.textSubtle}
                autoFocus
                style={[
                  styles.searchInput,
                  { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
                ]}
              />
            ) : null}

            {/* Type filter pills */}
            <View
              style={[
                styles.segment,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {(['expense', 'income', 'transfer', 'all'] as TxFilter[]).map((item) => {
                const active = filter === item;
                return (
                  <Pressable
                    key={item}
                    onPress={() => {
                      setFilter(item);
                      setCategoryFilter(null);
                    }}
                    style={[
                      styles.segBtn,
                      active && { backgroundColor: colors.primarySoft },
                    ]}
                  >
                    <Text
                      style={[
                        styles.segText,
                        { color: active ? colors.primary : colors.textMuted },
                      ]}
                    >
                      {item[0].toUpperCase() + item.slice(1)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Account filter chips */}
            {accounts.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                <Pressable
                  onPress={() => setAccountFilter('all')}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: accountFilter === 'all' ? colors.primarySoft : colors.surface,
                      borderColor: accountFilter === 'all' ? colors.primaryBorder : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: accountFilter === 'all' ? colors.primary : colors.textMuted },
                    ]}
                  >
                    All accounts
                  </Text>
                </Pressable>
                {accounts.map((acc) => {
                  const active = accountFilter === acc.id;
                  return (
                    <Pressable
                      key={acc.id}
                      onPress={() => setAccountFilter(acc.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primarySoft : colors.surface,
                          borderColor: active ? colors.primaryBorder : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? colors.primary : colors.textMuted },
                        ]}
                      >
                        {acc.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            {/* Dynamic Category Summary Pills */}
            {categorySummary.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                {categorySummary.map((c) => {
                  const active = categoryFilter === c.id;
                  return (
                    <Pressable
                      key={c.id}
                      onPress={() => setCategoryFilter(active ? null : c.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.amberSoft : colors.surface,
                          borderColor: active ? colors.amber : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? colors.amber : colors.text },
                        ]}
                      >
                        {c.name} ·{' '}
                        <AmountText amount={Math.round(c.total)} currency={baseCurrency} hideDecimalsIfWhole />
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            {/* Transaction list */}
            {visibleTransactions.length === 0 ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  No matching transactions.
                </Text>
              </View>
            ) : (
              <View
                style={[
                  styles.listCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                {visibleTransactions.map((tx, idx) => {
                  const cat = getCategoryById(tx.categoryId);
                  const isTransfer = tx.type === 'transfer';
                  const isIncome = tx.type === 'income';
                  const color = isTransfer
                    ? colors.textMuted
                    : isIncome
                    ? colors.income
                    : colors.expense;

                  return (
                    <Pressable
                      key={tx.id}
                      onPress={() => setEditingTx(tx)}
                      style={[
                        styles.row,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                      ]}
                    >
                      <View style={styles.rowLeft}>
                        <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={1}>
                          {isTransfer ? tx.description : cat?.name ?? tx.description}
                        </Text>
                        <Text style={[styles.rowMeta, { color: colors.textSubtle }]} numberOfLines={1}>
                          {formatShortDate(tx.date)}
                          {tx.notes ? ` · ${tx.notes}` : ''}
                          {tx.pendingSync ? ' · Pending' : ''}
                        </Text>
                      </View>
                      <AmountText
                        amount={isTransfer ? tx.amount : isIncome ? tx.amount : -tx.amount}
                        currency={tx.currency}
                        showSign={!isTransfer}
                        style={[styles.rowAmount, { color }]}
                      />
                    </Pressable>
                  );
                })}
              </View>
            )}
          </>
        ) : null}

        {moneySubTab === 'budget' ? (
          <>
            <Pressable
              onPress={openNewBudget}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={[styles.primaryBtnText, { color: colors.primaryForeground }]}>
                + Set Budget
              </Text>
            </Pressable>

            {monthBudgets.length === 0 ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  No budgets set for this month.
                </Text>
              </View>
            ) : (
              monthBudgets.map((b) => {
                const cat = getCategoryById(b.categoryId);
                const spent = spentByCategory[b.categoryId] ?? 0;
                const over = spent > b.plannedAmount;
                const pct = b.plannedAmount > 0 ? Math.min(100, (spent / b.plannedAmount) * 100) : 0;

                return (
                  <Pressable
                    key={b.id}
                    onPress={() => openEditBudget(b)}
                    style={[
                      styles.card,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.budgetTop}>
                      <Text style={[styles.rowTitle, { color: colors.text }]}>
                        {cat?.name ?? 'Category'}
                      </Text>
                      <AmountText
                        amount={spent}
                        currency={baseCurrency}
                        hideDecimalsIfWhole
                        style={[
                          styles.rowAmount,
                          { color: over ? colors.expense : colors.income },
                        ]}
                      />
                    </View>
                    <View style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
                      <View
                        style={[
                          styles.fill,
                          {
                            width: `${pct}%`,
                            backgroundColor: over ? colors.expense : colors.income,
                          },
                        ]}
                      />
                    </View>
                    <Text style={[styles.rowMeta, { color: colors.textSubtle }]}>
                      of{' '}
                      <AmountText amount={b.plannedAmount} currency={baseCurrency} hideDecimalsIfWhole />
                    </Text>
                  </Pressable>
                );
              })
            )}
          </>
        ) : null}

        {moneySubTab === 'insights' ? (
          <>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                IN vs OUT
              </Text>
              <View style={styles.inOutRow}>
                <View style={styles.inOutCol}>
                  <Text style={[styles.rowMeta, { color: colors.textSubtle }]}>Income</Text>
                  <AmountText
                    amount={monthTotals.income}
                    currency={baseCurrency}
                    hideDecimalsIfWhole
                    style={[styles.inOutVal, { color: colors.income }]}
                  />
                </View>
                <View style={styles.inOutCol}>
                  <Text style={[styles.rowMeta, { color: colors.textSubtle }]}>Expense</Text>
                  <AmountText
                    amount={monthTotals.expense}
                    currency={baseCurrency}
                    hideDecimalsIfWhole
                    style={[styles.inOutVal, { color: colors.expense }]}
                  />
                </View>
              </View>
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                Spending by Category
              </Text>
              {rankedExpenses.length === 0 ? (
                <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                  No expenses recorded for this month.
                </Text>
              ) : (
                rankedExpenses.map((row) => (
                  <View key={row.id} style={styles.insightRow}>
                    <View style={styles.budgetTop}>
                      <Text style={[styles.rowTitle, { color: colors.text }]}>
                        {row.name}
                      </Text>
                      <AmountText
                        amount={row.total}
                        currency={baseCurrency}
                        hideDecimalsIfWhole
                        style={[styles.rowAmount, { color: colors.text }]}
                      />
                    </View>
                    <View style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
                      <View
                        style={[
                          styles.fill,
                          { width: `${Math.min(100, row.pct)}%`, backgroundColor: colors.expense },
                        ]}
                      />
                    </View>
                  </View>
                ))
              )}
            </View>
          </>
        ) : null}
      </ScrollView>

      <EditTransactionModal
        transaction={editingTx}
        onClose={() => setEditingTx(null)}
      />

      <SheetModal
        visible={budgetModalOpen}
        title={editingBudget ? 'Edit Budget' : 'Set Budget'}
        onClose={() => setBudgetModalOpen(false)}
      >
        <View style={styles.modalBody}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {expenseCategories.map((c) => {
              const active = budgetCatId === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setBudgetCatId(c.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primarySoft : colors.background,
                      borderColor: active ? colors.primaryBorder : colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: active ? colors.primary : colors.text }]}>
                    {c.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <TextInput
            value={budgetAmount}
            onChangeText={(t) => setBudgetAmount(sanitizeDecimalInput(t))}
            placeholder={`Monthly limit (${baseCurrency})`}
            placeholderTextColor={colors.textSubtle}
            keyboardType="decimal-pad"
            style={[
              styles.searchInput,
              { backgroundColor: colors.background, borderColor: colors.border, color: colors.text },
            ]}
          />

          {budgetError ? (
            <Text style={[styles.rowMeta, { color: colors.expense }]}>{budgetError}</Text>
          ) : null}

          <Pressable
            onPress={() => void handleSaveBudget()}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={[styles.primaryBtnText, { color: colors.primaryForeground }]}>
              Save Budget
            </Text>
          </Pressable>

          {editingBudget ? (
            <Pressable onPress={handleDeleteBudget} style={styles.deleteBtn}>
              <Text style={[styles.deleteText, { color: colors.expense }]}>
                Delete Budget
              </Text>
            </Pressable>
          ) : null}
        </View>
      </SheetModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 99,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.screenX,
    borderBottomWidth: 1,
  },
  subTab: { flex: 1, alignItems: 'center', paddingVertical: 10 },
  subTabText: { fontSize: 13, fontWeight: '600' },
  container: {
    paddingHorizontal: spacing.screenX,
    paddingTop: 12,
    paddingBottom: 100,
    gap: 12,
  },
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: spacing.radiusSm,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  monthLabel: { fontSize: 14, fontWeight: '600' },
  searchInput: {
    borderWidth: 1,
    borderRadius: spacing.radiusSm,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
  },
  segment: {
    flexDirection: 'row',
    borderRadius: spacing.radiusSm,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  segText: { fontSize: 12, fontWeight: '600' },
  chips: { gap: 8 },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: spacing.radiusPill,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  card: {
    borderRadius: spacing.radius,
    borderWidth: 1,
    padding: spacing.cardPad,
    gap: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  listCard: {
    borderRadius: spacing.radius,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    gap: 10,
  },
  rowLeft: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 14, fontWeight: '600' },
  rowMeta: { fontSize: 12 },
  rowAmount: { fontSize: 14, fontWeight: '700' },
  emptyText: { fontSize: 13, textAlign: 'center', paddingVertical: 8 },
  primaryBtn: {
    borderRadius: spacing.radiusSm,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: { fontSize: 14, fontWeight: '700' },
  budgetTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  track: { height: 7, borderRadius: 99, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 99 },
  inOutRow: { flexDirection: 'row', gap: 16 },
  inOutCol: { flex: 1, gap: 4 },
  inOutVal: { fontSize: 20, fontWeight: '700' },
  insightRow: { gap: 6, marginTop: 4 },
  modalBody: { gap: 14, paddingTop: 6, paddingBottom: 10 },
  deleteBtn: { alignItems: 'center', paddingVertical: 8 },
  deleteText: { fontSize: 14, fontWeight: '600' },
});
