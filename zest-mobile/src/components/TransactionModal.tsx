import { useRouter } from 'expo-router';
import { Calendar, ChevronDown, ChevronUp, X } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '@/context/AppContext';
import {
  formatShortDate,
  getEntryCurrencies,
  getTodayIso,
  isValidIsoDate,
  parseAmount,
  sanitizeDecimalInput,
  getCurrencySymbol,
} from '@/lib/currencies';
import { spacing, useTheme } from '@/theme/colors';
import type { SupportedCurrency } from '@/types/finance';

interface TransactionModalProps {
  type: 'income' | 'expense';
}

function getYesterdayIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function TransactionModal({ type }: TransactionModalProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const {
    categories,
    accounts,
    baseCurrency,
    addTransaction,
    refreshCatalog,
  } = useApp();

  const isIncome = type === 'income';
  const accent = isIncome ? colors.income : colors.expense;
  const accentSoft = isIncome ? colors.incomeSoft : colors.expenseSoft;
  const accentBorder = isIncome ? colors.incomeBorder : colors.expenseBorder;

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type]
  );

  const todayIso = useMemo(() => getTodayIso(), []);
  const yesterdayIso = useMemo(() => getYesterdayIso(), []);

  const [rawAmount, setRawAmount] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState<string | undefined>(
    accounts[0]?.id
  );
  const [currency, setCurrency] = useState<SupportedCurrency>(
    () => accounts[0]?.currency ?? (baseCurrency === 'INR' ? 'INR' : 'AED')
  );
  const [currencyTouched, setCurrencyTouched] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | undefined>(
    filteredCategories[0]?.id
  );
  const [date, setDate] = useState(todayIso);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  useEffect(() => {
    if (!selectedAccountId && accounts.length > 0) {
      const first = accounts[0];
      setSelectedAccountId(first.id);
      if (!currencyTouched) {
        setCurrency(first.currency);
      }
    }
  }, [accounts, currencyTouched, selectedAccountId]);

  const handleSelectAccount = (accountId: string) => {
    setSelectedAccountId(accountId);
    const acc = accounts.find((a) => a.id === accountId);
    if (acc) {
      setCurrency(acc.currency);
    }
  };

  const parsed = parseAmount(rawAmount);
  const accountCurrency = accounts.find((a) => a.id === selectedAccountId)?.currency;
  // The first sync replaces the fallback categories, so a remembered id may be gone.
  const activeCategoryId =
    filteredCategories.find((c) => c.id === selectedCategoryId)?.id ?? filteredCategories[0]?.id;

  const dateLabel =
    date === todayIso
      ? 'Today'
      : date === yesterdayIso
      ? 'Yesterday'
      : formatShortDate(date) || date;

  const handleSave = async () => {
    if (parsed <= 0) {
      setError('Enter an amount greater than 0');
      return;
    }
    const txDate = date.trim() || todayIso;
    if (!isValidIsoDate(txDate)) {
      setShowDatePicker(true);
      setError('Enter a real date as YYYY-MM-DD.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await addTransaction({
        type,
        amount: parsed,
        currency,
        accountId: selectedAccountId ?? accounts[0]?.id,
        categoryId: activeCategoryId,
        notes: notes.trim() || undefined,
        date: txDate,
      });
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(tabs)');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save entry');
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={['top', 'bottom']}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior="padding"
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: accent }]}>
            {isIncome ? 'Add Income' : 'Add Expense'}
          </Text>

          <View style={styles.headerRight}>
            <Pressable
              onPress={() => setShowDatePicker((prev) => !prev)}
              hitSlop={8}
              style={[
                styles.datePill,
                {
                  backgroundColor: showDatePicker ? accentSoft : colors.surface,
                  borderColor: showDatePicker ? accentBorder : colors.border,
                },
              ]}
            >
              <Calendar
                size={13}
                color={showDatePicker ? accent : colors.textMuted}
                strokeWidth={2}
              />
              <Text
                style={[
                  styles.datePillText,
                  { color: showDatePicker ? accent : colors.textMuted },
                ]}
              >
                {dateLabel}
              </Text>
            </Pressable>

            <Pressable
              onPress={handleClose}
              hitSlop={12}
              style={[
                styles.closeBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <X size={20} color={colors.textMuted} strokeWidth={1.8} />
            </Pressable>
          </View>
        </View>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {showDatePicker ? (
            <View
              style={[
                styles.dateCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.dateQuickRow}>
                {[
                  { label: 'Today', value: todayIso },
                  { label: 'Yesterday', value: yesterdayIso },
                ].map((opt) => {
                  const active = date === opt.value;
                  return (
                    <Pressable
                      key={opt.label}
                      onPress={() => {
                        setDate(opt.value);
                        setShowDatePicker(false);
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? accentSoft : colors.background,
                          borderColor: active ? accentBorder : colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: active ? accent : colors.text }]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput
                value={date}
                onChangeText={setDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.textSubtle}
                style={[
                  styles.textInput,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
                autoCapitalize="none"
              />
            </View>
          ) : null}

          <View
            style={[
              styles.amountBlock,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.currencyRow}>
              {getEntryCurrencies(accountCurrency).map((code) => {
                const active = currency === code;
                return (
                  <Pressable
                    key={code}
                    onPress={() => {
                      setCurrencyTouched(true);
                      setCurrency(code);
                    }}
                    style={[
                      styles.currencyPill,
                      {
                        backgroundColor: active ? accentSoft : colors.background,
                        borderColor: active ? accentBorder : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.currencyPillText,
                        { color: active ? accent : colors.textMuted },
                      ]}
                    >
                      {code}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.amountInputRow}>
              <Text style={[styles.currencySymbol, { color: colors.textSubtle }]}>
                {getCurrencySymbol(currency).trim()}
              </Text>
              <TextInput
                value={rawAmount}
                onChangeText={(text) => {
                  setError(null);
                  setRawAmount(sanitizeDecimalInput(text));
                }}
                placeholder="0.00"
                placeholderTextColor={colors.textSubtle}
                keyboardType="decimal-pad"
                autoFocus
                style={[styles.amountInput, { color: accent }]}
                selectionColor={accent}
              />
            </View>

            {error ? (
              <Text style={[styles.errorText, { color: colors.expense }]}>{error}</Text>
            ) : null}
          </View>

          {accounts.length > 0 ? (
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>Account</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
                keyboardShouldPersistTaps="handled"
              >
                {accounts.map((acc) => {
                  const active = (selectedAccountId ?? accounts[0]?.id) === acc.id;
                  return (
                    <Pressable
                      key={acc.id}
                      onPress={() => handleSelectAccount(acc.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? accentSoft : colors.surface,
                          borderColor: active ? accentBorder : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[styles.chipText, { color: active ? accent : colors.text }]}
                        numberOfLines={1}
                      >
                        {acc.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>Category</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
              keyboardShouldPersistTaps="handled"
            >
              {filteredCategories.map((cat) => {
                const active = activeCategoryId === cat.id;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setSelectedCategoryId(cat.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? accentSoft : colors.surface,
                        borderColor: active ? accentBorder : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[styles.chipText, { color: active ? accent : colors.text }]}
                      numberOfLines={1}
                    >
                      {cat.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          <View style={styles.section}>
            <Pressable
              onPress={() => setShowMore((prev) => !prev)}
              style={styles.moreToggle}
              hitSlop={8}
            >
              <Text style={[styles.moreToggleText, { color: colors.textMuted }]}>
                More options
              </Text>
              {showMore ? (
                <ChevronUp size={16} color={colors.textMuted} />
              ) : (
                <ChevronDown size={16} color={colors.textMuted} />
              )}
            </Pressable>

            {showMore ? (
              <View
                style={[
                  styles.moreCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={styles.field}>
                  <Text style={[styles.fieldLabel, { color: colors.textMuted }]}>
                    Notes
                  </Text>
                  <TextInput
                    value={notes}
                    onChangeText={setNotes}
                    placeholder="Optional note"
                    placeholderTextColor={colors.textSubtle}
                    style={[
                      styles.textInput,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                        color: colors.text,
                      },
                    ]}
                  />
                </View>
              </View>
            ) : null}
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            onPress={handleSave}
            disabled={saving}
            style={({ pressed }) => [
              styles.saveBtn,
              {
                backgroundColor: accent,
                opacity: saving ? 0.6 : pressed ? 0.9 : 1,
              },
            ]}
          >
            <Text style={[styles.saveBtnText, { color: '#FFFFFF' }]}>
              {saving
                ? 'Saving...'
                : parsed > 0
                ? `Save ${getCurrencySymbol(currency)}${parsed.toFixed(2)}`
                : 'Save'}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screenX,
    paddingVertical: 14,
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 18, fontWeight: '700', letterSpacing: -0.2 },
  datePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: spacing.radiusPill,
    borderWidth: 1,
  },
  datePillText: { fontSize: 12, fontWeight: '600' },
  dateCard: {
    borderRadius: spacing.radius,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  dateQuickRow: { flexDirection: 'row', gap: 10 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: spacing.radiusPill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: spacing.screenX,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 24,
  },
  amountBlock: {
    alignItems: 'center',
    gap: 20,
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderRadius: spacing.radius,
    borderWidth: 1,
  },
  currencyRow: { flexDirection: 'row', gap: 10 },
  currencyPill: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: spacing.radiusPill,
    borderWidth: 1,
  },
  currencyPillText: { fontSize: 13, fontWeight: '600', letterSpacing: 0.4 },
  amountInputRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    gap: 8,
  },
  currencySymbol: { fontSize: 24, fontWeight: '500' },
  amountInput: {
    fontSize: 46,
    fontWeight: '700',
    minWidth: 120,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
    paddingVertical: 4,
  },
  errorText: { fontSize: 13 },
  section: { gap: 10 },
  sectionLabel: { fontSize: 13, fontWeight: '600', letterSpacing: 0.2 },
  chipRow: { gap: 10, paddingRight: 20 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: spacing.radiusPill,
    borderWidth: 1,
  },
  chipText: { fontSize: 14, fontWeight: '500' },
  moreToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  moreToggleText: { fontSize: 13, fontWeight: '500' },
  moreCard: {
    borderRadius: spacing.radius,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  field: { gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: '500' },
  textInput: {
    borderWidth: 1,
    borderRadius: spacing.radiusSm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  footer: { paddingHorizontal: spacing.screenX, paddingVertical: 16 },
  saveBtn: {
    borderRadius: spacing.radius,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontSize: 16,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
