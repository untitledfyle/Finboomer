"use client";

import { usePrivacy } from "@/components/providers/privacy-provider";
import { formatCurrency } from "@/lib/formatters";
import type { CurrencyCode } from "@/lib/types";
import { cn } from "@/lib/utils";

interface MoneyTextProps {
  amount: number;
  currency?: CurrencyCode;
  compact?: boolean;
  showSign?: boolean;
  maximumFractionDigits?: number;
  className?: string;
  maskAsDots?: boolean;
}

export function MoneyText({
  amount,
  currency = "INR",
  compact = false,
  showSign = false,
  maximumFractionDigits = 0,
  className,
  maskAsDots = false,
}: MoneyTextProps) {
  const { privacyMode } = usePrivacy();
  const formatted = formatCurrency(amount, currency, {
    compact,
    showSign,
    maximumFractionDigits,
  });

  if (privacyMode && maskAsDots) {
    return (
      <span
        className={cn("tabular-nums tracking-wider select-none", className)}
        aria-label="Hidden amount"
      >
        {currency} ••••
      </span>
    );
  }

  return (
    <span
      className={cn(
        "tabular-nums",
        privacyMode && "privacy-blur",
        className
      )}
      aria-label={privacyMode ? "Hidden amount" : undefined}
    >
      {formatted}
    </span>
  );
}
