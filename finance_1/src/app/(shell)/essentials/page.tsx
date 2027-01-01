"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  HeartPulse,
  PiggyBank,
  Umbrella,
  Check,
} from "lucide-react";
import { useStore } from "@/components/providers/store-provider";
import { useToast } from "@/components/providers/toast-provider";
import { EssentialsTabs } from "@/components/layout/essentials-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/input";
import { MoneyText } from "@/components/ui/money-text";
import { calculateFinancialHealth } from "@/lib/calculations";
import { convertCurrency } from "@/lib/formatters";
import type { FinancialProfile } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function EssentialsPage() {
  const { state, accountBalances, updateFinancialProfile } = useStore();
  const { toast } = useToast();
  const baseCurrency = state.user.baseCurrency;
  const rawProfile = state.financialProfile;
  const storedCurrency = rawProfile.inputCurrency ?? baseCurrency;

  const profile = useMemo(() => {
    if (storedCurrency === baseCurrency) return rawProfile;
    const conv = (n: number) =>
      Math.round(convertCurrency(n, storedCurrency, baseCurrency, state.exchangeRates) * 100) / 100;
    return {
      ...rawProfile,
      monthlyIncome: conv(rawProfile.monthlyIncome),
      monthlyExpense: conv(rawProfile.monthlyExpense),
      monthlySavings: conv(rawProfile.monthlySavings),
      termInsuranceCover: conv(rawProfile.termInsuranceCover),
      healthInsuranceCover: conv(rawProfile.healthInsuranceCover),
    };
  }, [rawProfile, storedCurrency, baseCurrency, state.exchangeRates]);

  const [profileOpen, setProfileOpen] = useState(profile.monthlyExpense <= 0);
  const [coverageOpen, setCoverageOpen] = useState(false);

  const [age, setAge] = useState(String(profile.age || 30));
  const [income, setIncome] = useState(profile.monthlyIncome ? String(profile.monthlyIncome) : "");
  const [expense, setExpense] = useState(profile.monthlyExpense ? String(profile.monthlyExpense) : "");
  const [savings, setSavings] = useState(profile.monthlySavings ? String(profile.monthlySavings) : "");

  useEffect(() => {
    setAge(String(profile.age || 30));
    setIncome(profile.monthlyIncome ? String(profile.monthlyIncome) : "");
    setExpense(profile.monthlyExpense ? String(profile.monthlyExpense) : "");
    setSavings(profile.monthlySavings ? String(profile.monthlySavings) : "");
  }, [profile]);

  const health = useMemo(
    () =>
      calculateFinancialHealth(
        profile,
        state.assets,
        state.liabilities,
        baseCurrency,
        state.accounts,
        accountBalances,
        state.exchangeRates
      ),
    [
      profile,
      state.assets,
      state.liabilities,
      baseCurrency,
      state.accounts,
      accountBalances,
      state.exchangeRates,
    ]
  );

  /** Saves every amount in today's base currency, so they never end up in mixed currencies. */
  const saveProfile = (patch: Partial<FinancialProfile>) =>
    updateFinancialProfile({ ...profile, ...patch, inputCurrency: baseCurrency });

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const inc = Number(income) || 0;
    const exp = Number(expense) || 0;
    const sav = savings !== "" ? Number(savings) : Math.max(0, inc - exp);
    saveProfile({
      age: Number(age) || 30,
      monthlyIncome: inc,
      monthlyExpense: exp,
      monthlySavings: sav,
    });
    toast({ title: "Saved", description: "Financial profile updated", variant: "success" });
    setProfileOpen(false);
  };

  const runwayBarPct = Math.min(100, (health.emergencyRunwayMonths / 12) * 100);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Essentials</h1>
        <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
          Financial health score, runway, savings rate, and protection check
        </p>
      </div>

      <EssentialsTabs />

      {/* Collapsible Financial Profile */}
      <Card className="overflow-hidden">
        <button
          type="button"
          onClick={() => setProfileOpen((v) => !v)}
          className="flex w-full items-center justify-between px-5 py-4 text-left hover:bg-[var(--surface-hover)] cursor-pointer"
        >
          <div>
            <h2 className="text-sm font-semibold">Financial Profile</h2>
            <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
              Used to calculate emergency runway, savings rate, and insurance targets
            </p>
          </div>
          {profileOpen ? (
            <ChevronUp className="h-4 w-4 text-[var(--muted-foreground)]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--muted-foreground)]" />
          )}
        </button>

        {profileOpen && (
          <form
            onSubmit={handleSaveProfile}
            className="border-t border-[var(--border)] px-5 py-4 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="fp-age">Age</Label>
                <Input
                  id="fp-age"
                  type="number"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fp-inc">Monthly Income ({baseCurrency})</Label>
                <Input
                  id="fp-inc"
                  type="number"
                  value={income}
                  onChange={(e) => setIncome(e.target.value)}
                  placeholder="0"
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fp-exp">Monthly Expense ({baseCurrency})</Label>
                <Input
                  id="fp-exp"
                  type="number"
                  value={expense}
                  onChange={(e) => setExpense(e.target.value)}
                  placeholder="0"
                  className="tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="fp-sav">Monthly Savings ({baseCurrency})</Label>
                <Input
                  id="fp-sav"
                  type="number"
                  value={savings}
                  onChange={(e) => setSavings(e.target.value)}
                  placeholder="Auto: Income - Expense"
                  className="tabular-nums"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button type="submit" size="sm">
                <Check className="h-3.5 w-3.5" />
                Save
              </Button>
            </div>
          </form>
        )}
      </Card>

      {/* Overall Health Score */}
      <Card className="p-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--subtle-foreground)]">
            Overall Health Score
          </p>
          {profile.monthlyExpense <= 0 ? (
            <p className="mt-1.5 text-sm text-[var(--muted-foreground)]">
              Enter your monthly expense in the Financial Profile above to calculate your score.
            </p>
          ) : (
            <div className="mt-1.5 flex items-baseline gap-3">
              <span className="text-4xl font-bold tabular-nums">
                {health.score}
                <span className="text-lg font-medium text-[var(--muted-foreground)]">
                  /10
                </span>
              </span>
              <Badge
                variant={
                  health.label === "Healthy" || health.label === "Good"
                    ? "success"
                    : health.label === "Needs Attention"
                    ? "warning"
                    : "danger"
                }
              >
                {health.label}
              </Badge>
            </div>
          )}
        </div>
        <div className="w-full sm:w-64 space-y-1.5">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                health.score >= 7
                  ? "bg-[var(--success)]"
                  : health.score >= 4
                  ? "bg-[var(--warning)]"
                  : "bg-[var(--danger)]"
              )}
              style={{ width: `${(health.score / 10) * 100}%` }}
            />
          </div>
          <p className="text-[11px] text-[var(--muted-foreground)] text-right tabular-nums">
            Emergency · Savings · Term · Health
          </p>
        </div>
      </Card>

      {/* 4 Metric Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* 1. Emergency Fund */}
        <Card className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]">
                <Umbrella className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold">Emergency Fund</h3>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Liquid assets:{" "}
                  <MoneyText
                    amount={health.liquidAssets}
                    currency={baseCurrency}
                    className="font-medium text-[var(--foreground)]"
                  />
                </p>
              </div>
            </div>
            <Badge
              variant={
                health.emergencyStatus === "Healthy"
                  ? "success"
                  : health.emergencyStatus === "Moderate"
                  ? "warning"
                  : "danger"
              }
            >
              {health.emergencyStatus}
            </Badge>
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--subtle-foreground)]">
                Runway
              </span>
              <span className="text-lg font-bold tabular-nums">
                {health.emergencyRunwayMonths.toFixed(1)} months
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  health.emergencyRunwayMonths >= 6
                    ? "bg-[var(--success)]"
                    : health.emergencyRunwayMonths >= 3
                    ? "bg-[var(--warning)]"
                    : "bg-[var(--danger)]"
                )}
                style={{ width: `${runwayBarPct}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-[var(--subtle-foreground)] tabular-nums">
              <span>0m</span>
              <span>3m</span>
              <span>6m</span>
              <span>12m+</span>
            </div>
          </div>
        </Card>

        {/* 2. Savings Rate */}
        <Card className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]">
                <PiggyBank className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold">Savings Rate</h3>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Target: 20%+ of monthly income
                </p>
              </div>
            </div>
            <Badge
              variant={
                health.savingsStatus === "Healthy"
                  ? "success"
                  : health.savingsStatus === "Moderate"
                  ? "warning"
                  : "danger"
              }
            >
              {health.savingsStatus}
            </Badge>
          </div>

          <div className="flex items-end justify-between gap-4">
            <div className="space-y-1 flex-1">
              <Label htmlFor="quick-income">Monthly income ({baseCurrency})</Label>
              <Input
                id="quick-income"
                type="number"
                value={profile.monthlyIncome || ""}
                onChange={(e) =>
                  saveProfile({ monthlyIncome: Number(e.target.value) || 0 })
                }
                placeholder="Enter income"
                className="h-9 tabular-nums"
              />
            </div>
            <div className="text-right">
              <p className="text-[11px] uppercase tracking-wider text-[var(--subtle-foreground)] font-semibold">
                Rate
              </p>
              <p className="text-2xl font-bold tabular-nums">
                {health.savingsRatePct.toFixed(1)}%
              </p>
            </div>
          </div>
        </Card>

        {/* 3. Term Insurance */}
        <Card className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold">Term Insurance</h3>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Protects dependents &amp; liabilities
                </p>
              </div>
            </div>
            <Badge
              variant={
                health.termStatus === "Healthy"
                  ? "success"
                  : health.termStatus === "Underinsured"
                  ? "warning"
                  : "danger"
              }
            >
              {health.termStatus}
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-4 items-end">
            <div className="space-y-1">
              <Label htmlFor="term-cover">Your Cover ({baseCurrency})</Label>
              <Input
                id="term-cover"
                type="number"
                value={profile.termInsuranceCover || ""}
                onChange={(e) =>
                  saveProfile({
                    termInsuranceCover: Number(e.target.value) || 0,
                  })
                }
                placeholder="0"
                className="h-9 tabular-nums"
              />
            </div>
            <div className="text-right">
              <p className="text-[11px] uppercase tracking-wider text-[var(--subtle-foreground)] font-semibold">
                Ideal Cover
              </p>
              <p className="text-lg font-bold">
                <MoneyText amount={health.idealTermCover} currency={baseCurrency} compact />
              </p>
            </div>
          </div>
        </Card>

        {/* 4. Health Insurance */}
        <Card className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]">
                <HeartPulse className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold">Health Insurance</h3>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Recommended: Min{" "}
                  <MoneyText amount={health.healthMinCover} currency={baseCurrency} compact />{" "}
                  · Good{" "}
                  <MoneyText amount={health.healthGoodCover} currency={baseCurrency} compact />
                </p>
              </div>
            </div>
            <Badge
              variant={
                health.healthStatus === "Healthy"
                  ? "success"
                  : health.healthStatus === "Underinsured"
                  ? "warning"
                  : "danger"
              }
            >
              {health.healthStatus}
            </Badge>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="health-deps">Dependents</Label>
              <Input
                id="health-deps"
                type="number"
                min={0}
                value={profile.dependents}
                onChange={(e) =>
                  saveProfile({ dependents: Number(e.target.value) || 0 })
                }
                className="h-9 tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="health-cover">Your Cover ({baseCurrency})</Label>
              <Input
                id="health-cover"
                type="number"
                value={profile.healthInsuranceCover || ""}
                onChange={(e) =>
                  saveProfile({
                    healthInsuranceCover: Number(e.target.value) || 0,
                  })
                }
                placeholder="0"
                className="h-9 tabular-nums"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setCoverageOpen((v) => !v)}
            className="flex w-full items-center justify-between border-t border-[var(--border)] pt-3 text-xs font-medium text-[var(--primary)] hover:underline cursor-pointer"
          >
            <span>Coverage Adequacy Breakdown</span>
            {coverageOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {coverageOpen && (
            <div className="space-y-2 text-xs">
              {[
                { label: "Minimum", amount: health.healthMinCover, tip: "Covers basic single hospitalization" },
                { label: "Good", amount: health.healthGoodCover, tip: "Recommended base family floater" },
                { label: "Ideal", amount: health.healthIdealCover, tip: "Protects against metro tertiary care" },
                { label: "Super top-up", amount: health.healthSuperTopUp, tip: "Low-cost extra buffer above base cover" },
              ].map((tier) => (
                <div
                  key={tier.label}
                  className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2"
                >
                  <div>
                    <p className="font-semibold">{tier.label}</p>
                    <p className="text-[11px] text-[var(--muted-foreground)]">{tier.tip}</p>
                  </div>
                  <MoneyText amount={tier.amount} currency={baseCurrency} compact className="font-bold" />
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
