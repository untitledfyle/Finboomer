import { normalizeExchangeRates } from "./formatters";
import { createEmptyState } from "./seed";
import type { AppState } from "./types";

const LEGACY_STORAGE_KEY = "finboomer_wealth_state_v1";

function scopedKey(userId?: string | null): string {
  return userId ? `finance_cache_${userId}` : LEGACY_STORAGE_KEY;
}

/**
 * Removes legacy unscoped localStorage state so it can never leak across accounts.
 */
export function clearLegacyLocalStorage(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export interface FinanceRepository {
  load(userId?: string | null): AppState;
  /** Returns false if the browser refused to store it. */
  save(state: AppState, userId?: string | null): boolean;
  clear(userId?: string | null): AppState;
}

class LocalStorageRepository implements FinanceRepository {
  load(userId?: string | null): AppState {
    if (typeof window === "undefined") {
      return createEmptyState();
    }
    try {
      const raw = window.localStorage.getItem(scopedKey(userId));
      if (!raw) return createEmptyState();
      const parsed = JSON.parse(raw) as Partial<AppState>;
      const base = createEmptyState();
      const user = { ...base.user, ...parsed.user };
      return {
        ...base,
        ...parsed,
        user,
        exchangeRates: normalizeExchangeRates(parsed.exchangeRates, user.baseCurrency),
        financialProfile: { ...base.financialProfile, ...parsed.financialProfile },
        categories:
          parsed.categories && parsed.categories.length > 0
            ? parsed.categories
            : base.categories,
        allocationTargets:
          parsed.allocationTargets && parsed.allocationTargets.length > 0
            ? parsed.allocationTargets
            : base.allocationTargets,
      };
    } catch {
      return createEmptyState();
    }
  }

  save(state: AppState, userId?: string | null): boolean {
    if (typeof window === "undefined") return true;
    try {
      window.localStorage.setItem(scopedKey(userId), JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  clear(userId?: string | null): AppState {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(scopedKey(userId));
        window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    return createEmptyState();
  }
}

export const financeRepository: FinanceRepository = new LocalStorageRepository();
