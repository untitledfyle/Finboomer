import { createEmptyState } from "./seed";
import type { AppState } from "./types";

const STORAGE_KEY = "finboom_wealth_state_v1";

/**
 * Clean repository abstraction so the persistence backend can be swapped
 * from localStorage to IndexedDB or a Prisma API without touching UI code.
 */
export interface FinanceRepository {
  load(): AppState;
  save(state: AppState): void;
  clear(): AppState;
}

class LocalStorageRepository implements FinanceRepository {
  load(): AppState {
    if (typeof window === "undefined") {
      return createEmptyState();
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createEmptyState();
      const parsed = JSON.parse(raw) as Partial<AppState>;
      const base = createEmptyState();
      return {
        ...base,
        ...parsed,
        user: { ...base.user, ...parsed.user },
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

  save(state: AppState): void {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors cleanly
    }
  }

  clear(): AppState {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    return createEmptyState();
  }
}

export const financeRepository: FinanceRepository = new LocalStorageRepository();
