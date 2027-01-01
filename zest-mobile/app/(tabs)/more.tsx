import { useRouter } from 'expo-router';
import {
  Bell,
  Calculator,
  Download,
  LogOut,
  Moon,
  RefreshCw,
  Sliders,
  Tags,
  Target,
  Trash2,
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SheetModal } from '@/components/SheetModal';
import { TopBar } from '@/components/TopBar';
import { useApp } from '@/context/AppContext';
import { SUPPORTED_ENTRY_CURRENCIES } from '@/lib/currencies';
import { spacing, useTheme } from '@/theme/colors';

export default function MoreScreen() {
  const router = useRouter();
  const { colors, isDark, toggleTheme } = useTheme();
  const {
    session,
    transactions,
    pendingCount,
    baseCurrency,
    setBaseCurrency,
    reminderEnabled,
    setReminderEnabled,
    syncNow,
    clearLocalCacheOnly,
    signOut,
  } = useApp();

  const [prefOpen, setPrefOpen] = useState(false);

  const userEmail = session?.user?.email ?? (session ? 'Signed in' : 'Tap to sign in and sync');
  const userName =
    (session?.user?.user_metadata?.full_name as string | undefined) ||
    session?.user?.email?.split('@')[0] ||
    (session ? 'Zest User' : 'Signed out');
  const initial = userName.slice(0, 1).toUpperCase();

  const handleExportCsv = async () => {
    const header = 'date,type,amount,currency,description,notes\n';
    const rows = transactions
      .map(
        (t) =>
          `${t.date},${t.type},${t.amount},${t.currency},"${t.description.replace(/"/g, '""')}","${(t.notes ?? '').replace(/"/g, '""')}"`
      )
      .join('\n');
    await Share.share({
      title: 'Zest Transactions Export',
      message: `${header}${rows}`,
    });
  };

  const handleSignOut = () => {
    const warning =
      pendingCount > 0
        ? `${pendingCount} change${pendingCount === 1 ? ' has' : 's have'} not been synced and will be lost. `
        : '';
    Alert.alert('Sign out', `${warning}Sign out and clear local cache on this device?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/sign-in');
        },
      },
    ]);
  };

  const handleClearCache = async () => {
    const problem = await clearLocalCacheOnly();
    if (problem) Alert.alert('Cache not cleared', problem);
  };

  const shortcuts = [
    {
      label: 'Goals',
      sub: 'Savings targets',
      icon: <Target size={20} color={colors.primary} />,
      bg: colors.primarySoft,
      onPress: () => router.push('/goals'),
    },
    {
      label: 'Calculators',
      sub: 'INR ↔ AED & EMI',
      icon: <Calculator size={20} color={colors.amber} />,
      bg: colors.amberSoft,
      onPress: () => router.push('/calculators'),
    },
    {
      label: 'Export CSV',
      sub: 'Share backup',
      icon: <Download size={20} color={colors.income} />,
      bg: colors.incomeSoft,
      onPress: () => void handleExportCsv(),
    },
    {
      label: 'Categories',
      sub: 'Manage tags',
      icon: <Tags size={20} color={colors.expense} />,
      bg: colors.expenseSoft,
      onPress: () => router.push('/categories'),
    },
  ];

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
      edges={['top']}
    >
      <TopBar title="More" />

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Card */}
        <Pressable
          onPress={session ? handleSignOut : () => router.push('/sign-in')}
          style={[
            styles.profileCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={[styles.avatar, { backgroundColor: colors.primarySoft }]}>
            <Text style={[styles.avatarText, { color: colors.primary }]}>
              {initial}
            </Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={[styles.profileName, { color: colors.text }]}>
              {userName}
            </Text>
            <Text style={[styles.profileEmail, { color: colors.textMuted }]}>
              {userEmail}
            </Text>
          </View>
          <LogOut size={18} color={colors.textSubtle} />
        </Pressable>

        {/* 2x2 Shortcut Grid */}
        <View style={styles.grid}>
          {shortcuts.map((item) => (
            <Pressable
              key={item.label}
              onPress={item.onPress}
              style={({ pressed }) => [
                styles.gridTile,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <View style={[styles.gridIcon, { backgroundColor: item.bg }]}>
                {item.icon}
              </View>
              <Text style={[styles.gridLabel, { color: colors.text }]}>
                {item.label}
              </Text>
              <Text style={[styles.gridSub, { color: colors.textMuted }]}>
                {item.sub}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Settings List */}
        <View
          style={[
            styles.listCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.listRow}>
            <Moon size={18} color={colors.textMuted} />
            <Text style={[styles.listLabel, { color: colors.text }]}>
              Dark mode
            </Text>
            <Switch
              value={isDark}
              onValueChange={toggleTheme}
              trackColor={{ false: colors.borderStrong, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <Pressable
            onPress={() => setPrefOpen(true)}
            style={[styles.listRow, { borderTopWidth: 1, borderTopColor: colors.border }]}
          >
            <Sliders size={18} color={colors.textMuted} />
            <Text style={[styles.listLabel, { color: colors.text }]}>
              Display currency
            </Text>
            <Text style={[styles.listValue, { color: colors.primary }]}>
              {baseCurrency}
            </Text>
          </Pressable>

          <View style={[styles.listRow, { borderTopWidth: 1, borderTopColor: colors.border }]}>
            <Bell size={18} color={colors.textMuted} />
            <Text style={[styles.listLabel, { color: colors.text }]}>
              24h sync reminder
            </Text>
            <Switch
              value={reminderEnabled}
              onValueChange={(v) => {
                void setReminderEnabled(v);
              }}
              trackColor={{ false: colors.borderStrong, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          <Pressable
            onPress={() => void syncNow()}
            style={[styles.listRow, { borderTopWidth: 1, borderTopColor: colors.border }]}
          >
            <RefreshCw size={18} color={colors.textMuted} />
            <Text style={[styles.listLabel, { color: colors.text }]}>
              Force Re-sync
            </Text>
          </Pressable>

          <Pressable
            onPress={() =>
              Alert.alert('Clear local cache', 'Re-download fresh data from Supabase?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Reset', style: 'destructive', onPress: () => void handleClearCache() },
              ])
            }
            style={[styles.listRow, { borderTopWidth: 1, borderTopColor: colors.border }]}
          >
            <Trash2 size={18} color={colors.expense} />
            <Text style={[styles.listLabel, { color: colors.expense }]}>
              Clear local cache
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      <SheetModal
        visible={prefOpen}
        title="Display Currency"
        onClose={() => setPrefOpen(false)}
      >
        <View style={styles.prefBody}>
          {SUPPORTED_ENTRY_CURRENCIES.map((code) => {
            const active = baseCurrency === code;
            return (
              <Pressable
                key={code}
                onPress={async () => {
                  await setBaseCurrency(code);
                  setPrefOpen(false);
                }}
                style={[
                  styles.prefOption,
                  {
                    backgroundColor: active ? colors.primarySoft : colors.background,
                    borderColor: active ? colors.primaryBorder : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.prefText,
                    { color: active ? colors.primary : colors.text },
                  ]}
                >
                  {code === 'INR' ? 'Indian Rupee (₹ INR)' : 'UAE Dirham (AED)'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </SheetModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: {
    paddingHorizontal: spacing.screenX,
    paddingTop: 6,
    paddingBottom: 100,
    gap: spacing.cardGap,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: spacing.radius,
    borderWidth: 1,
    padding: 15,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 99,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 18, fontWeight: '700' },
  profileInfo: { flex: 1, gap: 2 },
  profileName: { fontSize: 16, fontWeight: '700' },
  profileEmail: { fontSize: 13 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  gridTile: {
    width: '48%',
    borderRadius: spacing.radius,
    borderWidth: 1,
    padding: 15,
    gap: 6,
  },
  gridIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  gridLabel: { fontSize: 15, fontWeight: '700' },
  gridSub: { fontSize: 12 },
  listCard: {
    borderRadius: spacing.radius,
    borderWidth: 1,
    overflow: 'hidden',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  listLabel: { flex: 1, fontSize: 15, fontWeight: '500' },
  listValue: { fontSize: 14, fontWeight: '700' },
  prefBody: { gap: 10, paddingTop: 6 },
  prefOption: {
    padding: 14,
    borderRadius: spacing.radiusSm,
    borderWidth: 1,
  },
  prefText: { fontSize: 15, fontWeight: '600' },
});
