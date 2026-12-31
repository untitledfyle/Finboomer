import { FALLBACK_CATEGORIES } from './categories';
import { normalizeExchangeRates } from './currencies';
import {
  clearLocalUserData,
  getMeta,
  getOutboxEntries,
  markOutboxFailure,
  removeOutboxEntry,
  replaceCategoriesAndAccounts,
  replaceSyncedCache,
  setMeta,
} from './db';
import { reschedule24HourSyncReminder } from './notifications';
import { isSupabaseConfigured, supabase } from './supabase';
import type {
  Account,
  Asset,
  BudgetItem,
  Category,
  Goal,
  Member,
  OutboxEntity,
  OutboxEntry,
  SupportedCurrency,
  Transaction,
} from '@/types/finance';

export interface SyncResult {
  ok: boolean;
  pushed: number;
  failed: number;
  lastSyncedAt?: string;
  error?: string;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value?: string | null): value is string {
  return Boolean(value && UUID_RE.test(value));
}

async function resolveDefaultMemberId(userId: string): Promise<string | null> {
  const { data } = await supabase
    .from('members')
    .select('id, is_default')
    .eq('user_id', userId)
    .order('is_default', { ascending: false })
    .order('sort_order', { ascending: true })
    .limit(1);

  return data?.[0]?.id ? String(data[0].id) : null;
}

/** Parents first, so upserts never reference a row that hasn't been pushed yet. */
const PUSH_ORDER: OutboxEntity[] = [
  'category',
  'account',
  'asset',
  'goal',
  'budget',
  'transaction',
];

/** Upserts in dependency order, then deletes in reverse (children before parents). */
function sortForPush(entries: OutboxEntry[]): OutboxEntry[] {
  const rank = (e: OutboxEntry) => {
    const i = PUSH_ORDER.indexOf(e.entity);
    return e.operation === 'upsert' ? i : 2 * PUSH_ORDER.length - i;
  };
  return [...entries].sort((a, b) => rank(a) - rank(b));
}

const FALLBACK_CATEGORY_IDS = new Set(FALLBACK_CATEGORIES.map((c) => c.id));

/**
 * Entries made before the first sync use fallback ids ("cat_food"), while the server's
 * seeded ids carry a per-user prefix ("<user>_cat_food"). Returns a lookup between them.
 */
async function buildFallbackCategoryMap(
  userId: string,
  entries: OutboxEntry[]
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const usesFallback = entries.some((e) => {
    if (e.operation !== 'upsert') return false;
    const { categoryId } = JSON.parse(e.payload) as { categoryId?: string };
    return Boolean(categoryId && FALLBACK_CATEGORY_IDS.has(categoryId));
  });
  if (!usesFallback) return map;

  const { data } = await supabase.from('categories').select('id').eq('user_id', userId);
  const serverIds = (data ?? []).map((c) => String(c.id));
  for (const id of FALLBACK_CATEGORY_IDS) {
    const match = serverIds.find((s) => s === id || s.endsWith(`_${id}`));
    if (match) map.set(id, match);
  }
  return map;
}

const PAGE_SIZE = 1000;

/** Supabase returns at most 1000 rows per request, so read transactions page by page. */
async function fetchAllTransactions(userId: string) {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) return { data: null, error };
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return { data: rows, error: null };
  }
}

export async function syncWithSupabase(userId: string): Promise<SyncResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, pushed: 0, failed: 0, error: 'Supabase not configured' };
  }

  let pushed = 0;
  let failed = 0;
  let firstError: string | undefined;

  const defaultMemberId = await resolveDefaultMemberId(userId);

  // Never push one person's cached changes into another person's account.
  const previousUserId = await getMeta('last_user_id');
  if (previousUserId && previousUserId !== userId) {
    await clearLocalUserData();
  }
  await setMeta('last_user_id', userId);

  const outbox = sortForPush(await getOutboxEntries());
  const fallbackCategories = await buildFallbackCategoryMap(userId, outbox);
  const toServerCategoryId = (id?: string) => (id ? fallbackCategories.get(id) ?? id : id);

  // 1. Push queued offline mutations across all entities
  for (const entry of outbox) {
    try {
      const table =
        entry.entity === 'transaction'
          ? 'transactions'
          : entry.entity === 'account'
          ? 'accounts'
          : entry.entity === 'asset'
          ? 'assets'
          : entry.entity === 'budget'
          ? 'budgets'
          : entry.entity === 'goal'
          ? 'goals'
          : 'categories';

      if (entry.operation === 'delete') {
        const { error } = await supabase
          .from(table)
          .delete()
          .eq('id', entry.id)
          .eq('user_id', userId);
        if (error) throw new Error(error.message);
      } else if (entry.entity === 'transaction') {
        const tx = JSON.parse(entry.payload) as Transaction;
        const profileId = isUuid(tx.profileId) ? tx.profileId : defaultMemberId;
        if (!profileId) throw new Error('No Supabase profile found for this user');

        const { error } = await supabase.from('transactions').upsert({
          id: tx.id,
          user_id: userId,
          profile_id: profileId,
          type: tx.type,
          amount: tx.amount,
          currency: tx.currency,
          date: tx.date,
          category_id: toServerCategoryId(tx.categoryId) ?? null,
          account_id: tx.accountId ?? null,
          from_account_id: tx.fromAccountId ?? null,
          to_account_id: tx.toAccountId ?? null,
          description: tx.description,
          tags: tx.tags ?? [],
          notes: tx.notes ?? null,
          is_internal_transfer: Boolean(tx.isInternalTransfer),
          created_at: tx.createdAt,
        });
        if (error) throw new Error(error.message);
      } else if (entry.entity === 'account') {
        const acc = JSON.parse(entry.payload) as Account;
        const profileId = isUuid(acc.profileId) ? acc.profileId : defaultMemberId;
        if (!profileId) throw new Error('No Supabase profile found for this user');

        const { error } = await supabase.from('accounts').upsert({
          id: acc.id,
          user_id: userId,
          profile_id: profileId,
          type: acc.type,
          name: acc.name,
          institution: acc.institution ?? null,
          last4: acc.last4 ?? null,
          currency: acc.currency,
          opening_balance: acc.openingBalance,
          credit_limit: acc.creditLimit ?? null,
          uninvested_cash: acc.uninvestedCash ?? null,
          notes: acc.notes ?? null,
        });
        if (error) throw new Error(error.message);
      } else if (entry.entity === 'asset') {
        const asset = JSON.parse(entry.payload) as Asset;
        const profileId = isUuid(asset.profileId) ? asset.profileId : defaultMemberId;
        if (!profileId) throw new Error('No Supabase profile found for this user');

        const { error } = await supabase.from('assets').upsert({
          id: asset.id,
          user_id: userId,
          profile_id: profileId,
          category: asset.category,
          product_type: asset.productType,
          name: asset.name,
          currency: asset.currency,
          invested_amount: asset.investedAmount,
          current_value: asset.currentValue,
          account_id: asset.accountId ?? null,
          notes: asset.notes ?? null,
          updated_at: asset.updatedAt,
          created_at: asset.createdAt,
        });
        if (error) throw new Error(error.message);
      } else if (entry.entity === 'budget') {
        const budget = JSON.parse(entry.payload) as BudgetItem;
        const profileId = isUuid(budget.profileId) ? budget.profileId : defaultMemberId;
        if (!profileId) throw new Error('No Supabase profile found for this user');

        const { error } = await supabase.from('budgets').upsert({
          id: budget.id,
          user_id: userId,
          profile_id: profileId,
          month_year: budget.monthYear,
          category_id: toServerCategoryId(budget.categoryId),
          planned_amount: budget.plannedAmount,
        });
        if (error) throw new Error(error.message);
      } else if (entry.entity === 'goal') {
        const goal = JSON.parse(entry.payload) as Goal;
        const profileId = isUuid(goal.profileId) ? goal.profileId : defaultMemberId;
        if (!profileId) throw new Error('No Supabase profile found for this user');

        const { error } = await supabase.from('goals').upsert({
          id: goal.id,
          user_id: userId,
          profile_id: profileId,
          template: goal.template,
          name: goal.name,
          target_amount: goal.targetAmount,
          currency: goal.currency,
          target_date: goal.targetDate,
          manual_saved_amount: goal.manualSavedAmount,
          notes: goal.notes ?? null,
          created_at: goal.createdAt,
        });
        if (error) throw new Error(error.message);
      } else if (entry.entity === 'category') {
        const cat = JSON.parse(entry.payload) as Category;
        const { error } = await supabase.from('categories').upsert({
          id: cat.id,
          user_id: userId,
          name: cat.name,
          type: cat.type,
          icon: cat.icon,
          color: cat.color,
          is_default: cat.isDefault,
          excluded_from_totals: cat.excludedFromTotals,
        });
        if (error) throw new Error(error.message);
      }

      await removeOutboxEntry(entry);
      pushed += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed';
      await markOutboxFailure(entry.id, msg);
      failed += 1;
      if (!firstError) firstError = msg;
    }
  }

  // 2. Pull latest server state for cached tables
  const [
    settingsRes,
    membersRes,
    categoriesRes,
    accountsRes,
    assetsRes,
    goalsRes,
    txRes,
    budgetsRes,
  ] = await Promise.all([
    supabase.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
    supabase
      .from('members')
      .select('*')
      .eq('user_id', userId)
      .order('sort_order', { ascending: true }),
    supabase.from('categories').select('*').eq('user_id', userId),
    supabase.from('accounts').select('*').eq('user_id', userId),
    supabase.from('assets').select('*').eq('user_id', userId),
    supabase.from('goals').select('*').eq('user_id', userId),
    fetchAllTransactions(userId),
    supabase.from('budgets').select('*').eq('user_id', userId),
  ]);

  const pullError = [
    settingsRes.error,
    membersRes.error,
    categoriesRes.error,
    accountsRes.error,
    assetsRes.error,
    goalsRes.error,
    txRes.error,
    budgetsRes.error,
  ].find(Boolean);

  if (pullError) {
    return {
      ok: false,
      pushed,
      failed: failed + 1,
      error: pullError.message,
    };
  }

  const members: Member[] = (membersRes.data ?? []).map((r) => ({
    id: String(r.id),
    userId: r.user_id ? String(r.user_id) : undefined,
    name: String(r.name ?? 'Me'),
    color: String(r.color ?? '#1E6F43'),
    isDefault: Boolean(r.is_default),
    sortOrder: Number(r.sort_order ?? 0),
  }));

  const categories: Category[] = (categoriesRes.data ?? []).map((c) => ({
    id: String(c.id),
    name: String(c.name),
    type: c.type as 'expense' | 'income',
    icon: String(c.icon ?? 'Tag'),
    color: String(c.color ?? '#64748b'),
    isDefault: Boolean(c.is_default),
    excludedFromTotals: Boolean(c.excluded_from_totals),
  }));

  const accounts: Account[] = (accountsRes.data ?? []).map((a) => ({
    id: String(a.id),
    profileId: a.profile_id ? String(a.profile_id) : undefined,
    type: a.type as Account['type'],
    name: String(a.name),
    institution: a.institution ? String(a.institution) : undefined,
    last4: a.last4 ? String(a.last4) : undefined,
    currency: (a.currency as SupportedCurrency) || 'AED',
    openingBalance: Number(a.opening_balance ?? 0),
    creditLimit: a.credit_limit != null ? Number(a.credit_limit) : undefined,
    uninvestedCash: a.uninvested_cash != null ? Number(a.uninvested_cash) : undefined,
    notes: a.notes ? String(a.notes) : undefined,
  }));

  const assets: Asset[] = (assetsRes.data ?? []).map((a) => ({
    id: String(a.id),
    profileId: a.profile_id ? String(a.profile_id) : undefined,
    category: String(a.category ?? 'other'),
    productType: String(a.product_type ?? 'other'),
    name: String(a.name),
    currency: (a.currency as SupportedCurrency) || 'INR',
    investedAmount: Number(a.invested_amount ?? 0),
    currentValue: Number(a.current_value ?? 0),
    accountId: a.account_id ? String(a.account_id) : undefined,
    notes: a.notes ? String(a.notes) : undefined,
    updatedAt: String(a.updated_at ?? new Date().toISOString()),
    createdAt: String(a.created_at ?? new Date().toISOString()),
    pendingSync: false,
  }));

  const goals: Goal[] = (goalsRes.data ?? []).map((g) => ({
    id: String(g.id),
    profileId: g.profile_id ? String(g.profile_id) : undefined,
    template: String(g.template ?? 'custom'),
    name: String(g.name),
    targetAmount: Number(g.target_amount ?? 0),
    currency: (g.currency as SupportedCurrency) || 'INR',
    targetDate: String(g.target_date),
    manualSavedAmount: Number(g.manual_saved_amount ?? 0),
    notes: g.notes ? String(g.notes) : undefined,
    createdAt: String(g.created_at ?? new Date().toISOString()),
    pendingSync: false,
  }));

  const transactions: Transaction[] = (txRes.data ?? []).map((t) => ({
    id: String(t.id),
    profileId: t.profile_id ? String(t.profile_id) : undefined,
    type: t.type as Transaction['type'],
    amount: Number(t.amount ?? 0),
    currency: (t.currency as SupportedCurrency) || 'AED',
    date: String(t.date),
    categoryId: t.category_id ? String(t.category_id) : undefined,
    accountId: t.account_id ? String(t.account_id) : undefined,
    fromAccountId: t.from_account_id ? String(t.from_account_id) : undefined,
    toAccountId: t.to_account_id ? String(t.to_account_id) : undefined,
    description: String(t.description ?? ''),
    tags: Array.isArray(t.tags) ? (t.tags as string[]) : [],
    notes: t.notes ? String(t.notes) : undefined,
    isInternalTransfer: Boolean(t.is_internal_transfer),
    createdAt: String(t.created_at),
    pendingSync: false,
  }));

  const budgets: BudgetItem[] = (budgetsRes.data ?? []).map((b) => ({
    id: String(b.id),
    profileId: b.profile_id ? String(b.profile_id) : undefined,
    monthYear: String(b.month_year),
    categoryId: String(b.category_id),
    plannedAmount: Number(b.planned_amount ?? 0),
  }));

  const settings = settingsRes.data as Record<string, unknown> | null;
  const savedBaseCurrency = await getMeta('base_currency');
  const baseCurrency = (savedBaseCurrency ||
    settings?.base_currency ||
    'INR') as SupportedCurrency;
  // The rates are relative to the web app's base currency, not this device's display currency.
  const exchangeRates =
    settings?.exchange_rates && typeof settings.exchange_rates === 'object'
      ? normalizeExchangeRates(
          settings.exchange_rates as Record<string, number>,
          (settings.base_currency as SupportedCurrency) || 'INR'
        )
      : {};

  await replaceSyncedCache({
    members,
    categories,
    accounts,
    assets,
    goals,
    transactions,
    budgets,
    baseCurrency,
    exchangeRates,
  });

  const lastSyncedAt = new Date().toISOString();
  await setMeta('last_synced_at', lastSyncedAt);

  const reminderEnabled = (await getMeta('reminder_enabled')) !== 'false';
  if (reminderEnabled) {
    await reschedule24HourSyncReminder().catch(() => {});
  }

  return {
    ok: failed === 0,
    pushed,
    failed,
    lastSyncedAt,
    error: firstError,
  };
}

export async function refreshCategoriesAndAccounts(userId: string): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;

  const [categoriesRes, accountsRes] = await Promise.all([
    supabase.from('categories').select('*').eq('user_id', userId),
    supabase.from('accounts').select('*').eq('user_id', userId),
  ]);

  if (categoriesRes.error || accountsRes.error) return false;

  const categories: Category[] = (categoriesRes.data ?? []).map((c) => ({
    id: String(c.id),
    name: String(c.name),
    type: c.type as 'expense' | 'income',
    icon: String(c.icon ?? 'Tag'),
    color: String(c.color ?? '#64748b'),
    isDefault: Boolean(c.is_default),
    excludedFromTotals: Boolean(c.excluded_from_totals),
  }));

  const accounts: Account[] = (accountsRes.data ?? []).map((a) => ({
    id: String(a.id),
    profileId: a.profile_id ? String(a.profile_id) : undefined,
    type: a.type as Account['type'],
    name: String(a.name),
    institution: a.institution ? String(a.institution) : undefined,
    last4: a.last4 ? String(a.last4) : undefined,
    currency: (a.currency as SupportedCurrency) || 'AED',
    openingBalance: Number(a.opening_balance ?? 0),
    creditLimit: a.credit_limit != null ? Number(a.credit_limit) : undefined,
    uninvestedCash: a.uninvested_cash != null ? Number(a.uninvested_cash) : undefined,
    notes: a.notes ? String(a.notes) : undefined,
  }));

  await replaceCategoriesAndAccounts({ categories, accounts });
  return true;
}
