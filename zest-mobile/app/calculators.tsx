import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '@/context/AppContext';
import { convertCurrency, formatMoney, sanitizeDecimalInput } from '@/lib/currencies';
import { spacing, useTheme } from '@/theme/colors';

export default function CalculatorsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { exchangeRates } = useApp();

  const [fxAmount, setFxAmount] = useState('1000');
  const [fromCur, setFromCur] = useState<'AED' | 'INR'>('AED');

  const [loanPrincipal, setLoanPrincipal] = useState('500000');
  const [loanRate, setLoanRate] = useState('8.5');
  const [loanMonths, setLoanMonths] = useState('60');

  const toCur = fromCur === 'AED' ? 'INR' : 'AED';
  const converted = useMemo(() => {
    const val = Number.parseFloat(fxAmount) || 0;
    return convertCurrency(val, fromCur, toCur, exchangeRates);
  }, [exchangeRates, fromCur, fxAmount, toCur]);

  const emi = useMemo(() => {
    const p = Number.parseFloat(loanPrincipal) || 0;
    const annual = Number.parseFloat(loanRate) || 0;
    const n = Number.parseInt(loanMonths, 10) || 0;
    if (p <= 0 || n <= 0) return 0;
    if (annual === 0) return p / n;
    const r = annual / 12 / 100;
    // This form stays finite for very long terms, where (1 + r)^n overflows.
    return (p * r) / (1 - Math.pow(1 + r, -n));
  }, [loanMonths, loanPrincipal, loanRate]);

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <ArrowLeft size={22} color={colors.text} />
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>Calculators</Text>
        <View style={{ width: 22 }} />
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        {/* Currency Converter */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>INR ↔ AED Converter</Text>
          <View style={styles.row}>
            <TextInput
              value={fxAmount}
              onChangeText={(t) => setFxAmount(sanitizeDecimalInput(t))}
              keyboardType="decimal-pad"
              style={[styles.input, { flex: 1, backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
            />
            <Pressable
              onPress={() => setFromCur((c) => (c === 'AED' ? 'INR' : 'AED'))}
              style={[styles.swapBtn, { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder }]}
            >
              <Text style={{ fontWeight: '700', color: colors.primary }}>
                {fromCur} → {toCur}
              </Text>
            </Pressable>
          </View>
          <Text style={[styles.result, { color: colors.income }]}>
            {formatMoney(converted, toCur)}
          </Text>
        </View>

        {/* EMI Calculator */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Loan EMI Calculator</Text>
          <TextInput value={loanPrincipal} onChangeText={(t) => setLoanPrincipal(sanitizeDecimalInput(t))} placeholder="Loan amount" placeholderTextColor={colors.textSubtle} keyboardType="decimal-pad" style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]} />
          <View style={styles.row}>
            <TextInput value={loanRate} onChangeText={(t) => setLoanRate(sanitizeDecimalInput(t))} placeholder="Rate %" placeholderTextColor={colors.textSubtle} keyboardType="decimal-pad" style={[styles.input, { flex: 1, backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]} />
            <TextInput value={loanMonths} onChangeText={(t) => setLoanMonths(t.replace(/[^0-9]/g, ''))} placeholder="Months" placeholderTextColor={colors.textSubtle} keyboardType="number-pad" style={[styles.input, { flex: 1, backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]} />
          </View>
          <Text style={[styles.result, { color: colors.primary }]}>
            {emi.toFixed(2)} / month
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.screenX, paddingVertical: 14 },
  title: { fontSize: 19, fontWeight: '700' },
  container: { paddingHorizontal: spacing.screenX, gap: 14, paddingBottom: 40 },
  card: { borderRadius: spacing.radius, borderWidth: 1, padding: 16, gap: 12 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 10 },
  input: { borderWidth: 1, borderRadius: spacing.radiusSm, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15, fontVariant: ['tabular-nums'] },
  swapBtn: { paddingHorizontal: 14, borderRadius: spacing.radiusSm, borderWidth: 1, justifyContent: 'center' },
  result: { fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
