import { NextRequest, NextResponse } from "next/server";
import YahooFinance from "yahoo-finance2";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

export const runtime = "nodejs";

const yahooFinance = new YahooFinance();
const GRAMS_PER_TROY_OZ = 31.1034768;

interface QuoteRequestItem {
  assetId: string;
  symbol: string;
  provider: "yahoo" | "mfapi" | "frankfurter_metal";
  purity?: "24K" | "22K" | "18K" | "999";
}

interface QuoteResultItem {
  assetId: string;
  price: number;
  currency: string;
  asOf: string;
  ok: boolean;
  error?: string;
}

async function fetchYahooQuote(symbol: string): Promise<{ price: number; currency: string; asOf: string }> {
  const quote = (await yahooFinance.quote(symbol)) as Record<string, unknown>;
  const price = Number(quote?.regularMarketPrice ?? 0);
  if (!Number.isFinite(price) || price <= 0) {
    throw new Error(`No market price returned for ${symbol}`);
  }
  let currency =
    typeof quote?.currency === "string" && quote.currency
      ? quote.currency
      : symbol.endsWith(".NS") || symbol.endsWith(".BO")
      ? "INR"
      : "USD";
  const rawTime = quote?.regularMarketTime;
  const asOf =
    rawTime instanceof Date
      ? rawTime.toISOString()
      : new Date().toISOString();
  // London prices come in pence
  if (currency === "GBp" || currency === "GBX") {
    currency = "GBP";
    return { price: price / 100, currency, asOf };
  }
  return { price, currency, asOf };
}

async function fetchMfQuote(schemeCode: string): Promise<{ price: number; currency: string; asOf: string }> {
  const res = await fetch(`https://api.mfapi.in/mf/${encodeURIComponent(schemeCode)}/latest`, {
    next: { revalidate: 3600 },
  });
  if (!res.ok) throw new Error(`MFapi HTTP ${res.status}`);
  const json = (await res.json()) as { data?: Array<{ nav?: string; date?: string }> };
  const row = json?.data?.[0];
  const price = Number(row?.nav ?? 0);
  if (!Number.isFinite(price) || price <= 0) {
    throw new Error(`No NAV returned for scheme ${schemeCode}`);
  }
  return {
    price,
    currency: "INR",
    // MFapi writes dates as DD-MM-YYYY
    asOf: row?.date
      ? row.date.replace(/^(\d{2})-(\d{2})-(\d{4})$/, "$3-$2-$1")
      : new Date().toISOString(),
  };
}

async function fetchMetalInrPerOz(symbol: "XAU" | "XAG"): Promise<{ priceOz: number; asOf: string }> {
  const direct = await fetch(`https://api.frankfurter.dev/v2/rate/${symbol}/INR`, {
    next: { revalidate: 3600 },
  });
  if (direct.ok) {
    const json = (await direct.json()) as { rate?: number; date?: string };
    const rate = Number(json?.rate ?? 0);
    if (rate > 0) {
      return { priceOz: rate, asOf: json?.date ?? new Date().toISOString() };
    }
  }

  // Fallback via {symbol}/USD * USD/INR
  const [metalUsdRes, usdInrRes] = await Promise.all([
    fetch(`https://api.frankfurter.dev/v2/rate/${symbol}/USD`, { next: { revalidate: 3600 } }),
    fetch(`https://api.frankfurter.dev/v2/rate/USD/INR`, { next: { revalidate: 3600 } }),
  ]);
  if (!metalUsdRes.ok || !usdInrRes.ok) {
    throw new Error(`Frankfurter spot rate unavailable for ${symbol}`);
  }
  const metalUsd = (await metalUsdRes.json()) as { rate?: number; date?: string };
  const usdInr = (await usdInrRes.json()) as { rate?: number; date?: string };
  const combined = Number(metalUsd?.rate ?? 0) * Number(usdInr?.rate ?? 0);
  if (!Number.isFinite(combined) || combined <= 0) {
    throw new Error(`Invalid spot rate for ${symbol}`);
  }
  return {
    priceOz: combined,
    asOf: metalUsd?.date ?? usdInr?.date ?? new Date().toISOString(),
  };
}

export async function POST(req: NextRequest) {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }
  try {
    const body = (await req.json()) as { items?: QuoteRequestItem[] };
    const items = Array.isArray(body?.items) ? body.items : [];
    if (items.length === 0) {
      return NextResponse.json({ results: [] });
    }

    // Deduplicate upstream fetches by provider + symbol
    const cache = new Map<string, Promise<{ price: number; currency: string; asOf: string }>>();

    const results: QuoteResultItem[] = await Promise.all(
      items.map(async (item) => {
        try {
          if (item.provider === "frankfurter_metal") {
            const sym = item.symbol.toUpperCase() === "XAG" ? "XAG" : "XAU";
            const key = `metal:${sym}`;
            if (!cache.has(key)) {
              cache.set(
                key,
                fetchMetalInrPerOz(sym).then((m) => ({
                  price: m.priceOz / GRAMS_PER_TROY_OZ,
                  currency: "INR",
                  asOf: m.asOf,
                }))
              );
            }
            const base = await cache.get(key)!;
            const purityFactor =
              item.purity === "22K"
                ? 22 / 24
                : item.purity === "18K"
                ? 18 / 24
                : 1;
            return {
              assetId: item.assetId,
              price: Math.round(base.price * purityFactor * 100) / 100,
              currency: "INR",
              asOf: base.asOf,
              ok: true,
            };
          }

          const key = `${item.provider}:${item.symbol}`;
          if (!cache.has(key)) {
            cache.set(
              key,
              item.provider === "mfapi"
                ? fetchMfQuote(item.symbol)
                : fetchYahooQuote(item.symbol)
            );
          }
          const quote = await cache.get(key)!;
          return {
            assetId: item.assetId,
            // Fund prices have four decimals, and they matter for large holdings
            price: Math.round(quote.price * 10000) / 10000,
            currency: quote.currency,
            asOf: quote.asOf,
            ok: true,
          };
        } catch (err) {
          return {
            assetId: item.assetId,
            price: 0,
            currency: "INR",
            asOf: new Date().toISOString(),
            ok: false,
            error: err instanceof Error ? err.message : "Failed to fetch quote",
          };
        }
      })
    );

    return NextResponse.json({ results });
  } catch (err) {
    return NextResponse.json(
      { results: [], error: err instanceof Error ? err.message : "Invalid request" },
      { status: 400 }
    );
  }
}
