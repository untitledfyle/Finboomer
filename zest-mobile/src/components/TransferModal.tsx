import React, { useEffect, useRef, useState } from 'react';
import {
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
import type { SupportedCurrency } from '@/types/finance';
import { SheetModal } from './SheetModal';

interface TransferModalProps {
  visible: boolean;
  onClose: () => void;
  defaultFromAccountId?: string;
  defaultToAccountId?: string;
  title?: string;
}

export function TransferModal({
  visible,
  onClose,
  defaultFromAccountId,
  defaultToAccountId,
  title = 'Transfer / Pay Bill',
}: TransferModalProps) {
  const { colors } = useTheme();
  const { accounts, baseCurrency, addTransaction } = useApp();

  const [fromId, setFromId] = useState<string | undefined>(defaultFromAccountId);
  const [toId, setToId] = useState<string | undefined>(defaultToAccountId);
  const [rawAmount, setRawAmount] = useState('');
  const [currency, setCurrency] = useState<SupportedCurrency>(
    baseCurrency === 'INR' ? 'INR' : 'AED'
  );
  const [date, setDate] = useState(getTodayIso());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fill defaults only when the sheet opens. A background sync replaces `accounts`, and
  // resetting then would wipe whatever has been typed so far.
  const wasVisible = useRef(false);
  useEffect(() => {
    const justOpened = visible && !wasVisible.current;
    wasVisible.current = visible;
    if (!justOpened) return;
    const primaryBank = accounts.find((a) => a.type === 'bank') ?? accounts[0];
    const fallbackTo =
      defaultToAccountId ??
      accounts.find((a) => a.id !== (defaultFromAccountId ?? primaryBank?.id))?.id;
    setFromId(defaultFromAccountId ?? primaryBank?.id);
    setToId(fallbackTo);
    const destAcc = accounts.find((a) => a.id === fallbackTo);
    if (destAcc) {
      setCurrency(destAcc.currency);
    } else {
      setCurrency(baseCurrency === 'INR' ? 'INR' : 'AED');
    }
    setRawAmount('');
    setDate(getTodayIso());
    setNotes('');
    setError(null);
  }, [accounts, baseCurrency, defaultFromAccountId, defaultToAccountId, visible]);

  const handleSave = async () => {
    const amount = parseAmount(rawAmount);
    if (amount <= 0) {
      setError('Enter an amount greater than 0.');
      return;
    }
    if (!fromId || !toId) {
      setError('Select both source and destination accounts.');
      return;
    }
    if (fromId === toId) {
      setError('Source and destination accounts must be different.');
      return;
    }

    const txDate = date.trim() || getTodayIso();
    if (!isValidIsoDate(txDate)) {
      setError('Enter a real date as YYYY-MM-DD.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const fromName = accounts.find((a) => a.id === fromId)?.name ?? 'Account';
      const toName = accounts.find((a) => a.id === toId)?.name ?? 'Account';
      await addTransaction({
        type: 'transfer',
        amount,
        currency,
        fromAccountId: fromId,
        toAccountId: toId,
        description: `${fromName} → ${toName}`,
        notes: notes.trim() || undefined,
        date: txDate,
        isInternalTransfer: true,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal visible={visible} title={title} onClose={onClose}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.body}
      >
        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textMuted }]}>From Account</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {accounts.map((acc) => {
              const active = fromId === acc.id;
              return (
                <Pressable
                  key={acc.id}
                  onPress={() => setFromId(acc.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primarySoft : colors.background,
                      borderColor: active ? colors.primaryBorder : colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: active ? colors.primary : colors.text }]}>
                    {acc.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textMuted }]}>To Account</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {accounts.map((acc) => {
              const active = toId === acc.id;
              return (
                <Pressable
                  key={acc.id}
                  onPress={() => setToId(acc.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primarySoft : colors.background,
                      borderColor: active ? colors.primaryBorder : colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: active ? colors.primary : colors.text }]}>
                    {acc.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.row}>
          <View style={styles.amountField}>
            <Text style={[styles.label, { color: colors.textMuted }]}>Amount</Text>
            <TextInput
              value={rawAmount}
              onChangeText={(t) => setRawAmount(sanitizeDecimalInput(t))}
              placeholder="0.00"
              placeholderTextColor={colors.textSubtle}
              keyboardType="decimal-pad"
              style={[
                styles.input,
                { backgroundColor: colors.background, borderColor: colors.border, color: colors.text },
              ]}
            />
          </View>
          <View style={styles.currencyField}>
            <Text style={[styles.label, { color: colors.textMuted }]}>Currency</Text>
            <View style={styles.currencyToggle}>
              {getEntryCurrencies(currency).map((code) => {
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
                    <Text style={[styles.curText, { color: active ? colors.primary : colors.textMuted }]}>
                      {code}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textMuted }]}>Date (YYYY-MM-DD)</Text>
          <TextInput
            value={date}
            onChangeText={setDate}
            placeholder={getTodayIso()}
            placeholderTextColor={colors.textSubtle}
            style={[
              styles.input,
              { backgroundColor: colors.background, borderColor: colors.border, color: colors.text },
            ]}
          />
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textMuted }]}>Note (optional)</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="e.g. Monthly card payment"
            placeholderTextColor={colors.textSubtle}
            style={[
              styles.input,
              { backgroundColor: colors.background, borderColor: colors.border, color: colors.text },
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
            {saving ? 'Recording...' : 'Record Transfer'}
          </Text>
        </Pressable>
      </ScrollView>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  body: {
    gap: 14,
    paddingTop: 6,
    paddingBottom: 10,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  chips: {
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: spacing.radiusPill,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  amountField: {
    flex: 1,
    gap: 6,
  },
  currencyField: {
    gap: 6,
  },
  currencyToggle: {
    flexDirection: 'row',
    gap: 6,
  },
  curPill: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: spacing.radiusSm,
    borderWidth: 1,
  },
  curText: {
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: spacing.radiusSm,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  error: {
    fontSize: 13,
  },
  saveBtn: {
    borderRadius: spacing.radiusSm,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  saveText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
