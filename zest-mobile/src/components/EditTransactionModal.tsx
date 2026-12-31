import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useApp } from '@/context/AppContext';
import {
  getEntryCurrencies,
  getTodayIso,
  isValidIsoDate,
  parseAmount,
  sanitizeDecimalInput,
} from '@/lib/currencies';
import { spacing, useTheme } from '@/theme/colors';
import type { SupportedCurrency, Transaction } from '@/types/finance';
import { SheetModal } from './SheetModal';

interface EditTransactionModalProps {
  transaction: Transaction | null;
  onClose: () => void;
}

export function EditTransactionModal({
  transaction,
  onClose,
}: EditTransactionModalProps) {
  const { colors } = useTheme();
  const {
    accounts,
    categories,
    updateTransaction,
    deleteTransaction,
  } = useApp();

  const [rawAmount, setRawAmount] = useState('');
  const [currency, setCurrency] = useState<SupportedCurrency>('INR');
  const [accountId, setAccountId] = useState<string | undefined>();
  const [fromAccountId, setFromAccountId] = useState<string | undefined>();
  const [toAccountId, setToAccountId] = useState<string | undefined>();
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const [date, setDate] = useState(getTodayIso());
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!transaction) return;
    setRawAmount(String(transaction.amount));
    setCurrency(transaction.currency);
    setAccountId(transaction.accountId);
    setFromAccountId(transaction.fromAccountId);
    setToAccountId(transaction.toAccountId);
    setCategoryId(transaction.categoryId);
    setDate(transaction.date);
    setDescription(transaction.description);
    setNotes(transaction.notes ?? '');
    setError(null);
  }, [transaction]);

  const filteredCategories = useMemo(() => {
    if (!transaction || transaction.type === 'transfer') return [];
    return categories.filter((c) => c.type === transaction.type);
  }, [categories, transaction]);

  if (!transaction) return null;

  const isTransfer = transaction.type === 'transfer';

  const handleSave = async () => {
    const amount = parseAmount(rawAmount);
    if (amount <= 0) {
      setError('Enter an amount greater than 0.');
      return;
    }
    const txDate = date.trim() || transaction.date;
    if (!isValidIsoDate(txDate)) {
      setError('Enter a real date as YYYY-MM-DD.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateTransaction({
        id: transaction.id,
        type: transaction.type,
        amount,
        currency,
        accountId: isTransfer ? undefined : accountId,
        fromAccountId: isTransfer ? fromAccountId : undefined,
        toAccountId: isTransfer ? toAccountId : undefined,
        categoryId: isTransfer ? undefined : categoryId,
        description: description.trim() || transaction.description,
        notes: notes.trim() || undefined,
        date: txDate,
        isInternalTransfer: isTransfer,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update transaction.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete transaction',
      `Remove "${transaction.description}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteTransaction(transaction.id);
            onClose();
          },
        },
      ]
    );
  };

  return (
    <SheetModal
      visible={Boolean(transaction)}
      title={
        isTransfer
          ? 'Edit Transfer'
          : transaction.type === 'income'
          ? 'Edit Income'
          : 'Edit Expense'
      }
      onClose={onClose}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.body}
      >
        <View style={styles.row}>
          <View style={styles.amountField}>
            <Text style={[styles.label, { color: colors.textMuted }]}>Amount</Text>
            <TextInput
              value={rawAmount}
              onChangeText={(t) => setRawAmount(sanitizeDecimalInput(t))}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={colors.textSubtle}
              style={[
                styles.input,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
          </View>
          <View style={styles.curField}>
            <Text style={[styles.label, { color: colors.textMuted }]}>Currency</Text>
            <View style={styles.curRow}>
              {getEntryCurrencies(transaction.currency).map((code) => {
                const active = currency === code;
                return (
                  <Pressable
                    key={code}
                    onPress={() => setCurrency(code)}
                    style={[
                      styles.curPill,
                      {
                        backgroundColor: active ? colors.primarySoft : colors.background,
                        borderColor: active ? colors.primaryBorder : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.curText,
                        { color: active ? colors.primary : colors.textMuted },
                      ]}
                    >
                      {code}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {!isTransfer ? (
          <>
            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textMuted }]}>Account</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                {accounts.map((acc) => {
                  const active = accountId === acc.id;
                  return (
                    <Pressable
                      key={acc.id}
                      onPress={() => setAccountId(acc.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primarySoft : colors.background,
                          borderColor: active ? colors.primaryBorder : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? colors.primary : colors.text },
                        ]}
                      >
                        {acc.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: colors.textMuted }]}>Category</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                {filteredCategories.map((cat) => {
                  const active = categoryId === cat.id;
                  return (
                    <Pressable
                      key={cat.id}
                      onPress={() => setCategoryId(cat.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primarySoft : colors.background,
                          borderColor: active ? colors.primaryBorder : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? colors.primary : colors.text },
                        ]}
                      >
                        {cat.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          </>
        ) : (
          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.textMuted }]}>Description</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              style={[
                styles.input,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
          </View>
        )}

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textMuted }]}>Date (YYYY-MM-DD)</Text>
          <TextInput
            value={date}
            onChangeText={setDate}
            placeholder={getTodayIso()}
            placeholderTextColor={colors.textSubtle}
            style={[
              styles.input,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
                color: colors.text,
              },
            ]}
          />
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textMuted }]}>Notes</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Optional note"
            placeholderTextColor={colors.textSubtle}
            style={[
              styles.input,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
                color: colors.text,
              },
            ]}
          />
        </View>

        {error ? <Text style={[styles.error, { color: colors.expense }]}>{error}</Text> : null}

        <Pressable
          onPress={handleSave}
          disabled={saving}
          style={({ pressed }) => [
            styles.saveBtn,
            { backgroundColor: colors.primary, opacity: saving ? 0.6 : pressed ? 0.9 : 1 },
          ]}
        >
          <Text style={[styles.saveText, { color: colors.primaryForeground }]}>
            {saving ? 'Saving...' : 'Save Changes'}
          </Text>
        </Pressable>

        <Pressable onPress={handleDelete} style={styles.deleteBtn}>
          <Text style={[styles.deleteText, { color: colors.expense }]}>
            Delete Transaction
          </Text>
        </Pressable>
      </ScrollView>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14, paddingTop: 6, paddingBottom: 10 },
  row: { flexDirection: 'row', gap: 12 },
  amountField: { flex: 1, gap: 6 },
  curField: { gap: 6 },
  curRow: { flexDirection: 'row', gap: 6 },
  curPill: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: spacing.radiusSm,
    borderWidth: 1,
  },
  curText: { fontSize: 12, fontWeight: '700' },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600' },
  chips: { gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: spacing.radiusPill,
    borderWidth: 1,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderRadius: spacing.radiusSm,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  error: { fontSize: 13 },
  saveBtn: {
    borderRadius: spacing.radiusSm,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  saveText: { fontSize: 15, fontWeight: '700' },
  deleteBtn: { alignItems: 'center', paddingVertical: 10 },
  deleteText: { fontSize: 14, fontWeight: '600' },
});
