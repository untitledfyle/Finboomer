import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "./client";
import { isUuid } from "./repository";
import type { AppState, FinancialProfile } from "../types";

/**
 * Cloud sync: keeps a record of what the server already has, and sends only the rows that
 * were added, changed or removed since. Nothing is marked as saved until the server accepts
 * it, so a failed save is retried instead of lost, and rows this tab didn't touch are never
 * re-uploaded over edits made on another device.
 */

type Row = Record<string, unknown>;
type Snapshot = Map<string, TableRows>;

interface TableRows {
  /** Parts of the state the rows were built from; unchanged parts are not rebuilt. */
  deps: unknown[];
  rows: Map<string, { row: Row; json: string }>;
}

interface TableSpec {
  table: string;
  /** Tables only depend on lower levels, so a level can be saved in parallel. */
  level: number;
  deps: (s: AppState) => unknown[];
  rows: (s: AppState, ctx: { userId: string; defaultProfileId: string }) => Row[];
  key: string;
  onConflict?: string;
  /** Send only changed columns. For one-row tables that other devices also write to. */
  changedColumnsOnly?: boolean;
  /** Rows that are never deleted on their own. */
  keepRows?: boolean;
  /** Delete before inserting, because replacements share a unique key. */
  deleteFirst?: boolean;
}

export interface SyncResult {
  ok: boolean;
  error?: string;
}

const CHUNK = 500;
const DELETE_CHUNK = 100;

/** Columns that reference another row and may be empty. */
const OPTIONAL_LINKS = new Set([
  "account_id",
  "from_account_id",
  "to_account_id",
  "category_id",
]);

const num = (v: unknown, fallback = 0): number => {
  const n = Number(v);
  return v != null && Number.isFinite(n) ? n : fallback;
};
const numOrNull = (v: unknown): number | null =>
  v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null;
const timestamp = (v?: string): string | null =>
  v && /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null;
const createdAt = (v?: string): string => timestamp(v) ?? "1970-01-01T00:00:00.000Z";

function financialProfileRow(
  userId: string,
  profileId: string,
  p: FinancialProfile,
  fallbackCurrency: string
): Row {
  return {
    user_id: userId,
    profile_id: profileId,
    age: Math.round(num(p.age, 30)),
    monthly_income: num(p.monthlyIncome),
    monthly_expense: num(p.monthlyExpense),
    monthly_savings: num(p.monthlySavings),
    term_insurance_cover: num(p.termInsuranceCover),
    health_insurance_cover: num(p.healthInsuranceCover),
    dependents: Math.round(num(p.dependents)),
    input_currency: p.inputCurrency ?? fallbackCurrency,
    updated_at: timestamp(p.updatedAt) ?? new Date().toISOString(),
  };
}

const TABLES: TableSpec[] = [
  {
    table: "user_settings",
    level: 1,
    key: "user_id",
    keepRows: true,
    changedColumnsOnly: true,
    deps: (s) => [
      s.user,
      s.exchangeRates,
      s.lastFxSyncAt,
      s.lastPortfolioPriceSyncAt,
      s.hasDismissedOnboarding,
      s.seededDemo,
    ],
    rows: (s, { userId }) => {
      // The base currency's own rate (always 1) is left out of the stored table
      const rates = { ...s.exchangeRates };
      delete rates[s.user.baseCurrency];
      return [
        {
          user_id: userId,
          display_name: s.user.name,
          email: s.user.email,
          avatar_initials: s.user.avatarInitials,
          base_currency: s.user.baseCurrency,
          date_format: s.user.dateFormat,
          privacy_default: s.user.privacyDefault,
          exchange_rates: rates,
          last_fx_sync_at: timestamp(s.lastFxSyncAt),
          last_portfolio_price_sync_at: timestamp(s.lastPortfolioPriceSyncAt),
          has_dismissed_onboarding: s.hasDismissedOnboarding,
          seeded_demo: s.seededDemo,
        },
      ];
    },
  },
  {
    table: "members",
    level: 1,
    key: "id",
    deps: (s) => [s.members],
    rows: (s, { userId }) =>
      (s.members ?? [])
        .filter((m) => isUuid(m.id))
        .map((m) => ({
          id: m.id,
          user_id: userId,
          name: m.name,
          avatar_url: m.avatarUrl ?? null,
          emoji: m.emoji ?? null,
          color: m.color,
          is_default: m.isDefault,
          sort_order: m.sortOrder,
          created_at: createdAt(m.createdAt),
        })),
  },
  {
    table: "categories",
    level: 1,
    key: "id",
    deps: (s) => [s.categories],
    rows: (s, { userId }) =>
      s.categories.map((c) => ({
        id: c.id,
        user_id: userId,
        name: c.name,
        type: c.type,
        icon: c.icon,
        color: c.color,
        is_default: c.isDefault,
        excluded_from_totals: c.excludedFromTotals,
      })),
  },
  {
    table: "categorisation_rules",
    level: 2,
    key: "id",
    deps: (s) => [s.categorisationRules],
    rows: (s, { userId }) =>
      s.categorisationRules.map((r) => ({
        id: r.id,
        user_id: userId,
        type: r.type,
        keywords: r.keywords,
        category_id: r.categoryId,
        created_at: createdAt(r.createdAt),
      })),
  },
  {
    table: "financial_profiles",
    level: 2,
    key: "profile_id",
    onConflict: "user_id,profile_id",
    keepRows: true,
    deps: (s) => [s.financialProfile, s.financialProfiles, s.members],
    rows: (s, { userId, defaultProfileId }) => [
      financialProfileRow(userId, defaultProfileId, s.financialProfile, s.user.baseCurrency),
      ...Object.entries(s.financialProfiles ?? {})
        .filter(([id]) => id !== defaultProfileId && s.members?.some((m) => m.id === id))
        .map(([id, p]) => financialProfileRow(userId, id, p, s.user.baseCurrency)),
    ],
  },
  {
    table: "accounts",
    level: 2,
    key: "id",
    deps: (s) => [s.accounts, s.members],
    rows: (s, { userId, defaultProfileId }) =>
      s.accounts.map((a) => ({
        id: a.id,
        user_id: userId,
        profile_id: a.profileId ?? defaultProfileId,
        type: a.type,
        name: a.name,
        institution: a.institution ?? null,
        last4: a.last4 ?? null,
        currency: a.currency,
        opening_balance: num(a.openingBalance),
        credit_limit: numOrNull(a.creditLimit),
        uninvested_cash: numOrNull(a.uninvestedCash),
        notes: a.notes ?? null,
        created_at: createdAt(a.createdAt),
      })),
  },
  {
    table: "assets",
    level: 3,
    key: "id",
    deps: (s) => [s.assets, s.members],
    rows: (s, { userId, defaultProfileId }) =>
      s.assets.map((a) => ({
        id: a.id,
        user_id: userId,
        profile_id: a.profileId ?? defaultProfileId,
        category: a.category,
        product_type: a.productType,
        name: a.name,
        currency: a.currency,
        ticker: a.ticker ?? null,
        quantity: numOrNull(a.quantity),
        unit_price: numOrNull(a.unitPrice),
        invested_amount: num(a.investedAmount),
        current_value: num(a.currentValue),
        bought_on: a.boughtOn || null,
        account_id: a.accountId || null,
        count_in_monthly: Boolean(a.countInMonthly),
        interest_rate: numOrNull(a.interestRate),
        compounding: a.compounding ?? null,
        maturity_date: a.maturityDate || null,
        auto_update: Boolean(a.autoUpdate),
        metal_type: a.metalType ?? null,
        purity: a.purity ?? null,
        geography: a.geography ?? null,
        tags: a.tags ?? [],
        notes: a.notes ?? null,
        price_symbol: a.priceSymbol ?? null,
        price_provider: a.priceProvider ?? null,
        price_currency: a.priceCurrency ?? null,
        last_unit_price: numOrNull(a.lastUnitPrice),
        last_price_sync_at: timestamp(a.lastPriceSyncAt),
        use_spot_metal_price: Boolean(a.useSpotMetalPrice),
        import_batch_id: a.importBatchId ?? null,
        updated_at: createdAt(a.updatedAt),
        created_at: createdAt(a.createdAt),
      })),
  },
  {
    table: "liabilities",
    level: 3,
    key: "id",
    deps: (s) => [s.liabilities, s.members],
    rows: (s, { userId, defaultProfileId }) =>
      s.liabilities.map((l) => ({
        id: l.id,
        user_id: userId,
        profile_id: l.profileId ?? defaultProfileId,
        name: l.name,
        type: l.type,
        currency: l.currency,
        principal_amount: num(l.principalAmount),
        outstanding_amount: num(l.outstandingAmount),
        interest_rate: num(l.interestRate),
        monthly_emi: num(l.monthlyEmi),
        start_date: l.startDate,
        due_date: l.dueDate,
        first_emi_date: l.firstEmiDate || null,
        notes: l.notes ?? null,
        created_at: createdAt(l.createdAt),
      })),
  },
  {
    table: "snapshots",
    level: 3,
    key: "id",
    deleteFirst: true,
    deps: (s) => [s.snapshots, s.members],
    rows: (s, { userId, defaultProfileId }) =>
      s.snapshots.map((sn) => ({
        id: sn.id,
        user_id: userId,
        profile_id: sn.profileId ?? defaultProfileId,
        date: sn.date,
        snapshot_month: sn.snapshotMonth ?? sn.date.slice(0, 7),
        is_auto: Boolean(sn.isAuto),
        net_worth: num(sn.netWorth),
        total_assets: num(sn.totalAssets),
        total_liabilities: num(sn.totalLiabilities),
        note: sn.note ?? null,
      })),
  },
  {
    table: "allocation_targets",
    level: 3,
    key: "asset_class",
    onConflict: "user_id,profile_id,asset_class",
    deps: (s) => [s.allocationTargets, s.members],
    rows: (s, { userId, defaultProfileId }) =>
      s.allocationTargets.map((t) => ({
        user_id: userId,
        profile_id: defaultProfileId,
        asset_class: t.assetClass,
        target_pct: num(t.targetPct),
      })),
  },
  {
    table: "sip_plan_items",
    level: 3,
    key: "id",
    deps: (s) => [s.sipPlanItems, s.monthlySipBudget, s.members],
    rows: (s, { userId, defaultProfileId }) =>
      s.sipPlanItems.map((p) => ({
        id: p.id,
        user_id: userId,
        profile_id: defaultProfileId,
        instrument: p.instrument,
        asset_class: p.assetClass,
        target_pct: num(p.targetPct),
        monthly_amount: numOrNull(p.monthlyAmount),
        monthly_sip_budget: num(s.monthlySipBudget),
      })),
  },
  {
    table: "transactions",
    level: 3,
    key: "id",
    deps: (s) => [s.transactions, s.members],
    rows: (s, { userId, defaultProfileId }) =>
      s.transactions.map((t) => ({
        id: t.id,
        user_id: userId,
        profile_id: t.profileId ?? defaultProfileId,
        type: t.type,
        amount: num(t.amount),
        currency: t.currency,
        date: t.date,
        category_id: t.categoryId || null,
        account_id: t.accountId || null,
        from_account_id: t.fromAccountId || null,
        to_account_id: t.toAccountId || null,
        description: t.description ?? "",
        tags: t.tags ?? [],
        notes: t.notes ?? null,
        is_internal_transfer: Boolean(t.isInternalTransfer),
        import_batch_id: t.importBatchId ?? null,
        created_at: createdAt(t.createdAt),
      })),
  },
  {
    table: "budgets",
    level: 3,
    key: "id",
    deps: (s) => [s.budgets, s.members],
    rows: (s, { userId, defaultProfileId }) =>
      s.budgets.map((b) => ({
        id: b.id,
        user_id: userId,
        profile_id: b.profileId ?? defaultProfileId,
        month_year: b.monthYear,
        category_id: b.categoryId,
        planned_amount: num(b.plannedAmount),
      })),
  },
  {
    table: "recurring_payments",
    level: 3,
    key: "id",
    deps: (s) => [s.recurringPayments, s.members],
    rows: (s, { userId, defaultProfileId }) =>
      s.recurringPayments.map((r) => ({
        id: r.id,
        user_id: userId,
        profile_id: r.profileId ?? defaultProfileId,
        name: r.name,
        type: r.type,
        amount: num(r.amount),
        currency: r.currency,
        category_id: r.categoryId || null,
        account_id: r.accountId || null,
        frequency: r.frequency,
        next_due_date: r.nextDueDate,
        active: Boolean(r.active),
      })),
  },
  {
    table: "goals",
    level: 3,
    key: "id",
    deps: (s) => [s.goals, s.members],
    rows: (s, { userId, defaultProfileId }) =>
      s.goals.map((g) => ({
        id: g.id,
        user_id: userId,
        profile_id: g.profileId ?? defaultProfileId,
        template: g.template,
        name: g.name,
        target_amount: num(g.targetAmount),
        currency: g.currency,
        inflation_adjusted: Boolean(g.inflationAdjusted),
        inflation_rate: numOrNull(g.inflationRate),
        target_date: g.targetDate,
        tracked_asset_ids: g.trackedAssetIds ?? [],
        tracked_account_ids: g.trackedAccountIds ?? [],
        manual_saved_amount: numOrNull(g.manualSavedAmount),
        notes: g.notes ?? null,
        created_at: createdAt(g.createdAt),
      })),
  },
  {
    table: "import_batches",
    level: 3,
    key: "id",
    deps: (s) => [s.importBatches, s.members],
    rows: (s, { userId, defaultProfileId }) =>
      s.importBatches.map((b) => ({
        id: b.id,
        user_id: userId,
        profile_id: b.profileId ?? defaultProfileId,
        source_type: b.sourceType,
        source_name: b.sourceName ?? null,
        file_name: b.fileName,
        row_count: b.rowCount,
        record_ids: b.recordIds ?? [],
        created_at: createdAt(b.createdAt),
      })),
  },
  {
    table: "notifications",
    level: 3,
    key: "id",
    deps: (s) => [s.notifications],
    rows: (s, { userId }) =>
      s.notifications.map((n) => ({
        id: n.id,
        user_id: userId,
        title: n.title,
        message: n.message,
        date: n.date.slice(0, 10),
        read: n.read,
        href: n.href ?? null,
      })),
  },
  {
    table: "trades",
    level: 4,
    key: "id",
    deps: (s) => [s.trades, s.members],
    rows: (s, { userId, defaultProfileId }) =>
      (s.trades ?? []).map((t) => ({
        id: t.id,
        user_id: userId,
        profile_id: t.profileId ?? defaultProfileId,
        asset_id: t.assetId,
        side: t.side,
        trade_date: t.date,
        quantity: num(t.quantity),
        price: num(t.price),
        account_id: t.accountId || null,
        created_at: createdAt(t.createdAt),
      })),
  },
];

const LEVELS = [1, 2, 3, 4];

interface DbError {
  code?: string;
  message: string;
}

/** The server refused the data itself, as opposed to being unreachable or failing. */
function isBadRowError(e: DbError): boolean {
  return /^(21|22|23|42501)/.test(e.code ?? "");
}

function describe(table: string, row: Row | undefined, e: DbError): string {
  const label = row ? row.name ?? row.description ?? row.instrument : undefined;
  const what = label ? `"${String(label)}"` : table.replace(/_/g, " ");
  return `${what}: ${e.message}`;
}

export class CloudSync {
  private readonly supabase: SupabaseClient;
  private saved: Snapshot;
  private built: Snapshot;
  private pending: AppState | null = null;
  private running: Promise<SyncResult> | null = null;
  private stopped = false;
  private unreachable = false;

  constructor(
    private readonly userId: string,
    loaded: AppState
  ) {
    this.supabase = createClient();
    this.built = this.build(loaded, new Map());
    this.saved = new Map();
    for (const [table, t] of this.built) {
      this.saved.set(table, { deps: t.deps, rows: new Map(t.rows) });
    }
  }

  /** Records the newest state to save. Call flush() to send it. */
  push(state: AppState): void {
    this.pending = state;
  }

  get dirty(): boolean {
    return !this.stopped && (this.pending !== null || this.running !== null);
  }

  stop(): void {
    this.stopped = true;
    this.pending = null;
  }

  /** Saves everything pushed so far. Saves never overlap, so they can't overtake each other. */
  flush(): Promise<SyncResult> {
    if (this.running) return this.running;
    this.running = this.drain().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async drain(): Promise<SyncResult> {
    while (this.pending && !this.stopped) {
      const state = this.pending;
      this.pending = null;
      const errors = await this.save(state).catch((err: unknown) => [
        err instanceof Error ? err.message : "Save failed",
      ]);
      if (errors.length > 0) {
        if (this.pending) continue; // newer edits may have fixed it
        if (!this.stopped) this.pending = state;
        const more = errors.length > 1 ? ` (and ${errors.length - 1} more)` : "";
        return { ok: false, error: `${errors[0]}${more}` };
      }
    }
    return { ok: true };
  }

  private build(state: AppState, previous: Snapshot): Snapshot {
    const members = state.members ?? [];
    const defaultProfileId = (members.find((m) => m.isDefault) ?? members[0])?.id;
    const memberIds = new Set(members.map((m) => m.id));
    const next: Snapshot = new Map();
    for (const spec of TABLES) {
      const deps = spec.deps(state);
      const prev = previous.get(spec.table);
      if (prev && prev.deps.length === deps.length && deps.every((d, i) => d === prev.deps[i])) {
        next.set(spec.table, prev);
        continue;
      }
      const rows: TableRows["rows"] = new Map();
      // Without a profile on the server, profile-owned rows have nowhere to go
      if (defaultProfileId && isUuid(defaultProfileId)) {
        for (const row of spec.rows(state, { userId: this.userId, defaultProfileId })) {
          if ("profile_id" in row && !memberIds.has(String(row.profile_id))) {
            row.profile_id = defaultProfileId;
          }
          rows.set(String(row[spec.key]), { row, json: JSON.stringify(row) });
        }
      }
      next.set(spec.table, { deps, rows });
    }
    return next;
  }

  private async save(state: AppState): Promise<string[]> {
    this.built = this.build(state, this.built);
    const target = this.built;
    const errors: string[] = [];
    this.unreachable = false;
    const isMissing = (spec: TableSpec) => {
      const now = target.get(spec.table)!.rows;
      return [...this.saved.get(spec.table)!.rows.keys()].filter((k) => !now.has(k));
    };

    await Promise.all(
      TABLES.filter((t) => t.deleteFirst).map((t) => this.remove(t, isMissing(t), errors))
    );

    for (const level of LEVELS) {
      const before = errors.length;
      await Promise.all(
        TABLES.filter((t) => t.level === level).map((spec) => {
          const saved = this.saved.get(spec.table)!.rows;
          const changed = [...target.get(spec.table)!.rows.entries()]
            .filter(([key, r]) => saved.get(key)?.json !== r.json)
            .map(([, r]) => r.row);
          return this.upsert(spec, changed, errors);
        })
      );
      // Accounts, categories and members must be in place before the rows that use them
      if (this.unreachable || (level <= 2 && errors.length > before)) return errors;
    }

    // Children go before parents; removing a member also removes everything they own
    for (const level of [...LEVELS].reverse()) {
      await Promise.all(
        TABLES.filter((t) => t.level === level && !t.keepRows && !t.deleteFirst).map((t) =>
          this.remove(t, isMissing(t), errors)
        )
      );
    }
    return errors;
  }

  private fail(error: DbError, errors: string[]): void {
    this.unreachable = true;
    const message = error.message || "Could not reach the server";
    if (!errors.includes(message)) errors.push(message);
  }

  private markSaved(spec: TableSpec, row: Row): void {
    this.saved
      .get(spec.table)!
      .rows.set(String(row[spec.key]), { row, json: JSON.stringify(row) });
  }

  private async send(spec: TableSpec, rows: Row[]): Promise<DbError | null> {
    let payload = rows;
    if (spec.changedColumnsOnly) {
      payload = rows.map((row) => {
        const old = this.saved.get(spec.table)!.rows.get(String(row[spec.key]))?.row;
        return Object.fromEntries(
          Object.entries(row).filter(
            ([col, v]) => col === spec.key || JSON.stringify(old?.[col]) !== JSON.stringify(v)
          )
        );
      });
    }
    const { error } = await this.supabase
      .from(spec.table)
      .upsert(payload, { onConflict: spec.onConflict ?? spec.key });
    return error;
  }

  private async upsert(spec: TableSpec, rows: Row[], errors: string[]): Promise<void> {
    for (let i = 0; i < rows.length; i += CHUNK) {
      const ok = await this.upsertChunk(spec, rows.slice(i, i + CHUNK), errors);
      if (!ok) return;
    }
  }

  /** Returns false when the server can't be reached, so the rest should wait. */
  private async upsertChunk(spec: TableSpec, rows: Row[], errors: string[]): Promise<boolean> {
    if (this.stopped || rows.length === 0) return !this.stopped;
    const error = await this.send(spec, rows);
    if (!error) {
      for (const row of rows) this.markSaved(spec, row);
      return true;
    }
    if (!isBadRowError(error)) {
      this.fail(error, errors);
      return false;
    }
    if (rows.length > 1) {
      // Split the batch so one bad row can't stop the others from being saved
      const mid = Math.ceil(rows.length / 2);
      const first = await this.upsertChunk(spec, rows.slice(0, mid), errors);
      return first && (await this.upsertChunk(spec, rows.slice(mid), errors));
    }

    const row = rows[0]!;
    const linked = error.code === "23503" ? this.brokenLink(error, row) : undefined;
    if (linked) {
      // The linked account or category was deleted on another device: save without the link
      const unlinked: Row = { ...row, [linked]: null };
      const retry = await this.upsertUnlinked(spec, unlinked);
      if (!retry) {
        this.markSaved(spec, row);
        return true;
      }
      errors.push(describe(spec.table, row, retry));
      return true;
    }
    console.error("[sync]", spec.table, error);
    errors.push(describe(spec.table, row, error));
    return true;
  }

  private brokenLink(error: DbError, row: Row): string | undefined {
    const column = /_(\w+_id)_fkey/.exec(error.message)?.[1];
    return [...OPTIONAL_LINKS]
      .sort((a, b) => b.length - a.length)
      .find((c) => column?.endsWith(c) && c in row && row[c] != null);
  }

  private async upsertUnlinked(spec: TableSpec, row: Row): Promise<DbError | null> {
    let current = row;
    for (let attempt = 0; attempt < OPTIONAL_LINKS.size; attempt++) {
      const error = await this.send(spec, [current]);
      if (!error) return null;
      const next = error.code === "23503" ? this.brokenLink(error, current) : undefined;
      if (!next) return error;
      current = { ...current, [next]: null };
    }
    return { message: "Linked record no longer exists" };
  }

  private async remove(spec: TableSpec, keys: string[], errors: string[]): Promise<void> {
    for (let i = 0; i < keys.length; i += DELETE_CHUNK) {
      if (this.stopped || this.unreachable) return;
      const chunk = keys.slice(i, i + DELETE_CHUNK);
      let query = this.supabase
        .from(spec.table)
        .delete()
        .eq("user_id", this.userId)
        .in(spec.key, chunk);
      if (spec.key === "asset_class") {
        // Keyed per profile rather than by id
        const row = this.saved.get(spec.table)!.rows.get(chunk[0]!)!.row;
        query = query.eq("profile_id", String(row.profile_id));
      }
      const { error } = await query;
      if (error) {
        this.fail(error, errors);
        return;
      }
      for (const key of chunk) this.saved.get(spec.table)!.rows.delete(key);
    }
  }
}
