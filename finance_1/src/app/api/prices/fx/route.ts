import { NextRequest, NextResponse } from "next/server";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }
  const base = (req.nextUrl.searchParams.get("base") ?? "INR").toUpperCase();
  const quotesParam = req.nextUrl.searchParams.get("quotes") ?? "USD,AED,EUR,GBP,CAD,SGD";
  const quotes = quotesParam
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s) => s && s !== base);

  if (quotes.length === 0) {
    return NextResponse.json({ base, rates: {}, asOf: new Date().toISOString() });
  }

  try {
    const res = await fetch(
      `https://api.frankfurter.dev/v2/rates?base=${encodeURIComponent(base)}&quotes=${encodeURIComponent(quotes.join(","))}`,
      { next: { revalidate: 3600 } }
    );

    if (!res.ok) {
      return NextResponse.json(
        { base, rates: {}, error: `Frankfurter FX HTTP ${res.status}` },
        { status: 200 }
      );
    }

    const rows = (await res.json()) as Array<{
      date?: string;
      base?: string;
      quote?: string;
      rate?: number;
    }>;

    const rates: Record<string, number> = {};
    let asOf = new Date().toISOString();
    if (Array.isArray(rows)) {
      for (const r of rows) {
        if (r.quote && typeof r.rate === "number" && r.rate > 0) {
          rates[r.quote.toUpperCase()] = r.rate;
        }
        if (r.date) asOf = r.date;
      }
    }

    return NextResponse.json({ base, rates, asOf });
  } catch (err) {
    return NextResponse.json(
      { base, rates: {}, error: err instanceof Error ? err.message : "FX sync failed" },
      { status: 200 }
    );
  }
}
