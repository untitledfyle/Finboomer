"use client";

import React, { useState, useMemo } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";
import { useStore } from "@/components/providers/store-provider";
import { usePrivacy } from "@/components/providers/privacy-provider";
import { MoneyTabs } from "@/components/layout/money-tabs";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { MoneyText } from "@/components/ui/money-text";
import { CategoryBadgeIcon } from "@/components/ui/category-icon";
import { convertCurrency, formatCurrency } from "@/lib/formatters";
import { cn, currentMonthKey, isValidISODate, toLocalISODate, todayISO } from "@/lib/utils";

type PeriodKey = "month" | "last_mo" | "3m" | "ytd" | "custom";

function getRangeForPeriod(
  period: PeriodKey,
  customStart: string,
  customEnd: string
): { start: string; end: string; prevStart: string; prevEnd: string } {
  const now = new Date();

  let startDate: Date;
  let endDate: Date = now;
  if (period === "custom") {
    startDate = new Date(`${isValidISODate(customStart) ? customStart : todayISO()}T00:00:00`);
    endDate = new Date(`${isValidISODate(customEnd) ? customEnd : todayISO()}T00:00:00`);
    if (endDate < startDate) [startDate, endDate] = [endDate, startDate];
  } else if (period === "last_mo") {
    startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    endDate = new Date(now.getFullYear(), now.getMonth(), 0);
  } else if (period === "3m") {
    startDate = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  } else if (period === "ytd") {
    startDate = new Date(now.getFullYear(), 0, 1);
  } else {
    startDate = new Date(now.getFullYear(), now.getMonth(), 1);
  }

  // The same number of days, ending the day before this period starts
  const endDay = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());
  const days = Math.round((endDay.getTime() - startDate.getTime()) / 86400000) + 1;
  const dayBefore = (n: number) =>
    new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() - n);

  return {
    start: toLocalISODate(startDate),
    end: toLocalISODate(endDate),
    prevStart: toLocalISODate(dayBefore(Math.max(1, days))),
    prevEnd: toLocalISODate(dayBefore(1)),
  };
}

export default function MoneyInsightsPage() {
  const { state, activeProfileId } = useStore();
  const { privacyMode } = usePrivacy();
  const baseCurrency = state.user.baseCurrency;
  const fxRates = state.exchangeRates;

  const [period, setPeriod] = useState<PeriodKey>("month");
  const [customStart, setCustomStart] = useState(`${currentMonthKey()}-01`);
  const [customEnd, setCustomEnd] = useState(todayISO());
  const [lifetimeOpen, setLifetimeOpen] = useState(false);

  const catMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );

  const range = useMemo(
    () => getRangeForPeriod(period, customStart, customEnd),
    [period, customStart, customEnd]
  );

  const stats = useMemo(() => {
    const compute = (s: string, e: string) => {
      let income = 0;
      let expense = 0;
      let invested = 0;
      const byCategory: Record<string, number> = {};

      for (const tx of state.transactions) {
        if (tx.date < s || tx.date > e) continue;
        // Money moved between two profiles isn't household income or spending
        if (activeProfileId === "all" && tx.isInternalTransfer) continue;
        const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
        const amt = convertCurrency(tx.amount, tx.currency, baseCurrency, fxRates);

        // Signed-in users' default categories have a prefix in front of the id
        if (cat?.id.endsWith("cat_investment")) {
          invested += amt;
        }
        // Strictly honor excludedFromTotals
        if (cat?.excludedFromTotals) continue;

        if (tx.type === "income") {
          income += amt;
        } else if (tx.type === "expense") {
          expense += amt;
          const key = cat ? cat.id : "";
          byCategory[key] = (byCategory[key] ?? 0) + amt;
        }
      }
      return { income, expense, invested, byCategory };
    };

    const current = compute(range.start, range.end);
    const prev = compute(range.prevStart, range.prevEnd);
    const lifetime = compute("0000-01-01", "9999-12-31");

    const pctDelta = (cur: number, old: number) =>
      old > 0 ? ((cur - old) / old) * 100 : null;

    const categoryRows = Object.entries(current.byCategory)
      .map(([id, value]) => ({
        cat: catMap.get(id),
        id,
        name: catMap.get(id)?.name ?? "Uncategorized",
        color: catMap.get(id)?.color ?? "#64748b",
        value: Math.round(value),
        pct: current.expense > 0 ? (value / current.expense) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value);

    const lifetimeSaved = Math.max(0, lifetime.income - lifetime.expense);
    const lifetimeSavingsRate =
      lifetime.income > 0 ? (lifetimeSaved / lifetime.income) * 100 : 0;

    return {
      current,
      incomeDelta: pctDelta(current.income, prev.income),
      expenseDelta: pctDelta(current.expense, prev.expense),
      investedDelta: pctDelta(current.invested, prev.invested),
      categoryRows,
      lifetime: { ...lifetime, saved: lifetimeSaved, savingsRate: lifetimeSavingsRate },
    };
  }, [state.transactions, activeProfileId, range, catMap, baseCurrency, fxRates]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Money Insights</h1>
        <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
          Understand your spending, savings, and excluded transfers
        </p>
      </div>

      <MoneyTabs />

      {/* Period Selector */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 overflow-x-auto">
          {(
            [
              { id: "month", label: "This Month" },
              { id: "last_mo", label: "Last Mo" },
              { id: "3m", label: "3M" },
              { id: "ytd", label: "YTD" },
              { id: "custom", label: "Custom" },
            ] as Array<{ id: PeriodKey; label: string }>
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer",
                period === p.id
                  ? "bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        {period === "custom" && (
          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="h-9 w-36"
            />
            <span className="text-xs text-[var(--muted-foreground)]">to</span>
            <Input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="h-9 w-36"
            />
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-xs font-medium text-[var(--muted-foreground)]">
            Total Income
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--success)]">
            <MoneyText amount={stats.current.income} currency={baseCurrency} />
          </p>
          {stats.incomeDelta !== null && (
            <p className="mt-1 text-xs text-[var(--muted-foreground)] tabular-nums">
              {stats.incomeDelta >= 0 ? "+" : ""}
              {stats.incomeDelta.toFixed(1)}% vs prior period
            </p>
          )}
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-[var(--muted-foreground)]">
            Total Expenses
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--danger)]">
            <MoneyText amount={stats.current.expense} currency={baseCurrency} />
          </p>
          {stats.expenseDelta !== null && (
            <p className="mt-1 text-xs text-[var(--muted-foreground)] tabular-nums">
              {stats.expenseDelta >= 0 ? "+" : ""}
              {stats.expenseDelta.toFixed(1)}% vs prior period
            </p>
          )}
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-[var(--muted-foreground)]">
            Total Invested
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--primary)]">
            <MoneyText amount={stats.current.invested} currency={baseCurrency} />
          </p>
          <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">
            Excluded from expense totals
          </p>
        </Card>
      </div>

      {/* Category Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-semibold">Spending by Category</h2>
          {stats.categoryRows.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--muted-foreground)]">
              No counted expenses in this period.
            </p>
          ) : (
            <div className={cn("h-64 w-full", privacyMode && "privacy-blur")}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.categoryRows.slice(0, 7)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickFormatter={(v) =>
                      formatCurrency(Number(v), baseCurrency, { compact: true })
                    }
                    axisLine={false}
                    tickLine={false}
                    width={64}
                  />
                  <Tooltip
                    formatter={(val) => formatCurrency(Number(val), baseCurrency)}
                    contentStyle={{
                      backgroundColor: "var(--surface-elevated)",
                      borderColor: "var(--border)",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {stats.categoryRows.slice(0, 7).map((row) => (
                      <Cell key={row.id} fill={row.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-sm font-semibold">Top Categories</h2>
          {stats.categoryRows.length === 0 ? (
            <p className="py-10 text-center text-xs text-[var(--muted-foreground)]">
              Nothing to rank yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {stats.categoryRows.map((row) => (
                <div key={row.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2 min-w-0">
                      {row.cat && (
                        <CategoryBadgeIcon
                          icon={row.cat.icon}
                          color={row.cat.color}
                          size="sm"
                        />
                      )}
                      <span className="font-medium truncate">{row.name}</span>
                    </span>
                    <span className="tabular-nums shrink-0">
                      <MoneyText
                        amount={row.value}
                        currency={baseCurrency}
                        className="font-semibold"
                      />{" "}
                      <span className="text-[var(--muted-foreground)]">
                        ({row.pct.toFixed(0)}%)
                      </span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${row.pct}%`, backgroundColor: row.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Collapsible Lifetime Totals Accordion */}
      <Card className="overflow-hidden">
        <button
          type="button"
          onClick={() => setLifetimeOpen((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-4 text-left hover:bg-[var(--surface-hover)] cursor-pointer"
        >
          <span className="text-sm font-semibold">Lifetime totals</span>
          {lifetimeOpen ? (
            <ChevronUp className="h-4 w-4 text-[var(--muted-foreground)]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--muted-foreground)]" />
          )}
        </button>
        {lifetimeOpen && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-[var(--border)] px-5 py-4">
            <div>
              <p className="text-xs text-[var(--muted-foreground)]">Income</p>
              <p className="mt-0.5 text-base font-bold text-[var(--success)]">
                <MoneyText amount={stats.lifetime.income} currency={baseCurrency} />
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--muted-foreground)]">Expenses</p>
              <p className="mt-0.5 text-base font-bold text-[var(--danger)]">
                <MoneyText amount={stats.lifetime.expense} currency={baseCurrency} />
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--muted-foreground)]">Invested</p>
              <p className="mt-0.5 text-base font-bold text-[var(--primary)]">
                <MoneyText amount={stats.lifetime.invested} currency={baseCurrency} />
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--muted-foreground)]">Saved</p>
              <p className="mt-0.5 text-base font-bold">
                <MoneyText amount={stats.lifetime.saved} currency={baseCurrency} />
              </p>
              <p className="text-[11px] text-[var(--muted-foreground)] tabular-nums">
                {stats.lifetime.savingsRate.toFixed(1)}% rate
              </p>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
