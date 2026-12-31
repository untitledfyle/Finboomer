import NetInfo from '@react-native-community/netinfo';
import type { Session } from '@supabase/supabase-js';
import * as Crypto from 'expo-crypto';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { FALLBACK_CATEGORIES } from '@/lib/categories';
import { convertCurrency, getTodayIso } from '@/lib/currencies';
import {
  clearLocalUserData,
  deleteLocalAccountAndEnqueue,
  deleteLocalAssetAndEnqueue,
  deleteLocalBudgetAndEnqueue,
  deleteLocalCategoryAndEnqueue,
  deleteLocalGoalAndEnqueue,
  deleteLocalTransactionAndEnqueue,
  loadLocalSnapshot,
  saveLocalAccountAndEnqueue,
  saveLocalAssetAndEnqueue,
  saveLocalBudgetAndEnqueue,
  saveLocalCategoryAndEnqueue,
  saveLocalGoalAndEnqueue,
  saveLocalTransactionAndEnqueue,
  setMeta,
} from '@/lib/db';
import {
  cancelSyncReminder,
  ensureNotificationPermissions,
  reschedule24HourSyncReminder,
} from '@/lib/notifications';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  refreshCategoriesAndAccounts,
  syncWithSupabase,
  type SyncResult,
} from '@/lib/sync';
import { ThemeProvider, type ThemeMode } from '@/theme/colors';
import type {
  Account,
  Asset,
  BudgetItem,
  Category,
  CurrencyCode,
  Goal,
  Member,
  SupportedCurrency,
  SyncState,
  Transaction,
  TransactionType,
} from '@/types/finance';

export interface SaveTransactionInput {
  id?: string;
  type: TransactionType;
  amount: number;
  currency: SupportedCurrency;
  categoryId?: string;
  accountId?: string;
  fromAccountId?: string;
  toAccountId?: string;
  description?: string;
  notes?: string;
  date?: string;
  isInternalTransfer?: boolean;
}

export interface SaveAccountInput {
  id?: string;
  name: string;
  type: Account['type'];
  institution?: string;
  last4?: string;
  currency: SupportedCurrency;
  openingBalance: number;
  creditLimit?: number;
  uninvestedCash?: number;
  notes?: string;
}

export interface SaveAssetInput {
  id?: string;
  name: string;
  category: string;
  productType?: string;
  currency: SupportedCurrency;
  investedAmount: number;
  currentValue: number;
  notes?: string;
}

export interface SaveGoalInput {
  id?: string;
  name: string;
  targetAmount: number;
  manualSavedAmount: number;
  currency: SupportedCurrency;
  targetDate: string;
  template?: string;
  notes?: string;
}

interface AppContextValue {
  ready: boolean;
  session: Session | null;
  hasCachedData: boolean;
  supabaseConfigured: boolean;
  isOnline: boolean;
  isWifi: boolean;
  syncState: SyncState;
  syncError: string | null;
  lastSyncedAt: string | null;
  pendingCount: number;

  // UI preferences
  privacyMode: boolean;
  togglePrivacy: () => void;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  reminderEnabled: boolean;
  setReminderEnabled: (enabled: boolean) => Promise<void>;
  setBaseCurrency: (currency: CurrencyCode) => Promise<void>;

  // Navigation helper for deep tab/sub-tab links
  moneySubTab: 'transactions' | 'budget' | 'insights';
  setMoneySubTab: (tab: 'transactions' | 'budget' | 'insights') => void;
  wealthSubTab: 'assets' | 'liabilities' | 'insights' | 'allocation';
  setWealthSubTab: (tab: 'assets' | 'liabilities' | 'insights' | 'allocation') => void;

  // Data
  members: Member[];
  categories: Category[];
  accounts: Account[];
  assets: Asset[];
  goals: Goal[];
  transactions: Transaction[];
  budgets: BudgetItem[];
  baseCurrency: SupportedCurrency;
  exchangeRates: Record<string, number>;

  // Computed totals (in baseCurrency)
  accountBalances: Record<string, number>;
  totalAccountAssets: number;
  totalCustomAssets: number;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  totalBalance: number;

  // CRUD actions
  addTransaction: (input: SaveTransactionInput) => Promise<void>;
  updateTransaction: (input: SaveTransactionInput & { id: string }) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  saveAccount: (input: SaveAccountInput) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;
  saveAsset: (input: SaveAssetInput) => Promise<void>;
  deleteAsset: (id: string) => Promise<void>;
  saveBudget: (input: { id?: string; monthYear: string; categoryId: string; plannedAmount: number }) => Promise<void>;
  deleteBudget: (id: string) => Promise<void>;
  saveGoal: (input: SaveGoalInput) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  saveCategory: (cat: Partial<Category> & { name: string; type: 'expense' | 'income' }) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;

  // Sync / session
  syncNow: (overrideUserId?: string) => Promise<SyncResult | null>;
  refreshCatalog: () => Promise<void>;
  /** Re-downloads everything. Resolves to an error message if it was not safe to clear. */
  clearLocalCacheOnly: () => Promise<string | null>;
  signOut: () => Promise<void>;
  getCategoryById: (id?: string) => Category | undefined;
  getAccountById: (id?: string) => Account | undefined;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [isWifi, setIsWifi] = useState(false);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);

  const [privacyMode, setPrivacyMode] = useState(false);
  const [themeMode, setThemeModeState] = useState<ThemeMode>('light');
  const [reminderEnabled, setReminderEnabledState] = useState(true);
  const [moneySubTab, setMoneySubTab] = useState<'transactions' | 'budget' | 'insights'>('transactions');
  const [wealthSubTab, setWealthSubTab] = useState<'assets' | 'liabilities' | 'insights' | 'allocation'>('assets');

  const [members, setMembers] = useState<Member[]>([]);
  const [categories, setCategories] = useState<Category[]>(FALLBACK_CATEGORIES);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);
  const [baseCurrency, setBaseCurrencyState] = useState<SupportedCurrency>('INR');
  const [exchangeRates, setExchangeRates] = useState<Record<string, number>>({});

  const syncingRef = useRef(false);
  const resyncRequestedRef = useRef(false);
  const wasWifiRef = useRef(false);
  const configured = isSupabaseConfigured();

  const hydrateFromLocal = useCallback(async () => {
    const snap = await loadLocalSnapshot();
    setMembers(snap.members);
    setCategories(snap.categories.length > 0 ? snap.categories : FALLBACK_CATEGORIES);
    setAccounts(snap.accounts);
    setAssets(snap.assets);
    setGoals(snap.goals);
    setTransactions(snap.transactions);
    setBudgets(snap.budgets);
    setLastSyncedAt(snap.lastSyncedAt);
    setBaseCurrencyState(snap.baseCurrency);
    setExchangeRates(snap.exchangeRates);
    setThemeModeState(snap.themeMode);
    setReminderEnabledState(snap.reminderEnabled);
    setPendingCount(snap.pendingCount);
    return snap;
  }, []);

  const syncNow = useCallback(
    async (overrideUserId?: string): Promise<SyncResult | null> => {
      const targetUserId = overrideUserId ?? session?.user?.id;
      if (!configured) {
        const msg =
          'Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY in .env.';
        setSyncError(msg);
        setSyncState('error');
        return { ok: false, pushed: 0, failed: 1, error: msg };
      }
      if (!targetUserId) {
        setSyncState('error');
        setSyncError('You are signed out. Sign in from the More tab to sync.');
        return { ok: false, pushed: 0, failed: 0, error: 'Signed out' };
      }
      if (syncingRef.current) {
        // Changes made mid-sync may have missed this pass, so run another one after it.
        resyncRequestedRef.current = true;
        return null;
      }

      const net = await NetInfo.fetch();
      if (!net.isConnected || net.isInternetReachable === false) {
        setSyncState('offline');
        setSyncError('Device is offline. Connect to Wi-Fi or mobile data to sync.');
        return { ok: false, pushed: 0, failed: 0, error: 'Offline' };
      }

      syncingRef.current = true;
      setSyncState('syncing');
      setSyncError(null);
      try {
        let result: SyncResult;
        do {
          resyncRequestedRef.current = false;
          result = await syncWithSupabase(targetUserId);
          await hydrateFromLocal();
        } while (resyncRequestedRef.current && result.ok);
        if (result.ok) {
          setSyncState('synced');
          setSyncError(null);
        } else {
          setSyncState('error');
          setSyncError(result.error ?? 'Failed to sync with Supabase.');
        }
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to sync with Supabase.';
        setSyncState('error');
        setSyncError(msg);
        return { ok: false, pushed: 0, failed: 1, error: msg };
      } finally {
        syncingRef.current = false;
      }
    },
    [configured, hydrateFromLocal, session?.user?.id]
  );

  useEffect(() => {
    let active = true;

    async function boot() {
      try {
        const snap = await hydrateFromLocal();
        // Offline-first: with cached data, don't hold the UI while the session is restored.
        // Refreshing an expired token without a connection can take a long time.
        const cached =
          snap.lastSyncedAt || snap.members.length || snap.accounts.length || snap.transactions.length;
        if (active && cached) setReady(true);
      } catch (err) {
        console.warn('Could not load local data', err);
      }
      ensureNotificationPermissions().catch(() => {});

      try {
        if (configured) {
          const { data } = await supabase.auth.getSession();
          if (active) setSession(data.session);
        }
      } catch (err) {
        console.warn('Could not restore the session', err);
      } finally {
        if (active) setReady(true);
      }
    }

    boot();

    if (!configured) {
      return () => {
        active = false;
      };
    }

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [configured, hydrateFromLocal]);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      const wifi = online && state.type === 'wifi';
      setIsOnline(online);
      setIsWifi(wifi);

      if (!online) {
        setSyncState('offline');
      } else {
        setSyncState((prev) => (prev === 'offline' ? 'idle' : prev));
      }
      if (wifi && !wasWifiRef.current && session?.user?.id && configured) {
        void syncNow();
      }

      wasWifiRef.current = wifi;
    });

    return () => unsubscribe();
  }, [configured, session?.user?.id, syncNow]);

  useEffect(() => {
    if (ready && session?.user?.id && configured && isOnline) {
      void syncNow();
    }
  }, [ready, session?.user?.id, configured, isOnline, syncNow]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    void setMeta('theme_mode', mode);
  }, []);

  const setBaseCurrency = useCallback(async (currency: CurrencyCode) => {
    setBaseCurrencyState(currency);
    await setMeta('base_currency', currency);
  }, []);

  const setReminderEnabled = useCallback(async (enabled: boolean) => {
    setReminderEnabledState(enabled);
    await setMeta('reminder_enabled', enabled ? 'true' : 'false');
    if (enabled) {
      await reschedule24HourSyncReminder().catch(() => {});
    } else {
      await cancelSyncReminder().catch(() => {});
    }
  }, []);

  const refreshCatalog = useCallback(async () => {
    if (!configured || !session?.user?.id || !isOnline) return;
    try {
      const updated = await refreshCategoriesAndAccounts(session.user.id);
      if (updated) {
        await hydrateFromLocal();
      }
    } catch {
      // Keep local catalog quietly
    }
  }, [configured, hydrateFromLocal, isOnline, session?.user?.id]);

  // Saves are complete once stored locally; the UI must not wait for the network.
  const syncInBackground = useCallback(() => {
    if (isWifi && session?.user?.id && configured) {
      void syncNow();
    } else if (!isOnline) {
      setSyncState('offline');
    }
  }, [configured, isOnline, isWifi, session?.user?.id, syncNow]);

  const defaultMemberId = useMemo(
    () => (members.find((m) => m.isDefault) ?? members[0])?.id,
    [members]
  );

  const addTransaction = useCallback(
    async (input: SaveTransactionInput) => {
      const selectedCat = categories.find((c) => c.id === input.categoryId);
      const fallbackDesc =
        input.description?.trim() ||
        selectedCat?.name ||
        (input.type === 'income'
          ? 'Income'
          : input.type === 'transfer'
          ? 'Transfer'
          : 'Expense');

      const tx: Transaction = {
        id: input.id ?? Crypto.randomUUID(),
        profileId: defaultMemberId,
        type: input.type,
        amount: Math.round(input.amount * 100) / 100,
        currency: input.currency,
        date: input.date?.trim() || getTodayIso(),
        categoryId: input.type === 'transfer' ? undefined : input.categoryId,
        accountId:
          input.type === 'transfer'
            ? undefined
            : input.accountId ?? accounts[0]?.id,
        fromAccountId: input.type === 'transfer' ? input.fromAccountId : undefined,
        toAccountId: input.type === 'transfer' ? input.toAccountId : undefined,
        description: fallbackDesc,
        tags: [],
        notes: input.notes?.trim() || undefined,
        isInternalTransfer:
          input.type === 'transfer' ? true : Boolean(input.isInternalTransfer),
        createdAt: new Date().toISOString(),
        pendingSync: true,
      };

      await saveLocalTransactionAndEnqueue(tx);
      await hydrateFromLocal();

      syncInBackground();
    },
    [accounts, categories, defaultMemberId, hydrateFromLocal, syncInBackground]
  );

  const updateTransaction = useCallback(
    async (input: SaveTransactionInput & { id: string }) => {
      const existing = transactions.find((t) => t.id === input.id);
      const selectedCat = categories.find((c) => c.id === input.categoryId);
      const previousCat = categories.find((c) => c.id === existing?.categoryId);
      // An auto-filled description is just the category name, so it follows the category.
      const typedDescription = input.description?.trim();
      const description =
        typedDescription && typedDescription !== previousCat?.name ? typedDescription : undefined;
      const tx: Transaction = {
        id: input.id,
        profileId: existing?.profileId ?? defaultMemberId,
        type: input.type,
        amount: Math.round(input.amount * 100) / 100,
        currency: input.currency,
        date: input.date?.trim() || existing?.date || getTodayIso(),
        categoryId: input.type === 'transfer' ? undefined : input.categoryId,
        accountId: input.type === 'transfer' ? undefined : input.accountId,
        fromAccountId: input.type === 'transfer' ? input.fromAccountId : undefined,
        toAccountId: input.type === 'transfer' ? input.toAccountId : undefined,
        description:
          description ||
          selectedCat?.name ||
          existing?.description ||
          'Transaction',
        tags: existing?.tags ?? [],
        notes: input.notes?.trim() || undefined,
        isInternalTransfer:
          input.type === 'transfer' ? true : Boolean(input.isInternalTransfer),
        createdAt: existing?.createdAt ?? new Date().toISOString(),
        pendingSync: true,
      };

      await saveLocalTransactionAndEnqueue(tx);
      await hydrateFromLocal();
      syncInBackground();
    },
    [categories, defaultMemberId, hydrateFromLocal, syncInBackground, transactions]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      await deleteLocalTransactionAndEnqueue(id);
      await hydrateFromLocal();
      syncInBackground();
    },
    [hydrateFromLocal, syncInBackground]
  );

  const saveAccount = useCallback(
    async (input: SaveAccountInput) => {
      // Keep fields the form doesn't show, otherwise an edit would erase them on the server.
      const existing = input.id ? accounts.find((a) => a.id === input.id) : undefined;
      const acc: Account = {
        id: input.id ?? Crypto.randomUUID(),
        profileId: existing?.profileId ?? defaultMemberId,
        type: input.type,
        name: input.name.trim(),
        institution: (input.institution ?? existing?.institution)?.trim() || undefined,
        last4: input.last4?.trim().slice(-4) || undefined,
        currency: input.currency,
        openingBalance: Math.round(input.openingBalance * 100) / 100,
        creditLimit:
          input.creditLimit != null ? Math.round(input.creditLimit * 100) / 100 : undefined,
        uninvestedCash:
          input.uninvestedCash != null
            ? Math.round(input.uninvestedCash * 100) / 100
            : existing?.uninvestedCash,
        notes: (input.notes ?? existing?.notes)?.trim() || undefined,
        pendingSync: true,
      };
      await saveLocalAccountAndEnqueue(acc);
      await hydrateFromLocal();
      syncInBackground();
    },
    [accounts, defaultMemberId, hydrateFromLocal, syncInBackground]
  );

  const deleteAccount = useCallback(
    async (id: string) => {
      await deleteLocalAccountAndEnqueue(id);
      await hydrateFromLocal();
      syncInBackground();
    },
    [hydrateFromLocal, syncInBackground]
  );

  const saveAsset = useCallback(
    async (input: SaveAssetInput) => {
      const now = new Date().toISOString();
      const existing = input.id ? assets.find((a) => a.id === input.id) : undefined;
      const asset: Asset = {
        id: input.id ?? Crypto.randomUUID(),
        profileId: existing?.profileId ?? defaultMemberId,
        category: input.category,
        productType:
          input.productType ??
          (existing?.category === input.category ? existing.productType : input.category),
        name: input.name.trim(),
        currency: input.currency,
        investedAmount: Math.round(input.investedAmount * 100) / 100,
        currentValue: Math.round(input.currentValue * 100) / 100,
        accountId: existing?.accountId,
        notes: (input.notes ?? existing?.notes)?.trim() || undefined,
        updatedAt: now,
        createdAt: existing?.createdAt ?? now,
        pendingSync: true,
      };
      await saveLocalAssetAndEnqueue(asset);
      await hydrateFromLocal();
      syncInBackground();
    },
    [assets, defaultMemberId, hydrateFromLocal, syncInBackground]
  );

  const deleteAsset = useCallback(
    async (id: string) => {
      await deleteLocalAssetAndEnqueue(id);
      await hydrateFromLocal();
      syncInBackground();
    },
    [hydrateFromLocal, syncInBackground]
  );

  const saveBudget = useCallback(
    async (input: { id?: string; monthYear: string; categoryId: string; plannedAmount: number }) => {
      const existing = budgets.find(
        (b) =>
          (input.id && b.id === input.id) ||
          (b.monthYear === input.monthYear && b.categoryId === input.categoryId)
      );
      const budget: BudgetItem = {
        id: existing?.id ?? input.id ?? Crypto.randomUUID(),
        profileId: existing?.profileId ?? defaultMemberId,
        monthYear: input.monthYear,
        categoryId: input.categoryId,
        plannedAmount: Math.round(input.plannedAmount * 100) / 100,
        pendingSync: true,
      };
      await saveLocalBudgetAndEnqueue(budget);
      await hydrateFromLocal();
      syncInBackground();
    },
    [budgets, defaultMemberId, hydrateFromLocal, syncInBackground]
  );

  const deleteBudget = useCallback(
    async (id: string) => {
      await deleteLocalBudgetAndEnqueue(id);
      await hydrateFromLocal();
      syncInBackground();
    },
    [hydrateFromLocal, syncInBackground]
  );

  const saveGoal = useCallback(
    async (input: SaveGoalInput) => {
      const existing = input.id ? goals.find((g) => g.id === input.id) : undefined;
      const goal: Goal = {
        id: input.id ?? Crypto.randomUUID(),
        profileId: existing?.profileId ?? defaultMemberId,
        template: input.template ?? existing?.template ?? 'custom',
        name: input.name.trim(),
        targetAmount: Math.round(input.targetAmount * 100) / 100,
        currency: input.currency,
        targetDate: input.targetDate,
        manualSavedAmount: Math.round(input.manualSavedAmount * 100) / 100,
        notes: (input.notes ?? existing?.notes)?.trim() || undefined,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
        pendingSync: true,
      };
      await saveLocalGoalAndEnqueue(goal);
      await hydrateFromLocal();
      syncInBackground();
    },
    [defaultMemberId, goals, hydrateFromLocal, syncInBackground]
  );

  const deleteGoal = useCallback(
    async (id: string) => {
      await deleteLocalGoalAndEnqueue(id);
      await hydrateFromLocal();
      syncInBackground();
    },
    [hydrateFromLocal, syncInBackground]
  );

  const saveCategory = useCallback(
    async (input: Partial<Category> & { name: string; type: 'expense' | 'income' }) => {
      const cat: Category = {
        id: input.id ?? `cat_${Crypto.randomUUID().slice(0, 8)}`,
        name: input.name.trim(),
        type: input.type,
        icon: input.icon ?? 'Tag',
        color: input.color ?? (input.type === 'income' ? '#15803D' : '#EA580C'),
        isDefault: Boolean(input.isDefault),
        excludedFromTotals: Boolean(input.excludedFromTotals),
      };
      await saveLocalCategoryAndEnqueue(cat);
      await hydrateFromLocal();
      syncInBackground();
    },
    [hydrateFromLocal, syncInBackground]
  );

  const deleteCategory = useCallback(
    async (id: string) => {
      await deleteLocalCategoryAndEnqueue(id);
      await hydrateFromLocal();
      syncInBackground();
    },
    [hydrateFromLocal, syncInBackground]
  );

  const clearLocalCacheOnly = useCallback(async () => {
    if (!session?.user?.id || !configured) return 'Sign in first, so your data can be downloaded again.';
    if (syncingRef.current) return 'A sync is running. Try again when it finishes.';
    // Push first: clearing also empties the queue, which would lose unsynced changes.
    const result = await syncNow();
    if (!result?.ok) {
      return `Nothing was cleared, because syncing failed first: ${result?.error ?? 'sync is busy'}`;
    }
    await clearLocalUserData();
    await hydrateFromLocal();
    await syncNow();
    return null;
  }, [configured, hydrateFromLocal, session?.user?.id, syncNow]);

  const signOut = useCallback(async () => {
    if (configured) {
      // 'local' always removes this device's session, even without a connection.
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    }
    // A sync still in flight would write the old data back after it is cleared.
    resyncRequestedRef.current = false;
    while (syncingRef.current) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    await clearLocalUserData();
    await hydrateFromLocal();
    setSession(null);
    setSyncState('idle');
    setSyncError(null);
  }, [configured, hydrateFromLocal]);

  const getCategoryById = useCallback(
    (id?: string) => categories.find((c) => c.id === id),
    [categories]
  );

  const getAccountById = useCallback(
    (id?: string) => accounts.find((a) => a.id === id),
    [accounts]
  );

  const hasCachedData = useMemo(
    () =>
      Boolean(lastSyncedAt) ||
      transactions.length > 0 ||
      accounts.length > 0 ||
      members.length > 0,
    [accounts.length, lastSyncedAt, members.length, transactions.length]
  );

  // Per-account live balances (in each account's native currency)
  const accountBalances = useMemo(() => {
    const map: Record<string, number> = {};
    for (const acc of accounts) {
      let bal =
        acc.type === 'broker'
          ? acc.uninvestedCash ?? acc.openingBalance
          : acc.openingBalance;

      for (const tx of transactions) {
        const converted = convertCurrency(
          tx.amount,
          tx.currency,
          acc.currency,
          exchangeRates
        );
        if (tx.type === 'transfer') {
          if (tx.fromAccountId === acc.id) {
            bal += acc.type === 'credit_card' ? converted : -converted;
          }
          if (tx.toAccountId === acc.id) {
            bal += acc.type === 'credit_card' ? -converted : converted;
          }
          continue;
        }
        if (tx.accountId !== acc.id) continue;
        if (tx.type === 'income') {
          bal += acc.type === 'credit_card' ? -converted : converted;
        } else if (tx.type === 'expense') {
          bal += acc.type === 'credit_card' ? converted : -converted;
        }
      }
      map[acc.id] = Math.round(bal * 100) / 100;
    }
    return map;
  }, [accounts, exchangeRates, transactions]);

  const { totalAccountAssets, totalCustomAssets, totalAssets, totalLiabilities, netWorth } =
    useMemo(() => {
      let accAssets = 0;
      let liabilities = 0;

      for (const acc of accounts) {
        const bal = accountBalances[acc.id] ?? 0;
        const converted = convertCurrency(bal, acc.currency, baseCurrency, exchangeRates);
        if (acc.type === 'credit_card') {
          liabilities += Math.max(0, converted);
        } else if (converted >= 0) {
          accAssets += converted;
        } else {
          liabilities += Math.abs(converted);
        }
      }

      const customAssets = assets.reduce(
        (sum, a) =>
          sum + convertCurrency(a.currentValue, a.currency, baseCurrency, exchangeRates),
        0
      );

      const tAssets = Math.round((accAssets + customAssets) * 100) / 100;
      const tLiab = Math.round(liabilities * 100) / 100;
      return {
        totalAccountAssets: Math.round(accAssets * 100) / 100,
        totalCustomAssets: Math.round(customAssets * 100) / 100,
        totalAssets: tAssets,
        totalLiabilities: tLiab,
        netWorth: Math.round((tAssets - tLiab) * 100) / 100,
      };
    }, [accountBalances, accounts, assets, baseCurrency, exchangeRates]);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      session,
      hasCachedData,
      supabaseConfigured: configured,
      isOnline,
      isWifi,
      syncState,
      syncError,
      lastSyncedAt,
      pendingCount,
      privacyMode,
      togglePrivacy: () => setPrivacyMode((p) => !p),
      themeMode,
      setThemeMode,
      reminderEnabled,
      setReminderEnabled,
      setBaseCurrency,
      moneySubTab,
      setMoneySubTab,
      wealthSubTab,
      setWealthSubTab,
      members,
      categories,
      accounts,
      assets,
      goals,
      transactions,
      budgets,
      baseCurrency,
      exchangeRates,
      accountBalances,
      totalAccountAssets,
      totalCustomAssets,
      totalAssets,
      totalLiabilities,
      netWorth,
      totalBalance: netWorth,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      saveAccount,
      deleteAccount,
      saveAsset,
      deleteAsset,
      saveBudget,
      deleteBudget,
      saveGoal,
      deleteGoal,
      saveCategory,
      deleteCategory,
      syncNow,
      refreshCatalog,
      clearLocalCacheOnly,
      signOut,
      getCategoryById,
      getAccountById,
    }),
    [
      accountBalances,
      accounts,
      addTransaction,
      assets,
      baseCurrency,
      budgets,
      categories,
      clearLocalCacheOnly,
      configured,
      deleteAccount,
      deleteAsset,
      deleteBudget,
      deleteCategory,
      deleteGoal,
      deleteTransaction,
      exchangeRates,
      getAccountById,
      getCategoryById,
      goals,
      hasCachedData,
      isOnline,
      isWifi,
      lastSyncedAt,
      members,
      moneySubTab,
      netWorth,
      pendingCount,
      privacyMode,
      ready,
      refreshCatalog,
      reminderEnabled,
      saveAccount,
      saveAsset,
      saveBudget,
      saveCategory,
      saveGoal,
      session,
      setBaseCurrency,
      setReminderEnabled,
      setThemeMode,
      signOut,
      syncError,
      syncNow,
      syncState,
      themeMode,
      totalAccountAssets,
      totalAssets,
      totalCustomAssets,
      totalLiabilities,
      transactions,
      updateTransaction,
      wealthSubTab,
    ]
  );

  return (
    <ThemeProvider mode={themeMode} setMode={setThemeMode}>
      <AppContext.Provider value={value}>{children}</AppContext.Provider>
    </ThemeProvider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
