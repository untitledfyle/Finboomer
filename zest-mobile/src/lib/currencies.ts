import type { CurrencyCode, SupportedCurrency } from '@/types/finance';

export const SUPPORTED_ENTRY_CURRENCIES: CurrencyCode[] = ['INR', 'AED'];

/**
 * Fallback reference rates relative to AED, mirrored from finance_1/src/lib/constants.ts.
 * Live rates from user_settings.exchange_rates override these when synced.
 */
export const FALLBACK_RATE_TO_AED: Record<SupportedCurrency, number> = {
  AED: 1,
  INR: 0.044,
  USD: 3.6725,
  EUR: 3.98,
  GBP: 4.66,
  CAD: 2.64,
  SGD: 2.75,
};

export function getCurrencySymbol(currency: SupportedCurrency): string {
  if (currency === 'INR') return '₹';
  if (currency === 'AED') return 'AED ';
  if (currency === 'USD') return '$';
  if (currency === 'EUR') return '€';
  if (currency === 'GBP') return '£';
  return `${currency} `;
}

export function convertCurrency(
  amount: number,
  from: SupportedCurrency,
  to: SupportedCurrency,
  exchangeRates?: Record<string, number>
): number {
  if (from === to) return amount;

  const liveRateFromTo = exchangeRates?.[from];
  if (liveRateFromTo && liveRateFromTo > 0) {
    return amount / liveRateFromTo;
  }

  const fromRate = FALLBACK_RATE_TO_AED[from] ?? 1;
  const toRate = FALLBACK_RATE_TO_AED[to] ?? 1;
  return (amount * fromRate) / toRate;
}

export function formatMoney(
  amount: number,
  currency: SupportedCurrency = 'AED',
  options?: { showSign?: boolean; hideDecimalsIfWhole?: boolean }
): string {
  const { showSign = false, hideDecimalsIfWhole = false } = options ?? {};
  const abs = Math.abs(amount);
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  const isWhole = Math.abs(abs - Math.round(abs)) < 0.005;
  const minFrac = hideDecimalsIfWhole && isWhole ? 0 : 2;

  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: minFrac,
    maximumFractionDigits: 2,
  }).format(abs);

  const sign = amount < 0 ? '-' : showSign && amount > 0 ? '+' : '';
  return `${sign}${getCurrencySymbol(currency)}${formatted}`;
}

/**
 * Sanitizes a user-typed decimal amount string (max 2 decimal places).
 */
export function sanitizeDecimalInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  if (parts.length <= 1) return cleaned;
  return `${parts[0]}.${parts.slice(1).join('').slice(0, 2)}`;
}

export function parseAmount(raw: string): number {
  const parsed = Number.parseFloat(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.round(parsed * 100) / 100;
}

export function getCurrentMonthYear(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return '';
  const today = getTodayIso();
  const datePart = isoDate.slice(0, 10);
  if (datePart === today) return 'Today';

  const d = new Date(`${datePart}T00:00:00`);
  if (Number.isNaN(d.getTime())) return datePart;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatMonthLabel(monthYear: string): string {
  const [y, m] = monthYear.split('-').map(Number);
  if (!y || !m) return monthYear;
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function shiftMonth(monthYear: string, delta: number): string {
  const [y, m] = monthYear.split('-').map(Number);
  if (!y || !m) return monthYear;
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
