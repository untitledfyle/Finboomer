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
import { fetchUserAppState } from "@/lib/supabase/repository";
import { CloudSync, type SyncResult } from "@/lib/supabase/sync";
import { createEmptyState } from "@/lib/seed";
import {
  adoptState,
  completeState,
  emptyWorkspace,
  removeAccounts,
  removeAssets,
  removeCategory,
  removeMember,
  restoreAccount,
  sampleWorkspace,
} from "@/lib/state-ops";
import { convertCurrency, normalizeExchangeRates } from "@/lib/formatters";
import {
  computeAccountBalances,
  computeWealthTotals,
  type WealthTotals,
} from "@/lib/calculations";
import { CURRENCY_MAP } from "@/lib/constants";
import { currentMonthKey, generateId, newUuid, todayISO } from "@/lib/utils";
import type {
  Account,
  AllocationTarget,
  AppState,
  Asset,
  AssetTrade,
  BudgetItem,
  Category,
  CategorisationRule,
  CurrencyCode,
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
import { usePrivacy } from "./privacy-provider";
import { useToast } from "./toast-provider";

export type SaveStatus = "saved" | "saving" | "error";

interface StoreContextValue {
  /** What the active profile should see. With "All" selected, that's everything. */
  state: AppState;
  /** Everything, whichever profile is active. */
  allState: AppState;
  hydrated: boolean;
  /** Set when the signed-in user's data could not be loaded. Nothing is saved meanwhile. */
  loadError: string | null;
  saveStatus: SaveStatus;
  /** Sends unsaved changes now. */
  saveNow: () => Promise<SyncResult>;
  // Multi-profile
  members: Member[];
  activeProfileId: string;
  /** The profile that new records are added to. */
  writeProfileId: string;
  setActiveProfileId: (profileId: string) => void;
  addMember: (input: { name: string; color: string; emoji?: string }) => Member;
  updateMember: (id: string, patch: Partial<Pick<Member, "name" | "color" | "emoji" | "avatarUrl" | "signedAvatarUrl">>) => void;
  deleteMember: (id: string) => boolean;
  reorderMembers: (orderedIds: string[]) => void;
  // Derived KPIs in base currency
  /** Live balance of every account, in the account's own currency. */
  accountBalances: Record<string, number>;
  wealth: WealthTotals;
  totalAssets: number;
  totalLiabilities: number;
  netWorth: number;
  unreadNotifications: number;
  // Data controls
  loadDemoData: () => void;
  clearAllData: () => void;
  resetSessionState: () => void;
  replaceState: (next: Partial<AppState>) => void;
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
  recordTrade: (trade: Omit<AssetTrade, "id" | "createdAt" | "profileId">, patch: Partial<Asset>) => void;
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
  deleteTransactions: (ids: string[]) => void;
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
  updateExchangeRates: (rates: Record<string, number>, base: CurrencyCode) => void;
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

const VIRTUAL_MEMBER: Member = {
  id: "member_default",
  name: "Me",
  color: "#1e6f43",
  isDefault: true,
  sortOrder: 0,
  createdAt: "2026-01-01T00:00:00.000Z",
};

const SAVE_DELAY_MS = 300;
const RETRY_DELAYS_MS = [3_000, 10_000, 30_000, 60_000];

function membersOf(s: AppState): Member[] {
  return s.members && s.members.length > 0 ? s.members : [VIRTUAL_MEMBER];
}

function defaultMemberOf(s: AppState): Member {
  const list = membersOf(s);
  return list.find((m) => m.isDefault) ?? list[0]!;
}

function profileForWrites(s: AppState): string {
  return !s.activeProfileId || s.activeProfileId === "all"
    ? defaultMemberOf(s).id
    : s.activeProfileId;
}

/** With "All" selected, a transaction belongs to whoever owns the account it uses. */
function profileForTransaction(
  s: AppState,
  tx: Pick<Transaction, "profileId" | "accountId" | "fromAccountId">
): string {
  if (tx.profileId) return tx.profileId;
  if (s.activeProfileId && s.activeProfileId !== "all") return s.activeProfileId;
  const accountId = tx.accountId ?? tx.fromAccountId;
  const owner = accountId ? s.accounts.find((a) => a.id === accountId)?.profileId : undefined;
  return owner ?? defaultMemberOf(s).id;
}

const byDate = (a: WealthSnapshot, b: WealthSnapshot) => a.date.localeCompare(b.date);
const monthOf = (s: Pick<WealthSnapshot, "snapshotMonth" | "date">) =>
  s.snapshotMonth ?? s.date.slice(0, 7);

/** Keeps one snapshot per profile and month, which is also what the database allows. */
function withSnapshot(list: WealthSnapshot[], snap: WealthSnapshot, defaultId: string) {
  const owner = snap.profileId ?? defaultId;
  return [
    ...list.filter(
      (s) => (s.profileId ?? defaultId) !== owner || monthOf(s) !== monthOf(snap)
    ),
    snap,
  ].sort(byDate);
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [raw, setRaw] = useState<AppState>(() => createEmptyState());
  const rawRef = useRef(raw);
  const [hydrated, setHydrated] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const hydratedUserRef = useRef<string | null | undefined>(undefined);
  const syncRef = useRef<CloudSync | null>(null);
  const syncedStateRef = useRef<AppState | null>(null);
  const { toast } = useToast();
  const { setPrivacyMode } = usePrivacy();

  /** Applies a change on top of the newest state, even for several calls in one event. */
  const update = useCallback((change: (prev: AppState) => AppState) => {
    const next = change(rawRef.current);
    rawRef.current = next;
    setRaw(next);
  }, []);

  // Strictly scope reads by Supabase auth user.id when configured.
  // Never fall back to unscoped localStorage for authenticated users.
  useEffect(() => {
    let active = true;

    if (!isSupabaseConfigured()) {
      const loaded = financeRepository.load(null);
      update(() => loaded);
      if (loaded.user.privacyDefault) setPrivacyMode(true);
      setHydrated(true);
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

      // Immediately reset everything when switching users
      syncRef.current?.stop();
      syncRef.current = null;
      setLoadError(null);
      setSaveStatus("saved");
      update(() => createEmptyState());
      setAuthUserId(nextId);

      if (!user) {
        setHydrated(true);
        return;
      }

      setHydrated(false);
      try {
        const metaName =
          (typeof user.user_metadata?.full_name === "string" &&
            user.user_metadata.full_name) ||
          (typeof user.user_metadata?.name === "string" &&
            user.user_metadata.name) ||
          undefined;
        const remote = await fetchUserAppState(user.id, user.email, metaName);
        if (!active || hydratedUserRef.current !== nextId) return;
        syncRef.current = new CloudSync(user.id, remote);
        syncedStateRef.current = remote;
        update(() => remote);
        if (remote.user.privacyDefault) setPrivacyMode(true);
      } catch (err) {
        if (!active || hydratedUserRef.current !== nextId) return;
        setLoadError(
          err instanceof Error && err.message
            ? err.message
            : "Check your internet connection."
        );
      }
      setHydrated(true);
    };

    // Runs outside the callback because Supabase holds its auth lock while calling it
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user ?? null;
      setTimeout(() => {
        if (!active) return;
        if (event === "SIGNED_OUT" && hydratedUserRef.current) {
          // Signed out here or in another tab: edits made now would have nowhere to go
          syncRef.current?.stop();
          syncRef.current = null;
          window.location.href = "/login";
          return;
        }
        void hydrateForUser(nextUser);
      }, 0);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [update, setPrivacyMode]);

  // ---- Saving -------------------------------------------------------------
  const retryRef = useRef<{ timer?: number; attempt: number; notified: boolean }>({
    attempt: 0,
    notified: false,
  });

  const saveNow = useCallback(async (): Promise<SyncResult> => {
    const sync = syncRef.current;
    if (!sync) {
      return {
        ok: false,
        error: isSupabaseConfigured()
          ? "Your account data hasn't loaded, so there is nothing to save."
          : "Supabase environment variables are not configured.",
      };
    }
    const retry = retryRef.current;
    window.clearTimeout(retry.timer);
    setSaveStatus("saving");
    const result = await sync.flush();
    if (syncRef.current !== sync) return result;
    if (result.ok) {
      retry.attempt = 0;
      if (retry.notified) toast({ title: "All changes saved", variant: "success" });
      retry.notified = false;
      setSaveStatus(sync.dirty ? "saving" : "saved");
    } else {
      setSaveStatus("error");
      if (!retry.notified) {
        retry.notified = true;
        toast({
          title: "Could not save changes",
          description: `${result.error ?? "Save failed"}. Keep this tab open, it will retry.`,
          variant: "danger",
          durationMs: 8000,
        });
      }
      const delay = RETRY_DELAYS_MS[Math.min(retry.attempt++, RETRY_DELAYS_MS.length - 1)];
      window.clearTimeout(retry.timer);
      retry.timer = window.setTimeout(() => void saveNow(), delay);
    }
    return result;
  }, [toast]);

  const quotaWarnedRef = useRef(false);
  useEffect(() => {
    if (!hydrated) return;
    if (!isSupabaseConfigured()) {
      const saved = financeRepository.save(raw, null);
      if (!saved && !quotaWarnedRef.current) {
        toast({
          title: "Could not save on this device",
          description: "Browser storage is full or blocked. Export a backup in Settings.",
          variant: "danger",
          durationMs: 8000,
        });
      }
      quotaWarnedRef.current = !saved;
      return;
    }
    const sync = syncRef.current;
    if (!sync || raw === syncedStateRef.current) return;
    syncedStateRef.current = raw;
    sync.push(raw);
    setSaveStatus("saving");
    const timer = window.setTimeout(() => void saveNow(), SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [raw, hydrated, saveNow, toast]);

  useEffect(() => {
    const onOnline = () => {
      if (syncRef.current?.dirty) void saveNow();
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") onOnline();
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!syncRef.current?.dirty) return;
      void saveNow();
      e.preventDefault();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    const retry = retryRef.current;
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.clearTimeout(retry.timer);
    };
  }, [saveNow]);

  const resetSessionState = useCallback(() => {
    if (!isSupabaseConfigured()) return;
    clearLegacyLocalStorage();
    syncRef.current?.stop();
    syncRef.current = null;
    if (authUserId) financeRepository.clear(authUserId);
    setAuthUserId(null);
    update(() => createEmptyState());
  }, [authUserId, update]);

  // ---- Profiles -------------------------------------------------------------
  const members = useMemo<Member[]>(() => membersOf(raw), [raw]);
  const activeProfileId = raw.activeProfileId || "all";
  const defaultMemberId = defaultMemberOf(raw).id;
  const writeProfileId = profileForWrites(raw);

  // Kept stable so a form isn't reset by unrelated changes
  const blankFinancialProfile = useMemo<FinancialProfile>(
    () => ({
      ...createEmptyState().financialProfile,
      inputCurrency: raw.user.baseCurrency,
    }),
    [raw.user.baseCurrency]
  );

  /** The active profile's own view of the data. */
  const state = useMemo<AppState>(() => {
    const own = <T extends { profileId?: string }>(items: T[], id: string) =>
      items.filter((i) => (i.profileId ?? defaultMemberId) === id);
    // Snapshots stored on the default profile are household totals (see takeSnapshot)
    const snapshots = own(raw.snapshots, writeProfileId);
    if (activeProfileId === "all") {
      return snapshots.length === raw.snapshots.length ? raw : { ...raw, snapshots };
    }
    return {
      ...raw,
      snapshots,
      accounts: own(raw.accounts, activeProfileId),
      assets: own(raw.assets, activeProfileId),
      liabilities: own(raw.liabilities, activeProfileId),
      transactions: own(raw.transactions, activeProfileId),
      budgets: own(raw.budgets, activeProfileId),
      recurringPayments: own(raw.recurringPayments, activeProfileId),
      goals: own(raw.goals, activeProfileId),
      importBatches: own(raw.importBatches, activeProfileId),
      financialProfile:
        activeProfileId === defaultMemberId
          ? raw.financialProfile
          : raw.financialProfiles?.[activeProfileId] ?? blankFinancialProfile,
    };
  }, [raw, activeProfileId, defaultMemberId, writeProfileId, blankFinancialProfile]);

  const setActiveProfileId = useCallback(
    (profileId: string) => update((prev) => ({ ...prev, activeProfileId: profileId })),
    [update]
  );

  const addMember = useCallback(
    (input: { name: string; color: string; emoji?: string }) => {
      const created: Member = {
        id: newUuid(),
        name: input.name.trim() || "Member",
        color: input.color,
        emoji: input.emoji || undefined,
        isDefault: false,
        sortOrder: membersOf(rawRef.current).length,
        createdAt: new Date().toISOString(),
      };
      update((prev) => ({ ...prev, members: [...membersOf(prev), created] }));
      toast({ title: `Added profile "${created.name}"`, variant: "success" });
      return created;
    },
    [update, toast]
  );

  const updateMember = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<Member, "name" | "color" | "emoji" | "avatarUrl" | "signedAvatarUrl">
      >
    ) =>
      update((prev) => ({
        ...prev,
        members: membersOf(prev).map((m) => (m.id === id ? { ...m, ...patch } : m)),
      })),
    [update]
  );

  /** Puts everything back as it was, for undoing changes that touch many records. */
  const undoTo = useCallback(
    (before: AppState) =>
      update((prev) => ({ ...before, activeProfileId: prev.activeProfileId })),
    [update]
  );

  const deleteMember = useCallback(
    (id: string) => {
      const before = rawRef.current;
      const list = membersOf(before);
      if (list.length <= 1) {
        toast({
          title: "Cannot delete last profile",
          description: "At least one profile must remain.",
          variant: "warning",
        });
        return false;
      }
      update((prev) => removeMember(prev, membersOf(prev), id));
      toast({
        title: "Profile removed",
        description: list.find((m) => m.id === id)?.name,
        actionLabel: "Undo",
        onAction: () => undoTo(before),
      });
      return true;
    },
    [update, undoTo, toast]
  );

  const reorderMembers = useCallback(
    (orderedIds: string[]) =>
      update((prev) => {
        const byId = new Map(membersOf(prev).map((m) => [m.id, m]));
        return {
          ...prev,
          members: orderedIds.flatMap((id, sortOrder) => {
            const item = byId.get(id);
            return item ? [{ ...item, sortOrder }] : [];
          }),
        };
      }),
    [update]
  );

  // ---- Totals ---------------------------------------------------------------
  const baseCurrency = raw.user.baseCurrency;
  const fxRates = raw.exchangeRates;

  // Always from every transaction: another profile's transfer can move this account's money
  const accountBalances = useMemo(
    () => computeAccountBalances(raw.accounts, raw.transactions, fxRates),
    [raw.accounts, raw.transactions, fxRates]
  );

  const wealth = useMemo(
    () =>
      computeWealthTotals({
        accounts: state.accounts,
        assets: state.assets,
        liabilities: state.liabilities,
        balances: accountBalances,
        baseCurrency,
        fxRates,
      }),
    [state.accounts, state.assets, state.liabilities, accountBalances, baseCurrency, fxRates]
  );
  const { assets: totalAssets, liabilities: totalLiabilities, netWorth } = wealth;

  const unreadNotifications = useMemo(
    () => raw.notifications.filter((n) => !n.read).length,
    [raw.notifications]
  );

  // ---- Whole-workspace actions ------------------------------------------------
  const loadDemoData = useCallback(() => {
    const before = rawRef.current;
    update((prev) => {
      const demo = sampleWorkspace(prev);
      return isSupabaseConfigured() ? adoptState(demo, prev) : { ...demo, members: prev.members };
    });
    toast({
      title: "Sample data loaded",
      description: "Accounts, assets, transactions, budgets, and goals are ready.",
      variant: "success",
      actionLabel: "Undo",
      onAction: () => undoTo(before),
    });
  }, [update, undoTo, toast]);

  const clearAllData = useCallback(() => {
    const before = rawRef.current;
    update((prev) => (isSupabaseConfigured() ? emptyWorkspace(prev) : createEmptyState()));
    toast({
      title: "All data cleared",
      description: "Your workspace has been reset to a clean slate.",
      variant: "default",
      actionLabel: "Undo",
      onAction: () => undoTo(before),
    });
  }, [update, undoTo, toast]);

  const replaceState = useCallback(
    (next: Partial<AppState>) => {
      const before = rawRef.current;
      const incoming = completeState(next);
      update((prev) => (isSupabaseConfigured() ? adoptState(incoming, prev) : incoming));
      toast({
        title: "Backup restored",
        description: `Loaded ${incoming.assets.length} assets and ${incoming.transactions.length} transactions.`,
        variant: "success",
        actionLabel: "Undo",
        onAction: () => undoTo(before),
      });
    },
    [update, undoTo, toast]
  );

  const updateUser = useCallback(
    (patch: Partial<UserProfile>) =>
      update((prev) => {
        const user = { ...prev.user, ...patch };
        return {
          ...prev,
          user,
          exchangeRates:
            user.baseCurrency === prev.user.baseCurrency
              ? prev.exchangeRates
              : prev.exchangeRates[user.baseCurrency]
              ? normalizeExchangeRates(prev.exchangeRates, user.baseCurrency)
              : {},
          // Fetch fresh rates for the new base currency
          lastFxSyncAt:
            user.baseCurrency === prev.user.baseCurrency ? prev.lastFxSyncAt : undefined,
        };
      }),
    [update]
  );

  const updateFinancialProfile = useCallback(
    (patch: Partial<FinancialProfile>) =>
      update((prev) => {
        const id = profileForWrites(prev);
        const updatedAt = new Date().toISOString();
        if (id === defaultMemberOf(prev).id) {
          return {
            ...prev,
            financialProfile: { ...prev.financialProfile, ...patch, updatedAt },
          };
        }
        const current =
          prev.financialProfiles?.[id] ?? createEmptyState().financialProfile;
        return {
          ...prev,
          financialProfiles: {
            ...prev.financialProfiles,
            [id]: { ...current, ...patch, updatedAt },
          },
        };
      }),
    [update]
  );

  const markAllNotificationsRead = useCallback(
    () =>
      update((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (n.read ? n : { ...n, read: true })),
      })),
    [update]
  );

  const dismissOnboarding = useCallback(
    () => update((prev) => ({ ...prev, hasDismissedOnboarding: true })),
    [update]
  );

  // ---- Accounts ---------------------------------------------------------------
  const addAccount = useCallback(
    (account: Omit<Account, "id" | "createdAt">) => {
      const created: Account = {
        ...account,
        profileId: account.profileId ?? profileForWrites(rawRef.current),
        id: generateId("acc"),
        createdAt: new Date().toISOString(),
      };
      update((prev) => ({ ...prev, accounts: [...prev.accounts, created] }));
      return created;
    },
    [update]
  );

  const updateAccount = useCallback(
    (id: string, patch: Partial<Account>) =>
      update((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      })),
    [update]
  );

  const deleteAccount = useCallback(
    (id: string) => {
      const before = rawRef.current;
      const existing = before.accounts.find((a) => a.id === id);
      if (!existing) return;
      update((prev) => removeAccounts(prev, new Set([id])));
      toast({
        title: "Account deleted",
        description: existing.name,
        actionLabel: "Undo",
        onAction: () => update((prev) => restoreAccount(prev, before, id)),
      });
    },
    [update, toast]
  );

  // ---- Assets -----------------------------------------------------------------
  const addAsset = useCallback(
    (asset: Omit<Asset, "id" | "createdAt" | "updatedAt">) => {
      const iso = new Date().toISOString();
      const created: Asset = {
        ...asset,
        profileId: asset.profileId ?? profileForWrites(rawRef.current),
        id: generateId("ast"),
        createdAt: iso,
        updatedAt: iso,
      };
      update((prev) => ({ ...prev, assets: [created, ...prev.assets] }));
      return created;
    },
    [update]
  );

  const updateAsset = useCallback(
    (id: string, patch: Partial<Asset>) =>
      update((prev) => ({
        ...prev,
        assets: prev.assets.map((a) =>
          a.id === id ? { ...a, ...patch, updatedAt: new Date().toISOString() } : a
        ),
      })),
    [update]
  );

  const deleteAsset = useCallback(
    (id: string) => {
      const before = rawRef.current;
      const existing = before.assets.find((a) => a.id === id);
      if (!existing) return;
      const trades = (before.trades ?? []).filter((t) => t.assetId === id);
      update((prev) => removeAssets(prev, new Set([id])));
      toast({
        title: "Entry deleted",
        description: existing.name,
        actionLabel: "Undo",
        onAction: () =>
          update((prev) =>
            prev.assets.some((a) => a.id === id)
              ? prev
              : {
                  ...prev,
                  assets: [existing, ...prev.assets],
                  trades: [...trades, ...(prev.trades ?? [])],
                }
          ),
      });
    },
    [update, toast]
  );

  const recordTrade = useCallback(
    (trade: Omit<AssetTrade, "id" | "createdAt" | "profileId">, patch: Partial<Asset>) => {
      const iso = new Date().toISOString();
      update((prev) => {
        const asset = prev.assets.find((a) => a.id === trade.assetId);
        if (!asset) return prev;
        const created: AssetTrade = {
          ...trade,
          id: newUuid(),
          profileId: asset.profileId,
          createdAt: iso,
        };
        return {
          ...prev,
          trades: [created, ...(prev.trades ?? [])],
          assets: prev.assets.map((a) =>
            a.id === asset.id ? { ...a, ...patch, updatedAt: iso } : a
          ),
        };
      });
    },
    [update]
  );

  // ---- Liabilities --------------------------------------------------------------
  const addLiability = useCallback(
    (item: Omit<Liability, "id" | "createdAt">) => {
      const created: Liability = {
        ...item,
        profileId: item.profileId ?? profileForWrites(rawRef.current),
        id: generateId("liab"),
        createdAt: new Date().toISOString(),
      };
      update((prev) => ({ ...prev, liabilities: [created, ...prev.liabilities] }));
      return created;
    },
    [update]
  );

  const updateLiability = useCallback(
    (id: string, patch: Partial<Liability>) =>
      update((prev) => ({
        ...prev,
        liabilities: prev.liabilities.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      })),
    [update]
  );

  const deleteLiability = useCallback(
    (id: string) => {
      const existing = rawRef.current.liabilities.find((l) => l.id === id);
      if (!existing) return;
      update((prev) => ({
        ...prev,
        liabilities: prev.liabilities.filter((l) => l.id !== id),
      }));
      toast({
        title: "Entry deleted",
        description: existing.name,
        actionLabel: "Undo",
        onAction: () =>
          update((prev) =>
            prev.liabilities.some((l) => l.id === id)
              ? prev
              : { ...prev, liabilities: [existing, ...prev.liabilities] }
          ),
      });
    },
    [update, toast]
  );

  // ---- Snapshots ------------------------------------------------------------------
  const addSnapshot = useCallback(
    (snap: Omit<WealthSnapshot, "id">) => {
      const created: WealthSnapshot = { ...snap, id: generateId("snap") };
      update((prev) => ({
        ...prev,
        snapshots: withSnapshot(prev.snapshots, created, defaultMemberOf(prev).id),
      }));
      return created;
    },
    [update]
  );

  /** The default profile's snapshots record the whole household, like the "All" view. */
  const snapshotOf = useCallback((s: AppState, profileId: string, note: string | undefined, isAuto: boolean) => {
    const defaultId = defaultMemberOf(s).id;
    const own = <T extends { profileId?: string }>(items: T[]) =>
      profileId === defaultId
        ? items
        : items.filter((i) => (i.profileId ?? defaultId) === profileId);
    const totals = computeWealthTotals({
      accounts: own(s.accounts),
      assets: own(s.assets),
      liabilities: own(s.liabilities),
      balances: computeAccountBalances(s.accounts, s.transactions, s.exchangeRates),
      baseCurrency: s.user.baseCurrency,
      fxRates: s.exchangeRates,
    });
    const round = (n: number) => Math.round(n * 100) / 100;
    return {
      profileId,
      date: todayISO(),
      snapshotMonth: currentMonthKey(),
      isAuto,
      totalAssets: round(totals.assets),
      totalLiabilities: round(totals.liabilities),
      netWorth: round(totals.netWorth),
      note,
    };
  }, []);

  const takeSnapshot = useCallback(
    (note?: string) => {
      const s = rawRef.current;
      const defaultId = defaultMemberOf(s).id;
      const profileId = profileForWrites(s);
      const replaced = s.snapshots.some(
        (x) => (x.profileId ?? defaultId) === profileId && monthOf(x) === currentMonthKey()
      );
      const snap = addSnapshot(snapshotOf(s, profileId, note, false));
      toast({
        title: replaced ? "This month's snapshot updated" : "Snapshot saved",
        variant: "success",
      });
      return snap;
    },
    [addSnapshot, snapshotOf, toast]
  );

  // Auto-take a monthly snapshot once loaded if none exists for the current month
  const hasWealthData =
    raw.accounts.length > 0 || raw.assets.length > 0 || raw.liabilities.length > 0;
  const autoSnapRef = useRef<string | null>(null);
  useEffect(() => {
    if (!hydrated || loadError || !authUserId || !hasWealthData) return;
    const s = rawRef.current;
    const ym = currentMonthKey();
    if (autoSnapRef.current === `${authUserId}:${ym}`) return;
    autoSnapRef.current = `${authUserId}:${ym}`;
    const defaultId = defaultMemberOf(s).id;
    const exists = s.snapshots.some(
      (x) => (x.profileId ?? defaultId) === defaultId && monthOf(x) === ym
    );
    if (!exists) addSnapshot(snapshotOf(s, defaultId, "Auto monthly snapshot", true));
  }, [hydrated, loadError, authUserId, hasWealthData, addSnapshot, snapshotOf]);

  const addPastSnapshot = useCallback(
    (snap: Omit<WealthSnapshot, "id">) => {
      addSnapshot({
        ...snap,
        profileId: profileForWrites(rawRef.current),
        snapshotMonth: snap.date.slice(0, 7),
      });
    },
    [addSnapshot]
  );

  const deleteSnapshot = useCallback(
    (id: string) => {
      const existing = rawRef.current.snapshots.find((s) => s.id === id);
      if (!existing) return;
      update((prev) => ({ ...prev, snapshots: prev.snapshots.filter((s) => s.id !== id) }));
      toast({
        title: "Snapshot deleted",
        actionLabel: "Undo",
        onAction: () =>
          update((prev) => ({
            ...prev,
            snapshots: withSnapshot(prev.snapshots, existing, defaultMemberOf(prev).id),
          })),
      });
    },
    [update, toast]
  );

  // ---- Allocation & SIP -----------------------------------------------------------
  const setAllocationTargets = useCallback(
    (targets: AllocationTarget[]) =>
      update((prev) => ({ ...prev, allocationTargets: targets })),
    [update]
  );

  const setMonthlySipBudget = useCallback(
    (amount: number) => update((prev) => ({ ...prev, monthlySipBudget: amount })),
    [update]
  );

  const setSipPlanItems = useCallback(
    (items: SipPlanItem[]) => update((prev) => ({ ...prev, sipPlanItems: items })),
    [update]
  );

  // ---- Categories -----------------------------------------------------------------
  const addCategory = useCallback(
    (cat: Omit<Category, "id" | "isDefault">) => {
      const existing = rawRef.current.categories.find(
        (c) =>
          c.type === cat.type &&
          c.name.trim().toLowerCase() === cat.name.trim().toLowerCase()
      );
      if (existing) return existing;
      const created: Category = { ...cat, id: generateId("cat"), isDefault: false };
      update((prev) => ({ ...prev, categories: [...prev.categories, created] }));
      return created;
    },
    [update]
  );

  const updateCategory = useCallback(
    (id: string, patch: Partial<Category>) =>
      update((prev) => ({
        ...prev,
        categories: prev.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      })),
    [update]
  );

  const deleteCategory = useCallback(
    (id: string) => update((prev) => removeCategory(prev, id)),
    [update]
  );

  // ---- Transactions ---------------------------------------------------------------
  const addTransactionsBulk = useCallback(
    (txs: Array<Omit<Transaction, "id" | "createdAt">>) => {
      const iso = new Date().toISOString();
      const created: Transaction[] = txs.map((tx) => ({
        ...tx,
        profileId: profileForTransaction(rawRef.current, tx),
        id: generateId("tx"),
        createdAt: iso,
      }));
      update((prev) => ({ ...prev, transactions: [...created, ...prev.transactions] }));
      return created;
    },
    [update]
  );

  const addTransaction = useCallback(
    (tx: Omit<Transaction, "id" | "createdAt">) => addTransactionsBulk([tx])[0]!,
    [addTransactionsBulk]
  );

  const updateTransaction = useCallback(
    (id: string, patch: Partial<Transaction>) =>
      update((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      })),
    [update]
  );

  const deleteTransactions = useCallback(
    (ids: string[]) => {
      const wanted = new Set(ids);
      const removed = rawRef.current.transactions.filter((t) => wanted.has(t.id));
      if (removed.length === 0) return;
      update((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((t) => !wanted.has(t.id)),
      }));
      toast({
        title: removed.length === 1 ? "Entry deleted" : `${removed.length} entries deleted`,
        description:
          removed.length === 1
            ? removed[0]!.description || "Transaction removed"
            : undefined,
        actionLabel: "Undo",
        onAction: () =>
          update((prev) => {
            const present = new Set(prev.transactions.map((t) => t.id));
            return {
              ...prev,
              transactions: [
                ...removed.filter((t) => !present.has(t.id)),
                ...prev.transactions,
              ],
            };
          }),
      });
    },
    [update, toast]
  );

  const deleteTransaction = useCallback(
    (id: string) => deleteTransactions([id]),
    [deleteTransactions]
  );

  // ---- Budgets --------------------------------------------------------------------
  const setMonthBudget = useCallback(
    (monthYear: string, items: Array<{ categoryId: string; plannedAmount: number }>) =>
      update((prev) => {
        const defaultId = defaultMemberOf(prev).id;
        const owner = profileForWrites(prev);
        const isThis = (b: BudgetItem) =>
          b.monthYear === monthYear && (b.profileId ?? defaultId) === owner;
        const existing = new Map(
          prev.budgets.filter(isThis).map((b) => [b.categoryId, b.id])
        );
        const next: BudgetItem[] = items
          .filter((i) => i.plannedAmount > 0)
          .map((i) => ({
            id: existing.get(i.categoryId) ?? generateId("bgt"),
            profileId: owner,
            monthYear,
            categoryId: i.categoryId,
            plannedAmount: i.plannedAmount,
          }));
        return { ...prev, budgets: [...prev.budgets.filter((b) => !isThis(b)), ...next] };
      }),
    [update]
  );

  const saveMonthBudget = useCallback(
    (monthYear: string, items: Array<{ categoryId: string; plannedAmount: number }>) => {
      setMonthBudget(monthYear, items);
      toast({ title: "Budget saved", variant: "success" });
    },
    [setMonthBudget, toast]
  );

  const clearMonthBudget = useCallback(
    (monthYear: string) => {
      setMonthBudget(monthYear, []);
      toast({ title: "Budget cleared", variant: "default" });
    },
    [setMonthBudget, toast]
  );

  // ---- Recurring & rules ------------------------------------------------------------
  const addRecurring = useCallback(
    (item: Omit<RecurringPayment, "id">) =>
      update((prev) => ({
        ...prev,
        recurringPayments: [
          ...prev.recurringPayments,
          {
            ...item,
            profileId: profileForTransaction(prev, item),
            id: generateId("rec"),
          },
        ],
      })),
    [update]
  );

  const updateRecurring = useCallback(
    (id: string, patch: Partial<RecurringPayment>) =>
      update((prev) => ({
        ...prev,
        recurringPayments: prev.recurringPayments.map((r) =>
          r.id === id ? { ...r, ...patch } : r
        ),
      })),
    [update]
  );

  const toggleRecurring = useCallback(
    (id: string) =>
      update((prev) => ({
        ...prev,
        recurringPayments: prev.recurringPayments.map((r) =>
          r.id === id ? { ...r, active: !r.active } : r
        ),
      })),
    [update]
  );

  const deleteRecurring = useCallback(
    (id: string) => {
      const existing = rawRef.current.recurringPayments.find((r) => r.id === id);
      if (!existing) return;
      update((prev) => ({
        ...prev,
        recurringPayments: prev.recurringPayments.filter((r) => r.id !== id),
      }));
      toast({
        title: "Recurring template deleted",
        description: existing.name,
        actionLabel: "Undo",
        onAction: () =>
          update((prev) =>
            prev.recurringPayments.some((r) => r.id === id)
              ? prev
              : { ...prev, recurringPayments: [...prev.recurringPayments, existing] }
          ),
      });
    },
    [update, toast]
  );

  const addRule = useCallback(
    (rule: Omit<CategorisationRule, "id" | "createdAt">) =>
      update((prev) => ({
        ...prev,
        categorisationRules: [
          ...prev.categorisationRules,
          { ...rule, id: generateId("rule"), createdAt: new Date().toISOString() },
        ],
      })),
    [update]
  );

  const deleteRule = useCallback(
    (id: string) =>
      update((prev) => ({
        ...prev,
        categorisationRules: prev.categorisationRules.filter((r) => r.id !== id),
      })),
    [update]
  );

  // ---- Prices & exchange rates --------------------------------------------------------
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
      // A price in a currency the app has no rate for can't be turned into a value
      const okMap = new Map(
        results
          .filter((r) => r.ok && r.price > 0 && r.currency in CURRENCY_MAP)
          .map((r) => [r.assetId, r])
      );
      const iso = new Date().toISOString();
      update((prev) => ({
        ...prev,
        lastPortfolioPriceSyncAt: iso,
        assets: prev.assets.map((asset) => {
          const hit = okMap.get(asset.id);
          if (!hit) return asset;
          const qty = asset.quantity ?? 0;
          const quoted = hit.currency as CurrencyCode;
          return {
            ...asset,
            priceCurrency: quoted,
            lastUnitPrice: hit.price,
            lastPriceSyncAt: hit.asOf || iso,
            currentValue:
              qty > 0
                ? Math.round(
                    convertCurrency(qty * hit.price, quoted, asset.currency, prev.exchangeRates) *
                      100
                  ) / 100
                : asset.currentValue,
            updatedAt: iso,
          };
        }),
      }));
      return okMap.size;
    },
    [update]
  );

  const updateExchangeRates = useCallback(
    (rates: Record<string, number>, base: CurrencyCode) =>
      update((prev) => {
        // The base currency may have been changed while the request was running
        if (base !== prev.user.baseCurrency) return prev;
        return {
          ...prev,
          exchangeRates: normalizeExchangeRates({ ...prev.exchangeRates, ...rates }, base),
          lastFxSyncAt: new Date().toISOString(),
        };
      }),
    [update]
  );

  // ---- Goals ----------------------------------------------------------------------
  const addGoal = useCallback(
    (goal: Omit<Goal, "id" | "createdAt">) => {
      const created: Goal = {
        ...goal,
        profileId: goal.profileId ?? profileForWrites(rawRef.current),
        id: generateId("goal"),
        createdAt: new Date().toISOString(),
      };
      update((prev) => ({ ...prev, goals: [created, ...prev.goals] }));
      return created;
    },
    [update]
  );

  const updateGoal = useCallback(
    (id: string, patch: Partial<Goal>) =>
      update((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)),
      })),
    [update]
  );

  const deleteGoal = useCallback(
    (id: string) => {
      const existing = rawRef.current.goals.find((g) => g.id === id);
      if (!existing) return;
      update((prev) => ({ ...prev, goals: prev.goals.filter((g) => g.id !== id) }));
      toast({
        title: "Goal deleted",
        description: existing.name,
        actionLabel: "Undo",
        onAction: () =>
          update((prev) =>
            prev.goals.some((g) => g.id === id)
              ? prev
              : { ...prev, goals: [existing, ...prev.goals] }
          ),
      });
    },
    [update, toast]
  );

  // ---- Import batches ---------------------------------------------------------------
  const addImportBatch = useCallback(
    (batch: Omit<ImportBatch, "id" | "createdAt">) => {
      const created: ImportBatch = {
        ...batch,
        profileId: batch.profileId ?? profileForWrites(rawRef.current),
        id: generateId("batch"),
        createdAt: new Date().toISOString(),
      };
      update((prev) => ({ ...prev, importBatches: [created, ...prev.importBatches] }));
      return created;
    },
    [update]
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
      const s = rawRef.current;
      const iso = new Date().toISOString();
      const batchId = generateId("batch");
      const profileId = profileForWrites(s);
      const defaultId = defaultMemberOf(s).id;
      const key = (name: string) => name.trim().toLowerCase();

      const nextAssets = [...s.assets];
      const created: Asset[] = [];
      let updated = 0;
      for (const row of rows) {
        const idx =
          mode === "update_by_name"
            ? nextAssets.findIndex(
                (a) =>
                  key(a.name) === key(row.name) && (a.profileId ?? defaultId) === profileId
              )
            : -1;
        if (idx >= 0) {
          // Refresh the figures only. The asset keeps its type, tags and notes, and isn't
          // part of this batch, so undoing the import can't delete it.
          const existing = nextAssets[idx]!;
          nextAssets[idx] = {
            ...existing,
            currency: row.currency,
            quantity: row.quantity ?? existing.quantity,
            unitPrice: row.unitPrice ?? existing.unitPrice,
            investedAmount: row.investedAmount,
            currentValue: row.currentValue,
            boughtOn: row.boughtOn ?? existing.boughtOn,
            ticker: existing.ticker ?? row.ticker,
            ...(row.lastUnitPrice
              ? {
                  lastUnitPrice: row.lastUnitPrice,
                  priceCurrency: row.priceCurrency,
                  lastPriceSyncAt: row.lastPriceSyncAt,
                }
              : {}),
            updatedAt: iso,
          };
          updated++;
          continue;
        }
        created.push({
          ...row,
          profileId,
          id: generateId("ast"),
          importBatchId: batchId,
          createdAt: iso,
          updatedAt: iso,
        });
      }

      const batch: ImportBatch = {
        id: batchId,
        profileId,
        ...meta,
        rowCount: rows.length,
        recordIds: created.map((a) => a.id),
        createdAt: iso,
      };
      update((prev) => ({
        ...prev,
        assets: [...created, ...nextAssets],
        importBatches: [batch, ...prev.importBatches],
      }));
      toast({
        title:
          updated > 0
            ? `Added ${created.length} and updated ${updated} assets`
            : `Imported ${created.length} assets`,
        description: meta.fileName,
        variant: "success",
      });
      return batch;
    },
    [update, toast]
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
      const batchId = generateId("batch");
      const created = addTransactionsBulk(
        rows.map((row) => ({ ...row, importBatchId: batchId }))
      );
      const batch: ImportBatch = {
        id: batchId,
        profileId: profileForWrites(rawRef.current),
        ...meta,
        rowCount: created.length,
        recordIds: created.map((t) => t.id),
        createdAt: new Date().toISOString(),
      };
      update((prev) => ({ ...prev, importBatches: [batch, ...prev.importBatches] }));
      toast({
        title: `Imported ${created.length} transactions`,
        description: meta.fileName,
        variant: "success",
      });
      return batch;
    },
    [update, addTransactionsBulk, toast]
  );

  const undoImportBatch = useCallback(
    (batchId: string) => {
      const before = rawRef.current;
      const batch = before.importBatches.find((b) => b.id === batchId);
      if (!batch) return;
      // Only what the import created. Assets it merely updated are left in place.
      const ids = new Set(batch.recordIds);
      const assets = before.assets.filter((a) => ids.has(a.id));
      const transactions = before.transactions.filter((t) => ids.has(t.id));
      const trades = (before.trades ?? []).filter((t) => ids.has(t.assetId));

      update((prev) => ({
        ...removeAssets(prev, ids),
        transactions: prev.transactions.filter((t) => !ids.has(t.id)),
        importBatches: prev.importBatches.filter((b) => b.id !== batchId),
      }));

      toast({
        title: "Import batch undone",
        description: `Removed ${assets.length + transactions.length} entries from ${batch.fileName}`,
        actionLabel: "Undo",
        onAction: () =>
          update((prev) =>
            prev.importBatches.some((b) => b.id === batchId)
              ? prev
              : {
                  ...prev,
                  assets: [...assets, ...prev.assets],
                  trades: [...trades, ...(prev.trades ?? [])],
                  transactions: [...transactions, ...prev.transactions],
                  importBatches: [batch, ...prev.importBatches],
                }
          ),
      });
    },
    [update, toast]
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      state,
      allState: raw,
      hydrated,
      loadError,
      saveStatus,
      saveNow,
      members,
      activeProfileId,
      writeProfileId,
      setActiveProfileId,
      addMember,
      updateMember,
      deleteMember,
      reorderMembers,
      accountBalances,
      wealth,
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
      recordTrade,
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
      deleteTransactions,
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
      raw,
      hydrated,
      loadError,
      saveStatus,
      saveNow,
      members,
      activeProfileId,
      writeProfileId,
      setActiveProfileId,
      addMember,
      updateMember,
      deleteMember,
      reorderMembers,
      accountBalances,
      wealth,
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
      recordTrade,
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
      deleteTransactions,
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
