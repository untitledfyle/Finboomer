import { useRouter } from 'expo-router';
import {
  ArrowLeftRight,
  Landmark,
  Minus,
  Plus,
} from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing, useTheme } from '@/theme/colors';
import { AccountModal } from './AccountModal';
import { SheetModal } from './SheetModal';
import { TransferModal } from './TransferModal';

export function FloatingAddButton() {
  const router = useRouter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  const actions = [
    {
      label: 'Add Expense',
      sub: 'Record a payment or purchase',
      icon: <Minus size={18} color={colors.expense} strokeWidth={2.4} />,
      bg: colors.expenseSoft,
      onPress: () => {
        setMenuOpen(false);
        router.push('/add-expense');
      },
    },
    {
      label: 'Add Income',
      sub: 'Salary, freelance, or deposit',
      icon: <Plus size={18} color={colors.income} strokeWidth={2.4} />,
      bg: colors.incomeSoft,
      onPress: () => {
        setMenuOpen(false);
        router.push('/add-income');
      },
    },
    {
      label: 'Transfer / Pay Bill',
      sub: 'Move funds or pay a credit card',
      icon: <ArrowLeftRight size={18} color={colors.primary} strokeWidth={2.2} />,
      bg: colors.primarySoft,
      onPress: () => {
        setMenuOpen(false);
        setTransferOpen(true);
      },
    },
    {
      label: 'Add Account',
      sub: 'Bank, credit card, or cash wallet',
      icon: <Landmark size={18} color={colors.amber} strokeWidth={2.1} />,
      bg: colors.amberSoft,
      onPress: () => {
        setMenuOpen(false);
        setAccountOpen(true);
      },
    },
  ];

  return (
    <>
      <Pressable
        onPress={() => setMenuOpen(true)}
        style={({ pressed }) => [
          styles.fab,
          {
            bottom: 78 + insets.bottom,
            backgroundColor: colors.primary,
            opacity: pressed ? 0.9 : 1,
          },
        ]}
        accessibilityLabel="Quick add"
      >
        <Plus size={26} color={colors.primaryForeground} strokeWidth={2.4} />
      </Pressable>

      <SheetModal
        visible={menuOpen}
        title="Quick Add"
        onClose={() => setMenuOpen(false)}
      >
        <View style={styles.list}>
          {actions.map((item) => (
            <Pressable
              key={item.label}
              onPress={item.onPress}
              style={({ pressed }) => [
                styles.row,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.border,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <View style={[styles.iconWrap, { backgroundColor: item.bg }]}>
                {item.icon}
              </View>
              <View style={styles.rowText}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  {item.label}
                </Text>
                <Text style={[styles.rowSub, { color: colors.textMuted }]}>
                  {item.sub}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      </SheetModal>

      <TransferModal
        visible={transferOpen}
        onClose={() => setTransferOpen(false)}
      />

      <AccountModal
        visible={accountOpen}
        onClose={() => setAccountOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 18,
    width: 54,
    height: 54,
    borderRadius: 99,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  list: {
    gap: 10,
    paddingTop: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: spacing.radiusSm,
    borderWidth: 1,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  rowSub: {
    fontSize: 12,
  },
});
