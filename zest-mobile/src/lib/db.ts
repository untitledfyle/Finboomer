import * as SQLite from 'expo-sqlite';
import { FALLBACK_CATEGORIES } from './categories';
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

const DB_NAME = 'zest_mobile.db';
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await initSchema(db);
      return db;
    })().catch((err) => {
      dbPromise = null; // allow a retry instead of caching the failure forever
      throw err;
    });
  }
  return dbPromise;
}

let writeQueue: Promise<unknown> = Promise.resolve();

/**
 * Runs database work one at a time. All calls share a single connection, so a save made
 * while a sync is writing would otherwise fail with "cannot start a transaction within a
 * transaction", or be rolled back together with it.
 * Do not nest calls: a queued task must not wait on another queued task.
 */
function runQueued<T>(task: (db: SQLite.SQLiteDatabase) => Promise<T>): Promise<T> {
  const run = writeQueue.then(async () => task(await getDb()));
  writeQueue = run.catch(() => undefined);
  return run;
}

function runInTransaction(
  task: (db: SQLite.SQLiteDatabase) => Promise<void>
): Promise<void> {
  return runQueued((db) => db.withTransactionAsync(() => task(db)));
}

async function initSchema(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#1E6F43',
      is_default INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT 'Tag',
      color TEXT NOT NULL DEFAULT '#64748b',
      is_default INTEGER NOT NULL DEFAULT 0,
      excluded_from_totals INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      profile_id TEXT,
      type TEXT NOT NULL,
      name TEXT NOT NULL,
      institution TEXT,
      last4 TEXT,
      currency TEXT NOT NULL DEFAULT 'AED',
      opening_balance REAL NOT NULL DEFAULT 0,
      credit_limit REAL,
      uninvested_cash REAL,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY,
      profile_id TEXT,
      category TEXT NOT NULL DEFAULT 'other',
      product_type TEXT NOT NULL DEFAULT 'other',
      name TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'AED',
      invested_amount REAL NOT NULL DEFAULT 0,
      current_value REAL NOT NULL DEFAULT 0,
      account_id TEXT,
      notes TEXT,
      updated_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      pending_sync INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS goals (
      id TEXT PRIMARY KEY,
      profile_id TEXT,
      template TEXT NOT NULL DEFAULT 'custom',
      name TEXT NOT NULL,
      target_amount REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'AED',
      target_date TEXT NOT NULL,
      manual_saved_amount REAL NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT NOT NULL,
      pending_sync INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      profile_id TEXT,
      type TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'AED',
      date TEXT NOT NULL,
      category_id TEXT,
      account_id TEXT,
      from_account_id TEXT,
      to_account_id TEXT,
      description TEXT NOT NULL DEFAULT '',
      tags TEXT NOT NULL DEFAULT '[]',
      notes TEXT,
      is_internal_transfer INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      pending_sync INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions (date DESC, created_at DESC);

    CREATE TABLE IF NOT EXISTS budgets (
      id TEXT PRIMARY KEY,
      profile_id TEXT,
      month_year TEXT NOT NULL,
      category_id TEXT NOT NULL,
      planned_amount REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS outbox (
      id TEXT PRIMARY KEY,
      entity TEXT NOT NULL,
      operation TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT
    );
  `);

  // Safe migration for existing installs
  try {
    await db.execAsync('ALTER TABLE accounts ADD COLUMN notes TEXT');
  } catch {
    // Column already exists
  }
}

export async function getMeta(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string | null }>(
    'SELECT value FROM meta WHERE key = ?',
    [key]
  );
  return row?.value ?? null;
}

export async function setMeta(key: string, value: string): Promise<void> {
  await runQueued((db) =>
    db.runAsync(
      'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, value]
    )
  );
}

export interface LocalSnapshot {
  members: Member[];
  categories: Category[];
  accounts: Account[];
  assets: Asset[];
  goals: Goal[];
  transactions: Transaction[];
  budgets: BudgetItem[];
  lastSyncedAt: string | null;
  baseCurrency: SupportedCurrency;
  exchangeRates: Record<string, number>;
  themeMode: 'light' | 'dark';
  reminderEnabled: boolean;
  pendingCount: number;
}

export function loadLocalSnapshot(): Promise<LocalSnapshot> {
  return runQueued(readSnapshot);
}

async function readSnapshot(db: SQLite.SQLiteDatabase): Promise<LocalSnapshot> {
  const [
    memberRows,
    catRows,
    accRows,
    assetRows,
    goalRows,
    txRows,
    budgetRows,
    outboxCountRow,
  ] = await Promise.all([
    db.getAllAsync<{
      id: string;
      user_id: string | null;
      name: string;
      color: string;
      is_default: number;
      sort_order: number;
    }>('SELECT * FROM members ORDER BY sort_order ASC, name ASC'),
    db.getAllAsync<{
      id: string;
      name: string;
      type: 'expense' | 'income';
      icon: string;
      color: string;
      is_default: number;
      excluded_from_totals: number;
    }>('SELECT * FROM categories ORDER BY is_default DESC, name ASC'),
    db.getAllAsync<{
      id: string;
      profile_id: string | null;
      type: Account['type'];
      name: string;
      institution: string | null;
      last4: string | null;
      currency: SupportedCurrency;
      opening_balance: number;
      credit_limit: number | null;
      uninvested_cash: number | null;
      notes: string | null;
    }>('SELECT * FROM accounts ORDER BY name ASC'),
    db.getAllAsync<{
      id: string;
      profile_id: string | null;
      category: string;
      product_type: string;
      name: string;
      currency: SupportedCurrency;
      invested_amount: number;
      current_value: number;
      account_id: string | null;
      notes: string | null;
      updated_at: string;
      created_at: string;
      pending_sync: number;
    }>('SELECT * FROM assets ORDER BY current_value DESC, name ASC'),
    db.getAllAsync<{
      id: string;
      profile_id: string | null;
      template: string;
      name: string;
      target_amount: number;
      currency: SupportedCurrency;
      target_date: string;
      manual_saved_amount: number;
      notes: string | null;
      created_at: string;
      pending_sync: number;
    }>('SELECT * FROM goals ORDER BY target_date ASC, name ASC'),
    db.getAllAsync<{
      id: string;
      profile_id: string | null;
      type: Transaction['type'];
      amount: number;
      currency: SupportedCurrency;
      date: string;
      category_id: string | null;
      account_id: string | null;
      from_account_id: string | null;
      to_account_id: string | null;
      description: string;
      tags: string;
      notes: string | null;
      is_internal_transfer: number;
      created_at: string;
      pending_sync: number;
    }>('SELECT * FROM transactions ORDER BY date DESC, created_at DESC'),
    db.getAllAsync<{
      id: string;
      profile_id: string | null;
      month_year: string;
      category_id: string;
      planned_amount: number;
    }>('SELECT * FROM budgets ORDER BY month_year DESC'),
    db.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM outbox'),
  ]);

  const [lastSyncedAt, rawBaseCurrency, rawRates, rawTheme, rawReminder] =
    await Promise.all([
      getMeta('last_synced_at'),
      getMeta('base_currency'),
      getMeta('exchange_rates'),
      getMeta('theme_mode'),
      getMeta('reminder_enabled'),
    ]);

  let exchangeRates: Record<string, number> = {};
  if (rawRates) {
    try {
      exchangeRates = JSON.parse(rawRates) as Record<string, number>;
    } catch {
      exchangeRates = {};
    }
  }

  return {
    members: memberRows.map((r) => ({
      id: r.id,
      userId: r.user_id ?? undefined,
      name: r.name,
      color: r.color,
      isDefault: Boolean(r.is_default),
      sortOrder: r.sort_order,
    })),
    categories: catRows.map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type,
      icon: r.icon,
      color: r.color,
      isDefault: Boolean(r.is_default),
      excludedFromTotals: Boolean(r.excluded_from_totals),
    })),
    accounts: accRows.map((r) => ({
      id: r.id,
      profileId: r.profile_id ?? undefined,
      type: r.type,
      name: r.name,
      institution: r.institution ?? undefined,
      last4: r.last4 ?? undefined,
      currency: r.currency,
      openingBalance: r.opening_balance,
      creditLimit: r.credit_limit ?? undefined,
      uninvestedCash: r.uninvested_cash ?? undefined,
      notes: r.notes ?? undefined,
    })),
    assets: assetRows.map((r) => ({
      id: r.id,
      profileId: r.profile_id ?? undefined,
      category: r.category,
      productType: r.product_type,
      name: r.name,
      currency: r.currency,
      investedAmount: r.invested_amount,
      currentValue: r.current_value,
      accountId: r.account_id ?? undefined,
      notes: r.notes ?? undefined,
      updatedAt: r.updated_at,
      createdAt: r.created_at,
      pendingSync: Boolean(r.pending_sync),
    })),
    goals: goalRows.map((r) => ({
      id: r.id,
      profileId: r.profile_id ?? undefined,
      template: r.template,
      name: r.name,
      targetAmount: r.target_amount,
      currency: r.currency,
      targetDate: r.target_date,
      manualSavedAmount: r.manual_saved_amount,
      notes: r.notes ?? undefined,
      createdAt: r.created_at,
      pendingSync: Boolean(r.pending_sync),
    })),
    transactions: txRows.map((r) => {
      let tags: string[] = [];
      try {
        tags = JSON.parse(r.tags) as string[];
      } catch {
        tags = [];
      }
      return {
        id: r.id,
        profileId: r.profile_id ?? undefined,
        type: r.type,
        amount: r.amount,
        currency: r.currency,
        date: r.date,
        categoryId: r.category_id ?? undefined,
        accountId: r.account_id ?? undefined,
        fromAccountId: r.from_account_id ?? undefined,
        toAccountId: r.to_account_id ?? undefined,
        description: r.description,
        tags,
        notes: r.notes ?? undefined,
        isInternalTransfer: Boolean(r.is_internal_transfer),
        createdAt: r.created_at,
        pendingSync: Boolean(r.pending_sync),
      };
    }),
    budgets: budgetRows.map((r) => ({
      id: r.id,
      profileId: r.profile_id ?? undefined,
      monthYear: r.month_year,
      categoryId: r.category_id,
      plannedAmount: r.planned_amount,
    })),
    lastSyncedAt,
    baseCurrency: (rawBaseCurrency as SupportedCurrency) || 'INR',
    exchangeRates,
    themeMode: rawTheme === 'dark' ? 'dark' : 'light',
    reminderEnabled: rawReminder !== 'false',
    pendingCount: outboxCountRow?.count ?? 0,
  };
}

async function enqueue(
  db: SQLite.SQLiteDatabase,
  id: string,
  entity: OutboxEntity,
  operation: 'upsert' | 'delete',
  payload: unknown
): Promise<void> {
  await db.runAsync(
    `INSERT INTO outbox (id, entity, operation, payload, created_at, attempts, last_error)
     VALUES (?, ?, ?, ?, ?, 0, NULL)
     ON CONFLICT(id) DO UPDATE SET
       entity = excluded.entity,
       operation = excluded.operation,
       payload = excluded.payload,
       created_at = excluded.created_at,
       attempts = 0,
       last_error = NULL`,
    [id, entity, operation, JSON.stringify(payload), new Date().toISOString()]
  );
}

/**
 * Drops references to a deleted record from queued upserts, mirroring the server's
 * ON DELETE SET NULL. Otherwise those upserts fail their foreign key on every sync.
 */
async function clearQueuedReferences(
  db: SQLite.SQLiteDatabase,
  keys: string[],
  deletedId: string
): Promise<void> {
  const rows = await db.getAllAsync<{ id: string; payload: string }>(
    `SELECT id, payload FROM outbox
     WHERE operation = 'upsert' AND entity IN ('transaction', 'asset')`
  );
  for (const row of rows) {
    const payload = JSON.parse(row.payload) as Record<string, unknown>;
    const stale = keys.filter((key) => payload[key] === deletedId);
    if (stale.length === 0) continue;
    for (const key of stale) delete payload[key];
    await db.runAsync('UPDATE outbox SET payload = ? WHERE id = ?', [
      JSON.stringify(payload),
      row.id,
    ]);
  }
}

/**
 * Before the first sync the UI shows FALLBACK_CATEGORIES without storing them. Store them
 * ahead of the first category edit so the edit doesn't make the rest of the list vanish.
 */
async function seedCategoriesIfEmpty(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM categories'
  );
  if (row && row.count > 0) return;
  for (const c of FALLBACK_CATEGORIES) {
    await db.runAsync(
      `INSERT INTO categories (id, name, type, icon, color, is_default, excluded_from_totals)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [c.id, c.name, c.type, c.icon, c.color, c.isDefault ? 1 : 0, c.excludedFromTotals ? 1 : 0]
    );
  }
}

export async function saveLocalTransactionAndEnqueue(tx: Transaction): Promise<void> {
  await runInTransaction(async (db) => {
    await db.runAsync(
      `INSERT INTO transactions (
        id, profile_id, type, amount, currency, date, category_id, account_id,
        from_account_id, to_account_id, description, tags, notes,
        is_internal_transfer, created_at, pending_sync
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      ON CONFLICT(id) DO UPDATE SET
        type = excluded.type,
        amount = excluded.amount,
        currency = excluded.currency,
        date = excluded.date,
        category_id = excluded.category_id,
        account_id = excluded.account_id,
        from_account_id = excluded.from_account_id,
        to_account_id = excluded.to_account_id,
        description = excluded.description,
        tags = excluded.tags,
        notes = excluded.notes,
        is_internal_transfer = excluded.is_internal_transfer,
        pending_sync = 1`,
      [
        tx.id,
        tx.profileId ?? null,
        tx.type,
        tx.amount,
        tx.currency,
        tx.date,
        tx.categoryId ?? null,
        tx.accountId ?? null,
        tx.fromAccountId ?? null,
        tx.toAccountId ?? null,
        tx.description,
        JSON.stringify(tx.tags ?? []),
        tx.notes ?? null,
        tx.isInternalTransfer ? 1 : 0,
        tx.createdAt,
      ]
    );
    await enqueue(db, tx.id, 'transaction', 'upsert', tx);
  });
}

export async function deleteLocalTransactionAndEnqueue(id: string): Promise<void> {
  await runInTransaction(async (db) => {
    await db.runAsync('DELETE FROM transactions WHERE id = ?', [id]);
    await enqueue(db, id, 'transaction', 'delete', { id });
  });
}

export async function saveLocalAccountAndEnqueue(acc: Account): Promise<void> {
  await runInTransaction(async (db) => {
    await db.runAsync(
      `INSERT INTO accounts (
        id, profile_id, type, name, institution, last4, currency,
        opening_balance, credit_limit, uninvested_cash, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        type = excluded.type,
        name = excluded.name,
        institution = excluded.institution,
        last4 = excluded.last4,
        currency = excluded.currency,
        opening_balance = excluded.opening_balance,
        credit_limit = excluded.credit_limit,
        uninvested_cash = excluded.uninvested_cash,
        notes = excluded.notes`,
      [
        acc.id,
        acc.profileId ?? null,
        acc.type,
        acc.name,
        acc.institution ?? null,
        acc.last4 ?? null,
        acc.currency,
        acc.openingBalance,
        acc.creditLimit ?? null,
        acc.uninvestedCash ?? null,
        acc.notes ?? null,
      ]
    );
    await enqueue(db, acc.id, 'account', 'upsert', acc);
  });
}

export async function deleteLocalAccountAndEnqueue(id: string): Promise<void> {
  await runInTransaction(async (db) => {
    await db.runAsync('DELETE FROM accounts WHERE id = ?', [id]);
    await db.runAsync('UPDATE transactions SET account_id = NULL WHERE account_id = ?', [id]);
    await db.runAsync('UPDATE transactions SET from_account_id = NULL WHERE from_account_id = ?', [id]);
    await db.runAsync('UPDATE transactions SET to_account_id = NULL WHERE to_account_id = ?', [id]);
    await db.runAsync('UPDATE assets SET account_id = NULL WHERE account_id = ?', [id]);
    await clearQueuedReferences(db, ['accountId', 'fromAccountId', 'toAccountId'], id);
    await enqueue(db, id, 'account', 'delete', { id });
  });
}

export async function saveLocalAssetAndEnqueue(asset: Asset): Promise<void> {
  await runInTransaction(async (db) => {
    await db.runAsync(
      `INSERT INTO assets (
        id, profile_id, category, product_type, name, currency,
        invested_amount, current_value, account_id, notes, updated_at, created_at, pending_sync
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      ON CONFLICT(id) DO UPDATE SET
        category = excluded.category,
        product_type = excluded.product_type,
        name = excluded.name,
        currency = excluded.currency,
        invested_amount = excluded.invested_amount,
        current_value = excluded.current_value,
        account_id = excluded.account_id,
        notes = excluded.notes,
        updated_at = excluded.updated_at,
        pending_sync = 1`,
      [
        asset.id,
        asset.profileId ?? null,
        asset.category,
        asset.productType,
        asset.name,
        asset.currency,
        asset.investedAmount,
        asset.currentValue,
        asset.accountId ?? null,
        asset.notes ?? null,
        asset.updatedAt,
        asset.createdAt,
      ]
    );
    await enqueue(db, asset.id, 'asset', 'upsert', asset);
  });
}

export async function deleteLocalAssetAndEnqueue(id: string): Promise<void> {
  await runInTransaction(async (db) => {
    await db.runAsync('DELETE FROM assets WHERE id = ?', [id]);
    await enqueue(db, id, 'asset', 'delete', { id });
  });
}

export async function saveLocalBudgetAndEnqueue(budget: BudgetItem): Promise<void> {
  await runInTransaction(async (db) => {
    await db.runAsync(
      `INSERT INTO budgets (id, profile_id, month_year, category_id, planned_amount)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         month_year = excluded.month_year,
         category_id = excluded.category_id,
         planned_amount = excluded.planned_amount`,
      [
        budget.id,
        budget.profileId ?? null,
        budget.monthYear,
        budget.categoryId,
        budget.plannedAmount,
      ]
    );
    await enqueue(db, budget.id, 'budget', 'upsert', budget);
  });
}

export async function deleteLocalBudgetAndEnqueue(id: string): Promise<void> {
  await runInTransaction(async (db) => {
    await db.runAsync('DELETE FROM budgets WHERE id = ?', [id]);
    await enqueue(db, id, 'budget', 'delete', { id });
  });
}

export async function saveLocalGoalAndEnqueue(goal: Goal): Promise<void> {
  await runInTransaction(async (db) => {
    await db.runAsync(
      `INSERT INTO goals (
        id, profile_id, template, name, target_amount, currency,
        target_date, manual_saved_amount, notes, created_at, pending_sync
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        target_amount = excluded.target_amount,
        currency = excluded.currency,
        target_date = excluded.target_date,
        manual_saved_amount = excluded.manual_saved_amount,
        notes = excluded.notes,
        pending_sync = 1`,
      [
        goal.id,
        goal.profileId ?? null,
        goal.template,
        goal.name,
        goal.targetAmount,
        goal.currency,
        goal.targetDate,
        goal.manualSavedAmount,
        goal.notes ?? null,
        goal.createdAt,
      ]
    );
    await enqueue(db, goal.id, 'goal', 'upsert', goal);
  });
}

export async function deleteLocalGoalAndEnqueue(id: string): Promise<void> {
  await runInTransaction(async (db) => {
    await db.runAsync('DELETE FROM goals WHERE id = ?', [id]);
    await enqueue(db, id, 'goal', 'delete', { id });
  });
}

export async function saveLocalCategoryAndEnqueue(cat: Category): Promise<void> {
  await runInTransaction(async (db) => {
    await seedCategoriesIfEmpty(db);
    await db.runAsync(
      `INSERT INTO categories (id, name, type, icon, color, is_default, excluded_from_totals)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         type = excluded.type,
         icon = excluded.icon,
         color = excluded.color,
         excluded_from_totals = excluded.excluded_from_totals`,
      [
        cat.id,
        cat.name,
        cat.type,
        cat.icon,
        cat.color,
        cat.isDefault ? 1 : 0,
        cat.excludedFromTotals ? 1 : 0,
      ]
    );
    await enqueue(db, cat.id, 'category', 'upsert', cat);
  });
}

export async function deleteLocalCategoryAndEnqueue(id: string): Promise<void> {
  await runInTransaction(async (db) => {
    await seedCategoriesIfEmpty(db);
    await db.runAsync('DELETE FROM categories WHERE id = ?', [id]);
    await db.runAsync('UPDATE transactions SET category_id = NULL WHERE category_id = ?', [id]);
    await db.runAsync(
      `DELETE FROM outbox WHERE entity = 'budget' AND operation = 'upsert'
         AND id IN (SELECT id FROM budgets WHERE category_id = ?)`,
      [id]
    );
    await db.runAsync('DELETE FROM budgets WHERE category_id = ?', [id]);
    await clearQueuedReferences(db, ['categoryId'], id);
    await enqueue(db, id, 'category', 'delete', { id });
  });
}

export async function getOutboxEntries(): Promise<OutboxEntry[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    entity: OutboxEntity;
    operation: 'upsert' | 'delete';
    payload: string;
    created_at: string;
    attempts: number;
    last_error: string | null;
  }>('SELECT * FROM outbox ORDER BY created_at ASC');

  return rows.map((r) => ({
    id: r.id,
    entity: r.entity,
    operation: r.operation,
    payload: r.payload,
    createdAt: r.created_at,
    attempts: r.attempts,
    lastError: r.last_error,
  }));
}

/**
 * Clears a queue entry after it was pushed, unless the record was edited again while the
 * request was in flight. In that case the newer change must stay queued.
 */
export async function removeOutboxEntry(entry: OutboxEntry): Promise<void> {
  const { id, entity } = entry;
  await runInTransaction(async (db) => {
    const removed = await db.runAsync(
      'DELETE FROM outbox WHERE id = ? AND operation = ? AND created_at = ? AND payload = ?',
      [id, entry.operation, entry.createdAt, entry.payload]
    );
    if (removed.changes === 0) return;
    if (entity === 'transaction') {
      await db.runAsync('UPDATE transactions SET pending_sync = 0 WHERE id = ?', [id]);
    } else if (entity === 'asset') {
      await db.runAsync('UPDATE assets SET pending_sync = 0 WHERE id = ?', [id]);
    } else if (entity === 'goal') {
      await db.runAsync('UPDATE goals SET pending_sync = 0 WHERE id = ?', [id]);
    }
  });
}

export async function markOutboxFailure(id: string, message: string): Promise<void> {
  await runQueued((db) =>
    db.runAsync('UPDATE outbox SET attempts = attempts + 1, last_error = ? WHERE id = ?', [
      message,
      id,
    ])
  );
}

/** Ids with queued local changes; server rows must not overwrite or resurrect these. */
async function getQueuedIds(db: SQLite.SQLiteDatabase): Promise<Set<string>> {
  const rows = await db.getAllAsync<{ id: string }>('SELECT id FROM outbox');
  return new Set(rows.map((r) => r.id));
}

export async function replaceSyncedCache(input: {
  members: Member[];
  categories: Category[];
  accounts: Account[];
  assets: Asset[];
  goals: Goal[];
  transactions: Transaction[];
  budgets: BudgetItem[];
  baseCurrency: SupportedCurrency;
  exchangeRates: Record<string, number>;
}): Promise<void> {
  await runInTransaction(async (db) => {
    const queued = await getQueuedIds(db);
    await db.runAsync('DELETE FROM members');
    for (const m of input.members) {
      await db.runAsync(
        'INSERT INTO members (id, user_id, name, color, is_default, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
        [m.id, m.userId ?? null, m.name, m.color, m.isDefault ? 1 : 0, m.sortOrder]
      );
    }

    await db.runAsync(`DELETE FROM categories WHERE id NOT IN (SELECT id FROM outbox WHERE entity = 'category')`);
    for (const c of input.categories) {
      if (queued.has(c.id)) continue;
      await db.runAsync(
        `INSERT INTO categories (id, name, type, icon, color, is_default, excluded_from_totals)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           type = excluded.type,
           icon = excluded.icon,
           color = excluded.color,
           is_default = excluded.is_default,
           excluded_from_totals = excluded.excluded_from_totals`,
        [
          c.id,
          c.name,
          c.type,
          c.icon,
          c.color,
          c.isDefault ? 1 : 0,
          c.excludedFromTotals ? 1 : 0,
        ]
      );
    }

    await db.runAsync(`DELETE FROM accounts WHERE id NOT IN (SELECT id FROM outbox WHERE entity = 'account')`);
    for (const a of input.accounts) {
      if (queued.has(a.id)) continue;
      await db.runAsync(
        `INSERT INTO accounts (id, profile_id, type, name, institution, last4, currency, opening_balance, credit_limit, uninvested_cash, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           profile_id = excluded.profile_id,
           type = excluded.type,
           name = excluded.name,
           institution = excluded.institution,
           last4 = excluded.last4,
           currency = excluded.currency,
           opening_balance = excluded.opening_balance,
           credit_limit = excluded.credit_limit,
           uninvested_cash = excluded.uninvested_cash,
           notes = excluded.notes`,
        [
          a.id,
          a.profileId ?? null,
          a.type,
          a.name,
          a.institution ?? null,
          a.last4 ?? null,
          a.currency,
          a.openingBalance,
          a.creditLimit ?? null,
          a.uninvestedCash ?? null,
          a.notes ?? null,
        ]
      );
    }

    await db.runAsync(`DELETE FROM assets WHERE pending_sync = 0 AND id NOT IN (SELECT id FROM outbox WHERE entity = 'asset')`);
    for (const as of input.assets) {
      if (queued.has(as.id)) continue;
      await db.runAsync(
        `INSERT INTO assets (
          id, profile_id, category, product_type, name, currency,
          invested_amount, current_value, account_id, notes, updated_at, created_at, pending_sync
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
        ON CONFLICT(id) DO UPDATE SET
          category = excluded.category,
          product_type = excluded.product_type,
          name = excluded.name,
          currency = excluded.currency,
          invested_amount = excluded.invested_amount,
          current_value = excluded.current_value,
          account_id = excluded.account_id,
          notes = excluded.notes,
          updated_at = excluded.updated_at,
          pending_sync = 0
        WHERE assets.pending_sync = 0`,
        [
          as.id,
          as.profileId ?? null,
          as.category,
          as.productType,
          as.name,
          as.currency,
          as.investedAmount,
          as.currentValue,
          as.accountId ?? null,
          as.notes ?? null,
          as.updatedAt,
          as.createdAt,
        ]
      );
    }

    await db.runAsync(`DELETE FROM goals WHERE pending_sync = 0 AND id NOT IN (SELECT id FROM outbox WHERE entity = 'goal')`);
    for (const g of input.goals) {
      if (queued.has(g.id)) continue;
      await db.runAsync(
        `INSERT INTO goals (
          id, profile_id, template, name, target_amount, currency,
          target_date, manual_saved_amount, notes, created_at, pending_sync
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          target_amount = excluded.target_amount,
          currency = excluded.currency,
          target_date = excluded.target_date,
          manual_saved_amount = excluded.manual_saved_amount,
          notes = excluded.notes,
          pending_sync = 0
        WHERE goals.pending_sync = 0`,
        [
          g.id,
          g.profileId ?? null,
          g.template,
          g.name,
          g.targetAmount,
          g.currency,
          g.targetDate,
          g.manualSavedAmount,
          g.notes ?? null,
          g.createdAt,
        ]
      );
    }

    await db.runAsync(
      `DELETE FROM transactions WHERE pending_sync = 0 AND id NOT IN (SELECT id FROM outbox WHERE entity = 'transaction')`
    );
    for (const t of input.transactions) {
      if (queued.has(t.id)) continue;
      await db.runAsync(
        `INSERT INTO transactions (
          id, profile_id, type, amount, currency, date, category_id, account_id,
          from_account_id, to_account_id, description, tags, notes,
          is_internal_transfer, created_at, pending_sync
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
        ON CONFLICT(id) DO UPDATE SET
          profile_id = excluded.profile_id,
          type = excluded.type,
          amount = excluded.amount,
          currency = excluded.currency,
          date = excluded.date,
          category_id = excluded.category_id,
          account_id = excluded.account_id,
          from_account_id = excluded.from_account_id,
          to_account_id = excluded.to_account_id,
          description = excluded.description,
          tags = excluded.tags,
          notes = excluded.notes,
          is_internal_transfer = excluded.is_internal_transfer,
          created_at = excluded.created_at,
          pending_sync = 0
        WHERE transactions.pending_sync = 0`,
        [
          t.id,
          t.profileId ?? null,
          t.type,
          t.amount,
          t.currency,
          t.date,
          t.categoryId ?? null,
          t.accountId ?? null,
          t.fromAccountId ?? null,
          t.toAccountId ?? null,
          t.description,
          JSON.stringify(t.tags ?? []),
          t.notes ?? null,
          t.isInternalTransfer ? 1 : 0,
          t.createdAt,
        ]
      );
    }

    await db.runAsync(`DELETE FROM budgets WHERE id NOT IN (SELECT id FROM outbox WHERE entity = 'budget')`);
    for (const b of input.budgets) {
      if (queued.has(b.id)) continue;
      await db.runAsync(
        `INSERT INTO budgets (id, profile_id, month_year, category_id, planned_amount)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           profile_id = excluded.profile_id,
           month_year = excluded.month_year,
           category_id = excluded.category_id,
           planned_amount = excluded.planned_amount`,
        [b.id, b.profileId ?? null, b.monthYear, b.categoryId, b.plannedAmount]
      );
    }

    await db.runAsync(
      'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      ['base_currency', input.baseCurrency]
    );
    await db.runAsync(
      'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      ['exchange_rates', JSON.stringify(input.exchangeRates)]
    );
  });
}

export async function replaceCategoriesAndAccounts(input: {
  categories: Category[];
  accounts: Account[];
}): Promise<void> {
  await runInTransaction(async (db) => {
    const queued = await getQueuedIds(db);
    await db.runAsync(`DELETE FROM categories WHERE id NOT IN (SELECT id FROM outbox WHERE entity = 'category')`);
    for (const c of input.categories) {
      if (queued.has(c.id)) continue;
      await db.runAsync(
        `INSERT INTO categories (id, name, type, icon, color, is_default, excluded_from_totals)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           type = excluded.type,
           icon = excluded.icon,
           color = excluded.color,
           is_default = excluded.is_default,
           excluded_from_totals = excluded.excluded_from_totals`,
        [
          c.id,
          c.name,
          c.type,
          c.icon,
          c.color,
          c.isDefault ? 1 : 0,
          c.excludedFromTotals ? 1 : 0,
        ]
      );
    }

    await db.runAsync(`DELETE FROM accounts WHERE id NOT IN (SELECT id FROM outbox WHERE entity = 'account')`);
    for (const a of input.accounts) {
      if (queued.has(a.id)) continue;
      await db.runAsync(
        `INSERT INTO accounts (id, profile_id, type, name, institution, last4, currency, opening_balance, credit_limit, uninvested_cash, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           profile_id = excluded.profile_id,
           type = excluded.type,
           name = excluded.name,
           institution = excluded.institution,
           last4 = excluded.last4,
           currency = excluded.currency,
           opening_balance = excluded.opening_balance,
           credit_limit = excluded.credit_limit,
           uninvested_cash = excluded.uninvested_cash,
           notes = excluded.notes`,
        [
          a.id,
          a.profileId ?? null,
          a.type,
          a.name,
          a.institution ?? null,
          a.last4 ?? null,
          a.currency,
          a.openingBalance,
          a.creditLimit ?? null,
          a.uninvestedCash ?? null,
          a.notes ?? null,
        ]
      );
    }
  });
}

export async function clearLocalUserData(): Promise<void> {
  await runQueued((db) => db.execAsync(`
    DELETE FROM members;
    DELETE FROM categories;
    DELETE FROM accounts;
    DELETE FROM assets;
    DELETE FROM goals;
    DELETE FROM transactions;
    DELETE FROM budgets;
    DELETE FROM outbox;
    DELETE FROM meta WHERE key NOT IN (
      'theme_mode', 'reminder_enabled', 'sync_reminder_notification_id'
    );
  `));
}
