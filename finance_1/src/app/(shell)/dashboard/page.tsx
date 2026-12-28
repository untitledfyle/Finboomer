"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Database,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  Camera,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { useStore } from "@/components/providers/store-provider";
import { usePrivacy } from "@/components/providers/privacy-provider";
import { MemberAvatar } from "@/components/layout/profile-switcher";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MoneyText } from "@/components/ui/money-text";
import { CategoryBadgeIcon } from "@/components/ui/category-icon";
import { ASSET_CLASSES } from "@/lib/constants";
import { getEffectiveAssetValue } from "@/lib/calculations";
import { convertCurrency, formatCurrency, formatDate } from "@/lib/formatters";
import { currentMonthKey, cn } from "@/lib/utils";

export default function DashboardPage() {
  const {
    state,
    members,
    activeProfileId,
    totalAssets,
    totalLiabilities,
    netWorth,
    loadDemoData,
    takeSnapshot,
  } = useStore();
  const { privacyMode } = usePrivacy();
  const baseCurrency = state.user.baseCurrency;
  const fxRates = state.exchangeRates;
  const ym = currentMonthKey();
  const defaultMemberId = members.find((m) => m.isDefault)?.id ?? members[0]!.id;

  const profileBreakdown = useMemo(() => {
    if (activeProfileId !== "all") return [];
    return members.map((m) => {
      const assets = state.assets
        .filter((a) => (a.profileId ?? defaultMemberId) === m.id)
        .reduce(
          (s, a) =>
            s +
            convertCurrency(
              getEffectiveAssetValue(a),
              a.currency,
              baseCurrency,
              fxRates
            ),
          0
        );
      const liabilities = state.liabilities
        .filter((l) => (l.profileId ?? defaultMemberId) === m.id)
        .reduce(
          (s, l) =>
            s +
            convertCurrency(l.outstandingAmount, l.currency, baseCurrency, fxRates),
          0
        );
      const spend = state.transactions
        .filter(
          (t) =>
            (t.profileId ?? defaultMemberId) === m.id &&
            t.date.startsWith(ym) &&
            t.type === "expense" &&
            !t.isInternalTransfer
        )
        .reduce(
          (s, t) => s + convertCurrency(t.amount, t.currency, baseCurrency, fxRates),
          0
        );
      return { member: m, assets, liabilities, netWorth: assets - liabilities, spend };
    });
  }, [activeProfileId, members, state.assets, state.liabilities, state.transactions, defaultMemberId, ym, baseCurrency, fxRates]);

  const catMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );

  const monthCashFlow = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of state.transactions) {
      if (!tx.date.startsWith(ym)) continue;
      if (
        activeProfileId !== "all" &&
        (tx.profileId ?? defaultMemberId) !== activeProfileId
      ) {
        continue;
      }
      if (activeProfileId === "all" && tx.isInternalTransfer) continue;
      const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
      if (cat?.excludedFromTotals) continue;
      const amt = convertCurrency(tx.amount, tx.currency, baseCurrency, fxRates);
      if (tx.type === "income") income += amt;
      else if (tx.type === "expense") expense += amt;
    }
    const net = income - expense;
    const savingsRate = income > 0 ? Math.max(0, (net / income) * 100) : 0;
    return { income, expense, net, savingsRate };
  }, [state.transactions, ym, activeProfileId, defaultMemberId, catMap, baseCurrency, fxRates]);

  const allocationSegments = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const a of state.assets) {
      const val = convertCurrency(
        getEffectiveAssetValue(a),
        a.currency,
        baseCurrency,
        fxRates
      );
      totals[a.category] = (totals[a.category] ?? 0) + val;
    }
    return ASSET_CLASSES.map((cls) => ({
      ...cls,
      value: totals[cls.id] ?? 0,
      pct: totalAssets > 0 ? ((totals[cls.id] ?? 0) / totalAssets) * 100 : 0,
    })).filter((s) => s.value > 0);
  }, [state.assets, baseCurrency, fxRates, totalAssets]);

  const recentTxs = useMemo(
    () =>
      [...state.transactions]
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 5),
    [state.transactions]
  );

  const unassignedExpenses = useMemo(
    () =>
      state.transactions.filter(
        (t) => t.type === "expense" && !t.accountId && !t.isInternalTransfer
      ).length,
    [state.transactions]
  );

  const steps = [
    {
      label: "Add your main bank account",
      done: state.accounts.length > 0,
      href: "/accounts",
      cta: "Add account",
    },
    {
      label: "Add this month's spending",
      done: state.transactions.length > 0,
      href: "/expenses/new?type=expense",
      cta: "Add expense",
    },
    {
      label: "Add your monthly expense (for runway calculation)",
      done: state.financialProfile.monthlyExpense > 0,
      href: "/essentials",
      cta: "Configure profile",
    },
    {
      label: "Add one investment or savings",
      done: state.assets.length > 0,
      href: "/assets/new",
      cta: "Add asset",
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const [checklistOpen, setChecklistOpen] = useState(doneCount < 4);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Overview</h1>
          <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
            Your complete wealth &amp; cash flow snapshot
          </p>
        </div>
        {!state.seededDemo && state.assets.length === 0 && (
          <Button variant="secondary" onClick={loadDemoData}>
            <Database className="h-4 w-4" />
            Load sample data
          </Button>
        )}
      </div>

      {/* By Profile Strip (shown when All is active) */}
      {activeProfileId === "all" && profileBreakdown.length > 0 && (
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            By Profile
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {profileBreakdown.map((row) => (
              <Card key={row.member.id} className="p-4">
                <div className="flex items-center gap-2.5">
                  <MemberAvatar member={row.member} size="sm" />
                  <p className="truncate text-sm font-semibold">
                    {row.member.name}
                  </p>
                </div>
                <p className="mt-2.5 text-lg font-bold tracking-tight">
                  <MoneyText amount={row.netWorth} currency={baseCurrency} />
                </p>
                <div className="mt-2 grid grid-cols-3 gap-1.5 text-[11px] text-[var(--muted-foreground)]">
                  <div>
                    <span className="block">Assets</span>
                    <span className="font-medium text-[var(--foreground)]">
                      <MoneyText
                        amount={row.assets}
                        currency={baseCurrency}
                        compact
                      />
                    </span>
                  </div>
                  <div>
                    <span className="block">Liab.</span>
                    <span className="font-medium text-[var(--foreground)]">
                      <MoneyText
                        amount={row.liabilities}
                        currency={baseCurrency}
                        compact
                      />
                    </span>
                  </div>
                  <div>
                    <span className="block">Spend</span>
                    <span className="font-medium text-[var(--foreground)]">
                      <MoneyText
                        amount={row.spend}
                        currency={baseCurrency}
                        compact
                      />
                    </span>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* A Few Quick Fixes */}
      {unassignedExpenses > 0 && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-[var(--warning)]/40 bg-[var(--warning-soft)]/40 px-4 py-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--warning)]">
              A few quick fixes
            </p>
            <p className="text-sm font-medium text-[var(--foreground)]">
              Assign {unassignedExpenses}{" "}
              {unassignedExpenses === 1 ? "expense" : "expenses"} to an account
            </p>
          </div>
          <Link
            href="/transactions"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
          >
            Review
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </Card>
      )}

      {/* Onboarding 4-Step Checklist */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 pb-3">
          <div className="flex items-center gap-3">
            <div>
              <CardTitle>Get set up in 4 steps</CardTitle>
              <CardDescription className="mt-1 tabular-nums">
                {doneCount} of 4 done
              </CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/import"
              className="text-xs font-medium text-[var(--primary)] hover:underline hidden sm:inline"
            >
              Import a file →
            </Link>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Toggle setup checklist"
              onClick={() => setChecklistOpen((v) => !v)}
            >
              {checklistOpen ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </Button>
          </div>
        </CardHeader>
        {checklistOpen && (
          <CardContent className="space-y-2.5 pt-0">
            {steps.map((step) => (
              <div
                key={step.label}
                className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] px-4 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {step.done ? (
                    <CheckCircle2 className="h-4 w-4 text-[var(--success)] shrink-0" />
                  ) : (
                    <Circle className="h-4 w-4 text-[var(--subtle-foreground)] shrink-0" />
                  )}
                  <span
                    className={cn(
                      "text-sm font-medium truncate",
                      step.done && "text-[var(--muted-foreground)] line-through"
                    )}
                  >
                    {step.label}
                  </span>
                </div>
                <Link href={step.href}>
                  <Button variant={step.done ? "ghost" : "soft"} size="sm">
                    {step.cta}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            ))}
          </CardContent>
        )}
      </Card>

      {/* Live KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-4">
            <CardDescription>Net Worth</CardDescription>
            <CardTitle className="text-2xl mt-1">
              <MoneyText amount={netWorth} currency={baseCurrency} />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-4">
            <CardDescription>Total Assets</CardDescription>
            <CardTitle className="text-2xl mt-1 text-[var(--success)]">
              <MoneyText amount={totalAssets} currency={baseCurrency} />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-4">
            <CardDescription>Total Liabilities</CardDescription>
            <CardTitle className="text-2xl mt-1 text-[var(--danger)]">
              <MoneyText amount={totalLiabilities} currency={baseCurrency} />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-4">
            <CardDescription>This Month Cash Flow</CardDescription>
            <CardTitle
              className={cn(
                "text-2xl mt-1",
                monthCashFlow.net >= 0
                  ? "text-[var(--success)]"
                  : "text-[var(--danger)]"
              )}
            >
              <MoneyText
                amount={monthCashFlow.net}
                currency={baseCurrency}
                showSign
              />
            </CardTitle>
            <p className="text-xs text-[var(--muted-foreground)] mt-1 tabular-nums">
              Savings rate: {monthCashFlow.savingsRate.toFixed(1)}%
            </p>
          </CardHeader>
        </Card>
      </div>

      {/* Trend & Allocation Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Net Worth Trend</h2>
              <p className="text-xs text-[var(--muted-foreground)]">
                Historical wealth snapshots
              </p>
            </div>
            <Link
              href="/wealth-insights?view=snapshots"
              className="text-xs font-medium text-[var(--primary)] hover:underline"
            >
              View snapshots →
            </Link>
          </div>

          {state.snapshots.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center rounded-lg border border-dashed border-[var(--border-strong)] text-center p-4">
              <TrendingUp className="h-6 w-6 text-[var(--muted-foreground)] mb-2" />
              <p className="text-sm font-medium">No snapshots yet</p>
              <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                Capture today&apos;s balance sheet to start tracking net worth over time.
              </p>
              <Button
                variant="soft"
                size="sm"
                className="mt-3"
                onClick={() => takeSnapshot("Initial snapshot")}
              >
                <Camera className="h-3.5 w-3.5" />
                Take first snapshot
              </Button>
            </div>
          ) : (
            <div className={cn("h-56 w-full", privacyMode && "privacy-blur")}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={state.snapshots}>
                  <defs>
                    <linearGradient id="nwGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="var(--primary)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickFormatter={(v) => String(v).slice(5, 10)}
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
                    formatter={(value) =>
                      formatCurrency(Number(value), baseCurrency)
                    }
                    contentStyle={{
                      backgroundColor: "var(--surface-elevated)",
                      borderColor: "var(--border)",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="netWorth"
                    name="Net Worth"
                    stroke="var(--primary)"
                    strokeWidth={2}
                    fill="url(#nwGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        {/* Compact Allocation Bar */}
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Asset Mix</h2>
              <p className="text-xs text-[var(--muted-foreground)]">
                Current allocation
              </p>
            </div>
            <Link
              href="/allocation"
              className="text-xs font-medium text-[var(--primary)] hover:underline"
            >
              Rebalance →
            </Link>
          </div>

          {allocationSegments.length === 0 ? (
            <p className="text-xs text-[var(--muted-foreground)] py-8 text-center">
              Add assets to see your portfolio allocation.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                {allocationSegments.map((seg) => (
                  <div
                    key={seg.id}
                    style={{ width: `${seg.pct}%`, backgroundColor: seg.color }}
                    title={`${seg.label}: ${seg.pct.toFixed(1)}%`}
                  />
                ))}
              </div>
              <div className="space-y-2.5">
                {allocationSegments.map((seg) => (
                  <div
                    key={seg.id}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="font-medium">{seg.label}</span>
                    </span>
                    <span className="tabular-nums text-[var(--muted-foreground)]">
                      {seg.pct.toFixed(1)}% ·{" "}
                      <MoneyText
                        amount={seg.value}
                        currency={baseCurrency}
                        compact
                        className="text-[var(--foreground)] font-medium"
                      />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Recent Transactions */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Recent Transactions</h2>
            <p className="text-xs text-[var(--muted-foreground)]">
              Latest 5 entries across accounts
            </p>
          </div>
          <Link
            href="/transactions"
            className="text-xs font-medium text-[var(--primary)] hover:underline"
          >
            View all →
          </Link>
        </div>

        {recentTxs.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--muted-foreground)]">
            No transactions recorded yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {recentTxs.map((tx) => {
              const cat = tx.categoryId ? catMap.get(tx.categoryId) : null;
              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {cat ? (
                      <CategoryBadgeIcon icon={cat.icon} color={cat.color} size="sm" />
                    ) : (
                      <CategoryBadgeIcon icon="ArrowLeftRight" color="#2364aa" size="sm" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {tx.description || cat?.name || tx.type}
                      </p>
                      <p className="text-[11px] text-[var(--muted-foreground)] tabular-nums">
                        {formatDate(tx.date, state.user.dateFormat)}
                        {cat ? ` · ${cat.name}` : ""}
                      </p>
                    </div>
                  </div>
                  <MoneyText
                    amount={tx.type === "expense" ? -tx.amount : tx.amount}
                    currency={tx.currency}
                    showSign={tx.type !== "transfer"}
                    className={cn(
                      "text-sm font-semibold whitespace-nowrap",
                      tx.type === "expense"
                        ? "text-[var(--danger)]"
                        : tx.type === "income"
                        ? "text-[var(--success)]"
                        : "text-[var(--info)]"
                    )}
                  />
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
