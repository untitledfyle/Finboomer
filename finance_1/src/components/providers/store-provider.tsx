"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
} from "react";
import { financeRepository } from "@/lib/repository";
import { createDemoState, createEmptyState } from "@/lib/seed";
import { convertCurrency } from "@/lib/formatters";
import { getEffectiveAssetValue } from "@/lib/calculations";
import { generateId, todayISO } from "@/lib/utils";
import type {
  Account,
  AllocationTarget,
  AppState,
  Asset,
  BudgetItem,
  Category,
  CategorisationRule,
  FinancialProfile,
  Goal,
  ImportBatch,
  Liability,
  RecurringPayment,
  SipPlanItem,
  Transaction,
  UserProfile,
  WealthSnapshot,
} from "@/lib/types";
import { useToast } from "./toast-provider";

interface StoreContextValue {
  state: AppState;
  hydrated: boolean;
  // Derived KPIs in base currency
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  unreadNotifications: number;
  // Data controls
  loadDemoData: () => void;
  clearAllData: () => void;
  replaceState: (next: AppState) => void;
  updateUser: (patch: Partial<UserProfile>) => void;
  updateFinancialProfile: (patch: Partial<FinancialProfile>) => void;
  markAllNotificationsRead: () => void;
  dismissOnboarding: () => void;
  // Accounts
  addAccount: (account: Omit<Account, "id" | "createdAt">) => Account;
  updateAccount: (id: string, patch: Partial<Account>) => void;
  deleteAccount: (id: string) => void;
  // Assets
  addAsset: (asset: Omit<Asset, "id" | "createdAt" | "updatedAt">) => Asset;
  updateAsset: (id: string, patch: Partial<Asset>) => void;
  deleteAsset: (id: string) => void;
  // Liabilities
  addLiability: (item: Omit<Liability, "id" | "createdAt">) => Liability;
  updateLiability: (id: string, patch: Partial<Liability>) => void;
  deleteLiability: (id: string) => void;
  // Snapshots
  takeSnapshot: (note?: string) => WealthSnapshot;
  addPastSnapshot: (snap: Omit<WealthSnapshot, "id">) => void;
  deleteSnapshot: (id: string) => void;
  // Allocation & SIP
  setAllocationTargets: (targets: AllocationTarget[]) => void;
  setMonthlySipBudget: (amount: number) => void;
  setSipPlanItems: (items: SipPlanItem[]) => void;
  // Categories
  addCategory: (cat: Omit<Category, "id" | "isDefault">) => Category;
  updateCategory: (id: string, patch: Partial<Category>) => void;
  deleteCategory: (id: string) => void;
  // Transactions
  addTransaction: (tx: Omit<Transaction, "id" | "createdAt">) => Transaction;
  addTransactionsBulk: (txs: Array<Omit<Transaction, "id" | "createdAt">>) => Transaction[];
  updateTransaction: (id: string, patch: Partial<Transaction>) => void;
  deleteTransaction: (id: string) => void;
  // Budgets
  saveMonthBudget: (monthYear: string, items: Array<{ categoryId: string; plannedAmount: number }>) => void;
  clearMonthBudget: (monthYear: string) => void;
  // Recurring & Rules
  addRecurring: (item: Omit<RecurringPayment, "id">) => void;
  updateRecurring: (id: string, patch: Partial<RecurringPayment>) => void;
  toggleRecurring: (id: string) => void;
  deleteRecurring: (id: string) => void;
  addRule: (rule: Omit<CategorisationRule, "id" | "createdAt">) => void;
  deleteRule: (id: string) => void;
  // Live Price & FX Sync
  applyPriceQuotes: (
    results: Array<{
      assetId: string;
      price: number;
      currency: string;
      asOf: string;
      ok: boolean;
    }>
  ) => number;
  updateExchangeRates: (rates: Record<string, number>) => void;
  // Goals
  addGoal: (goal: Omit<Goal, "id" | "createdAt">) => Goal;
  updateGoal: (id: string, patch: Partial<Goal>) => void;
  deleteGoal: (id: string) => void;
  // Import batches
  addImportBatch: (batch: Omit<ImportBatch, "id" | "createdAt">) => ImportBatch;
  undoImportBatch: (batchId: string) => void;
  importAssetsBulk: (
    assets: Array<Omit<Asset, "id" | "createdAt" | "updatedAt">>,
    mode: "append" | "update_by_name",
    meta: { sourceType: "asset_broker" | "asset_standard"; sourceName?: string; fileName: string }
  ) => ImportBatch;
  importTransactionsBulk: (
    txs: Array<Omit<Transaction, "id" | "createdAt">>,
    meta: { sourceType: "tx_bank" | "tx_standard"; sourceName?: string; fileName: string }
  ) => ImportBatch;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(() => createEmptyState());
  const [hydrated, setHydrated] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    const loaded = financeRepository.load();
    setState(loaded);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    financeRepository.save(state);
  }, [state, hydrated]);

  const baseCurrency = state.user.baseCurrency;
  const fxRates = state.exchangeRates;

  const totalAssets = useMemo(
    () =>
      state.assets.reduce(
        (sum, a) =>
          sum +
          convertCurrency(
            getEffectiveAssetValue(a),
            a.currency,
            baseCurrency,
            fxRates
          ),
        0
      ),
    [state.assets, baseCurrency, fxRates]
  );

  const totalLiabilities = useMemo(
    () =>
      state.liabilities.reduce(
        (sum, l) =>
          sum +
          convertCurrency(
            l.outstandingAmount,
            l.currency,
            baseCurrency,
            fxRates
          ),
        0
      ),
    [state.liabilities, baseCurrency, fxRates]
  );

  const netWorth = totalAssets - totalLiabilities;

  const unreadNotifications = useMemo(
    () => state.notifications.filter((n) => !n.read).length,
    [state.notifications]
  );

  const loadDemoData = useCallback(() => {
    const demo = createDemoState();
    setState(demo);
    financeRepository.save(demo);
    toast({
      title: "Sample data loaded",
      description: "Accounts, assets, transactions, budgets, and goals are ready.",
      variant: "success",
    });
  }, [toast]);

  const clearAllData = useCallback(() => {
    const fresh = financeRepository.clear();
    setState(fresh);
    toast({
      title: "All data cleared",
      description: "Your workspace has been reset to a clean slate.",
      variant: "default",
    });
  }, [toast]);

  const replaceState = useCallback(
    (next: AppState) => {
      const base = createEmptyState();
      const merged: AppState = {
        ...base,
        ...next,
        user: { ...base.user, ...next.user },
        financialProfile: { ...base.financialProfile, ...next.financialProfile },
        categories:
          next.categories && next.categories.length > 0
            ? next.categories
            : base.categories,
        allocationTargets:
          next.allocationTargets && next.allocationTargets.length > 0
            ? next.allocationTargets
            : base.allocationTargets,
      };
      setState(merged);
      financeRepository.save(merged);
      toast({
        title: "Backup restored",
        description: `Loaded ${merged.assets.length} assets and ${merged.transactions.length} transactions.`,
        variant: "success",
      });
    },
    [toast]
  );

  const updateUser = useCallback((patch: Partial<UserProfile>) => {
    setState((prev) => ({ ...prev, user: { ...prev.user, ...patch } }));
  }, []);

  const updateFinancialProfile = useCallback(
    (patch: Partial<FinancialProfile>) => {
      setState((prev) => ({
        ...prev,
        financialProfile: {
          ...prev.financialProfile,
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    []
  );

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const dismissOnboarding = useCallback(() => {
    setState((prev) => ({ ...prev, hasDismissedOnboarding: true }));
  }, []);

  // Accounts
  const addAccount = useCallback(
    (account: Omit<Account, "id" | "createdAt">) => {
      const created: Account = {
        ...account,
        id: generateId("acc"),
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, accounts: [...prev.accounts, created] }));
      return created;
    },
    []
  );

  const updateAccount = useCallback((id: string, patch: Partial<Account>) => {
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
  }, []);

  const deleteAccount = useCallback(
    (id: string) => {
      const existing = state.accounts.find((a) => a.id === id);
      if (!existing) return;
      setState((prev) => ({
        ...prev,
        accounts: prev.accounts.filter((a) => a.id !== id),
      }));
      toast({
        title: "Account deleted",
        description: existing.name,
        actionLabel: "Undo",
        onAction: () =>
          setState((prev) => ({ ...prev, accounts: [...prev.accounts, existing] })),
      });
    },
    [state.accounts, toast]
  );

  // Assets
  const addAsset = useCallback(
    (asset: Omit<Asset, "id" | "createdAt" | "updatedAt">) => {
      const iso = new Date().toISOString();
      const created: Asset = {
        ...asset,
        id: generateId("ast"),
        createdAt: iso,
        updatedAt: iso,
      };
      setState((prev) => ({ ...prev, assets: [created, ...prev.assets] }));
      return created;
    },
    []
  );

  const updateAsset = useCallback((id: string, patch: Partial<Asset>) => {
    setState((prev) => ({
      ...prev,
      assets: prev.assets.map((a) =>
        a.id === id ? { ...a, ...patch, updatedAt: new Date().toISOString() } : a
      ),
    }));
  }, []);

  const deleteAsset = useCallback(
    (id: string) => {
      const existing = state.assets.find((a) => a.id === id);
      if (!existing) return;
      setState((prev) => ({
        ...prev,
        assets: prev.assets.filter((a) => a.id !== id),
      }));
      toast({
        title: "Entry deleted",
        description: existing.name,
        actionLabel: "Undo",
        onAction: () =>
          setState((prev) => ({ ...prev, assets: [existing, ...prev.assets] })),
      });
    },
    [state.assets, toast]
  );

  // Liabilities
  const addLiability = useCallback(
    (item: Omit<Liability, "id" | "createdAt">) => {
      const created: Liability = {
        ...item,
        id: generateId("liab"),
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        liabilities: [created, ...prev.liabilities],
      }));
      return created;
    },
    []
  );

  const updateLiability = useCallback((id: string, patch: Partial<Liability>) => {
    setState((prev) => ({
      ...prev,
      liabilities: prev.liabilities.map((l) =>
        l.id === id ? { ...l, ...patch } : l
      ),
    }));
  }, []);

  const deleteLiability = useCallback(
    (id: string) => {
      const existing = state.liabilities.find((l) => l.id === id);
      if (!existing) return;
      setState((prev) => ({
        ...prev,
        liabilities: prev.liabilities.filter((l) => l.id !== id),
      }));
      toast({
        title: "Entry deleted",
        description: existing.name,
        actionLabel: "Undo",
        onAction: () =>
          setState((prev) => ({
            ...prev,
            liabilities: [existing, ...prev.liabilities],
          })),
      });
    },
    [state.liabilities, toast]
  );

  // Snapshots
  const takeSnapshot = useCallback(
    (note?: string) => {
      const snap: WealthSnapshot = {
        id: generateId("snap"),
        date: todayISO(),
        totalAssets: Math.round(totalAssets),
        totalLiabilities: Math.round(totalLiabilities),
        netWorth: Math.round(netWorth),
        note,
      };
      setState((prev) => ({
        ...prev,
        snapshots: [...prev.snapshots, snap].sort((a, b) =>
          a.date.localeCompare(b.date)
        ),
      }));
      toast({ title: "Snapshot saved", variant: "success" });
      return snap;
    },
    [totalAssets, totalLiabilities, netWorth, toast]
  );

  const addPastSnapshot = useCallback((snap: Omit<WealthSnapshot, "id">) => {
    const created: WealthSnapshot = { ...snap, id: generateId("snap") };
    setState((prev) => ({
      ...prev,
      snapshots: [...prev.snapshots, created].sort((a, b) =>
        a.date.localeCompare(b.date)
      ),
    }));
  }, []);

  const deleteSnapshot = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      snapshots: prev.snapshots.filter((s) => s.id !== id),
    }));
  }, []);

  // Allocation & SIP
  const setAllocationTargets = useCallback((targets: AllocationTarget[]) => {
    setState((prev) => ({ ...prev, allocationTargets: targets }));
  }, []);

  const setMonthlySipBudget = useCallback((amount: number) => {
    setState((prev) => ({ ...prev, monthlySipBudget: amount }));
  }, []);

  const setSipPlanItems = useCallback((items: SipPlanItem[]) => {
    setState((prev) => ({ ...prev, sipPlanItems: items }));
  }, []);

  // Categories
  const addCategory = useCallback((cat: Omit<Category, "id" | "isDefault">) => {
    const created: Category = { ...cat, id: generateId("cat"), isDefault: false };
    setState((prev) => ({ ...prev, categories: [...prev.categories, created] }));
    return created;
  }, []);

  const updateCategory = useCallback((id: string, patch: Partial<Category>) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === id ? { ...c, ...patch } : c
      ),
    }));
  }, []);

  const deleteCategory = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.filter((c) => c.id !== id),
    }));
  }, []);

  // Transactions
  const addTransaction = useCallback(
    (tx: Omit<Transaction, "id" | "createdAt">) => {
      const created: Transaction = {
        ...tx,
        id: generateId("tx"),
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        transactions: [created, ...prev.transactions],
      }));
      return created;
    },
    []
  );

  const addTransactionsBulk = useCallback(
    (txs: Array<Omit<Transaction, "id" | "createdAt">>) => {
      const iso = new Date().toISOString();
      const created = txs.map((tx) => ({
        ...tx,
        id: generateId("tx"),
        createdAt: iso,
      }));
      setState((prev) => ({
        ...prev,
        transactions: [...created, ...prev.transactions],
      }));
      return created;
    },
    []
  );

  const updateTransaction = useCallback(
    (id: string, patch: Partial<Transaction>) => {
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) =>
          t.id === id ? { ...t, ...patch } : t
        ),
      }));
    },
    []
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      const existing = state.transactions.find((t) => t.id === id);
      if (!existing) return;
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((t) => t.id !== id),
      }));
      toast({
        title: "Entry deleted",
        description: existing.description || "Transaction removed",
        actionLabel: "Undo",
        onAction: () =>
          setState((prev) => ({
            ...prev,
            transactions: [existing, ...prev.transactions],
          })),
      });
    },
    [state.transactions, toast]
  );

  // Budgets
  const saveMonthBudget = useCallback(
    (
      monthYear: string,
      items: Array<{ categoryId: string; plannedAmount: number }>
    ) => {
      setState((prev) => {
        const others = prev.budgets.filter((b) => b.monthYear !== monthYear);
        const added: BudgetItem[] = items
          .filter((i) => i.plannedAmount > 0)
          .map((i) => ({
            id: generateId("bgt"),
            monthYear,
            categoryId: i.categoryId,
            plannedAmount: i.plannedAmount,
          }));
        return { ...prev, budgets: [...others, ...added] };
      });
      toast({ title: "Budget saved", variant: "success" });
    },
    [toast]
  );

  const clearMonthBudget = useCallback(
    (monthYear: string) => {
      setState((prev) => ({
        ...prev,
        budgets: prev.budgets.filter((b) => b.monthYear !== monthYear),
      }));
      toast({ title: "Budget cleared", variant: "default" });
    },
    [toast]
  );

  // Recurring & Rules
  const addRecurring = useCallback((item: Omit<RecurringPayment, "id">) => {
    setState((prev) => ({
      ...prev,
      recurringPayments: [
        ...prev.recurringPayments,
        { ...item, id: generateId("rec") },
      ],
    }));
  }, []);

  const updateRecurring = useCallback(
    (id: string, patch: Partial<RecurringPayment>) => {
      setState((prev) => ({
        ...prev,
        recurringPayments: prev.recurringPayments.map((r) =>
          r.id === id ? { ...r, ...patch } : r
        ),
      }));
    },
    []
  );

  const applyPriceQuotes = useCallback(
    (
      results: Array<{
        assetId: string;
        price: number;
        currency: string;
        asOf: string;
        ok: boolean;
      }>
    ) => {
      const okMap = new Map(
        results.filter((r) => r.ok && r.price > 0).map((r) => [r.assetId, r])
      );
      const iso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        lastPortfolioPriceSyncAt: iso,
        assets: prev.assets.map((asset) => {
          const hit = okMap.get(asset.id);
          if (!hit) return asset;
          const qty = asset.quantity ?? 0;
          const nextValue =
            qty > 0
              ? Math.round(qty * hit.price * 100) / 100
              : asset.currentValue;
          return {
            ...asset,
            lastUnitPrice: hit.price,
            lastPriceSyncAt: hit.asOf || iso,
            currentValue: nextValue,
            updatedAt: iso,
          };
        }),
      }));
      return okMap.size;
    },
    []
  );

  const updateExchangeRates = useCallback((rates: Record<string, number>) => {
    const iso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      exchangeRates: { ...prev.exchangeRates, ...rates },
      lastFxSyncAt: iso,
    }));
  }, []);

  const toggleRecurring = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      recurringPayments: prev.recurringPayments.map((r) =>
        r.id === id ? { ...r, active: !r.active } : r
      ),
    }));
  }, []);

  const deleteRecurring = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      recurringPayments: prev.recurringPayments.filter((r) => r.id !== id),
    }));
  }, []);

  const addRule = useCallback(
    (rule: Omit<CategorisationRule, "id" | "createdAt">) => {
      setState((prev) => ({
        ...prev,
        categorisationRules: [
          ...prev.categorisationRules,
          { ...rule, id: generateId("rule"), createdAt: new Date().toISOString() },
        ],
      }));
    },
    []
  );

  const deleteRule = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      categorisationRules: prev.categorisationRules.filter((r) => r.id !== id),
    }));
  }, []);

  // Goals
  const addGoal = useCallback((goal: Omit<Goal, "id" | "createdAt">) => {
    const created: Goal = {
      ...goal,
      id: generateId("goal"),
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, goals: [created, ...prev.goals] }));
    return created;
  }, []);

  const updateGoal = useCallback((id: string, patch: Partial<Goal>) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)),
    }));
  }, []);

  const deleteGoal = useCallback(
    (id: string) => {
      const existing = state.goals.find((g) => g.id === id);
      if (!existing) return;
      setState((prev) => ({
        ...prev,
        goals: prev.goals.filter((g) => g.id !== id),
      }));
      toast({
        title: "Goal deleted",
        description: existing.name,
        actionLabel: "Undo",
        onAction: () =>
          setState((prev) => ({ ...prev, goals: [existing, ...prev.goals] })),
      });
    },
    [state.goals, toast]
  );

  // Import Batches
  const addImportBatch = useCallback(
    (batch: Omit<ImportBatch, "id" | "createdAt">) => {
      const created: ImportBatch = {
        ...batch,
        id: generateId("batch"),
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        importBatches: [created, ...prev.importBatches],
      }));
      return created;
    },
    []
  );

  const importAssetsBulk = useCallback(
    (
      rows: Array<Omit<Asset, "id" | "createdAt" | "updatedAt">>,
      mode: "append" | "update_by_name",
      meta: {
        sourceType: "asset_broker" | "asset_standard";
        sourceName?: string;
        fileName: string;
      }
    ) => {
      const iso = new Date().toISOString();
      const batchId = generateId("batch");
      const createdIds: string[] = [];

      setState((prev) => {
        const nextAssets = [...prev.assets];
        for (const row of rows) {
          if (mode === "update_by_name") {
            const idx = nextAssets.findIndex(
              (a) => a.name.trim().toLowerCase() === row.name.trim().toLowerCase()
            );
            if (idx >= 0) {
              const existing = nextAssets[idx]!;
              nextAssets[idx] = {
                ...existing,
                ...row,
                id: existing.id,
                createdAt: existing.createdAt,
                updatedAt: iso,
                importBatchId: batchId,
              };
              continue;
            }
          }
          const id = generateId("ast");
          createdIds.push(id);
          nextAssets.unshift({
            ...row,
            id,
            importBatchId: batchId,
            createdAt: iso,
            updatedAt: iso,
          });
        }
        const batch: ImportBatch = {
          id: batchId,
          sourceType: meta.sourceType,
          sourceName: meta.sourceName,
          fileName: meta.fileName,
          rowCount: rows.length,
          recordIds: createdIds,
          createdAt: iso,
        };
        return {
          ...prev,
          assets: nextAssets,
          importBatches: [batch, ...prev.importBatches],
        };
      });

      const returnedBatch: ImportBatch = {
        id: batchId,
        sourceType: meta.sourceType,
        sourceName: meta.sourceName,
        fileName: meta.fileName,
        rowCount: rows.length,
        recordIds: createdIds,
        createdAt: iso,
      };
      toast({
        title: `Imported ${rows.length} assets`,
        description: meta.fileName,
        variant: "success",
      });
      return returnedBatch;
    },
    [toast]
  );

  const importTransactionsBulk = useCallback(
    (
      rows: Array<Omit<Transaction, "id" | "createdAt">>,
      meta: {
        sourceType: "tx_bank" | "tx_standard";
        sourceName?: string;
        fileName: string;
      }
    ) => {
      const iso = new Date().toISOString();
      const batchId = generateId("batch");
      const created: Transaction[] = rows.map((row) => ({
        ...row,
        id: generateId("tx"),
        importBatchId: batchId,
        createdAt: iso,
      }));
      const batch: ImportBatch = {
        id: batchId,
        sourceType: meta.sourceType,
        sourceName: meta.sourceName,
        fileName: meta.fileName,
        rowCount: created.length,
        recordIds: created.map((t) => t.id),
        createdAt: iso,
      };
      setState((prev) => ({
        ...prev,
        transactions: [...created, ...prev.transactions],
        importBatches: [batch, ...prev.importBatches],
      }));
      toast({
        title: `Imported ${created.length} transactions`,
        description: meta.fileName,
        variant: "success",
      });
      return batch;
    },
    [toast]
  );

  const undoImportBatch = useCallback(
    (batchId: string) => {
      const batch = state.importBatches.find((b) => b.id === batchId);
      if (!batch) return;
      const isAsset =
        batch.sourceType === "asset_broker" ||
        batch.sourceType === "asset_standard";

      const prevAssets = state.assets;
      const prevTxs = state.transactions;

      setState((prev) => ({
        ...prev,
        assets: isAsset
          ? prev.assets.filter((a) => a.importBatchId !== batchId)
          : prev.assets,
        transactions: !isAsset
          ? prev.transactions.filter((t) => t.importBatchId !== batchId)
          : prev.transactions,
        importBatches: prev.importBatches.filter((b) => b.id !== batchId),
      }));

      toast({
        title: "Import batch undone",
        description: `Removed entries from ${batch.fileName}`,
        actionLabel: "Undo",
        onAction: () => {
          setState((prev) => ({
            ...prev,
            assets: prevAssets,
            transactions: prevTxs,
            importBatches: [batch, ...prev.importBatches],
          }));
        },
      });
    },
    [state.importBatches, state.assets, state.transactions, toast]
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      state,
      hydrated,
      totalAssets,
      totalLiabilities,
      netWorth,
      unreadNotifications,
      loadDemoData,
      clearAllData,
      replaceState,
      updateUser,
      updateFinancialProfile,
      markAllNotificationsRead,
      dismissOnboarding,
      addAccount,
      updateAccount,
      deleteAccount,
      addAsset,
      updateAsset,
      deleteAsset,
      addLiability,
      updateLiability,
      deleteLiability,
      takeSnapshot,
      addPastSnapshot,
      deleteSnapshot,
      setAllocationTargets,
      setMonthlySipBudget,
      setSipPlanItems,
      addCategory,
      updateCategory,
      deleteCategory,
      addTransaction,
      addTransactionsBulk,
      updateTransaction,
      deleteTransaction,
      saveMonthBudget,
      clearMonthBudget,
      addRecurring,
      updateRecurring,
      toggleRecurring,
      deleteRecurring,
      addRule,
      deleteRule,
      applyPriceQuotes,
      updateExchangeRates,
      addGoal,
      updateGoal,
      deleteGoal,
      addImportBatch,
      undoImportBatch,
      importAssetsBulk,
      importTransactionsBulk,
    }),
    [
      state,
      hydrated,
      totalAssets,
      totalLiabilities,
      netWorth,
      unreadNotifications,
      loadDemoData,
      clearAllData,
      replaceState,
      updateUser,
      updateFinancialProfile,
      markAllNotificationsRead,
      dismissOnboarding,
      addAccount,
      updateAccount,
      deleteAccount,
      addAsset,
      updateAsset,
      deleteAsset,
      addLiability,
      updateLiability,
      deleteLiability,
      takeSnapshot,
      addPastSnapshot,
      deleteSnapshot,
      setAllocationTargets,
      setMonthlySipBudget,
      setSipPlanItems,
      addCategory,
      updateCategory,
      deleteCategory,
      addTransaction,
      addTransactionsBulk,
      updateTransaction,
      deleteTransaction,
      saveMonthBudget,
      clearMonthBudget,
      addRecurring,
      updateRecurring,
      toggleRecurring,
      deleteRecurring,
      addRule,
      deleteRule,
      applyPriceQuotes,
      updateExchangeRates,
      addGoal,
      updateGoal,
      deleteGoal,
      addImportBatch,
      undoImportBatch,
      importAssetsBulk,
      importTransactionsBulk,
    ]
  );

  return (
    <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used within StoreProvider");
  return ctx;
}
