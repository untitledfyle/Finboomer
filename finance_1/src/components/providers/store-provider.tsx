"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
  useMemo,
} from "react";
import { financeRepository, clearLegacyLocalStorage } from "@/lib/repository";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  createSupabaseMember,
  deleteSupabaseBudgetsForMonth,
  deleteSupabaseMember,
  deleteSupabaseRow,
  deleteSupabaseRowsByBatch,
  fetchUserAppState,
  insertSupabaseCategory,
  insertSupabaseRule,
  insertSupabaseSnapshot,
  isUuid,
  replaceSupabaseMonthBudgets,
  syncLocalBackupToSupabase,
  updateSupabaseCategory,
  updateSupabaseMember,
  upsertSupabaseFinancialProfile,
  upsertSupabaseUserSettings,
} from "@/lib/supabase/repository";
import { createDemoState, createEmptyState } from "@/lib/seed";
import { convertCurrency } from "@/lib/formatters";
import { computeAccountBalance, getEffectiveAssetValue } from "@/lib/calculations";
import { currentMonthKey, generateId, todayISO } from "@/lib/utils";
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
  Member,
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
  // Multi-profile
  members: Member[];
  activeProfileId: string;
  setActiveProfileId: (profileId: string) => void;
  addMember: (input: { name: string; color: string; emoji?: string }) => Member;
  updateMember: (id: string, patch: Partial<Pick<Member, "name" | "color" | "emoji" | "avatarUrl" | "signedAvatarUrl">>) => void;
  deleteMember: (id: string) => boolean;
  reorderMembers: (orderedIds: string[]) => void;
  // Derived KPIs in base currency
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  unreadNotifications: number;
  // Data controls
  loadDemoData: () => void;
  clearAllData: () => void;
  resetSessionState: () => void;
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
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const hydratedUserRef = useRef<string | null | undefined>(undefined);
  const { toast } = useToast();

  // Strictly scope reads by Supabase auth user.id when configured.
  // Never fall back to unscoped localStorage for authenticated users.
  useEffect(() => {
    let active = true;

    if (!isSupabaseConfigured()) {
      const loaded = financeRepository.load(null);
      if (active) {
        setState(loaded);
        setHydrated(true);
      }
      return () => {
        active = false;
      };
    }

    const supabase = createClient();

    const hydrateForUser = async (user: {
      id: string;
      email?: string;
      user_metadata?: Record<string, unknown>;
    } | null) => {
      if (!active) return;
      const nextId = user?.id ?? null;
      if (hydratedUserRef.current === nextId) return;
      hydratedUserRef.current = nextId;

      // Clear any legacy unscoped cache so data never bleeds across Google accounts
      clearLegacyLocalStorage();

      if (!user) {
        setAuthUserId(null);
        setState(createEmptyState());
        setHydrated(true);
        return;
      }

      // Immediately reset React store & activeProfileId when switching users
      setAuthUserId(user.id);
      setState(createEmptyState());
      setHydrated(false);

      try {
        const metaName =
          (typeof user.user_metadata?.full_name === "string" &&
            user.user_metadata.full_name) ||
          (typeof user.user_metadata?.name === "string" &&
            user.user_metadata.name) ||
          undefined;
        const remote = await fetchUserAppState(user.id, user.email, metaName);
        if (!active) return;
        setState(remote);
      } catch (err) {
        if (!active) return;
        toast({
          title: "Failed to load your account data",
          description:
            err instanceof Error
              ? err.message
              : "Check Supabase connection and RLS policies.",
          variant: "danger",
        });
        setState(createEmptyState());
      } finally {
        if (active) setHydrated(true);
      }
    };

    void supabase.auth.getUser().then(({ data }) => {
      void hydrateForUser(data.user ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setAuthUserId((prev) => {
        if (prev === (nextUser?.id ?? null)) return prev;
        void hydrateForUser(nextUser);
        return nextUser?.id ?? null;
      });
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [toast]);

  // Persist strictly to Supabase when signed in; user-scoped localStorage otherwise.
  useEffect(() => {
    if (!hydrated) return;
    if (isSupabaseConfigured()) {
      if (!authUserId) return;
      const defaultId =
        state.members?.find((m) => m.isDefault)?.id ?? state.members?.[0]?.id;
      if (!defaultId) return;
      const timer = window.setTimeout(() => {
        void syncLocalBackupToSupabase(state, defaultId, authUserId).then((res) => {
          if (!res.ok) {
            toast({
              title: "Could not save changes",
              description: res.error,
              variant: "danger",
            });
          }
        });
      }, 400);
      return () => window.clearTimeout(timer);
    }
    financeRepository.save(state, authUserId);
  }, [state, hydrated, authUserId, toast]);

  const resetSessionState = useCallback(() => {
    clearLegacyLocalStorage();
    if (authUserId) financeRepository.clear(authUserId);
    setAuthUserId(null);
    setState(createEmptyState());
  }, [authUserId]);

  const baseCurrency = state.user.baseCurrency;
  const fxRates = state.exchangeRates;

  const members = useMemo<Member[]>(() => {
    if (state.members && state.members.length > 0) return state.members;
    return [
      {
        id: "member_default",
        name: "Me",
        color: "#1e6f43",
        isDefault: true,
        sortOrder: 0,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ];
  }, [state.members]);

  const activeProfileId = state.activeProfileId || "all";
  const defaultMemberId = members.find((m) => m.isDefault)?.id ?? members[0]!.id;
  const writeProfileId =
    activeProfileId === "all" ? defaultMemberId : activeProfileId;

  const matchesProfile = useCallback(
    (itemProfileId?: string) => {
      if (activeProfileId === "all") return true;
      return (itemProfileId ?? defaultMemberId) === activeProfileId;
    },
    [activeProfileId, defaultMemberId]
  );

  const setActiveProfileId = useCallback((profileId: string) => {
    setState((prev) => ({ ...prev, activeProfileId: profileId }));
  }, []);

  const addMember = useCallback(
    (input: { name: string; color: string; emoji?: string }) => {
      const uuid =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : generateId("mem");
      const created: Member = {
        id: uuid,
        name: input.name.trim() || "Member",
        color: input.color,
        emoji: input.emoji || undefined,
        isDefault: false,
        sortOrder: members.length,
        createdAt: new Date().toISOString(),
      };
      const prevMembers =
        state.members && state.members.length > 0 ? state.members : members;
      setState((prev) => {
        const baseList =
          prev.members && prev.members.length > 0 ? prev.members : members;
        return { ...prev, members: [...baseList, created] };
      });
      if (isSupabaseConfigured() && authUserId) {
        void createSupabaseMember({
          id: created.id,
          userId: authUserId,
          name: created.name,
          color: created.color,
          emoji: created.emoji,
          sortOrder: created.sortOrder,
        }).then((res) => {
          if (!res.ok) {
            setState((prev) => ({ ...prev, members: prevMembers }));
            toast({
              title: "Failed to add profile",
              description: res.error,
              variant: "danger",
            });
            return;
          }
          if (res.member) {
            setState((prev) => ({
              ...prev,
              members: (prev.members ?? []).map((m) =>
                m.id === created.id ? res.member! : m
              ),
            }));
          }
          toast({ title: `Added profile "${created.name}"`, variant: "success" });
        });
      } else {
        toast({ title: `Added profile "${created.name}"`, variant: "success" });
      }
      return created;
    },
    [members, state.members, authUserId, toast]
  );

  const updateMember = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<Member, "name" | "color" | "emoji" | "avatarUrl" | "signedAvatarUrl">
      >
    ) => {
      const prevMembers =
        state.members && state.members.length > 0 ? state.members : members;
      setState((prev) => {
        const baseList =
          prev.members && prev.members.length > 0 ? prev.members : members;
        return {
          ...prev,
          members: baseList.map((m) => (m.id === id ? { ...m, ...patch } : m)),
        };
      });
      if (isSupabaseConfigured() && authUserId && isUuid(id)) {
        void updateSupabaseMember(id, patch, authUserId).then((res) => {
          if (!res.ok) {
            setState((prev) => ({ ...prev, members: prevMembers }));
            toast({
              title: "Failed to update profile",
              description: res.error,
              variant: "danger",
            });
          }
        });
      }
    },
    [members, state.members, authUserId, toast]
  );

  const deleteMember = useCallback(
    (id: string) => {
      if (members.length <= 1) {
        toast({
          title: "Cannot delete last profile",
          description: "At least one profile must remain.",
          variant: "warning",
        });
        return false;
      }
      const prevMembers =
        state.members && state.members.length > 0 ? state.members : members;
      setState((prev) => {
        const baseList =
          prev.members && prev.members.length > 0 ? prev.members : members;
        const remaining = baseList.filter((m) => m.id !== id);
        return {
          ...prev,
          members: remaining,
          activeProfileId:
            prev.activeProfileId === id ? "all" : prev.activeProfileId,
        };
      });
      if (isSupabaseConfigured() && authUserId && isUuid(id)) {
        void deleteSupabaseMember(id, authUserId).then((res) => {
          if (!res.ok) {
            setState((prev) => ({ ...prev, members: prevMembers }));
            toast({
              title: "Failed to delete profile",
              description: res.error,
              variant: "danger",
            });
            return;
          }
          toast({ title: "Profile removed", variant: "default" });
        });
      } else {
        toast({ title: "Profile removed", variant: "default" });
      }
      return true;
    },
    [members, state.members, authUserId, toast]
  );

  const reorderMembers = useCallback(
    (orderedIds: string[]) => {
      setState((prev) => {
        const baseList =
          prev.members && prev.members.length > 0 ? prev.members : members;
        const byId = new Map(baseList.map((m) => [m.id, m]));
        const next: Member[] = [];
        orderedIds.forEach((id, idx) => {
          const item = byId.get(id);
          if (item) next.push({ ...item, sortOrder: idx });
        });
        return { ...prev, members: next };
      });
      if (isSupabaseConfigured() && authUserId) {
        orderedIds.forEach((id, idx) => {
          if (isUuid(id)) {
            void updateSupabaseMember(id, { sortOrder: idx }, authUserId);
          }
        });
      }
    },
    [members, authUserId]
  );

  const totalAssets = useMemo(
    () =>
      state.assets
        .filter((a) => matchesProfile(a.profileId))
        .reduce(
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
    [state.assets, matchesProfile, baseCurrency, fxRates]
  );

  const totalLiabilities = useMemo(() => {
    const manual = state.liabilities
      .filter((l) => matchesProfile(l.profileId))
      .reduce(
        (sum, l) =>
          sum +
          convertCurrency(
            l.outstandingAmount,
            l.currency,
            baseCurrency,
            fxRates
          ),
        0
      );
    const cc = state.accounts
      .filter((a) => a.type === "credit_card" && matchesProfile(a.profileId))
      .reduce((sum, a) => {
        const bal = computeAccountBalance(a, state.transactions, fxRates);
        return (
          sum +
          convertCurrency(Math.abs(bal), a.currency, baseCurrency, fxRates)
        );
      }, 0);
    return manual + cc;
  }, [
    state.liabilities,
    state.accounts,
    state.transactions,
    matchesProfile,
    baseCurrency,
    fxRates,
  ]);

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

  const updateUser = useCallback(
    (patch: Partial<UserProfile>) => {
      const prevUser = state.user;
      const nextUser: UserProfile = { ...prevUser, ...patch };
      setState((prev) => ({ ...prev, user: { ...prev.user, ...patch } }));
      if (isSupabaseConfigured() && authUserId) {
        void upsertSupabaseUserSettings(authUserId, nextUser).then((res) => {
          if (!res.ok) {
            setState((prev) => ({ ...prev, user: prevUser }));
            toast({
              title: "Failed to save settings",
              description: res.error,
              variant: "danger",
            });
          }
        });
      }
    },
    [state.user, authUserId, toast]
  );

  const updateFinancialProfile = useCallback(
    (patch: Partial<FinancialProfile>) => {
      const updatedAt = new Date().toISOString();
      const nextProfile: FinancialProfile = {
        ...state.financialProfile,
        ...patch,
        updatedAt,
      };
      setState((prev) => ({
        ...prev,
        financialProfile: {
          ...prev.financialProfile,
          ...patch,
          updatedAt,
        },
      }));
      if (isSupabaseConfigured() && authUserId && isUuid(writeProfileId)) {
        void upsertSupabaseFinancialProfile(
          authUserId,
          writeProfileId,
          nextProfile
        ).then((res) => {
          if (!res.ok) {
            toast({
              title: "Failed to save financial profile",
              description: res.error,
              variant: "danger",
            });
          }
        });
      }
    },
    [state.financialProfile, authUserId, writeProfileId, toast]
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
        profileId: account.profileId ?? writeProfileId,
        id: generateId("acc"),
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, accounts: [...prev.accounts, created] }));
      return created;
    },
    [writeProfileId]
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
      if (isSupabaseConfigured() && authUserId) {
        void deleteSupabaseRow("accounts", id, authUserId).then((res) => {
          if (!res.ok) {
            setState((prev) => ({
              ...prev,
              accounts: prev.accounts.some((a) => a.id === id)
                ? prev.accounts
                : [...prev.accounts, existing],
            }));
            toast({
              title: "Failed to delete account",
              description: res.error,
              variant: "danger",
            });
          }
        });
      }
      toast({
        title: "Account deleted",
        description: existing.name,
        actionLabel: "Undo",
        onAction: () =>
          setState((prev) => ({ ...prev, accounts: [...prev.accounts, existing] })),
      });
    },
    [state.accounts, authUserId, toast]
  );

  // Assets
  const addAsset = useCallback(
    (asset: Omit<Asset, "id" | "createdAt" | "updatedAt">) => {
      const iso = new Date().toISOString();
      const created: Asset = {
        ...asset,
        profileId: asset.profileId ?? writeProfileId,
        id: generateId("ast"),
        createdAt: iso,
        updatedAt: iso,
      };
      setState((prev) => ({ ...prev, assets: [created, ...prev.assets] }));
      return created;
    },
    [writeProfileId]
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
      if (isSupabaseConfigured() && authUserId) {
        void deleteSupabaseRow("assets", id, authUserId).then((res) => {
          if (!res.ok) {
            setState((prev) => ({
              ...prev,
              assets: prev.assets.some((a) => a.id === id)
                ? prev.assets
                : [existing, ...prev.assets],
            }));
            toast({
              title: "Failed to delete asset",
              description: res.error,
              variant: "danger",
            });
          }
        });
      }
      toast({
        title: "Entry deleted",
        description: existing.name,
        actionLabel: "Undo",
        onAction: () =>
          setState((prev) => ({ ...prev, assets: [existing, ...prev.assets] })),
      });
    },
    [state.assets, authUserId, toast]
  );

  // Liabilities
  const addLiability = useCallback(
    (item: Omit<Liability, "id" | "createdAt">) => {
      const created: Liability = {
        ...item,
        profileId: item.profileId ?? writeProfileId,
        id: generateId("liab"),
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        liabilities: [created, ...prev.liabilities],
      }));
      return created;
    },
    [writeProfileId]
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
      if (isSupabaseConfigured() && authUserId) {
        void deleteSupabaseRow("liabilities", id, authUserId).then((res) => {
          if (!res.ok) {
            setState((prev) => ({
              ...prev,
              liabilities: prev.liabilities.some((l) => l.id === id)
                ? prev.liabilities
                : [existing, ...prev.liabilities],
            }));
            toast({
              title: "Failed to delete liability",
              description: res.error,
              variant: "danger",
            });
          }
        });
      }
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
    [state.liabilities, authUserId, toast]
  );

  // Snapshots
  const autoSnapMonthRef = useRef<string | null>(null);

  const takeSnapshot = useCallback(
    (note?: string, isAuto = false) => {
      const dateStr = todayISO();
      const snapMonth = currentMonthKey();
      const snap: WealthSnapshot = {
        id:
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : generateId("snap"),
        profileId: writeProfileId,
        date: dateStr,
        snapshotMonth: snapMonth,
        isAuto,
        totalAssets: Math.round(totalAssets * 100) / 100,
        totalLiabilities: Math.round(totalLiabilities * 100) / 100,
        netWorth: Math.round(netWorth * 100) / 100,
        note,
      };
      setState((prev) => ({
        ...prev,
        snapshots: [...prev.snapshots, snap].sort((a, b) =>
          a.date.localeCompare(b.date)
        ),
      }));
      if (isSupabaseConfigured() && authUserId && isUuid(writeProfileId)) {
        void insertSupabaseSnapshot(authUserId, writeProfileId, snap).then(
          (res) => {
            if (!res.ok) {
              setState((prev) => ({
                ...prev,
                snapshots: prev.snapshots.filter((s) => s.id !== snap.id),
              }));
              toast({
                title: "Failed to save snapshot",
                description: res.error,
                variant: "danger",
              });
              return;
            }
            if (!isAuto) toast({ title: "Snapshot saved", variant: "success" });
          }
        );
      } else if (!isAuto) {
        toast({ title: "Snapshot saved", variant: "success" });
      }
      return snap;
    },
    [totalAssets, totalLiabilities, netWorth, writeProfileId, authUserId, toast]
  );

  // Auto-take a monthly snapshot once hydrated if none exists for current local YYYY-MM
  useEffect(() => {
    if (!hydrated || !authUserId || !isUuid(writeProfileId)) return;
    const ym = currentMonthKey();
    if (autoSnapMonthRef.current === `${authUserId}:${ym}`) return;
    const hasAnyData =
      state.accounts.length > 0 ||
      state.assets.length > 0 ||
      state.liabilities.length > 0;
    if (!hasAnyData) return;

    const existsForMonth = state.snapshots.some(
      (s) => (s.snapshotMonth ?? s.date.slice(0, 7)) === ym
    );
    if (existsForMonth) {
      autoSnapMonthRef.current = `${authUserId}:${ym}`;
      return;
    }
    autoSnapMonthRef.current = `${authUserId}:${ym}`;
    takeSnapshot("Auto monthly snapshot", true);
  }, [
    hydrated,
    authUserId,
    writeProfileId,
    state.accounts.length,
    state.assets.length,
    state.liabilities.length,
    state.snapshots,
    takeSnapshot,
  ]);

  const addPastSnapshot = useCallback(
    (snap: Omit<WealthSnapshot, "id">) => {
      const created: WealthSnapshot = {
        ...snap,
        profileId: writeProfileId,
        snapshotMonth: snap.date.slice(0, 7),
        id:
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : generateId("snap"),
      };
      setState((prev) => ({
        ...prev,
        snapshots: [...prev.snapshots, created].sort((a, b) =>
          a.date.localeCompare(b.date)
        ),
      }));
      if (isSupabaseConfigured() && authUserId && isUuid(writeProfileId)) {
        void insertSupabaseSnapshot(authUserId, writeProfileId, created).then(
          (res) => {
            if (!res.ok) {
              setState((prev) => ({
                ...prev,
                snapshots: prev.snapshots.filter((s) => s.id !== created.id),
              }));
              toast({
                title: "Failed to save past snapshot",
                description: res.error,
                variant: "danger",
              });
            }
          }
        );
      }
    },
    [writeProfileId, authUserId, toast]
  );

  const deleteSnapshot = useCallback(
    (id: string) => {
      const existing = state.snapshots.find((s) => s.id === id);
      setState((prev) => ({
        ...prev,
        snapshots: prev.snapshots.filter((s) => s.id !== id),
      }));
      if (existing && isSupabaseConfigured() && authUserId) {
        void deleteSupabaseRow("snapshots", id, authUserId).then((res) => {
          if (!res.ok) {
            setState((prev) => ({
              ...prev,
              snapshots: [...prev.snapshots, existing].sort((a, b) =>
                a.date.localeCompare(b.date)
              ),
            }));
            toast({
              title: "Failed to delete snapshot",
              description: res.error,
              variant: "danger",
            });
          }
        });
      }
    },
    [state.snapshots, authUserId, toast]
  );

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
  const addCategory = useCallback(
    (cat: Omit<Category, "id" | "isDefault">) => {
      const existing = state.categories.find(
        (c) =>
          c.type === cat.type &&
          c.name.trim().toLowerCase() === cat.name.trim().toLowerCase()
      );
      if (existing) return existing;

      const created: Category = {
        ...cat,
        id:
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : generateId("cat"),
        isDefault: false,
      };
      setState((prev) => ({
        ...prev,
        categories: [...prev.categories, created],
      }));
      if (isSupabaseConfigured() && authUserId) {
        void insertSupabaseCategory(authUserId, created).then((res) => {
          if (!res.ok) {
            setState((prev) => ({
              ...prev,
              categories: prev.categories.filter((c) => c.id !== created.id),
            }));
            toast({
              title: "Failed to save category",
              description: res.error,
              variant: "danger",
            });
          }
        });
      }
      return created;
    },
    [state.categories, authUserId, toast]
  );

  const updateCategory = useCallback(
    (id: string, patch: Partial<Category>) => {
      const prevCats = state.categories;
      setState((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === id ? { ...c, ...patch } : c
        ),
      }));
      if (isSupabaseConfigured() && authUserId) {
        void updateSupabaseCategory(authUserId, id, patch).then((res) => {
          if (!res.ok) {
            setState((prev) => ({ ...prev, categories: prevCats }));
            toast({
              title: "Failed to update category",
              description: res.error,
              variant: "danger",
            });
          }
        });
      }
    },
    [state.categories, authUserId, toast]
  );

  const deleteCategory = useCallback(
    (id: string) => {
      const existing = state.categories.find((c) => c.id === id);
      setState((prev) => ({
        ...prev,
        categories: prev.categories.filter((c) => c.id !== id),
      }));
      if (existing && isSupabaseConfigured() && authUserId) {
        void deleteSupabaseRow("categories", id, authUserId).then((res) => {
          if (!res.ok) {
            setState((prev) => ({
              ...prev,
              categories: [...prev.categories, existing],
            }));
            toast({
              title: "Failed to delete category",
              description: res.error,
              variant: "danger",
            });
          }
        });
      }
    },
    [state.categories, authUserId, toast]
  );

  // Transactions
  const addTransaction = useCallback(
    (tx: Omit<Transaction, "id" | "createdAt">) => {
      const created: Transaction = {
        ...tx,
        profileId: tx.profileId ?? writeProfileId,
        id: generateId("tx"),
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        transactions: [created, ...prev.transactions],
      }));
      return created;
    },
    [writeProfileId]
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
      if (isSupabaseConfigured() && authUserId) {
        void deleteSupabaseRow("transactions", id, authUserId).then((res) => {
          if (!res.ok) {
            setState((prev) => ({
              ...prev,
              transactions: prev.transactions.some((t) => t.id === id)
                ? prev.transactions
                : [existing, ...prev.transactions],
            }));
            toast({
              title: "Failed to delete transaction",
              description: res.error,
              variant: "danger",
            });
          }
        });
      }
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
    [state.transactions, authUserId, toast]
  );

  // Budgets
  const saveMonthBudget = useCallback(
    (
      monthYear: string,
      items: Array<{ categoryId: string; plannedAmount: number }>
    ) => {
      const prevBudgets = state.budgets;
      const added: BudgetItem[] = items
        .filter((i) => i.plannedAmount > 0)
        .map((i) => ({
          id:
            typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
              ? crypto.randomUUID()
              : generateId("bgt"),
          profileId: writeProfileId,
          monthYear,
          categoryId: i.categoryId,
          plannedAmount: i.plannedAmount,
        }));

      setState((prev) => {
        const others = prev.budgets.filter((b) => b.monthYear !== monthYear);
        return { ...prev, budgets: [...others, ...added] };
      });

      if (isSupabaseConfigured() && authUserId && isUuid(writeProfileId)) {
        void replaceSupabaseMonthBudgets(
          authUserId,
          writeProfileId,
          monthYear,
          added
        ).then((res) => {
          if (!res.ok) {
            setState((prev) => ({ ...prev, budgets: prevBudgets }));
            toast({
              title: "Failed to save budget",
              description: res.error,
              variant: "danger",
            });
            return;
          }
          toast({ title: "Budget saved", variant: "success" });
        });
      } else {
        toast({ title: "Budget saved", variant: "success" });
      }
    },
    [state.budgets, authUserId, writeProfileId, toast]
  );

  const clearMonthBudget = useCallback(
    (monthYear: string) => {
      const removed = state.budgets.filter((b) => b.monthYear === monthYear);
      setState((prev) => ({
        ...prev,
        budgets: prev.budgets.filter((b) => b.monthYear !== monthYear),
      }));
      if (isSupabaseConfigured() && authUserId) {
        void deleteSupabaseBudgetsForMonth(monthYear, authUserId).then((res) => {
          if (!res.ok) {
            setState((prev) => ({ ...prev, budgets: [...prev.budgets, ...removed] }));
            toast({
              title: "Failed to clear budget",
              description: res.error,
              variant: "danger",
            });
          }
        });
      }
      toast({ title: "Budget cleared", variant: "default" });
    },
    [state.budgets, authUserId, toast]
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

  const deleteRecurring = useCallback(
    (id: string) => {
      const existing = state.recurringPayments.find((r) => r.id === id);
      setState((prev) => ({
        ...prev,
        recurringPayments: prev.recurringPayments.filter((r) => r.id !== id),
      }));
      if (existing && isSupabaseConfigured() && authUserId) {
        void deleteSupabaseRow("recurring_payments", id, authUserId).then((res) => {
          if (!res.ok) {
            setState((prev) => ({
              ...prev,
              recurringPayments: [...prev.recurringPayments, existing],
            }));
            toast({
              title: "Failed to delete recurring payment",
              description: res.error,
              variant: "danger",
            });
          }
        });
      }
    },
    [state.recurringPayments, authUserId, toast]
  );

  const addRule = useCallback(
    (rule: Omit<CategorisationRule, "id" | "createdAt">) => {
      const created: CategorisationRule = {
        ...rule,
        id:
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : generateId("rule"),
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        categorisationRules: [...prev.categorisationRules, created],
      }));
      if (isSupabaseConfigured() && authUserId) {
        void insertSupabaseRule(authUserId, created).then((res) => {
          if (!res.ok) {
            setState((prev) => ({
              ...prev,
              categorisationRules: prev.categorisationRules.filter(
                (r) => r.id !== created.id
              ),
            }));
            toast({
              title: "Failed to save rule",
              description: res.error,
              variant: "danger",
            });
          }
        });
      }
    },
    [authUserId, toast]
  );

  const deleteRule = useCallback(
    (id: string) => {
      const existing = state.categorisationRules.find((r) => r.id === id);
      setState((prev) => ({
        ...prev,
        categorisationRules: prev.categorisationRules.filter((r) => r.id !== id),
      }));
      if (existing && isSupabaseConfigured() && authUserId) {
        void deleteSupabaseRow("categorisation_rules", id, authUserId).then((res) => {
          if (!res.ok) {
            setState((prev) => ({
              ...prev,
              categorisationRules: [...prev.categorisationRules, existing],
            }));
            toast({
              title: "Failed to delete rule",
              description: res.error,
              variant: "danger",
            });
          }
        });
      }
    },
    [state.categorisationRules, authUserId, toast]
  );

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
      if (isSupabaseConfigured() && authUserId) {
        void deleteSupabaseRow("goals", id, authUserId).then((res) => {
          if (!res.ok) {
            setState((prev) => ({
              ...prev,
              goals: prev.goals.some((g) => g.id === id)
                ? prev.goals
                : [existing, ...prev.goals],
            }));
            toast({
              title: "Failed to delete goal",
              description: res.error,
              variant: "danger",
            });
          }
        });
      }
      toast({
        title: "Goal deleted",
        description: existing.name,
        actionLabel: "Undo",
        onAction: () =>
          setState((prev) => ({ ...prev, goals: [existing, ...prev.goals] })),
      });
    },
    [state.goals, authUserId, toast]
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

      if (isSupabaseConfigured() && authUserId) {
        void (async () => {
          const rowsRes = await deleteSupabaseRowsByBatch(
            isAsset ? "assets" : "transactions",
            batchId,
            authUserId
          );
          const batchRes = await deleteSupabaseRow("import_batches", batchId, authUserId);
          if (!rowsRes.ok || !batchRes.ok) {
            setState((prev) => ({
              ...prev,
              assets: prevAssets,
              transactions: prevTxs,
              importBatches: prev.importBatches.some((b) => b.id === batchId)
                ? prev.importBatches
                : [batch, ...prev.importBatches],
            }));
            toast({
              title: "Failed to undo import batch",
              description: rowsRes.error || batchRes.error,
              variant: "danger",
            });
          }
        })();
      }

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
    [state.importBatches, state.assets, state.transactions, authUserId, toast]
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      state,
      hydrated,
      members,
      activeProfileId,
      setActiveProfileId,
      addMember,
      updateMember,
      deleteMember,
      reorderMembers,
      totalAssets,
      totalLiabilities,
      netWorth,
      unreadNotifications,
      loadDemoData,
      clearAllData,
      resetSessionState,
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
      members,
      activeProfileId,
      setActiveProfileId,
      addMember,
      updateMember,
      deleteMember,
      reorderMembers,
      totalAssets,
      totalLiabilities,
      netWorth,
      unreadNotifications,
      loadDemoData,
      clearAllData,
      resetSessionState,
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
