import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AmountText } from '@/components/AmountText';
import { useApp } from '@/context/AppContext';
import {
  convertCurrency,
  formatMonthLabel,
  getCurrentMonthYear,
  shiftMonth,
} from '@/lib/currencies';
import { colors, spacing } from '@/theme/colors';

export default function BudgetsScreen() {
  const { budgets, transactions, baseCurrency, exchangeRates, getCategoryById } =
    useApp();
  const [monthYear, setMonthYear] = useState(getCurrentMonthYear());

  const monthBudgets = useMemo(
    () => budgets.filter((b) => b.monthYear === monthYear),
    [budgets, monthYear]
  );

  const spentByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tx of transactions) {
      if (tx.type !== 'expense' || !tx.date.startsWith(monthYear)) continue;
      const cat = getCategoryById(tx.categoryId);
      if (cat?.excludedFromTotals) continue;
      const key = tx.categoryId ?? 'uncategorized';
      map[key] =
        (map[key] ?? 0) +
        convertCurrency(tx.amount, tx.currency, baseCurrency, exchangeRates);
    }
    return map;
  }, [baseCurrency, exchangeRates, getCategoryById, monthYear, transactions]);

  const totalPlanned = monthBudgets.reduce((sum, b) => sum + b.plannedAmount, 0);
  const totalSpent = Object.values(spentByCategory).reduce((sum, v) => sum + v, 0);
  const overallRatio = totalPlanned > 0 ? Math.min(1, totalSpent / totalPlanned) : 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Budgets</Text>
          <View style={styles.monthNav}>
            <Pressable
              onPress={() => setMonthYear((m) => shiftMonth(m, -1))}
              hitSlop={10}
            >
              <ChevronLeft size={18} color={colors.textMuted} />
            </Pressable>
            <Text style={styles.monthLabel}>{formatMonthLabel(monthYear)}</Text>
            <Pressable
              onPress={() => setMonthYear((m) => shiftMonth(m, 1))}
              hitSlop={10}
            >
              <ChevronRight size={18} color={colors.textMuted} />
            </Pressable>
          </View>
        </View>

        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Spent this month</Text>
          <AmountText
            amount={totalSpent}
            currency={baseCurrency}
            style={styles.summaryValue}
          />
          {totalPlanned > 0 ? (
            <>
              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${Math.round(overallRatio * 100)}%`,
                      backgroundColor:
                        totalSpent > totalPlanned ? colors.expense : colors.primary,
                    },
                  ]}
                />
              </View>
              <Text style={styles.summaryMeta}>
                {Math.round((totalSpent / totalPlanned) * 100)}% of{' '}
                {baseCurrency === 'INR' ? '₹' : `${baseCurrency} `}
                {totalPlanned.toFixed(0)} planned
              </Text>
            </>
          ) : null}
        </View>

        {monthBudgets.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No budgets set for this month</Text>
            <Text style={styles.emptySub}>
              Budgets configured in the Zest web app will sync here automatically.
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {monthBudgets.map((b) => {
              const cat = getCategoryById(b.categoryId);
              const spent = spentByCategory[b.categoryId] ?? 0;
              const ratio = b.plannedAmount > 0 ? Math.min(1, spent / b.plannedAmount) : 0;
              const over = spent > b.plannedAmount;

              return (
                <View key={b.id} style={styles.budgetCard}>
                  <View style={styles.budgetTop}>
                    <Text style={styles.budgetName}>{cat?.name ?? 'Category'}</Text>
                    <AmountText
                      amount={spent}
                      currency={baseCurrency}
                      style={[
                        styles.budgetSpent,
                        over && { color: colors.expense },
                      ]}
                    />
                  </View>
                  <View style={styles.track}>
                    <View
                      style={[
                        styles.fill,
                        {
                          width: `${Math.round(ratio * 100)}%`,
                          backgroundColor: over ? colors.expense : colors.income,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.budgetMeta}>
                    of {baseCurrency === 'INR' ? '₹' : `${baseCurrency} `}
                    {b.plannedAmount.toFixed(2)}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    paddingHorizontal: spacing.screenX,
    paddingTop: 12,
    paddingBottom: 32,
    gap: spacing.cardGap,
  },
  header: {
    gap: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: -0.4,
  },
  monthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: spacing.radiusSm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  monthLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  summaryCard: {
    backgroundColor: colors.surface,
    borderRadius: spacing.radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    gap: 10,
  },
  summaryLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.textMuted,
  },
  summaryValue: {
    fontSize: 30,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: -0.6,
  },
  summaryMeta: {
    fontSize: 12,
    color: colors.textSubtle,
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 6,
    borderRadius: 99,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 99,
  },
  list: {
    gap: spacing.cardGap,
  },
  budgetCard: {
    backgroundColor: colors.surface,
    borderRadius: spacing.radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.cardPad,
    gap: 10,
  },
  budgetTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  budgetName: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.text,
  },
  budgetSpent: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  budgetMeta: {
    fontSize: 12,
    color: colors.textSubtle,
    fontVariant: ['tabular-nums'],
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: spacing.radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.text,
  },
  emptySub: {
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 19,
  },
});
