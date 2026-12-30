import React from 'react';
import { StyleSheet, Text, type StyleProp, type TextStyle } from 'react-native';
import { useApp } from '@/context/AppContext';
import { formatMoney, getCurrencySymbol } from '@/lib/currencies';
import type { SupportedCurrency } from '@/types/finance';

interface AmountTextProps {
  amount: number;
  currency: SupportedCurrency;
  showSign?: boolean;
  hideDecimalsIfWhole?: boolean;
  style?: StyleProp<TextStyle>;
}

export function AmountText({
  amount,
  currency,
  showSign = false,
  hideDecimalsIfWhole = false,
  style,
}: AmountTextProps) {
  const { privacyMode } = useApp();

  if (privacyMode) {
    return (
      <Text style={[styles.tabular, style]}>
        {getCurrencySymbol(currency)}••••••
      </Text>
    );
  }

  return (
    <Text style={[styles.tabular, style]}>
      {formatMoney(amount, currency, { showSign, hideDecimalsIfWhole })}
    </Text>
  );
}

const styles = StyleSheet.create({
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
