import { CURRENCY_MAP } from "./constants";
import type { CurrencyCode } from "./types";

/**
 * Makes a rate table usable for any currency pair. Rates are stored as "units of X per
 * 1 unit of the base currency"; the base itself is usually left out, so it's added as 1.
 * If the table was built for another base, it's rebased first.
 */
export function normalizeExchangeRates(
  rates: Record<string, number> | undefined,
  base: CurrencyCode
): Record<string, number> {
  const anchor = rates?.[base];
  const factor = anchor && anchor > 0 ? anchor : 1;
  const out: Record<string, number> = {};
  for (const [code, rate] of Object.entries(rates ?? {})) {
    if (Number.isFinite(rate) && rate > 0) out[code] = rate / factor;
  }
  if (Object.keys(out).length === 0) return {};
  out[base] = 1;
  return out;
}

/**
 * Converts between currencies using live FX rates that share one common base
 * (see normalizeExchangeRates), falling back to static reference rates when
 * either side is missing.
 */
export function convertCurrency(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  rates?: Record<string, number>
): number {
  if (from === to) return amount;

  const liveFrom = rates?.[from];
  const liveTo = rates?.[to];
  if (liveFrom && liveTo && liveFrom > 0 && liveTo > 0) {
    return (amount / liveFrom) * liveTo;
  }

  const fromRate = CURRENCY_MAP[from]?.rateToAED ?? 1;
  const toRate = CURRENCY_MAP[to]?.rateToAED ?? 1;
  return (amount * fromRate) / toRate;
}

/**
 * Consistent monetary formatting across cards, tables, and chart tooltips.
 * Uses `en-IN` grouping for INR (`₹1,25,000`) and standard code prefix for other currencies (`AED 2,000`).
 */
export function formatCurrency(
  amount: number,
  currency: CurrencyCode = "INR",
  options?: {
    compact?: boolean;
    showSign?: boolean;
    maximumFractionDigits?: number;
  }
): string {
  const { compact = false, showSign = false, maximumFractionDigits = 2 } =
    options ?? {};
  const abs = Math.abs(amount);
  const locale = currency === "INR" ? "en-IN" : "en-US";
  const prefixUnit = currency === "INR" ? "₹" : `${currency} `;

  let formatted: string;
  if (compact && currency === "INR") {
    if (abs >= 10_000_000) {
      formatted = `${(abs / 10_000_000).toFixed(2)}Cr`;
    } else if (abs >= 100_000) {
      formatted = `${(abs / 100_000).toFixed(2)}L`;
    } else if (abs >= 1_000) {
      formatted = `${(abs / 1_000).toFixed(1)}K`;
    } else {
      formatted = new Intl.NumberFormat(locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits,
      }).format(abs);
    }
  } else if (compact && abs >= 1_000_000) {
    formatted = `${(abs / 1_000_000).toFixed(2)}M`;
  } else if (compact && abs >= 10_000) {
    formatted = `${(abs / 1_000).toFixed(1)}K`;
  } else {
    formatted = new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits,
    }).format(abs);
  }

  const sign = amount < 0 ? "-" : showSign && amount > 0 ? "+" : "";
  return `${sign}${prefixUnit}${formatted}`;
}

export function formatPercent(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return "0%";
  return `${value.toFixed(decimals)}%`;
}

export function formatDate(
  dateStr: string,
  format: "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY-MM-DD" = "DD/MM/YYYY"
): string {
  if (!dateStr) return "";
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();

  if (format === "MM/DD/YYYY") return `${month}/${day}/${year}`;
  if (format === "YYYY-MM-DD") return `${year}-${month}-${day}`;
  return `${day}/${month}/${year}`;
}

export function formatMonthLabel(monthYear: string): string {
  const [y, m] = monthYear.split("-").map(Number);
  if (!y || !m) return monthYear;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export function shiftMonth(monthYear: string, delta: number): string {
  const [y, m] = monthYear.split("-").map(Number);
  if (!y || !m) return monthYear;
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function formatRelativeTime(isoString?: string): string {
  if (!isoString) return "Never";
  const ts = Date.parse(isoString);
  if (Number.isNaN(ts)) return "Never";
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}
