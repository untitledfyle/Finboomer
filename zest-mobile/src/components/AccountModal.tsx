import React, { useEffect, useState } from 'react';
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
import { getEntryCurrencies, sanitizeDecimalInput } from '@/lib/currencies';
import { spacing, useTheme } from '@/theme/colors';
import type { Account, AccountType, SupportedCurrency } from '@/types/finance';
import { SheetModal } from './SheetModal';

interface AccountModalProps {
  visible: boolean;
  onClose: () => void;
  account?: Account | null;
}

const ACCOUNT_TYPES: Array<{ id: AccountType; label: string }> = [
  { id: 'bank', label: 'Bank' },
  { id: 'credit_card', label: 'Credit Card' },
  { id: 'cash', label: 'Cash' },
];

export function AccountModal({ visible, onClose, account }: AccountModalProps) {
  const { colors } = useTheme();
  const { baseCurrency, saveAccount, deleteAccount } = useApp();

  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [last4, setLast4] = useState('');
  const [currency, setCurrency] = useState<SupportedCurrency>(
    baseCurrency === 'INR' ? 'INR' : 'AED'
  );
  const [openingBalance, setOpeningBalance] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    if (account) {
      setName(account.name);
      setType(account.type);
      setLast4(account.last4 ?? '');
      setCurrency(account.currency);
      // A broker account's balance is its uninvested cash, not its opening balance.
      setOpeningBalance(
        String(
          account.type === 'broker'
            ? account.uninvestedCash ?? account.openingBalance
            : account.openingBalance
        )
      );
      setCreditLimit(account.creditLimit != null ? String(account.creditLimit) : '');
    } else {
      setName('');
      setType('bank');
      setLast4('');
      setCurrency(baseCurrency === 'INR' ? 'INR' : 'AED');
      setOpeningBalance('');
      setCreditLimit('');
    }
    setError(null);
  }, [account, baseCurrency, visible]);

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Enter an account name.');
      return;
    }
    setSaving(true);
    const balance = Number.parseFloat(openingBalance) || 0;
    const isBroker = account?.type === 'broker' && type === 'broker';
    setError(null);
    try {
      await saveAccount({
        id: account?.id,
        name: name.trim(),
        type,
        last4: last4.trim() || undefined,
        currency,
        openingBalance: isBroker ? account.openingBalance : balance,
        uninvestedCash: isBroker ? balance : undefined,
        creditLimit:
          type === 'credit_card' && creditLimit
            ? Number.parseFloat(creditLimit) || undefined
            : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save account.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!account) return;
    Alert.alert('Delete account', `Remove "${account.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteAccount(account.id);
          onClose();
        },
      },
    ]);
  };

  return (
    <SheetModal
      visible={visible}
      title={account ? 'Edit Account' : 'Add Account'}
      onClose={onClose}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.body}
      >
        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textMuted }]}>Account Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. HDFC Savings"
            placeholderTextColor={colors.textSubtle}
            style={[
              styles.input,
              { backgroundColor: colors.background, borderColor: colors.border, color: colors.text },
            ]}
          />
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textMuted }]}>Type</Text>
          <View style={styles.row}>
            {ACCOUNT_TYPES.map((t) => {
              const active = type === t.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => setType(t.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primarySoft : colors.background,
                      borderColor: active ? colors.primaryBorder : colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: active ? colors.primary : colors.text }]}>
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.splitRow}>
          <View style={styles.half}>
            <Text style={[styles.label, { color: colors.textMuted }]}>Last 4 digits</Text>
            <TextInput
              value={last4}
              onChangeText={(t) => setLast4(t.replace(/[^0-9]/g, '').slice(0, 4))}
              placeholder="0017"
              placeholderTextColor={colors.textSubtle}
              keyboardType="number-pad"
              style={[
                styles.input,
                { backgroundColor: colors.background, borderColor: colors.border, color: colors.text },
              ]}
            />
          </View>

          <View style={styles.half}>
            <Text style={[styles.label, { color: colors.textMuted }]}>Currency</Text>
            <View style={styles.row}>
              {getEntryCurrencies(account?.currency).map((code) => {
                const active = currency === code;
                return (
                  <Pressable
                    key={code}
                    onPress={() => setCurrency(code)}
                    style={[
                      styles.chip,
                      {
                        flex: 1,
                        alignItems: 'center',
                        backgroundColor: active ? colors.primarySoft : colors.background,
                        borderColor: active ? colors.primaryBorder : colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: active ? colors.primary : colors.text }]}>
                      {code}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.textMuted }]}>
            {type === 'credit_card'
              ? 'Opening Outstanding'
              : type === 'broker'
              ? 'Uninvested Cash'
              : 'Starting Balance'}
          </Text>
          <TextInput
            value={openingBalance}
            onChangeText={(t) => setOpeningBalance(sanitizeDecimalInput(t))}
            placeholder="0.00"
            placeholderTextColor={colors.textSubtle}
            keyboardType="decimal-pad"
            style={[
              styles.input,
              { backgroundColor: colors.background, borderColor: colors.border, color: colors.text },
            ]}
          />
        </View>

        {type === 'credit_card' ? (
          <View style={styles.field}>
            <Text style={[styles.label, { color: colors.textMuted }]}>
              Credit Limit (optional)
            </Text>
            <TextInput
              value={creditLimit}
              onChangeText={(t) => setCreditLimit(sanitizeDecimalInput(t))}
              placeholder="0.00"
              placeholderTextColor={colors.textSubtle}
              keyboardType="decimal-pad"
              style={[
                styles.input,
                { backgroundColor: colors.background, borderColor: colors.border, color: colors.text },
              ]}
            />
          </View>
        ) : null}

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
            {saving ? 'Saving...' : account ? 'Save Changes' : 'Add Account'}
          </Text>
        </Pressable>

        {account ? (
          <Pressable onPress={handleDelete} style={styles.deleteBtn}>
            <Text style={[styles.deleteText, { color: colors.expense }]}>
              Delete Account
            </Text>
          </Pressable>
        ) : null}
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
  splitRow: {
    flexDirection: 'row',
    gap: 12,
  },
  half: {
    flex: 1,
    gap: 6,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: spacing.radiusSm,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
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
  deleteBtn: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  deleteText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
