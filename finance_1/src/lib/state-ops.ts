import { createDemoState, createEmptyState } from "./seed";
import { newUuid, generateId } from "./utils";
import type { AppState, Member } from "./types";

/** Pure operations on the whole app state, used by the store. */

type LinkField = "accountId" | "fromAccountId" | "toAccountId" | "categoryId";

/** Clears the given link fields on items that point at a removed record. */
function unlink<T extends Partial<Record<LinkField, string>>>(
  items: T[],
  fields: LinkField[],
  ids: Set<string>
): T[] {
  let changed = false;
  const next = items.map((item) => {
    const hits = fields.filter((f) => item[f] !== undefined && ids.has(item[f]!));
    if (hits.length === 0) return item;
    changed = true;
    const copy = { ...item };
    for (const f of hits) copy[f] = undefined;
    return copy;
  });
  return changed ? next : items;
}

/** Puts back links that unlink() cleared, unless they were given a new value since. */
function relink<T extends { id: string } & Partial<Record<LinkField, string>>>(
  items: T[],
  before: T[],
  fields: LinkField[],
  ids: Set<string>
): T[] {
  const old = new Map(before.map((b) => [b.id, b]));
  return items.map((item) => {
    const prev = old.get(item.id);
    const hits = prev
      ? fields.filter((f) => item[f] === undefined && prev[f] !== undefined && ids.has(prev[f]!))
      : [];
    if (hits.length === 0) return item;
    const copy = { ...item };
    for (const f of hits) copy[f] = prev![f];
    return copy;
  });
}

const ACCOUNT_FIELDS: LinkField[] = ["accountId", "fromAccountId", "toAccountId"];

export function removeAccounts(s: AppState, ids: Set<string>): AppState {
  return {
    ...s,
    accounts: s.accounts.filter((a) => !ids.has(a.id)),
    assets: unlink(s.assets, ["accountId"], ids),
    transactions: unlink(s.transactions, ACCOUNT_FIELDS, ids),
    recurringPayments: unlink(s.recurringPayments, ["accountId"], ids),
    trades: unlink(s.trades ?? [], ["accountId"], ids),
    goals: s.goals.some((g) => g.trackedAccountIds?.some((id) => ids.has(id)))
      ? s.goals.map((g) => ({
          ...g,
          trackedAccountIds: g.trackedAccountIds?.filter((id) => !ids.has(id)),
        }))
      : s.goals,
  };
}

export function restoreAccount(s: AppState, before: AppState, id: string): AppState {
  const account = before.accounts.find((a) => a.id === id);
  if (!account || s.accounts.some((a) => a.id === id)) return s;
  const ids = new Set([id]);
  return {
    ...s,
    accounts: [...s.accounts, account],
    assets: relink(s.assets, before.assets, ["accountId"], ids),
    transactions: relink(s.transactions, before.transactions, ACCOUNT_FIELDS, ids),
    recurringPayments: relink(s.recurringPayments, before.recurringPayments, ["accountId"], ids),
    trades: relink(s.trades ?? [], before.trades ?? [], ["accountId"], ids),
    goals: s.goals.map((g) => {
      const old = before.goals.find((b) => b.id === g.id);
      return old?.trackedAccountIds?.includes(id) && !g.trackedAccountIds?.includes(id)
        ? { ...g, trackedAccountIds: [...(g.trackedAccountIds ?? []), id] }
        : g;
    }),
  };
}

export function removeAssets(s: AppState, ids: Set<string>): AppState {
  return {
    ...s,
    assets: s.assets.filter((a) => !ids.has(a.id)),
    trades: (s.trades ?? []).filter((t) => !ids.has(t.assetId)),
  };
}

export function removeCategory(s: AppState, id: string): AppState {
  const ids = new Set([id]);
  return {
    ...s,
    categories: s.categories.filter((c) => c.id !== id),
    categorisationRules: s.categorisationRules.filter((r) => r.categoryId !== id),
    budgets: s.budgets.filter((b) => b.categoryId !== id),
    transactions: unlink(s.transactions, ["categoryId"], ids),
    recurringPayments: unlink(s.recurringPayments, ["categoryId"], ids),
  };
}

const OWNED = [
  "accounts",
  "assets",
  "liabilities",
  "snapshots",
  "transactions",
  "budgets",
  "recurringPayments",
  "goals",
  "importBatches",
] as const;

/** How many records belong to a profile, so the user can be warned before deleting it. */
export function countOwned(s: AppState, memberId: string, defaultId: string): number {
  return OWNED.reduce(
    (sum, key) =>
      sum +
      (s[key] as Array<{ profileId?: string }>).filter(
        (r) => (r.profileId ?? defaultId) === memberId
      ).length,
    0
  );
}

/** Removes a profile and everything it owns. */
export function removeMember(s: AppState, members: Member[], id: string): AppState {
  const defaultId = (members.find((m) => m.isDefault) ?? members[0])!.id;
  const owned = (r: { profileId?: string }) => (r.profileId ?? defaultId) === id;
  const gone = new Set(s.accounts.filter(owned).map((a) => a.id));
  const goneAssets = new Set(s.assets.filter(owned).map((a) => a.id));
  let next = removeAssets(removeAccounts(s, gone), goneAssets);
  next = {
    ...next,
    liabilities: next.liabilities.filter((r) => !owned(r)),
    snapshots: next.snapshots.filter((r) => !owned(r)),
    transactions: next.transactions.filter((r) => !owned(r)),
    budgets: next.budgets.filter((r) => !owned(r)),
    recurringPayments: next.recurringPayments.filter((r) => !owned(r)),
    goals: next.goals.filter((r) => !owned(r)),
    importBatches: next.importBatches.filter((r) => !owned(r)),
  };

  let remaining = members.filter((m) => m.id !== id);
  if (id === defaultId) {
    // Items without a profile belong to the default one, so they went with it. The next
    // profile becomes the default and brings its own financial profile.
    const heir = remaining[0]!;
    remaining = remaining.map((m) => ({ ...m, isDefault: m.id === heir.id }));
    next.financialProfile =
      next.financialProfiles?.[heir.id] ?? createEmptyState().financialProfile;
  }
  const profiles = { ...next.financialProfiles };
  delete profiles[id];
  delete profiles[remaining.find((m) => m.isDefault)?.id ?? remaining[0]!.id];
  return {
    ...next,
    members: remaining,
    financialProfiles: profiles,
    activeProfileId: s.activeProfileId === id ? "all" : s.activeProfileId,
  };
}

/**
 * Prepares a backup or the sample data to replace the current workspace. The signed-in
 * user's identity and profiles stay, and every record gets a fresh id: ids are unique across
 * all users on the server, so a backup from another account would otherwise be refused.
 */
export function adoptState(incoming: AppState, current: AppState): AppState {
  const members = current.members ?? [];
  const defaultMember = members.find((m) => m.isDefault) ?? members[0];

  const memberIds = new Map<string, string>();
  const nextMembers = [...members];
  const incomingDefault =
    incoming.members?.find((m) => m.isDefault) ?? incoming.members?.[0];
  for (const m of incoming.members ?? []) {
    const match =
      members.find((c) => c.id === m.id) ??
      (m.id === incomingDefault?.id ? defaultMember : undefined) ??
      members.find((c) => c.name.trim().toLowerCase() === m.name.trim().toLowerCase());
    if (match) {
      memberIds.set(m.id, match.id);
    } else {
      const created: Member = {
        ...m,
        id: newUuid(),
        avatarUrl: undefined,
        signedAvatarUrl: undefined,
        isDefault: false,
        sortOrder: nextMembers.length,
      };
      nextMembers.push(created);
      memberIds.set(m.id, created.id);
    }
  }
  const owner = (id?: string) => (id && memberIds.get(id)) || defaultMember?.id;

  const categories = [...current.categories];
  const categoryIds = new Map<string, string>();
  for (const c of incoming.categories) {
    const sameName = (o: AppState["categories"][number]) =>
      o.type === c.type && o.name.trim().toLowerCase() === c.name.trim().toLowerCase();
    const idx = categories.findIndex((o) => o.id === c.id || sameName(o));
    if (idx >= 0) {
      const existing = categories[idx]!;
      categoryIds.set(c.id, existing.id);
      categories[idx] = { ...existing, excludedFromTotals: c.excludedFromTotals };
    } else {
      const created = { ...c, id: generateId("cat") };
      categories.push(created);
      categoryIds.set(c.id, created.id);
    }
  }
  const category = (id?: string) => (id ? categoryIds.get(id) : undefined);

  const remap = (items: Array<{ id: string }>, prefix: string) =>
    new Map(items.map((i) => [i.id, generateId(prefix)]));
  const accountIds = remap(incoming.accounts, "acc");
  const assetIds = remap(incoming.assets, "ast");
  const batchIds = remap(incoming.importBatches, "batch");
  const txIds = remap(incoming.transactions, "tx");
  const account = (id?: string) => (id ? accountIds.get(id) : undefined);
  const batch = (id?: string) => (id ? batchIds.get(id) : undefined);

  const seenMonths = new Set<string>();

  return {
    ...incoming,
    members: nextMembers,
    activeProfileId: "all",
    user: {
      ...current.user,
      baseCurrency: incoming.user.baseCurrency,
      dateFormat: incoming.user.dateFormat,
      privacyDefault: incoming.user.privacyDefault,
    },
    financialProfiles: Object.fromEntries(
      Object.entries(incoming.financialProfiles ?? {})
        .map(([id, p]) => [owner(id), p] as const)
        .filter((e): e is [string, (typeof e)[1]] => Boolean(e[0]) && e[0] !== defaultMember?.id)
    ),
    categories,
    accounts: incoming.accounts.map((a) => ({
      ...a,
      id: account(a.id)!,
      profileId: owner(a.profileId),
    })),
    assets: incoming.assets.map((a) => ({
      ...a,
      id: assetIds.get(a.id)!,
      profileId: owner(a.profileId),
      accountId: account(a.accountId),
      importBatchId: batch(a.importBatchId),
      tags: a.tags ?? [],
    })),
    trades: (incoming.trades ?? [])
      .filter((t) => assetIds.has(t.assetId))
      .map((t) => ({
        ...t,
        id: newUuid(),
        profileId: owner(t.profileId),
        assetId: assetIds.get(t.assetId)!,
        accountId: account(t.accountId),
      })),
    liabilities: incoming.liabilities.map((l) => ({
      ...l,
      id: generateId("liab"),
      profileId: owner(l.profileId),
    })),
    snapshots: [...incoming.snapshots]
      .reverse()
      .map((s) => ({ ...s, id: generateId("snap"), profileId: owner(s.profileId) }))
      .filter((s) => {
        // One per profile and month; the latest one wins
        const key = `${s.profileId}:${s.snapshotMonth ?? s.date.slice(0, 7)}`;
        return seenMonths.has(key) ? false : Boolean(seenMonths.add(key));
      })
      .reverse(),
    sipPlanItems: incoming.sipPlanItems.map((i) => ({ ...i, id: generateId("sip") })),
    transactions: incoming.transactions.map((t) => ({
      ...t,
      id: txIds.get(t.id)!,
      profileId: owner(t.profileId),
      categoryId: category(t.categoryId),
      accountId: account(t.accountId),
      fromAccountId: account(t.fromAccountId),
      toAccountId: account(t.toAccountId),
      importBatchId: batch(t.importBatchId),
      tags: t.tags ?? [],
    })),
    budgets: incoming.budgets
      .filter((b) => categoryIds.has(b.categoryId))
      .map((b) => ({
        ...b,
        id: generateId("bgt"),
        profileId: owner(b.profileId),
        categoryId: category(b.categoryId)!,
      })),
    recurringPayments: incoming.recurringPayments.map((r) => ({
      ...r,
      id: generateId("rec"),
      profileId: owner(r.profileId),
      categoryId: category(r.categoryId),
      accountId: account(r.accountId),
    })),
    categorisationRules: incoming.categorisationRules
      .filter((r) => categoryIds.has(r.categoryId))
      .map((r) => ({ ...r, id: generateId("rule"), categoryId: category(r.categoryId)! })),
    goals: incoming.goals.map((g) => ({
      ...g,
      id: generateId("goal"),
      profileId: owner(g.profileId),
      trackedAssetIds: (g.trackedAssetIds ?? []).flatMap((id) => assetIds.get(id) ?? []),
      trackedAccountIds: (g.trackedAccountIds ?? []).flatMap((id) => account(id) ?? []),
    })),
    importBatches: incoming.importBatches.map((b) => ({
      ...b,
      id: batch(b.id)!,
      profileId: owner(b.profileId),
      recordIds: (b.recordIds ?? []).flatMap((id) => assetIds.get(id) ?? txIds.get(id) ?? []),
    })),
    notifications: incoming.notifications.map((n) => ({ ...n, id: generateId("notif") })),
  };
}

/** Fills in anything an older or partial backup is missing. */
export function completeState(next: Partial<AppState>): AppState {
  const base = createEmptyState();
  const merged: AppState = {
    ...base,
    ...next,
    user: { ...base.user, ...next.user },
    financialProfile: { ...base.financialProfile, ...next.financialProfile },
  };
  for (const key of Object.keys(base) as Array<keyof AppState>) {
    if (Array.isArray(base[key]) && !Array.isArray(merged[key])) {
      (merged as unknown as Record<string, unknown>)[key] = base[key];
    }
  }
  if (merged.categories.length === 0) merged.categories = base.categories;
  return merged;
}

/** An empty workspace for a signed-in user: account settings, profiles and categories stay. */
export function emptyWorkspace(current: AppState): AppState {
  const base = createEmptyState();
  return {
    ...base,
    members: current.members,
    user: current.user,
    categories: current.categories,
    allocationTargets: [],
    exchangeRates: current.exchangeRates,
    lastFxSyncAt: current.lastFxSyncAt,
    hasDismissedOnboarding: current.hasDismissedOnboarding,
  };
}

export function sampleWorkspace(current: AppState): AppState {
  const demo = createDemoState();
  return {
    ...demo,
    members: undefined,
    user: { ...current.user, baseCurrency: demo.user.baseCurrency },
  };
}
