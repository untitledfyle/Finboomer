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

export async function createSupabaseMember(input: {
  name: string;
  color: string;
  emoji?: string;
  sortOrder: number;
}): Promise<Member | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = createClient();
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData?.user?.id;
  if (!userId) return null;

  const { data, error } = await supabase
    .from("members")
    .insert({
      user_id: userId,
      name: input.name,
      color: input.color,
      emoji: input.emoji ?? null,
      sort_order: input.sortOrder,
    })
    .select()
    .single();
  if (error || !data) return null;
  return mapMemberRow(data as Record<string, unknown>);
}

export async function updateSupabaseMember(
  id: string,
  patch: Partial<Pick<Member, "name" | "color" | "emoji" | "avatarUrl" | "sortOrder">>
): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const supabase = createClient();
  const payload: Record<string, unknown> = {};
  if (patch.name !== undefined) payload.name = patch.name;
  if (patch.color !== undefined) payload.color = patch.color;
  if (patch.emoji !== undefined) payload.emoji = patch.emoji;
  if (patch.avatarUrl !== undefined) payload.avatar_url = patch.avatarUrl;
  if (patch.sortOrder !== undefined) payload.sort_order = patch.sortOrder;

  const { error } = await supabase.from("members").update(payload).eq("id", id);
  return !error;
}

export async function deleteSupabaseMember(id: string): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  const supabase = createClient();
  const { error } = await supabase.from("members").delete().eq("id", id);
  return !error;
}

export async function syncLocalBackupToSupabase(
  state: AppState,
  targetProfileId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase environment variables are not configured." };
  }
  const supabase = createClient();
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData?.user?.id;
  if (!userId) {
    return { ok: false, error: "Sign in with Google first to sync data to Supabase." };
  }

  try {
    if (state.accounts.length > 0) {
      await supabase.from("accounts").upsert(
        state.accounts.map((a: Account) => ({
          id: a.id,
          user_id: userId,
          profile_id: a.profileId ?? targetProfileId,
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
          profile_id: a.profileId ?? targetProfileId,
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
          profile_id: l.profileId ?? targetProfileId,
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
          profile_id: t.profileId ?? targetProfileId,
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

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Sync failed",
    };
  }
}
