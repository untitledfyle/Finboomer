import { createClient, isSupabaseConfigured } from "./client";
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

function mapMemberRow(row: Record<string, unknown>): Member {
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

  await supabase.from("members").update({ avatar_url: path }).eq("id", memberId);
  const signedUrl = await getSignedAvatarUrl(path);
  return { path, signedUrl };
}

export async function fetchSupabaseMembers(): Promise<Member[]> {
  if (!isSupabaseConfigured()) return [];
  const supabase = createClient();
  const { data, error } = await supabase
    .from("members")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error || !data) return [];

  const members = data.map((r) => mapMemberRow(r as Record<string, unknown>));
  await Promise.all(
    members.map(async (m) => {
      if (m.avatarUrl) {
        m.signedAvatarUrl = await getSignedAvatarUrl(m.avatarUrl);
      }
    })
  );
  return members;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value?: string | null): value is string {
  return Boolean(value && UUID_RE.test(value));
}

export async function createSupabaseMember(input: {
  id: string;
  userId: string;
  name: string;
  color: string;
  emoji?: string;
  sortOrder: number;
}): Promise<{ ok: boolean; member?: Member; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: true };
  if (!isUuid(input.id)) {
    const error = `Invalid UUID for member id: ${input.id}`;
    console.error("[Supabase members]", "insert", error);
    return { ok: false, error };
  }
  const supabase = createClient();
  const { data, error } = await supabase
    .from("members")
    .insert({
      id: input.id,
      user_id: input.userId,
      name: input.name,
      color: input.color,
      emoji: input.emoji ?? null,
      is_default: false,
      sort_order: input.sortOrder,
    })
    .select("*")
    .single();
  if (error || !data) {
    const msg = error
      ? `${error.code ? `[${error.code}] ` : ""}${error.message}`
      : "Failed to insert member";
    console.error("[Supabase members]", "insert", error ?? msg);
    return { ok: false, error: msg };
  }
  return { ok: true, member: mapMemberRow(data as Record<string, unknown>) };
}

export async function updateSupabaseMember(
  id: string,
  patch: Partial<Pick<Member, "name" | "color" | "emoji" | "avatarUrl" | "sortOrder">>,
  userId?: string | null
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: true };
  if (!isUuid(id)) {
    const error = `Skipped update for non-UUID member id: ${id}`;
    console.error("[Supabase members]", "update", error);
    return { ok: false, error };
  }
  const supabase = createClient();
  const payload: Record<string, unknown> = {};
  if (patch.name !== undefined) payload.name = patch.name;
  if (patch.color !== undefined) payload.color = patch.color;
  if (patch.emoji !== undefined) payload.emoji = patch.emoji;
  if (patch.avatarUrl !== undefined) payload.avatar_url = patch.avatarUrl;
  if (patch.sortOrder !== undefined) payload.sort_order = patch.sortOrder;

  let query = supabase.from("members").update(payload).eq("id", id);
  if (userId) query = query.eq("user_id", userId);
  const { error } = await query;
  if (error) {
    const msg = `${error.code ? `[${error.code}] ` : ""}${error.message}`;
    console.error("[Supabase members]", "update", error);
    return { ok: false, error: msg };
  }
  return { ok: true };
}

export async function deleteSupabaseMember(
  id: string,
  userId?: string | null
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: true };
  if (!isUuid(id)) {
    const error = `Skipped delete for non-UUID member id: ${id}`;
    console.error("[Supabase members]", "delete", error);
    return { ok: false, error };
  }
  const supabase = createClient();
  let query = supabase.from("members").delete().eq("id", id);
  if (userId) query = query.eq("user_id", userId);
  const { data, error } = await query.select("id");
  if (error || !data || data.length === 0) {
    const msg = error
      ? `${error.code ? `[${error.code}] ` : ""}${error.message}`
      : `No row deleted from members (${id})`;
    console.error("[Supabase members]", "delete", error ?? msg);
    return { ok: false, error: msg };
  }
  return { ok: true };
}

export async function deleteSupabaseRow(
  table: string,
  id: string,
  userId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: true };
  const supabase = createClient();
  const { data, error } = await supabase
    .from(table)
    .delete()
    .eq("id", id)
    .eq("user_id", userId)
    .select("id");
  if (error || !data || data.length === 0) {
    const msg = error
      ? `${error.code ? `[${error.code}] ` : ""}${error.message}`
      : `No row deleted from ${table} (${id}). Check RLS DELETE policy.`;
    console.error("[Supabase DELETE]", table, error ?? msg);
    return { ok: false, error: msg };
  }
  return { ok: true };
}

export async function deleteSupabaseRowsByBatch(
  table: "assets" | "transactions",
  batchId: string,
  userId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: true };
  const supabase = createClient();
  const { error } = await supabase
    .from(table)
    .delete()
    .eq("import_batch_id", batchId)
    .eq("user_id", userId)
    .select("id");
  if (error) {
    const msg = `${error.code ? `[${error.code}] ` : ""}${error.message}`;
    console.error("[Supabase DELETE batch]", table, error);
    return { ok: false, error: msg };
  }
  return { ok: true };
}

export async function insertSupabaseSnapshot(
  userId: string,
  profileId: string,
  snap: AppState["snapshots"][number]
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: true };
  if (!isUuid(profileId)) {
    const error = `Invalid UUID for profile_id: ${profileId}`;
    console.error("[Supabase snapshots]", "insert", error);
    return { ok: false, error };
  }
  const supabase = createClient();
  const { error } = await supabase.from("snapshots").insert({
    id: snap.id,
    user_id: userId,
    profile_id: profileId,
    date: snap.date,
    snapshot_month: snap.snapshotMonth ?? snap.date.slice(0, 7),
    is_auto: Boolean(snap.isAuto),
    net_worth: snap.netWorth,
    total_assets: snap.totalAssets,
    total_liabilities: snap.totalLiabilities,
    note: snap.note ?? null,
  });
  if (error) {
    const msg = `${error.code ? `[${error.code}] ` : ""}${error.message}`;
    console.error("[Supabase snapshots]", "insert", error);
    return { ok: false, error: msg };
  }
  return { ok: true };
}

export async function upsertSupabaseFinancialProfile(
  userId: string,
  profileId: string,
  profile: AppState["financialProfile"]
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: true };
  if (!isUuid(profileId)) {
    const error = `Invalid UUID for profile_id: ${profileId}`;
    console.error("[Supabase essentials]", "upsert", error);
    return { ok: false, error };
  }
  const supabase = createClient();
  const { error } = await supabase.from("financial_profiles").upsert(
    {
      user_id: userId,
      profile_id: profileId,
      age: profile.age,
      monthly_income: profile.monthlyIncome,
      monthly_expense: profile.monthlyExpense,
      monthly_savings: profile.monthlySavings,
      term_insurance_cover: profile.termInsuranceCover,
      health_insurance_cover: profile.healthInsuranceCover,
      dependents: profile.dependents,
      input_currency: profile.inputCurrency ?? "INR",
      updated_at: profile.updatedAt || new Date().toISOString(),
    },
    { onConflict: "user_id,profile_id" }
  );
  if (error) {
    const msg = `${error.code ? `[${error.code}] ` : ""}${error.message}`;
    console.error("[Supabase essentials]", "upsert", error);
    return { ok: false, error: msg };
  }
  return { ok: true };
}

export async function upsertSupabaseUserSettings(
  userId: string,
  user: AppState["user"]
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: true };
  const supabase = createClient();
  const { error } = await supabase.from("user_settings").upsert(
    {
      user_id: userId,
      display_name: user.name,
      email: user.email,
      avatar_initials: user.avatarInitials,
      base_currency: user.baseCurrency,
      date_format: user.dateFormat,
      privacy_default: user.privacyDefault,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );
  if (error) {
    const msg = `${error.code ? `[${error.code}] ` : ""}${error.message}`;
    console.error("[Supabase settings]", "upsert", error);
    return { ok: false, error: msg };
  }
  return { ok: true };
}

export async function insertSupabaseCategory(
  userId: string,
  cat: AppState["categories"][number]
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: true };
  const supabase = createClient();
  const { error } = await supabase.from("categories").insert({
    id: cat.id,
    user_id: userId,
    name: cat.name,
    type: cat.type,
    icon: cat.icon,
    color: cat.color,
    is_default: cat.isDefault,
    excluded_from_totals: cat.excludedFromTotals,
  });
  if (error) {
    const msg = `${error.code ? `[${error.code}] ` : ""}${error.message}`;
    console.error("[Supabase categories]", "insert", error);
    return { ok: false, error: msg };
  }
  return { ok: true };
}

export async function updateSupabaseCategory(
  userId: string,
  id: string,
  patch: Partial<AppState["categories"][number]>
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: true };
  const supabase = createClient();
  const payload: Record<string, unknown> = {};
  if (patch.name !== undefined) payload.name = patch.name;
  if (patch.icon !== undefined) payload.icon = patch.icon;
  if (patch.color !== undefined) payload.color = patch.color;
  if (patch.excludedFromTotals !== undefined) {
    payload.excluded_from_totals = patch.excludedFromTotals;
  }
  const { error } = await supabase
    .from("categories")
    .update(payload)
    .eq("id", id)
    .eq("user_id", userId);
  if (error) {
    const msg = `${error.code ? `[${error.code}] ` : ""}${error.message}`;
    console.error("[Supabase categories]", "update", error);
    return { ok: false, error: msg };
  }
  return { ok: true };
}

export async function insertSupabaseRule(
  userId: string,
  rule: { id: string; type: "expense" | "income"; keywords: string[]; categoryId: string; createdAt: string }
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: true };
  const supabase = createClient();
  const { error } = await supabase.from("categorisation_rules").insert({
    id: rule.id,
    user_id: userId,
    type: rule.type,
    keywords: rule.keywords,
    category_id: rule.categoryId,
    created_at: rule.createdAt,
  });
  if (error) {
    const msg = `${error.code ? `[${error.code}] ` : ""}${error.message}`;
    console.error("[Supabase rules]", "insert", error);
    return { ok: false, error: msg };
  }
  return { ok: true };
}

export async function replaceSupabaseMonthBudgets(
  userId: string,
  profileId: string,
  monthYear: string,
  items: Array<{ id: string; categoryId: string; plannedAmount: number }>
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: true };
  if (!isUuid(profileId)) {
    const error = `Invalid UUID for profile_id: ${profileId}`;
    console.error("[Supabase budgets]", "replace", error);
    return { ok: false, error };
  }
  const supabase = createClient();
  const { error: delErr } = await supabase
    .from("budgets")
    .delete()
    .eq("user_id", userId)
    .eq("profile_id", profileId)
    .eq("month_year", monthYear);
  if (delErr) {
    const msg = `${delErr.code ? `[${delErr.code}] ` : ""}${delErr.message}`;
    console.error("[Supabase budgets]", "delete", delErr);
    return { ok: false, error: msg };
  }
  if (items.length === 0) return { ok: true };

  const { error: insErr } = await supabase.from("budgets").insert(
    items.map((item) => ({
      id: item.id,
      user_id: userId,
      profile_id: profileId,
      month_year: monthYear,
      category_id: item.categoryId,
      planned_amount: item.plannedAmount,
    }))
  );
  if (insErr) {
    const msg = `${insErr.code ? `[${insErr.code}] ` : ""}${insErr.message}`;
    console.error("[Supabase budgets]", "insert", insErr);
    return { ok: false, error: msg };
  }
  return { ok: true };
}

export async function deleteSupabaseBudgetsForMonth(
  monthYear: string,
  userId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) return { ok: true };
  const supabase = createClient();
  const { error } = await supabase
    .from("budgets")
    .delete()
    .eq("month_year", monthYear)
    .eq("user_id", userId)
    .select("id");
  if (error) {
    const msg = `${error.code ? `[${error.code}] ` : ""}${error.message}`;
    console.error("[Supabase DELETE budgets]", monthYear, error);
    return { ok: false, error: msg };
  }
  return { ok: true };
}

export async function fetchUserAppState(
  userId: string,
  authEmail?: string,
  authName?: string
): Promise<AppState> {
  const supabase = createClient();

  const [
    settingsRes,
    membersRes,
    categoriesRes,
    rulesRes,
    fpRes,
    accountsRes,
    assetsRes,
    liabilitiesRes,
    snapshotsRes,
    allocRes,
    sipRes,
    txRes,
    budgetsRes,
    recRes,
    goalsRes,
    batchesRes,
    notifRes,
  ] = await Promise.all([
    supabase.from("user_settings").select("*").eq("user_id", userId).maybeSingle(),
    supabase.from("members").select("*").eq("user_id", userId).order("sort_order", { ascending: true }),
    supabase.from("categories").select("*").eq("user_id", userId),
    supabase.from("categorisation_rules").select("*").eq("user_id", userId),
    supabase.from("financial_profiles").select("*").eq("user_id", userId).limit(1).maybeSingle(),
    supabase.from("accounts").select("*").eq("user_id", userId),
    supabase.from("assets").select("*").eq("user_id", userId),
    supabase.from("liabilities").select("*").eq("user_id", userId),
    supabase.from("snapshots").select("*").eq("user_id", userId).order("date", { ascending: true }),
    supabase.from("allocation_targets").select("*").eq("user_id", userId),
    supabase.from("sip_plan_items").select("*").eq("user_id", userId),
    supabase.from("transactions").select("*").eq("user_id", userId).order("date", { ascending: false }),
    supabase.from("budgets").select("*").eq("user_id", userId),
    supabase.from("recurring_payments").select("*").eq("user_id", userId),
    supabase.from("goals").select("*").eq("user_id", userId),
    supabase.from("import_batches").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
    supabase.from("notifications").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
  ]);

  const firstError = [
    settingsRes.error,
    membersRes.error,
    categoriesRes.error,
    rulesRes.error,
    fpRes.error,
    accountsRes.error,
    assetsRes.error,
    liabilitiesRes.error,
    snapshotsRes.error,
    allocRes.error,
    sipRes.error,
    txRes.error,
    budgetsRes.error,
    recRes.error,
    goalsRes.error,
    batchesRes.error,
    notifRes.error,
  ].find(Boolean);

  if (firstError) {
    throw new Error(firstError.message);
  }

  const members: Member[] = (membersRes.data ?? []).map((r) =>
    mapMemberRow(r as Record<string, unknown>)
  );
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

  const fp = fpRes.data as Record<string, unknown> | null;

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
      baseCurrency: ((s?.base_currency as AppState["user"]["baseCurrency"]) || "INR"),
      dateFormat: ((s?.date_format as AppState["user"]["dateFormat"]) || "DD/MM/YYYY"),
      privacyDefault: Boolean(s?.privacy_default),
    },
    financialProfile: {
      age: Number(fp?.age ?? 30),
      monthlyIncome: Number(fp?.monthly_income ?? 0),
      monthlyExpense: Number(fp?.monthly_expense ?? 0),
      monthlySavings: Number(fp?.monthly_savings ?? 0),
      termInsuranceCover: Number(fp?.term_insurance_cover ?? 0),
      healthInsuranceCover: Number(fp?.health_insurance_cover ?? 0),
      dependents: Number(fp?.dependents ?? 0),
      inputCurrency: (typeof fp?.input_currency === "string"
        ? fp.input_currency
        : "INR") as AppState["user"]["baseCurrency"],
      updatedAt: String(fp?.updated_at ?? new Date().toISOString()),
    },
    accounts: (accountsRes.data ?? []).map((a) => ({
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
    assets: (assetsRes.data ?? []).map((a) => ({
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
    liabilities: (liabilitiesRes.data ?? []).map((l) => ({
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
    snapshots: (snapshotsRes.data ?? []).map((sn) => ({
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
    allocationTargets: (allocRes.data ?? []).map((t) => ({
      assetClass: t.asset_class as AppState["allocationTargets"][number]["assetClass"],
      targetPct: Number(t.target_pct ?? 0),
    })),
    monthlySipBudget: Number(sipRes.data?.[0]?.monthly_sip_budget ?? 0),
    sipPlanItems: (sipRes.data ?? []).map((p) => ({
      id: String(p.id),
      instrument: String(p.instrument),
      assetClass: p.asset_class as AppState["sipPlanItems"][number]["assetClass"],
      targetPct: Number(p.target_pct ?? 0),
      monthlyAmount: p.monthly_amount != null ? Number(p.monthly_amount) : undefined,
    })),
    categories: (categoriesRes.data ?? []).map((c) => ({
      id: String(c.id),
      name: String(c.name),
      type: c.type as "expense" | "income",
      icon: String(c.icon),
      color: String(c.color),
      isDefault: Boolean(c.is_default),
      excludedFromTotals: Boolean(c.excluded_from_totals),
    })),
    transactions: (txRes.data ?? []).map((t) => ({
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
    budgets: (budgetsRes.data ?? []).map((b) => ({
      id: String(b.id),
      profileId: b.profile_id ? String(b.profile_id) : undefined,
      monthYear: String(b.month_year),
      categoryId: String(b.category_id),
      plannedAmount: Number(b.planned_amount ?? 0),
    })),
    recurringPayments: (recRes.data ?? []).map((r) => ({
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
    categorisationRules: (rulesRes.data ?? []).map((r) => ({
      id: String(r.id),
      type: r.type as "expense" | "income",
      keywords: Array.isArray(r.keywords) ? (r.keywords as string[]) : [],
      categoryId: String(r.category_id),
      createdAt: String(r.created_at),
    })),
    goals: (goalsRes.data ?? []).map((g) => ({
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
    importBatches: (batchesRes.data ?? []).map((b) => ({
      id: String(b.id),
      profileId: b.profile_id ? String(b.profile_id) : undefined,
      sourceType: b.source_type as AppState["importBatches"][number]["sourceType"],
      sourceName: b.source_name ? String(b.source_name) : undefined,
      fileName: String(b.file_name),
      rowCount: Number(b.row_count ?? 0),
      recordIds: Array.isArray(b.record_ids) ? (b.record_ids as string[]) : [],
      createdAt: String(b.created_at),
    })),
    notifications: (notifRes.data ?? []).map((n) => ({
      id: String(n.id),
      title: String(n.title),
      message: String(n.message),
      date: String(n.date),
      read: Boolean(n.read),
      href: n.href ? String(n.href) : undefined,
    })),
    exchangeRates:
      s?.exchange_rates && typeof s.exchange_rates === "object"
        ? (s.exchange_rates as Record<string, number>)
        : {},
    lastFxSyncAt: typeof s?.last_fx_sync_at === "string" ? s.last_fx_sync_at : undefined,
    lastPortfolioPriceSyncAt:
      typeof s?.last_portfolio_price_sync_at === "string"
        ? s.last_portfolio_price_sync_at
        : undefined,
    hasDismissedOnboarding: Boolean(s?.has_dismissed_onboarding),
    seededDemo: Boolean(s?.seeded_demo),
  };
}

export async function syncLocalBackupToSupabase(
  state: AppState,
  targetProfileId: string,
  knownUserId?: string | null
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase environment variables are not configured." };
  }
  const supabase = createClient();
  let userId = knownUserId ?? undefined;
  if (!userId) {
    const { data: userData } = await supabase.auth.getUser();
    userId = userData?.user?.id;
  }
  if (!userId) {
    return { ok: false, error: "Sign in with Google first to sync data to Supabase." };
  }
  if (!isUuid(targetProfileId)) {
    if (state.importBatches.length > 0) {
      await supabase.from("import_batches").upsert(
        state.importBatches.map((b) => ({
          id: b.id,
          user_id: userId,
          profile_id: safePid(b.profileId),
          source_type: b.sourceType,
          source_name: b.sourceName ?? null,
          file_name: b.fileName,
          row_count: b.rowCount,
          record_ids: b.recordIds ?? [],
          created_at: b.createdAt,
        }))
      );
    }

    return { ok: true };
  }
  const safePid = (pid?: string) => (isUuid(pid) ? pid : targetProfileId);

  try {
    if (state.accounts.length > 0) {
      await supabase.from("accounts").upsert(
        state.accounts.map((a: Account) => ({
          id: a.id,
          user_id: userId,
          profile_id: safePid(a.profileId),
          type: a.type,
          name: a.name,
          institution: a.institution ?? null,
          last4: a.last4 ?? null,
          currency: a.currency,
          opening_balance: a.openingBalance,
          credit_limit: a.creditLimit ?? null,
          uninvested_cash: a.uninvestedCash ?? null,
          notes: a.notes ?? null,
          created_at: a.createdAt,
        }))
      );
    }

    if (state.assets.length > 0) {
      await supabase.from("assets").upsert(
        state.assets.map((a: Asset) => ({
          id: a.id,
          user_id: userId,
          profile_id: safePid(a.profileId),
          category: a.category,
          product_type: a.productType,
          name: a.name,
          currency: a.currency,
          ticker: a.ticker ?? null,
          quantity: a.quantity ?? null,
          unit_price: a.unitPrice ?? null,
          invested_amount: a.investedAmount,
          current_value: a.currentValue,
          bought_on: a.boughtOn ?? null,
          account_id: a.accountId ?? null,
          count_in_monthly: a.countInMonthly,
          interest_rate: a.interestRate ?? null,
          compounding: a.compounding ?? null,
          maturity_date: a.maturityDate ?? null,
          auto_update: Boolean(a.autoUpdate),
          metal_type: a.metalType ?? null,
          purity: a.purity ?? null,
          geography: a.geography ?? null,
          tags: a.tags ?? [],
          notes: a.notes ?? null,
          price_symbol: a.priceSymbol ?? null,
          price_provider: a.priceProvider ?? null,
          price_currency: a.priceCurrency ?? null,
          last_unit_price: a.lastUnitPrice ?? null,
          last_price_sync_at: a.lastPriceSyncAt ?? null,
          use_spot_metal_price: Boolean(a.useSpotMetalPrice),
          import_batch_id: a.importBatchId ?? null,
          updated_at: a.updatedAt,
          created_at: a.createdAt,
        }))
      );
    }

    if (state.liabilities.length > 0) {
      await supabase.from("liabilities").upsert(
        state.liabilities.map((l: Liability) => ({
          id: l.id,
          user_id: userId,
          profile_id: safePid(l.profileId),
          name: l.name,
          type: l.type,
          currency: l.currency,
          principal_amount: l.principalAmount,
          outstanding_amount: l.outstandingAmount,
          interest_rate: l.interestRate,
          monthly_emi: l.monthlyEmi,
          start_date: l.startDate,
          due_date: l.dueDate,
          first_emi_date: l.firstEmiDate ?? null,
          notes: l.notes ?? null,
          created_at: l.createdAt,
        }))
      );
    }

    if (state.transactions.length > 0) {
      await supabase.from("transactions").upsert(
        state.transactions.map((t: Transaction) => ({
          id: t.id,
          user_id: userId,
          profile_id: safePid(t.profileId),
          type: t.type,
          amount: t.amount,
          currency: t.currency,
          date: t.date,
          category_id: t.categoryId ?? null,
          account_id: t.accountId ?? null,
          from_account_id: t.fromAccountId ?? null,
          to_account_id: t.toAccountId ?? null,
          description: t.description,
          tags: t.tags ?? [],
          notes: t.notes ?? null,
          is_internal_transfer: Boolean(t.isInternalTransfer),
          import_batch_id: t.importBatchId ?? null,
          created_at: t.createdAt,
        }))
      );
    }

    if (state.importBatches.length > 0) {
      await supabase.from("import_batches").upsert(
        state.importBatches.map((b) => ({
          id: b.id,
          user_id: userId,
          profile_id: safePid(b.profileId),
          source_type: b.sourceType,
          source_name: b.sourceName ?? null,
          file_name: b.fileName,
          row_count: b.rowCount,
          record_ids: b.recordIds ?? [],
          created_at: b.createdAt,
        }))
      );
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Sync failed",
    };
  }
}
