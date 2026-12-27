"use client";

import React, { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useStore } from "@/components/providers/store-provider";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { MoneyText } from "@/components/ui/money-text";
import { formatCurrency } from "@/lib/formatters";
import type { CompoundingFrequency } from "@/lib/types";
import { cn } from "@/lib/utils";

type CalcTab =
  | "sip"
  | "fd"
  | "ppf"
  | "emi"
  | "emergency"
  | "retirement";

const TABS: Array<{ id: CalcTab; label: string }> = [
  { id: "sip", label: "SIP" },
  { id: "fd", label: "FD" },
  { id: "ppf", label: "PPF" },
  { id: "emi", label: "EMI" },
  { id: "emergency", label: "Emergency Fund" },
  { id: "retirement", label: "Retirement Corpus" },
];

const COMPOUND_N: Record<CompoundingFrequency, number> = {
  monthly: 12,
  quarterly: 4,
  half_yearly: 2,
  yearly: 1,
};

function StatTile({
  label,
  amount,
  accent,
}: {
  label: string;
  amount: number;
  accent?: "success" | "info" | "warning";
}) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-4">
      <p className="text-xs font-medium text-[var(--muted-foreground)]">
        {label}
      </p>
      <p
        className={cn(
          "mt-1 text-xl font-bold tracking-tight",
          accent === "success" && "text-[var(--success)]",
          accent === "info" && "text-[var(--info)]",
          accent === "warning" && "text-[var(--warning)]"
        )}
      >
        <MoneyText amount={Math.round(amount)} currency="INR" />
      </p>
    </div>
  );
}

export default function CalculatorsPage() {
  const { state } = useStore();
  const fp = state.financialProfile;

  const [tab, setTab] = useState<CalcTab>("sip");

  // SIP
  const [sipMonthly, setSipMonthly] = useState(15000);
  const [sipRate, setSipRate] = useState(12);
  const [sipYears, setSipYears] = useState(15);
  const [sipStepUp, setSipStepUp] = useState(10);

  // FD
  const [fdPrincipal, setFdPrincipal] = useState(500000);
  const [fdRate, setFdRate] = useState(7.25);
  const [fdYears, setFdYears] = useState(5);
  const [fdFreq, setFdFreq] = useState<CompoundingFrequency>("quarterly");

  // PPF
  const [ppfAnnual, setPpfAnnual] = useState(150000);
  const [ppfRate, setPpfRate] = useState(7.1);
  const [ppfYears, setPpfYears] = useState(15);

  // EMI
  const [emiPrincipal, setEmiPrincipal] = useState(4000000);
  const [emiRate, setEmiRate] = useState(8.75);
  const [emiYears, setEmiYears] = useState(20);

  // Emergency Fund
  const [emMonthlyExp, setEmMonthlyExp] = useState(
    fp.monthlyExpense > 0 ? fp.monthlyExpense : 60000
  );
  const [emMonths, setEmMonths] = useState(6);
  const [emExisting, setEmExisting] = useState(100000);

  // Retirement Corpus
  const [retAge, setRetAge] = useState(fp.age > 0 ? fp.age : 30);
  const [retTargetAge, setRetTargetAge] = useState(55);
  const [retLifeExp, setRetLifeExp] = useState(85);
  const [retMonthlyExp, setRetMonthlyExp] = useState(
    fp.monthlyExpense > 0 ? fp.monthlyExpense : 60000
  );
  const [retInflation, setRetInflation] = useState(6);
  const [retReturn, setRetReturn] = useState(10);

  const sipResult = useMemo(() => {
    const years = Math.max(1, Math.min(50, sipYears));
    const monthlyRate = sipRate / 100 / 12;
    const step = Math.max(0, sipStepUp) / 100;
    let balance = 0;
    let invested = 0;
    let currentMonthly = Math.max(0, sipMonthly);
    const series: Array<{ year: string; invested: number; gain: number }> = [];

    for (let y = 1; y <= years; y++) {
      for (let m = 0; m < 12; m++) {
        invested += currentMonthly;
        balance = (balance + currentMonthly) * (1 + monthlyRate);
      }
      series.push({
        year: `Yr ${y}`,
        invested: Math.round(invested),
        gain: Math.max(0, Math.round(balance - invested)),
      });
      currentMonthly *= 1 + step;
    }
    return { invested, total: balance, gain: balance - invested, series };
  }, [sipMonthly, sipRate, sipYears, sipStepUp]);

  const fdResult = useMemo(() => {
    const n = COMPOUND_N[fdFreq];
    const r = Math.max(0, fdRate) / 100;
    const t = Math.max(0.25, fdYears);
    const maturity = Math.max(0, fdPrincipal) * Math.pow(1 + r / n, n * t);
    return { principal: fdPrincipal, interest: maturity - fdPrincipal, maturity };
  }, [fdPrincipal, fdRate, fdYears, fdFreq]);

  const ppfResult = useMemo(() => {
    const r = Math.max(0, ppfRate) / 100;
    const yrs = Math.max(15, Math.min(50, ppfYears));
    const annual = Math.max(0, Math.min(150000, ppfAnnual));
    let balance = 0;
    for (let y = 0; y < yrs; y++) {
      balance = (balance + annual) * (1 + r);
    }
    const invested = annual * yrs;
    return { invested, interest: balance - invested, maturity: balance };
  }, [ppfAnnual, ppfRate, ppfYears]);

  const emiResult = useMemo(() => {
    const p = Math.max(0, emiPrincipal);
    const n = Math.max(1, Math.round(emiYears * 12));
    const r = Math.max(0, emiRate) / 100 / 12;
    const emi =
      r === 0 ? p / n : (p * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    const totalPayable = emi * n;
    return { emi, totalInterest: totalPayable - p, totalPayable };
  }, [emiPrincipal, emiRate, emiYears]);

  const emergencyResult = useMemo(() => {
    const target = Math.max(0, emMonthlyExp) * Math.max(1, emMonths);
    const gap = Math.max(0, target - Math.max(0, emExisting));
    const pct = target > 0 ? Math.min(100, (emExisting / target) * 100) : 0;
    return { target, gap, pct };
  }, [emMonthlyExp, emMonths, emExisting]);

  const retirementResult = useMemo(() => {
    const yearsToRetire = Math.max(1, retTargetAge - retAge);
    const retireDuration = Math.max(1, retLifeExp - retTargetAge);
    const infl = Math.max(0, retInflation) / 100;
    const postReturn = Math.max(0, retReturn - 2) / 100;
    const annualExpAtRetire =
      Math.max(0, retMonthlyExp) * 12 * Math.pow(1 + infl, yearsToRetire);
    const realRate = (1 + postReturn) / (1 + infl) - 1;
    const corpus =
      Math.abs(realRate) < 0.0001
        ? annualExpAtRetire * retireDuration
        : annualExpAtRetire *
          ((1 - Math.pow(1 + realRate, -retireDuration)) / realRate);
    const mr = Math.max(0.001, retReturn / 100 / 12);
    const months = yearsToRetire * 12;
    const requiredSip =
      (corpus * mr) / (Math.pow(1 + mr, months) - 1);
    return {
      yearsToRetire,
      monthlyExpAtRetire: annualExpAtRetire / 12,
      corpus,
      requiredSip,
    };
  }, [retAge, retTargetAge, retLifeExp, retMonthlyExp, retInflation, retReturn]);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-10">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Calculators</h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          Indian personal finance planners formatted in INR (en-IN).
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer",
              tab === t.id
                ? "bg-[var(--surface)] text-[var(--foreground)] shadow-xs"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* SIP */}
      {tab === "sip" && (
        <Card>
          <CardHeader>
            <CardTitle>SIP Calculator (with optional Step-Up)</CardTitle>
            <CardDescription>
              Project long-term mutual fund wealth with annual top-ups.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
              <div className="flex flex-col gap-1.5">
                <Label>Monthly SIP (₹)</Label>
                <Input
                  type="number"
                  min={500}
                  step={500}
                  value={sipMonthly}
                  onChange={(e) => setSipMonthly(Number(e.target.value) || 0)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Expected Return (% p.a.)</Label>
                <Input
                  type="number"
                  min={1}
                  max={30}
                  step={0.5}
                  value={sipRate}
                  onChange={(e) => setSipRate(Number(e.target.value) || 0)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Tenure (Years)</Label>
                <Input
                  type="number"
                  min={1}
                  max={50}
                  value={sipYears}
                  onChange={(e) => setSipYears(Number(e.target.value) || 1)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Annual Step-Up (%)</Label>
                <Input
                  type="number"
                  min={0}
                  max={50}
                  value={sipStepUp}
                  onChange={(e) => setSipStepUp(Number(e.target.value) || 0)}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <StatTile label="Total Invested" amount={sipResult.invested} />
              <StatTile
                label="Wealth Gained"
                amount={sipResult.gain}
                accent="success"
              />
              <StatTile
                label="Expected Value"
                amount={sipResult.total}
                accent="info"
              />
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={sipResult.series}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="year"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  />
                  <YAxis
                    tickFormatter={(v: number) =>
                      formatCurrency(v, "INR", { compact: true })
                    }
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    width={64}
                  />
                  <Tooltip
                    formatter={(value: number, name: string) => [
                      formatCurrency(value, "INR"),
                      name === "invested" ? "Invested" : "Wealth Gained",
                    ]}
                    contentStyle={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="invested"
                    stackId="1"
                    stroke="var(--alloc-equity)"
                    fill="var(--alloc-equity)"
                    fillOpacity={0.3}
                  />
                  <Area
                    type="monotone"
                    dataKey="gain"
                    stackId="1"
                    stroke="var(--success)"
                    fill="var(--success)"
                    fillOpacity={0.35}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* FD */}
      {tab === "fd" && (
        <Card>
          <CardHeader>
            <CardTitle>Fixed Deposit (FD) Calculator</CardTitle>
            <CardDescription>
              Compute maturity amount with Indian bank compounding options.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
              <div className="flex flex-col gap-1.5">
                <Label>Principal (₹)</Label>
                <Input
                  type="number"
                  min={1000}
                  step={10000}
                  value={fdPrincipal}
                  onChange={(e) => setFdPrincipal(Number(e.target.value) || 0)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Interest Rate (% p.a.)</Label>
                <Input
                  type="number"
                  min={1}
                  max={15}
                  step={0.05}
                  value={fdRate}
                  onChange={(e) => setFdRate(Number(e.target.value) || 0)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Tenure (Years)</Label>
                <Input
                  type="number"
                  min={0.5}
                  max={20}
                  step={0.5}
                  value={fdYears}
                  onChange={(e) => setFdYears(Number(e.target.value) || 1)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Compounding</Label>
                <Select
                  value={fdFreq}
                  onChange={(e) =>
                    setFdFreq(e.target.value as CompoundingFrequency)
                  }
                >
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="half_yearly">Half-Yearly</option>
                  <option value="yearly">Yearly</option>
                </Select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <StatTile label="Principal" amount={fdResult.principal} />
              <StatTile
                label="Total Interest"
                amount={fdResult.interest}
                accent="success"
              />
              <StatTile
                label="Maturity Value"
                amount={fdResult.maturity}
                accent="info"
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* PPF */}
      {tab === "ppf" && (
        <Card>
          <CardHeader>
            <CardTitle>PPF Calculator (15-Year Default)</CardTitle>
            <CardDescription>
              Annual contribution capped at ₹1,50,000 per FY with annual
              compounding.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label>Annual Contribution (max ₹1,50,000)</Label>
                <Input
                  type="number"
                  min={500}
                  max={150000}
                  step={5000}
                  value={ppfAnnual}
                  onChange={(e) =>
                    setPpfAnnual(
                      Math.min(150000, Number(e.target.value) || 0)
                    )
                  }
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Interest Rate (% p.a.)</Label>
                <Input
                  type="number"
                  min={1}
                  max={12}
                  step={0.1}
                  value={ppfRate}
                  onChange={(e) => setPpfRate(Number(e.target.value) || 0)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Tenure (min 15 Years)</Label>
                <Input
                  type="number"
                  min={15}
                  max={50}
                  value={ppfYears}
                  onChange={(e) => setPpfYears(Number(e.target.value) || 15)}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <StatTile label="Total Invested" amount={ppfResult.invested} />
              <StatTile
                label="Interest Earned"
                amount={ppfResult.interest}
                accent="success"
              />
              <StatTile
                label="Maturity Value"
                amount={ppfResult.maturity}
                accent="info"
              />
            </div>
          </CardContent>
        </Card>
      )}

      {/* EMI */}
      {tab === "emi" && (
        <Card>
          <CardHeader>
            <CardTitle>Loan EMI Calculator</CardTitle>
            <CardDescription>
              Calculate monthly repayment and total interest outgo.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label>Loan Principal (₹)</Label>
                <Input
                  type="number"
                  min={10000}
                  step={50000}
                  value={emiPrincipal}
                  onChange={(e) => setEmiPrincipal(Number(e.target.value) || 0)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Interest Rate (% p.a.)</Label>
                <Input
                  type="number"
                  min={1}
                  max={30}
                  step={0.05}
                  value={emiRate}
                  onChange={(e) => setEmiRate(Number(e.target.value) || 0)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Tenure (Years)</Label>
                <Input
                  type="number"
                  min={1}
                  max={40}
                  value={emiYears}
                  onChange={(e) => setEmiYears(Number(e.target.value) || 1)}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <StatTile label="Monthly EMI" amount={emiResult.emi} accent="info" />
              <StatTile
                label="Total Interest"
                amount={emiResult.totalInterest}
                accent="warning"
              />
              <StatTile label="Total Payable" amount={emiResult.totalPayable} />
            </div>
          </CardContent>
        </Card>
      )}

      {/* Emergency Fund */}
      {tab === "emergency" && (
        <Card>
          <CardHeader>
            <CardTitle>Emergency Fund Planner</CardTitle>
            <CardDescription>
              {fp.monthlyExpense > 0
                ? "Pre-filled from your Financial Profile monthly expense."
                : "Target 6–12 months of essential expenses in liquid assets."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label>Monthly Essential Expense (₹)</Label>
                <Input
                  type="number"
                  min={1000}
                  step={5000}
                  value={emMonthlyExp}
                  onChange={(e) => setEmMonthlyExp(Number(e.target.value) || 0)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Months of Cover</Label>
                <Input
                  type="number"
                  min={1}
                  max={24}
                  value={emMonths}
                  onChange={(e) => setEmMonths(Number(e.target.value) || 6)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Existing Liquid Reserve (₹)</Label>
                <Input
                  type="number"
                  min={0}
                  step={10000}
                  value={emExisting}
                  onChange={(e) => setEmExisting(Number(e.target.value) || 0)}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <StatTile
                label="Target Fund"
                amount={emergencyResult.target}
                accent="info"
              />
              <StatTile
                label="Remaining Gap"
                amount={emergencyResult.gap}
                accent={emergencyResult.gap === 0 ? "success" : "warning"}
              />
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-4">
                <p className="text-xs font-medium text-[var(--muted-foreground)]">
                  Funded
                </p>
                <p className="mt-1 text-xl font-bold tracking-tight">
                  {emergencyResult.pct.toFixed(0)}%
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
                  <div
                    className="h-full bg-[var(--success)] transition-all"
                    style={{ width: `${emergencyResult.pct}%` }}
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Retirement Corpus */}
      {tab === "retirement" && (
        <Card>
          <CardHeader>
            <CardTitle>Retirement Corpus Calculator</CardTitle>
            <CardDescription>
              Inflation-adjusted corpus required to sustain expenses through
              retirement.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <Label>Current Age</Label>
                <Input
                  type="number"
                  min={18}
                  max={70}
                  value={retAge}
                  onChange={(e) => setRetAge(Number(e.target.value) || 30)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Retirement Age</Label>
                <Input
                  type="number"
                  min={30}
                  max={80}
                  value={retTargetAge}
                  onChange={(e) => setRetTargetAge(Number(e.target.value) || 55)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Life Expectancy</Label>
                <Input
                  type="number"
                  min={60}
                  max={105}
                  value={retLifeExp}
                  onChange={(e) => setRetLifeExp(Number(e.target.value) || 85)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Current Monthly Expense (₹)</Label>
                <Input
                  type="number"
                  min={5000}
                  step={5000}
                  value={retMonthlyExp}
                  onChange={(e) =>
                    setRetMonthlyExp(Number(e.target.value) || 0)
                  }
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Inflation (% p.a.)</Label>
                <Input
                  type="number"
                  min={1}
                  max={15}
                  step={0.5}
                  value={retInflation}
                  onChange={(e) => setRetInflation(Number(e.target.value) || 0)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Expected Return (% p.a.)</Label>
                <Input
                  type="number"
                  min={4}
                  max={20}
                  step={0.5}
                  value={retReturn}
                  onChange={(e) => setRetReturn(Number(e.target.value) || 0)}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <StatTile
                label={`Monthly Expense at Age ${retTargetAge}`}
                amount={retirementResult.monthlyExpAtRetire}
              />
              <StatTile
                label="Required Corpus"
                amount={retirementResult.corpus}
                accent="info"
              />
              <StatTile
                label="Suggested Monthly SIP"
                amount={retirementResult.requiredSip}
                accent="success"
              />
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
