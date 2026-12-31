import { Plus } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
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
import { TopBar } from '@/components/TopBar';
import { useApp } from '@/context/AppContext';
import {
  convertCurrency,
  getEntryCurrencies,
  sanitizeDecimalInput,
} from '@/lib/currencies';
import { spacing, useTheme } from '@/theme/colors';
import type { Asset, SupportedCurrency } from '@/types/finance';

const SUB_TABS = [
  { id: 'assets', label: 'Assets' },
  { id: 'liabilities', label: 'Liabilities' },
  { id: 'insights', label: 'Insights' },
  { id: 'allocation', label: 'Allocation' },
] as const;

const ASSET_CATEGORIES = [
  { id: 'equity', label: 'Stocks / MF', color: '#2b6cb0' },
  { id: 'debt', label: 'FD / Debt', color: '#0d9488' },
  { id: 'commodities', label: 'Gold / Silver', color: '#d97706' },
  { id: 'real_estate', label: 'Property', color: '#ea580c' },
  { id: 'cash', label: 'Cash', color: '#15803D' },
  { id: 'other', label: 'Other', color: '#64748b' },
];

export default function WealthScreen() {
  const { colors } = useTheme();
  const {
    wealthSubTab,
    setWealthSubTab,
    accounts,
    accountBalances,
    assets,
    totalAccountAssets,
    totalCustomAssets,
    totalAssets,
    totalLiabilities,
    netWorth,
    baseCurrency,
    exchangeRates,
    saveAsset,
    deleteAsset,
  } = useApp();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('equity');
  const [currency, setCurrency] = useState<SupportedCurrency>('INR');
  const [currentValue, setCurrentValue] = useState('');
  const [investedAmount, setInvestedAmount] = useState('');
  const [error, setError] = useState<string | null>(null);

  const openNew = () => {
    setEditing(null);
    setName('');
    setCategory('equity');
    setCurrency(baseCurrency === 'INR' ? 'INR' : 'AED');
    setCurrentValue('');
    setInvestedAmount('');
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (asset: Asset) => {
    setEditing(asset);
    setName(asset.name);
    setCategory(asset.category);
    setCurrency(asset.currency);
    setCurrentValue(String(asset.currentValue));
    setInvestedAmount(String(asset.investedAmount));
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Enter an asset name.');
      return;
    }
    await saveAsset({
      id: editing?.id,
      name: name.trim(),
      category,
      currency,
      currentValue: Number.parseFloat(currentValue) || 0,
      investedAmount: Number.parseFloat(investedAmount) || 0,
    });
    setModalOpen(false);
  };

  const handleDelete = () => {
    if (!editing) return;
    Alert.alert('Delete asset', `Remove "${editing.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteAsset(editing.id);
          setModalOpen(false);
        },
      },
    ]);
  };

  const liabilityAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          // A card with a negative balance is overpaid, so nothing is owed on it.
          a.type === 'credit_card'
            ? (accountBalances[a.id] ?? 0) > 0
            : (accountBalances[a.id] ?? 0) < 0
      ),
    [accountBalances, accounts]
  );

  const insights = useMemo(() => {
    let invested = 0;
    let current = 0;
    for (const a of assets) {
      if (a.investedAmount <= 0) continue;
      invested += convertCurrency(a.investedAmount, a.currency, baseCurrency, exchangeRates);
      current += convertCurrency(a.currentValue, a.currency, baseCurrency, exchangeRates);
    }
    const gain = current - invested;
    const pct = invested > 0 ? (gain / invested) * 100 : 0;
    return { invested, current, gain, pct };
  }, [assets, baseCurrency, exchangeRates]);

  const allocationRows = useMemo(() => {
    const map: Record<string, number> = { cash: totalAccountAssets };
    for (const a of assets) {
      const val = convertCurrency(a.currentValue, a.currency, baseCurrency, exchangeRates);
      map[a.category] = (map[a.category] ?? 0) + val;
    }
    return ASSET_CATEGORIES.map((c) => ({
      ...c,
      amount: map[c.id] ?? 0,
      pct: totalAssets > 0 ? ((map[c.id] ?? 0) / totalAssets) * 100 : 0,
    })).filter((r) => r.amount > 0);
  }, [assets, baseCurrency, exchangeRates, totalAccountAssets, totalAssets]);

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={['top']}
    >
      <TopBar
        title="Wealth"
        rightExtra={
          <Pressable
            onPress={openNew}
            style={[
              styles.addIconBtn,
              { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder },
            ]}
          >
            <Plus size={16} color={colors.primary} strokeWidth={2.4} />
          </Pressable>
        }
      />

      {/* Underline sub-tabs */}
      <View style={[styles.tabRow, { borderBottomColor: colors.border }]}>
        {SUB_TABS.map((t) => {
          const active = wealthSubTab === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => setWealthSubTab(t.id)}
              style={[
                styles.subTab,
                active && { borderBottomColor: colors.primary, borderBottomWidth: 2 },
              ]}
            >
              <Text
                style={[
                  styles.subTabText,
                  { color: active ? colors.primary : colors.textMuted },
                ]}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {wealthSubTab === 'assets' ? (
          <>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.cardLabel, { color: colors.textMuted }]}>
                Total Assets
              </Text>
              <AmountText
                amount={totalAssets}
                currency={baseCurrency}
                style={[styles.bigValue, { color: colors.income }]}
              />
              <Pressable
                onPress={openNew}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.primaryBtnText, { color: colors.primaryForeground }]}>
                  + Add asset
                </Text>
              </Pressable>
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                Cash & Savings
              </Text>
              <AmountText
                amount={totalAccountAssets}
                currency={baseCurrency}
                style={[styles.rowAmount, { color: colors.text }]}
              />
            </View>

            {assets.length > 0 ? (
              <View
                style={[
                  styles.listCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                {assets.map((asset, idx) => (
                  <Pressable
                    key={asset.id}
                    onPress={() => openEdit(asset)}
                    style={[
                      styles.row,
                      idx > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                    ]}
                  >
                    <View style={styles.rowLeft}>
                      <Text style={[styles.rowTitle, { color: colors.text }]}>
                        {asset.name}
                      </Text>
                      <Text style={[styles.rowMeta, { color: colors.textSubtle }]}>
                        {ASSET_CATEGORIES.find((c) => c.id === asset.category)?.label ??
                          asset.category}
                      </Text>
                    </View>
                    <AmountText
                      amount={asset.currentValue}
                      currency={asset.currency}
                      style={[styles.rowAmount, { color: colors.text }]}
                    />
                  </Pressable>
                ))}
              </View>
            ) : (
              <Text style={[styles.empty, { color: colors.textMuted }]}>
                No custom assets yet. Add gold, stocks, or property above.
              </Text>
            )}
          </>
        ) : null}

        {wealthSubTab === 'liabilities' ? (
          <>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.cardLabel, { color: colors.textMuted }]}>
                Total Liabilities
              </Text>
              <AmountText
                amount={totalLiabilities}
                currency={baseCurrency}
                style={[styles.bigValue, { color: colors.expense }]}
              />
            </View>

            {liabilityAccounts.length === 0 ? (
              <Text style={[styles.empty, { color: colors.textMuted }]}>
                No credit card balances or debts.
              </Text>
            ) : (
              <View
                style={[
                  styles.listCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                {liabilityAccounts.map((acc, idx) => (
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
                        {acc.type === 'credit_card' ? 'Credit Card' : 'Overdrawn'}
                      </Text>
                    </View>
                    <AmountText
                      amount={Math.abs(accountBalances[acc.id] ?? 0)}
                      currency={acc.currency}
                      style={[styles.rowAmount, { color: colors.expense }]}
                    />
                  </View>
                ))}
              </View>
            )}
          </>
        ) : null}

        {wealthSubTab === 'insights' ? (
          <>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.cardLabel, { color: colors.textMuted }]}>
                Net Worth
              </Text>
              <AmountText
                amount={netWorth}
                currency={baseCurrency}
                style={[styles.bigValue, { color: colors.text }]}
              />
              <Text style={[styles.rowMeta, { color: colors.textMuted }]}>
                Custom assets value:{' '}
                <AmountText amount={totalCustomAssets} currency={baseCurrency} hideDecimalsIfWhole />
              </Text>
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                Asset Gain / Loss
              </Text>
              {insights.invested > 0 ? (
                <>
                  <AmountText
                    amount={insights.gain}
                    currency={baseCurrency}
                    showSign
                    style={[
                      styles.bigValue,
                      { color: insights.gain >= 0 ? colors.income : colors.expense },
                    ]}
                  />
                  <Text style={[styles.rowMeta, { color: colors.textMuted }]}>
                    {insights.pct >= 0 ? '+' : ''}
                    {insights.pct.toFixed(1)}% vs purchase price
                  </Text>
                </>
              ) : (
                <Text style={[styles.rowMeta, { color: colors.textMuted }]}>
                  Add a purchase price to your assets to track returns.
                </Text>
              )}
            </View>
          </>
        ) : null}

        {wealthSubTab === 'allocation' ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Asset Allocation
            </Text>
            {allocationRows.length === 0 ? (
              <Text style={[styles.rowMeta, { color: colors.textMuted }]}>
                Add accounts or assets to see your allocation.
              </Text>
            ) : (
              allocationRows.map((row) => (
                <View key={row.id} style={styles.allocRow}>
                  <View style={styles.allocTop}>
                    <Text style={[styles.rowTitle, { color: colors.text }]}>
                      {row.label}
                    </Text>
                    <Text style={[styles.rowMeta, { color: colors.textMuted }]}>
                      {row.pct.toFixed(1)}%
                    </Text>
                  </View>
                  <View style={[styles.track, { backgroundColor: colors.surfaceMuted }]}>
                    <View
                      style={[
                        styles.fill,
                        { width: `${Math.min(100, row.pct)}%`, backgroundColor: row.color },
                      ]}
                    />
                  </View>
                </View>
              ))
            )}
          </View>
        ) : null}
      </ScrollView>

      <SheetModal
        visible={modalOpen}
        title={editing ? 'Edit Asset' : 'Add Asset'}
        onClose={() => setModalOpen(false)}
      >
        <ScrollView contentContainerStyle={styles.modalBody} keyboardShouldPersistTaps="handled">
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Asset name (e.g. Gold Coin, Nifty 50)"
            placeholderTextColor={colors.textSubtle}
            style={[
              styles.input,
              { backgroundColor: colors.background, borderColor: colors.border, color: colors.text },
            ]}
          />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {ASSET_CATEGORIES.map((c) => {
              const active = category === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setCategory(c.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primarySoft : colors.background,
                      borderColor: active ? colors.primaryBorder : colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.chipText, { color: active ? colors.primary : colors.text }]}>
                    {c.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.curRow}>
            {getEntryCurrencies(editing?.currency).map((code) => {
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

          <TextInput
            value={currentValue}
            onChangeText={(t) => setCurrentValue(sanitizeDecimalInput(t))}
            placeholder="Current value"
            placeholderTextColor={colors.textSubtle}
            keyboardType="decimal-pad"
            style={[
              styles.input,
              { backgroundColor: colors.background, borderColor: colors.border, color: colors.text },
            ]}
          />

          <TextInput
            value={investedAmount}
            onChangeText={(t) => setInvestedAmount(sanitizeDecimalInput(t))}
            placeholder="Purchase price (optional)"
            placeholderTextColor={colors.textSubtle}
            keyboardType="decimal-pad"
            style={[
              styles.input,
              { backgroundColor: colors.background, borderColor: colors.border, color: colors.text },
            ]}
          />

          {error ? (
            <Text style={[styles.rowMeta, { color: colors.expense }]}>{error}</Text>
          ) : null}

          <Pressable
            onPress={() => void handleSave()}
            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
          >
            <Text style={[styles.primaryBtnText, { color: colors.primaryForeground }]}>
              {editing ? 'Save Changes' : 'Add Asset'}
            </Text>
          </Pressable>

          {editing ? (
            <Pressable onPress={handleDelete} style={styles.deleteBtn}>
              <Text style={[styles.deleteText, { color: colors.expense }]}>
                Delete Asset
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </SheetModal>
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
  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.screenX,
    borderBottomWidth: 1,
  },
  subTab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
  },
  subTabText: { fontSize: 13, fontWeight: '600' },
  container: {
    paddingHorizontal: spacing.screenX,
    paddingTop: 14,
    paddingBottom: 100,
    gap: spacing.cardGap,
  },
  card: {
    borderRadius: spacing.radius,
    borderWidth: 1,
    padding: spacing.cardPad,
    gap: 10,
  },
  listCard: {
    borderRadius: spacing.radius,
    borderWidth: 1,
    overflow: 'hidden',
  },
  cardLabel: { fontSize: 13, fontWeight: '500' },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  bigValue: { fontSize: 30, fontWeight: '700', letterSpacing: -0.6 },
  primaryBtn: {
    borderRadius: spacing.radiusSm,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  primaryBtnText: { fontSize: 14, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
    gap: 10,
  },
  rowLeft: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 15, fontWeight: '600' },
  rowMeta: { fontSize: 12 },
  rowAmount: { fontSize: 15, fontWeight: '700' },
  empty: { fontSize: 13, textAlign: 'center', paddingVertical: 18 },
  allocRow: { gap: 6, marginTop: 4 },
  allocTop: { flexDirection: 'row', justifyContent: 'space-between' },
  track: { height: 8, borderRadius: 99, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 99 },
  modalBody: { gap: 12, paddingTop: 6, paddingBottom: 10 },
  input: {
    borderWidth: 1,
    borderRadius: spacing.radiusSm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  chips: { gap: 8 },
  curRow: { flexDirection: 'row', gap: 10 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: spacing.radiusPill,
    borderWidth: 1,
  },
  chipText: { fontSize: 13, fontWeight: '600' },
  deleteBtn: { alignItems: 'center', paddingVertical: 8 },
  deleteText: { fontSize: 14, fontWeight: '600' },
});
