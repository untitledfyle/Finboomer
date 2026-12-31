import { useRouter } from 'expo-router';
import { ArrowLeft, Plus } from 'lucide-react-native';
import React, { useState } from 'react';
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
import { SheetModal } from '@/components/SheetModal';
import { useApp } from '@/context/AppContext';
import { getEntryCurrencies, isValidIsoDate, parseAmount, sanitizeDecimalInput } from '@/lib/currencies';
import { spacing, useTheme } from '@/theme/colors';
import type { Goal, SupportedCurrency } from '@/types/finance';

export default function GoalsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { goals, baseCurrency, saveGoal, deleteGoal } = useApp();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [saved, setSaved] = useState('');
  const [currency, setCurrency] = useState<SupportedCurrency>(baseCurrency === 'INR' ? 'INR' : 'AED');
  // End of the year two years from now, so the default never ends up in the past.
  const defaultTargetDate = `${new Date().getFullYear() + 2}-12-31`;
  const [targetDate, setTargetDate] = useState(defaultTargetDate);
  const [error, setError] = useState<string | null>(null);

  const openNew = () => {
    setEditing(null);
    setName('');
    setTarget('');
    setSaved('0');
    setCurrency(baseCurrency === 'INR' ? 'INR' : 'AED');
    setTargetDate(defaultTargetDate);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (g: Goal) => {
    setEditing(g);
    setName(g.name);
    setTarget(String(g.targetAmount));
    setSaved(String(g.manualSavedAmount));
    setCurrency(g.currency);
    setTargetDate(g.targetDate);
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Enter a goal name.');
      return;
    }
    const targetAmount = parseAmount(target);
    if (targetAmount <= 0) {
      setError('Enter a target amount greater than 0.');
      return;
    }
    const goalDate = targetDate.trim() || defaultTargetDate;
    if (!isValidIsoDate(goalDate)) {
      setError('Enter a real date as YYYY-MM-DD.');
      return;
    }
    await saveGoal({
      id: editing?.id,
      name: name.trim(),
      targetAmount,
      manualSavedAmount: Number.parseFloat(saved) || 0,
      currency,
      targetDate: goalDate,
    });
    setModalOpen(false);
  };

  const handleDelete = () => {
    if (!editing) return;
    Alert.alert('Delete goal', `Remove "${editing.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteGoal(editing.id);
          setModalOpen(false);
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={10}>
          <ArrowLeft size={22} color={colors.text} />
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>Goals</Text>
        <Pressable
          onPress={openNew}
          style={[styles.addBtn, { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder }]}
        >
          <Plus size={18} color={colors.primary} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        {goals.length === 0 ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              No savings goals yet. Tap + to create one.
            </Text>
          </View>
        ) : (
          goals.map((g) => {
            const pct = g.targetAmount > 0 ? Math.min(100, (g.manualSavedAmount / g.targetAmount) * 100) : 0;
            return (
              <Pressable
                key={g.id}
                onPress={() => openEdit(g)}
                style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
              >
                <View style={styles.topRow}>
                  <Text style={[styles.name, { color: colors.text }]}>{g.name}</Text>
                  <Text style={[styles.pct, { color: colors.primary }]}>{pct.toFixed(0)}%</Text>
                </View>
                <View style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
                  <View style={[styles.fill, { width: `${pct}%`, backgroundColor: colors.income }]} />
                </View>
                <View style={styles.metaRow}>
                  <AmountText amount={g.manualSavedAmount} currency={g.currency} style={[styles.meta, { color: colors.textMuted }]} />
                  <Text style={[styles.meta, { color: colors.textSubtle }]}>
                    Target:{' '}
                    <AmountText amount={g.targetAmount} currency={g.currency} hideDecimalsIfWhole />
                    {` · ${g.targetDate}`}
                  </Text>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <SheetModal visible={modalOpen} title={editing ? 'Edit Goal' : 'New Goal'} onClose={() => setModalOpen(false)}>
        <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
          <TextInput value={name} onChangeText={setName} placeholder="Goal name" placeholderTextColor={colors.textSubtle} style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]} />
          <View style={styles.curRow}>
            {getEntryCurrencies(editing?.currency).map((code) => (
              <Pressable key={code} onPress={() => setCurrency(code)} style={[styles.curPill, { backgroundColor: currency === code ? colors.primarySoft : colors.background, borderColor: currency === code ? colors.primaryBorder : colors.border }]}>
                <Text style={{ fontWeight: '700', color: currency === code ? colors.primary : colors.textMuted }}>{code}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput value={target} onChangeText={(t) => setTarget(sanitizeDecimalInput(t))} placeholder="Target amount" placeholderTextColor={colors.textSubtle} keyboardType="decimal-pad" style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]} />
          <TextInput value={saved} onChangeText={(t) => setSaved(sanitizeDecimalInput(t))} placeholder="Saved so far" placeholderTextColor={colors.textSubtle} keyboardType="decimal-pad" style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]} />
          <TextInput value={targetDate} onChangeText={setTargetDate} placeholder="Target date (YYYY-MM-DD)" placeholderTextColor={colors.textSubtle} style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]} />
          {error ? <Text style={{ color: colors.expense, fontSize: 13 }}>{error}</Text> : null}
          <Pressable onPress={() => void handleSave()} style={[styles.saveBtn, { backgroundColor: colors.primary }]}>
            <Text style={{ color: colors.primaryForeground, fontWeight: '700', fontSize: 15 }}>Save Goal</Text>
          </Pressable>
          {editing ? (
            <Pressable onPress={handleDelete} style={styles.delBtn}>
              <Text style={{ color: colors.expense, fontWeight: '600' }}>Delete Goal</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </SheetModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.screenX, paddingVertical: 14 },
  title: { fontSize: 19, fontWeight: '700' },
  addBtn: { width: 36, height: 36, borderRadius: 99, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  container: { paddingHorizontal: spacing.screenX, paddingBottom: 40, gap: 12 },
  card: { borderRadius: spacing.radius, borderWidth: 1, padding: 16, gap: 10 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 15, fontWeight: '700' },
  pct: { fontSize: 14, fontWeight: '700' },
  track: { height: 7, borderRadius: 99, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 99 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between' },
  meta: { fontSize: 12 },
  emptyText: { fontSize: 13, textAlign: 'center', paddingVertical: 8 },
  modalBody: { gap: 12, paddingTop: 6 },
  curRow: { flexDirection: 'row', gap: 10 },
  curPill: { flex: 1, paddingVertical: 10, borderRadius: 10, borderWidth: 1, alignItems: 'center' },
  input: { borderWidth: 1, borderRadius: spacing.radiusSm, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 },
  saveBtn: { borderRadius: spacing.radiusSm, paddingVertical: 14, alignItems: 'center' },
  delBtn: { alignItems: 'center', paddingVertical: 8 },
});
