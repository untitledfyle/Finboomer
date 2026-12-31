import { ChevronDown, ChevronRight, MoreVertical, Plus } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AccountModal } from '@/components/AccountModal';
import { AmountText } from '@/components/AmountText';
import { TopBar } from '@/components/TopBar';
import { TransferModal } from '@/components/TransferModal';
import { useApp } from '@/context/AppContext';
import { spacing, useTheme } from '@/theme/colors';
import type { Account } from '@/types/finance';

export default function AccountsScreen() {
  const { colors } = useTheme();
  const { accounts, accountBalances } = useApp();

  const [banksOpen, setBanksOpen] = useState(true);
  const [cardsOpen, setCardsOpen] = useState(true);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [payBillCard, setPayBillCard] = useState<Account | null>(null);

  const bankAccounts = useMemo(
    () => accounts.filter((a) => a.type !== 'credit_card'),
    [accounts]
  );
  const creditCards = useMemo(
    () => accounts.filter((a) => a.type === 'credit_card'),
    [accounts]
  );
  const primaryBank = useMemo(
    () => accounts.find((a) => a.type === 'bank') ?? bankAccounts[0],
    [accounts, bankAccounts]
  );

  const openNew = () => {
    setEditingAccount(null);
    setAccountModalOpen(true);
  };

  const openEdit = (acc: Account) => {
    setEditingAccount(acc);
    setAccountModalOpen(true);
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={['top']}
    >
      <TopBar
        title="Accounts"
        rightExtra={
          <Pressable
            onPress={openNew}
            style={[
              styles.addIconBtn,
              { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
            ]}
            accessibilityLabel="Add account"
          >
            <Plus size={16} color={colors.primary} strokeWidth={2.4} />
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Banks & Cash */}
        <Pressable
          onPress={() => setBanksOpen((v) => !v)}
          style={styles.sectionHeader}
        >
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
            Banks & Cash ({bankAccounts.length})
          </Text>
          {banksOpen ? (
            <ChevronDown size={16} color={colors.textMuted} />
          ) : (
            <ChevronRight size={16} color={colors.textMuted} />
          )}
        </Pressable>

        {banksOpen ? (
          bankAccounts.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                No bank accounts yet. Tap + to add one.
              </Text>
            </View>
          ) : (
            <View
              style={[
                styles.listCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {bankAccounts.map((acc, idx) => (
                <View
                  key={acc.id}
                  style={[
                    styles.row,
                    idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                  ]}
                >
                  <View style={styles.rowLeft}>
                    <Text style={[styles.rowTitle, { color: colors.text }]}>
                      {acc.name}
                    </Text>
                    <Text style={[styles.rowMeta, { color: colors.textSubtle }]}>
                      {acc.last4 ? `•••• ${acc.last4} · ` : ''}
                      {acc.currency}
                    </Text>
                  </View>
                  <AmountText
                    amount={accountBalances[acc.id] ?? 0}
                    currency={acc.currency}
                    style={[styles.rowAmount, { color: colors.text }]}
                  />
                  <Pressable
                    onPress={() => openEdit(acc)}
                    hitSlop={10}
                    accessibilityLabel={`Edit ${acc.name}`}
                  >
                    <MoreVertical size={18} color={colors.textSubtle} />
                  </Pressable>
                </View>
              ))}
            </View>
          )
        ) : null}

        {/* Credit Cards */}
        <Pressable
          onPress={() => setCardsOpen((v) => !v)}
          style={[styles.sectionHeader, { marginTop: 8 }]}
        >
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
            Credit Cards ({creditCards.length})
          </Text>
          {cardsOpen ? (
            <ChevronDown size={16} color={colors.textMuted} />
          ) : (
            <ChevronRight size={16} color={colors.textMuted} />
          )}
        </Pressable>

        {cardsOpen ? (
          creditCards.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                No credit cards added.
              </Text>
            </View>
          ) : (
            <View style={styles.cardList}>
              {creditCards.map((card) => (
                <View
                  key={card.id}
                  style={[
                    styles.creditCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.creditTop}>
                    <View style={styles.rowLeft}>
                      <Text style={[styles.rowTitle, { color: colors.text }]}>
                        {card.name}
                      </Text>
                      <Text style={[styles.rowMeta, { color: colors.textSubtle }]}>
                        {card.last4 ? `•••• ${card.last4} · ` : ''}
                        {card.currency}
                      </Text>
                    </View>
                    <AmountText
                      amount={accountBalances[card.id] ?? 0}
                      currency={card.currency}
                      style={[styles.rowAmount, { color: colors.expense }]}
                    />
                    <Pressable
                      onPress={() => openEdit(card)}
                      hitSlop={10}
                      accessibilityLabel={`Edit ${card.name}`}
                    >
                      <MoreVertical size={18} color={colors.textSubtle} />
                    </Pressable>
                  </View>

                  <Pressable
                    onPress={() => setPayBillCard(card)}
                    style={[
                      styles.payBillBtn,
                      {
                        backgroundColor: colors.primarySoft,
                        borderColor: colors.primaryBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.payBillText, { color: colors.primary }]}>
                      Pay Bill
                    </Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )
        ) : null}
      </ScrollView>

      <AccountModal
        visible={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        account={editingAccount}
      />

      <TransferModal
        visible={Boolean(payBillCard)}
        onClose={() => setPayBillCard(null)}
        title="Pay Credit Card Bill"
        defaultFromAccountId={primaryBank?.id}
        defaultToAccountId={payBillCard?.id}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  addIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 99,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: {
    paddingHorizontal: spacing.screenX,
    paddingTop: 6,
    paddingBottom: 100,
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  sectionTitle: { fontSize: 13, fontWeight: '700', letterSpacing: 0.2 },
  listCard: {
    borderRadius: spacing.radius,
    borderWidth: 1,
    overflow: 'hidden',
  },
  cardList: { gap: 12 },
  creditCard: {
    borderRadius: spacing.radius,
    borderWidth: 1,
    padding: 15,
    gap: 12,
  },
  creditTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    gap: 10,
  },
  rowLeft: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowMeta: { fontSize: 12 },
  rowAmount: { fontSize: 15, fontWeight: '700' },
  payBillBtn: {
    borderRadius: spacing.radiusSm,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  payBillText: { fontSize: 13, fontWeight: '700' },
  emptyCard: {
    borderRadius: spacing.radius,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
  },
  emptyText: { fontSize: 13 },
});
