"use client";

import { useEffect, useRef, useCallback } from "react";
import { useStore } from "@/components/providers/store-provider";
import type { Asset, CurrencyCode } from "@/lib/types";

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
  // Prices are refreshed for every profile, whichever one is being viewed
  const {
    allState: state,
    hydrated,
    loadError,
    applyPriceQuotes,
    updateExchangeRates,
  } = useStore();
  const baseCurrency = state.user.baseCurrency;
  // The base currency being synced, so changing it can start a new sync straight away
  const lockRef = useRef<CurrencyCode | null>(null);

  const runSync = useCallback(
    async (force = false): Promise<{ updated: number; total: number }> => {
      if (lockRef.current === baseCurrency) return { updated: 0, total: 0 };
      lockRef.current = baseCurrency;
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

        const base = baseCurrency;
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
                updateExchangeRates(data.rates, base);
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
        if (lockRef.current === baseCurrency) lockRef.current = null;
      }
    },
    [
      state.assets,
      state.lastFxSyncAt,
      state.lastPortfolioPriceSyncAt,
      baseCurrency,
      applyPriceQuotes,
      updateExchangeRates,
    ]
  );

  useEffect(() => {
    if (!hydrated || loadError) return;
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
    // Run once after loading, and again when the rates no longer fit the base currency
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, loadError, baseCurrency, !state.lastFxSyncAt]);

  return { runSync };
}
