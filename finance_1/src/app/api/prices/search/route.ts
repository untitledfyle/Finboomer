import { NextRequest, NextResponse } from "next/server";
import YahooFinance from "yahoo-finance2";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

export const runtime = "nodejs";

const yahooFinance = new YahooFinance();

interface NormalizedSearchResult {
  symbol: string;
  name: string;
  exchange: string;
  quoteType: string;
  plan?: "Direct" | "Regular" | "Other";
}

function detectMfPlan(schemeName: string): "Direct" | "Regular" | "Other" {
  const lower = schemeName.toLowerCase();
  if (lower.includes("direct plan") || lower.includes("direct -") || lower.includes(" - direct")) {
    return "Direct";
  }
  if (lower.includes("regular plan") || lower.includes("regular -") || lower.includes(" - regular")) {
    return "Regular";
  }
  return "Other";
}

export async function GET(req: NextRequest) {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  const type = req.nextUrl.searchParams.get("type") ?? "stock";
  const scope = req.nextUrl.searchParams.get("scope") ?? "india";

  if (q.length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    if (type === "mf") {
      const res = await fetch(
        `https://api.mfapi.in/mf/search?q=${encodeURIComponent(q)}`,
        { next: { revalidate: 3600 } }
      );
      if (!res.ok) {
        return NextResponse.json({ results: [], error: `MFapi error ${res.status}` });
      }
      const data = (await res.json()) as Array<{
        schemeCode?: number | string;
        schemeName?: string;
      }>;
      const results: NormalizedSearchResult[] = (Array.isArray(data) ? data : [])
        .slice(0, 40)
        .filter((item) => item.schemeCode && item.schemeName)
        .map((item) => {
          const name = String(item.schemeName);
          return {
            symbol: String(item.schemeCode),
            name,
            exchange: "AMFI",
            quoteType: "MUTUALFUND",
            plan: detectMfPlan(name),
          };
        });
      return NextResponse.json({ results });
    }

    // Stock / ETF via yahoo-finance2
    const searchOut = await yahooFinance.search(q);
    const quotes = Array.isArray(searchOut?.quotes) ? searchOut.quotes : [];

    let results: NormalizedSearchResult[] = quotes
      .map((item) => {
        const record = item as Record<string, unknown>;
        const symbol = typeof record.symbol === "string" ? record.symbol : "";
        const name =
          (typeof record.shortname === "string" && record.shortname) ||
          (typeof record.longname === "string" && record.longname) ||
          symbol;
        const exchange =
          (typeof record.exchDisp === "string" && record.exchDisp) ||
          (typeof record.exchange === "string" && record.exchange) ||
          (symbol.endsWith(".NS") ? "NSE" : symbol.endsWith(".BO") ? "BSE" : "");
        const quoteType =
          typeof record.quoteType === "string" ? record.quoteType : "EQUITY";
        return { symbol, name, exchange, quoteType };
      })
      .filter((r) => Boolean(r.symbol));

    if (scope === "india") {
      results = results
        .filter((r) => r.symbol.endsWith(".NS") || r.symbol.endsWith(".BO"))
        .sort((a, b) => {
          const aNs = a.symbol.endsWith(".NS") ? 0 : 1;
          const bNs = b.symbol.endsWith(".NS") ? 0 : 1;
          return aNs - bNs;
        });
    }

    return NextResponse.json({ results: results.slice(0, 20) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Search failed";
    return NextResponse.json({ results: [], error: message }, { status: 200 });
  }
}
