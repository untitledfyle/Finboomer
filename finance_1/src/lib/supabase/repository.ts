import { createClient, isSupabaseConfigured } from "./client";
import { normalizeExchangeRates } from "../formatters";
import type {
  Account,
  Asset,
  Liability,
  Member,
  Transaction,
  AppState,
} from "../types";

export const MEMBER_COLORS = [
  "#1e6f43",
  "#2b6cb0",
  "#7c3aed",
  "#ea580c",
  "#0d9488",
  "#db2777",
  "#d97706",
  "#475569",
];

type Row = Record<string, unknown>;

function mapMemberRow(row: Row): Member {
  return {
    id: String(row.id),
    userId: typeof row.user_id === "string" ? row.user_id : undefined,
    name: String(row.name ?? "Member"),
    avatarUrl: typeof row.avatar_url === "string" ? row.avatar_url : undefined,
    emoji: typeof row.emoji === "string" ? row.emoji : undefined,
    color: typeof row.color === "string" ? row.color : "#1e6f43",
    isDefault: Boolean(row.is_default),
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export async function getSignedAvatarUrl(
  path: string | undefined
): Promise<string | undefined> {
  if (!path || !isSupabaseConfigured()) return undefined;
  if (path.startsWith("data:")) return path;
  const supabase = createClient();
  const { data } = await supabase.storage
    .from("avatars")
    .createSignedUrl(path, 3600);
  return data?.signedUrl;
}

export async function uploadMemberAvatar(
  memberId: string,
  file: File
): Promise<{ path: string; signedUrl?: string } | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = createClient();
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData?.user?.id;
  if (!userId) return null;

  const path = `${userId}/${memberId}.png`;
  const { error } = await supabase.storage
    .from("avatars")
    .upload(path, file, { upsert: true, contentType: file.type || "image/png" });
  if (error) return null;

  const signedUrl = await getSignedAvatarUrl(path);
  return { path, signedUrl };
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value?: string | null): value is string {
  return Boolean(value && UUID_RE.test(value));
}

const PAGE_SIZE = 1000;

/** Loads every row. The API returns at most 1000 rows per request, so this reads page by page. */
async function fetchAll(
  table: string,
  userId: string,
  order: Array<{ column: string; ascending: boolean }> = []
): Promise<Row[]> {
  const supabase = createClient();
  const rows: Row[] = [];
  for (;;) {
    let query = supabase.from(table).select("*").eq("user_id", userId);
    for (const o of order) query = query.order(o.column, { ascending: o.ascending });
    const { data, error } = await query
      .order("id", { ascending: true }) // tie-breaker, so pages never overlap
      .range(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as Row[]));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

function mapFinancialProfile(fp: Row | undefined): AppState["financialProfile"] {
  return {
    age: Number(fp?.age ?? 30),
    monthlyIncome: Number(fp?.monthly_income ?? 0),
    monthlyExpense: Number(fp?.monthly_expense ?? 0),
    monthlySavings: Number(fp?.monthly_savings ?? 0),
    termInsuranceCover: Number(fp?.term_insurance_cover ?? 0),
    healthInsuranceCover: Number(fp?.health_insurance_cover ?? 0),
    dependents: Number(fp?.dependents ?? 0),
    inputCurrency: (typeof fp?.input_currency === "string"
      ? fp.input_currency
      : undefined) as AppState["financialProfile"]["inputCurrency"],
    updatedAt: String(fp?.updated_at ?? new Date().toISOString()),
  };
}

export async function fetchUserAppState(
  userId: string,
  authEmail?: string,
  authName?: string
): Promise<AppState> {
  const supabase = createClient();

  const [
    settingsRes,
    memberRows,
    categoryRows,
    ruleRows,
    financialRows,
    accountRows,
    assetRows,
    liabilityRows,
    snapshotRows,
    allocationRows,
    sipRows,
    txRows,
    budgetRows,
    recurringRows,
    goalRows,
    batchRows,
    notificationRows,
    tradeRows,
  ] = await Promise.all([
    supabase.from("user_settings").select("*").eq("user_id", userId).maybeSingle(),
    fetchAll("members", userId, [
      { column: "sort_order", ascending: true },
      { column: "created_at", ascending: true },
    ]),
    fetchAll("categories", userId),
    fetchAll("categorisation_rules", userId),
    fetchAll("financial_profiles", userId),
    fetchAll("accounts", userId, [{ column: "created_at", ascending: true }]),
    fetchAll("assets", userId, [{ column: "created_at", ascending: false }]),
    fetchAll("liabilities", userId, [{ column: "created_at", ascending: false }]),
    fetchAll("snapshots", userId, [{ column: "date", ascending: true }]),
    fetchAll("allocation_targets", userId),
    fetchAll("sip_plan_items", userId, [{ column: "created_at", ascending: true }]),
    fetchAll("transactions", userId, [
      { column: "date", ascending: false },
      { column: "created_at", ascending: false },
    ]),
    fetchAll("budgets", userId),
    fetchAll("recurring_payments", userId, [{ column: "created_at", ascending: true }]),
    fetchAll("goals", userId, [{ column: "created_at", ascending: false }]),
    fetchAll("import_batches", userId, [{ column: "created_at", ascending: false }]),
    fetchAll("notifications", userId, [{ column: "created_at", ascending: false }]),
    fetchAll("trades", userId, [
      { column: "trade_date", ascending: false },
      { column: "created_at", ascending: false },
    ]).catch((err: Error) => {
      // Databases that haven't run migration 004 have no trades table yet
      if (/could not find the table|does not exist/i.test(err.message)) return [];
      throw err;
    }),
  ]);

  if (settingsRes.error) throw new Error(settingsRes.error.message);

  const members: Member[] = memberRows.map(mapMemberRow);
  const defaultMemberId = (members.find((m) => m.isDefault) ?? members[0])?.id;
  await Promise.all(
    members.map(async (m) => {
      if (m.avatarUrl) m.signedAvatarUrl = await getSignedAvatarUrl(m.avatarUrl);
    })
  );

  const s = settingsRes.data as Record<string, unknown> | null;
  const displayName =
    (typeof s?.display_name === "string" && s.display_name) ||
    authName ||
    authEmail?.split("@")[0] ||
    "User";
  const initials = displayName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const baseCurrency = (s?.base_currency as AppState["user"]["baseCurrency"]) || "INR";
  const financialByMember = new Map(
    financialRows.map((r) => [String(r.profile_id), mapFinancialProfile(r)])
  );
  // Targets and SIP plans aren't split by profile in the app; they live on the default one
  const ownedByDefault = (r: Row) => String(r.profile_id) === defaultMemberId;
  const sipItems = sipRows.filter(ownedByDefault);

  return {
    members,
    activeProfileId: "all",
    user: {
      id: userId,
      name: displayName,
      email: (typeof s?.email === "string" && s.email) || authEmail || "",
      avatarInitials:
        (typeof s?.avatar_initials === "string" && s.avatar_initials) ||
        initials ||
        "U",
      baseCurrency: baseCurrency,
      dateFormat: ((s?.date_format as AppState["user"]["dateFormat"]) || "DD/MM/YYYY"),
      privacyDefault: Boolean(s?.privacy_default),
    },
    financialProfile:
      (defaultMemberId && financialByMember.get(defaultMemberId)) ||
      mapFinancialProfile(undefined),
    financialProfiles: Object.fromEntries(
      [...financialByMember].filter(([id]) => id !== defaultMemberId)
    ),
    accounts: accountRows.map((a) => ({
      id: String(a.id),
      profileId: a.profile_id ? String(a.profile_id) : undefined,
      type: a.type as Account["type"],
      name: String(a.name),
      institution: a.institution ? String(a.institution) : undefined,
      last4: a.last4 ? String(a.last4) : undefined,
      currency: a.currency as Account["currency"],
      openingBalance: Number(a.opening_balance ?? 0),
      creditLimit: a.credit_limit != null ? Number(a.credit_limit) : undefined,
      uninvestedCash: a.uninvested_cash != null ? Number(a.uninvested_cash) : undefined,
      notes: a.notes ? String(a.notes) : undefined,
      createdAt: String(a.created_at),
    })),
    assets: assetRows.map((a) => ({
      id: String(a.id),
      profileId: a.profile_id ? String(a.profile_id) : undefined,
      category: a.category as Asset["category"],
      productType: a.product_type as Asset["productType"],
      name: String(a.name),
      currency: a.currency as Asset["currency"],
      ticker: a.ticker ? String(a.ticker) : undefined,
      quantity: a.quantity != null ? Number(a.quantity) : undefined,
      unitPrice: a.unit_price != null ? Number(a.unit_price) : undefined,
      investedAmount: Number(a.invested_amount ?? 0),
      currentValue: Number(a.current_value ?? 0),
      boughtOn: a.bought_on ? String(a.bought_on) : undefined,
      accountId: a.account_id ? String(a.account_id) : undefined,
      countInMonthly: Boolean(a.count_in_monthly),
      interestRate: a.interest_rate != null ? Number(a.interest_rate) : undefined,
      compounding: a.compounding ? (a.compounding as Asset["compounding"]) : undefined,
      maturityDate: a.maturity_date ? String(a.maturity_date) : undefined,
      autoUpdate: Boolean(a.auto_update),
      metalType: a.metal_type ? (a.metal_type as Asset["metalType"]) : undefined,
      purity: a.purity ? (a.purity as Asset["purity"]) : undefined,
      geography: a.geography ? String(a.geography) : undefined,
      tags: Array.isArray(a.tags) ? (a.tags as string[]) : [],
      notes: a.notes ? String(a.notes) : undefined,
      priceSymbol: a.price_symbol ? String(a.price_symbol) : undefined,
      priceProvider: a.price_provider ? (a.price_provider as Asset["priceProvider"]) : undefined,
      priceCurrency: a.price_currency ? (a.price_currency as Asset["priceCurrency"]) : undefined,
      lastUnitPrice: a.last_unit_price != null ? Number(a.last_unit_price) : undefined,
      lastPriceSyncAt: a.last_price_sync_at ? String(a.last_price_sync_at) : undefined,
      useSpotMetalPrice: Boolean(a.use_spot_metal_price),
      importBatchId: a.import_batch_id ? String(a.import_batch_id) : undefined,
      updatedAt: String(a.updated_at),
      createdAt: String(a.created_at),
    })),
    liabilities: liabilityRows.map((l) => ({
      id: String(l.id),
      profileId: l.profile_id ? String(l.profile_id) : undefined,
      name: String(l.name),
      type: l.type as Liability["type"],
      currency: l.currency as Liability["currency"],
      principalAmount: Number(l.principal_amount ?? 0),
      outstandingAmount: Number(l.outstanding_amount ?? 0),
      interestRate: Number(l.interest_rate ?? 0),
      monthlyEmi: Number(l.monthly_emi ?? 0),
      startDate: String(l.start_date),
      dueDate: String(l.due_date),
      firstEmiDate: l.first_emi_date ? String(l.first_emi_date) : undefined,
      notes: l.notes ? String(l.notes) : undefined,
      createdAt: String(l.created_at),
    })),
    snapshots: snapshotRows.map((sn) => ({
      id: String(sn.id),
      profileId: sn.profile_id ? String(sn.profile_id) : undefined,
      date: String(sn.date),
      snapshotMonth: sn.snapshot_month ? String(sn.snapshot_month) : undefined,
      isAuto: Boolean(sn.is_auto),
      netWorth: Number(sn.net_worth ?? 0),
      totalAssets: Number(sn.total_assets ?? 0),
      totalLiabilities: Number(sn.total_liabilities ?? 0),
      note: sn.note ? String(sn.note) : undefined,
    })),
    allocationTargets: allocationRows.filter(ownedByDefault).map((t) => ({
      assetClass: t.asset_class as AppState["allocationTargets"][number]["assetClass"],
      targetPct: Number(t.target_pct ?? 0),
    })),
    monthlySipBudget: Number(sipItems[0]?.monthly_sip_budget ?? 0),
    sipPlanItems: sipItems.map((p) => ({
      id: String(p.id),
      instrument: String(p.instrument),
      assetClass: p.asset_class as AppState["sipPlanItems"][number]["assetClass"],
      targetPct: Number(p.target_pct ?? 0),
      monthlyAmount: p.monthly_amount != null ? Number(p.monthly_amount) : undefined,
    })),
    categories: categoryRows.map((c) => ({
      id: String(c.id),
      name: String(c.name),
      type: c.type as "expense" | "income",
      icon: String(c.icon),
      color: String(c.color),
      isDefault: Boolean(c.is_default),
      excludedFromTotals: Boolean(c.excluded_from_totals),
    })),
    transactions: txRows.map((t) => ({
      id: String(t.id),
      profileId: t.profile_id ? String(t.profile_id) : undefined,
      type: t.type as Transaction["type"],
      amount: Number(t.amount ?? 0),
      currency: t.currency as Transaction["currency"],
      date: String(t.date),
      categoryId: t.category_id ? String(t.category_id) : undefined,
      accountId: t.account_id ? String(t.account_id) : undefined,
      fromAccountId: t.from_account_id ? String(t.from_account_id) : undefined,
      toAccountId: t.to_account_id ? String(t.to_account_id) : undefined,
      description: String(t.description ?? ""),
      tags: Array.isArray(t.tags) ? (t.tags as string[]) : [],
      notes: t.notes ? String(t.notes) : undefined,
      isInternalTransfer: Boolean(t.is_internal_transfer),
      importBatchId: t.import_batch_id ? String(t.import_batch_id) : undefined,
      createdAt: String(t.created_at),
    })),
    budgets: budgetRows.map((b) => ({
      id: String(b.id),
      profileId: b.profile_id ? String(b.profile_id) : undefined,
      monthYear: String(b.month_year),
      categoryId: String(b.category_id),
      plannedAmount: Number(b.planned_amount ?? 0),
    })),
    recurringPayments: recurringRows.map((r) => ({
      id: String(r.id),
      profileId: r.profile_id ? String(r.profile_id) : undefined,
      name: String(r.name),
      type: r.type as Transaction["type"],
      amount: Number(r.amount ?? 0),
      currency: r.currency as Transaction["currency"],
      categoryId: r.category_id ? String(r.category_id) : undefined,
      accountId: r.account_id ? String(r.account_id) : undefined,
      frequency: r.frequency as AppState["recurringPayments"][number]["frequency"],
      nextDueDate: String(r.next_due_date),
      active: Boolean(r.active),
    })),
    categorisationRules: ruleRows.map((r) => ({
      id: String(r.id),
      type: r.type as "expense" | "income",
      keywords: Array.isArray(r.keywords) ? (r.keywords as string[]) : [],
      categoryId: String(r.category_id),
      createdAt: String(r.created_at),
    })),
    goals: goalRows.map((g) => ({
      id: String(g.id),
      profileId: g.profile_id ? String(g.profile_id) : undefined,
      template: g.template as AppState["goals"][number]["template"],
      name: String(g.name),
      targetAmount: Number(g.target_amount ?? 0),
      currency: g.currency as AppState["goals"][number]["currency"],
      inflationAdjusted: Boolean(g.inflation_adjusted),
      inflationRate: g.inflation_rate != null ? Number(g.inflation_rate) : undefined,
      targetDate: String(g.target_date),
      trackedAssetIds: Array.isArray(g.tracked_asset_ids) ? (g.tracked_asset_ids as string[]) : [],
      trackedAccountIds: Array.isArray(g.tracked_account_ids) ? (g.tracked_account_ids as string[]) : [],
      manualSavedAmount: g.manual_saved_amount != null ? Number(g.manual_saved_amount) : undefined,
      notes: g.notes ? String(g.notes) : undefined,
      createdAt: String(g.created_at),
    })),
    importBatches: batchRows.map((b) => ({
      id: String(b.id),
      profileId: b.profile_id ? String(b.profile_id) : undefined,
      sourceType: b.source_type as AppState["importBatches"][number]["sourceType"],
      sourceName: b.source_name ? String(b.source_name) : undefined,
      fileName: String(b.file_name),
      rowCount: Number(b.row_count ?? 0),
      recordIds: Array.isArray(b.record_ids) ? (b.record_ids as string[]) : [],
      createdAt: String(b.created_at),
    })),
    notifications: notificationRows.map((n) => ({
      id: String(n.id),
      title: String(n.title),
      message: String(n.message),
      date: String(n.date),
      read: Boolean(n.read),
      href: n.href ? String(n.href) : undefined,
    })),
    trades: tradeRows.map((t) => ({
      id: String(t.id),
      profileId: t.profile_id ? String(t.profile_id) : undefined,
      assetId: String(t.asset_id),
      side: t.side as "BUY" | "SELL",
      date: String(t.trade_date),
      quantity: Number(t.quantity ?? 0),
      price: Number(t.price ?? 0),
      accountId: t.account_id ? String(t.account_id) : undefined,
      createdAt: String(t.created_at),
    })),
    exchangeRates: normalizeExchangeRates(
      s?.exchange_rates && typeof s.exchange_rates === "object"
        ? (s.exchange_rates as Record<string, number>)
        : {},
      baseCurrency
    ),
    lastFxSyncAt: typeof s?.last_fx_sync_at === "string" ? s.last_fx_sync_at : undefined,
    lastPortfolioPriceSyncAt:
      typeof s?.last_portfolio_price_sync_at === "string"
        ? s.last_portfolio_price_sync_at
        : undefined,
    hasDismissedOnboarding: Boolean(s?.has_dismissed_onboarding),
    seededDemo: Boolean(s?.seeded_demo),
  };
}
