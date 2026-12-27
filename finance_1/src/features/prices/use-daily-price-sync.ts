"use client";

import { useEffect, useRef, useCallback } from "react";
import { useStore } from "@/components/providers/store-provider";
import type { Asset } from "@/lib/types";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function getSyncableAssets(assets: Asset[]) {
  return assets
    .filter((a) => {
      if (a.productType === "bank_fd" && a.autoUpdate) return false;
      if (a.priceProvider === "frankfurter_metal" && a.useSpotMetalPrice) return true;
      return Boolean(a.priceSymbol && a.priceProvider && a.priceProvider !== "frankfurter_metal");
    })
    .map((a) => ({
      assetId: a.id,
      symbol:
        a.priceProvider === "frankfurter_metal"
          ? a.metalType === "silver"
            ? "XAG"
            : "XAU"
          : a.priceSymbol!,
      provider: a.priceProvider!,
      purity: a.purity,
    }));
}

/**
 * Automatically refreshes linked asset prices and needed FX rates once every 24 hours.
 * Guarded against React Strict Mode double-execution.
 */
export function useDailyPriceSync() {
  const { state, hydrated, applyPriceQuotes, updateExchangeRates } = useStore();
  const lockRef = useRef(false);

  const runSync = useCallback(
    async (force = false): Promise<{ updated: number; total: number }> => {
      if (lockRef.current) return { updated: 0, total: 0 };
      lockRef.current = true;
      try {
        const items = getSyncableAssets(state.assets);
        const now = Date.now();
        const fxDue =
          force ||
          !state.lastFxSyncAt ||
          now - Date.parse(state.lastFxSyncAt) >= ONE_DAY_MS;
        const pricesDue =
          items.length > 0 &&
          (force ||
            !state.lastPortfolioPriceSyncAt ||
            now - Date.parse(state.lastPortfolioPriceSyncAt) >= ONE_DAY_MS);

        const base = state.user.baseCurrency;
        if (fxDue) {
          const quotes = ["INR", "USD", "AED", "EUR", "GBP", "CAD", "SGD"]
            .filter((c) => c !== base)
            .join(",");
          try {
            const res = await fetch(
              `/api/prices/fx?base=${encodeURIComponent(base)}&quotes=${encodeURIComponent(quotes)}`
            );
            if (res.ok) {
              const data = (await res.json()) as { rates?: Record<string, number> };
              if (data.rates && Object.keys(data.rates).length > 0) {
                updateExchangeRates(data.rates);
              }
            }
          } catch {
            // Silent fallback to cached/static FX rates
          }
        }

        if (pricesDue) {
          try {
            const res = await fetch("/api/prices/quotes", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ items }),
            });
            if (res.ok) {
              const data = (await res.json()) as {
                results?: Array<{
                  assetId: string;
                  price: number;
                  currency: string;
                  asOf: string;
                  ok: boolean;
                }>;
              };
              const updated = applyPriceQuotes(data.results ?? []);
              return { updated, total: items.length };
            }
          } catch {
            // Offline / unreachable upstream
          }
          return { updated: 0, total: items.length };
        }
        return { updated: 0, total: items.length };
      } finally {
        lockRef.current = false;
      }
    },
    [
      state.assets,
      state.lastFxSyncAt,
      state.lastPortfolioPriceSyncAt,
      state.user.baseCurrency,
      applyPriceQuotes,
      updateExchangeRates,
    ]
  );

  useEffect(() => {
    if (!hydrated) return;
    const now = Date.now();
    const fxDue =
      !state.lastFxSyncAt || now - Date.parse(state.lastFxSyncAt) >= ONE_DAY_MS;
    const items = getSyncableAssets(state.assets);
    const pricesDue =
      items.length > 0 &&
      (!state.lastPortfolioPriceSyncAt ||
        now - Date.parse(state.lastPortfolioPriceSyncAt) >= ONE_DAY_MS);

    if (fxDue || pricesDue) {
      void runSync(false);
    }
    // Run only once after hydration settles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  return { runSync };
}
