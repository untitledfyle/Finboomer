"use client";

import React, { useState, useMemo } from "react";
import {
  Target,
  Plus,
  Download,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useStore } from "@/components/providers/store-provider";
import { useToast } from "@/components/providers/toast-provider";
import { EssentialsTabs } from "@/components/layout/essentials-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { MoneyText } from "@/components/ui/money-text";
import { CURRENCIES, GOAL_TEMPLATES } from "@/lib/constants";
import { getEffectiveAssetValue } from "@/lib/calculations";
import { convertCurrency, formatDate } from "@/lib/formatters";
import { downloadCSV } from "@/lib/csv-export";
import type { CurrencyCode, Goal, GoalTemplate } from "@/lib/types";
import { addMonthsISO, isValidISODate, todayISO } from "@/lib/utils";

function defaultDateYearsAhead(years: number): string {
  return addMonthsISO(todayISO(), years * 12);
}

/** The templates are in rupees. Other currencies get a rounded equivalent. */
function templateAmount(
  amountINR: number,
  currency: CurrencyCode,
  fxRates: Record<string, number>
): string {
  if (currency === "INR") return String(amountINR);
  return String(Number(convertCurrency(amountINR, "INR", currency, fxRates).toPrecision(2)));
}

export default function GoalsPage() {
  const { state, allState, accountBalances, addGoal, updateGoal, deleteGoal } = useStore();
  const { toast } = useToast();
  const baseCurrency = state.user.baseCurrency;
  const fxRates = state.exchangeRates;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [showMore, setShowMore] = useState(false);

  const [template, setTemplate] = useState<GoalTemplate>("retirement_corpus");
  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>("INR");
  const [inflationAdjusted, setInflationAdjusted] = useState(false);
  const [inflationRate, setInflationRate] = useState("6");
  const [targetDate, setTargetDate] = useState(defaultDateYearsAhead(10));
  const [trackedAssetIds, setTrackedAssetIds] = useState<string[]>([]);
  const [trackedAccountIds, setTrackedAccountIds] = useState<string[]>([]);
  const [notes, setNotes] = useState("");

  const openNew = () => {
    setEditing(null);
    setTemplate("retirement_corpus");
    setName("Retirement Corpus");
    setTargetAmount(templateAmount(50_000_000, baseCurrency, fxRates));
    setCurrency(baseCurrency);
    setInflationAdjusted(false);
    setInflationRate("6");
    setTargetDate(defaultDateYearsAhead(10));
    setTrackedAssetIds([]);
    setTrackedAccountIds([]);
    setNotes("");
    setShowMore(false);
    setModalOpen(true);
  };

  const openEdit = (g: Goal) => {
    setEditing(g);
    setTemplate(g.template);
    setName(g.name);
    setTargetAmount(String(g.targetAmount));
    setCurrency(g.currency);
    setInflationAdjusted(g.inflationAdjusted);
    setInflationRate(String(g.inflationRate ?? 6));
    setTargetDate(g.targetDate);
    setTrackedAssetIds(g.trackedAssetIds);
    setTrackedAccountIds(g.trackedAccountIds ?? []);
    setNotes(g.notes ?? "");
    setShowMore(Boolean(g.trackedAssetIds.length || g.trackedAccountIds?.length || g.notes));
    setModalOpen(true);
  };

  const handleSelectTemplate = (t: GoalTemplate) => {
    setTemplate(t);
    const preset = GOAL_TEMPLATES.find((p) => p.template === t);
    if (preset && t !== "custom") {
      setName(preset.label);
      setTargetAmount(templateAmount(preset.defaultAmount, currency, fxRates));
      setTargetDate(defaultDateYearsAhead(preset.yearsAhead));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (!(Number(targetAmount) > 0)) {
      toast({ title: "Enter a target amount greater than 0", variant: "danger" });
      return;
    }
    if (!isValidISODate(targetDate)) {
      toast({ title: "Enter a valid target date", variant: "danger" });
      return;
    }
    const payload: Omit<Goal, "id" | "createdAt"> = {
      template,
      name: name.trim(),
      targetAmount: Number(targetAmount) || 0,
      currency,
      inflationAdjusted,
      inflationRate: inflationAdjusted ? Number(inflationRate) || 6 : undefined,
      targetDate,
      trackedAssetIds,
      trackedAccountIds,
      notes: notes.trim() || undefined,
    };
    if (editing) {
      updateGoal(editing.id, payload);
      toast({ title: "Goal updated", variant: "success" });
    } else {
      addGoal(payload);
      toast({ title: "Goal created", variant: "success" });
    }
    setModalOpen(false);
  };

  const goalStats = useMemo(() => {
    // A goal can track another profile's savings
    const assetMap = new Map(allState.assets.map((a) => [a.id, a]));
    const accountMap = new Map(allState.accounts.map((a) => [a.id, a]));
    return state.goals.map((g) => {
      const fromAccounts = (g.trackedAccountIds ?? []).reduce((sum, id) => {
        const acc = accountMap.get(id);
        if (!acc || acc.type === "credit_card") return sum;
        const balance = Math.max(0, accountBalances[id] ?? 0);
        return sum + convertCurrency(balance, acc.currency, g.currency, fxRates);
      }, 0);
      const saved = g.trackedAssetIds.reduce((sum, id) => {
        const asset = assetMap.get(id);
        if (!asset) return sum;
        return (
          sum +
          convertCurrency(
            getEffectiveAssetValue(asset),
            asset.currency,
            g.currency,
            fxRates
          )
        );
      }, (g.manualSavedAmount ?? 0) + fromAccounts);

      const now = new Date();
      const target = new Date(`${g.targetDate.slice(0, 10)}T00:00:00`);
      const monthsLeft = Math.max(
        1,
        Math.round((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24 * 30.44))
      );
      const yearsLeft = monthsLeft / 12;
      const effectiveTarget = g.inflationAdjusted
        ? Math.round(
            g.targetAmount * Math.pow(1 + (g.inflationRate ?? 6) / 100, yearsLeft)
          )
        : g.targetAmount;
      const remaining = Math.max(0, effectiveTarget - saved);
      const monthlyNeeded = remaining / monthsLeft;
      const pct = effectiveTarget > 0 ? Math.min(100, (saved / effectiveTarget) * 100) : 0;

      return { goal: g, saved, effectiveTarget, monthsLeft, monthlyNeeded, pct };
    });
  }, [state.goals, allState.assets, allState.accounts, accountBalances, fxRates]);

  const trackableAccounts = state.accounts.filter((a) => a.type !== "credit_card");

  const handleExport = () => {
    downloadCSV(
      "finboomer-goals.csv",
      ["Name", "Target Amount", "Effective Target", "Saved", "Currency", "Target Date", "Months Left", "Monthly Needed"],
      goalStats.map((gs) => [
        gs.goal.name,
        gs.goal.targetAmount,
        gs.effectiveTarget,
        Math.round(gs.saved),
        gs.goal.currency,
        gs.goal.targetDate,
        gs.monthsLeft,
        Math.round(gs.monthlyNeeded),
      ])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Goals</h1>
          <p className="mt-0.5 text-sm text-[var(--muted-foreground)] tabular-nums">
            {state.goals.length} active {state.goals.length === 1 ? "goal" : "goals"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={handleExport}
            disabled={state.goals.length === 0}
          >
            <Download className="h-4 w-4" />
            Export
          </Button>
          <Button onClick={openNew}>
            <Plus className="h-4 w-4" />
            New Goal
          </Button>
        </div>
      </div>

      <EssentialsTabs />

      {state.goals.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No goals yet"
          description="Set clear targets for retirement, home down payment, emergency fund, or big milestones."
          primaryAction={{
            label: "New Goal",
            onClick: openNew,
            icon: Plus,
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {goalStats.map(({ goal, saved, effectiveTarget, monthsLeft, monthlyNeeded, pct }) => (
            <Card key={goal.id} className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-semibold">{goal.name}</h3>
                    {goal.inflationAdjusted && (
                      <Badge variant="info" className="text-[10px]">
                        Inflation {goal.inflationRate ?? 6}%
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-[var(--muted-foreground)] mt-0.5 tabular-nums">
                    Target {formatDate(goal.targetDate, state.user.dateFormat)} · {monthsLeft} mo left
                  </p>
                </div>
                <div className="flex items-center gap-0.5">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => openEdit(goal)}
                    aria-label={`Edit ${goal.name}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="danger-ghost"
                    size="icon-sm"
                    onClick={() => deleteGoal(goal.id)}
                    aria-label={`Delete ${goal.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-bold">
                    <MoneyText amount={saved} currency={goal.currency} compact />
                  </span>
                  <span className="text-xs text-[var(--muted-foreground)]">
                    of <MoneyText amount={effectiveTarget} currency={goal.currency} compact /> ({pct.toFixed(0)}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                  <div
                    className="h-full rounded-full bg-[var(--primary)] transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Monthly saving needed:{" "}
                  <MoneyText
                    amount={monthlyNeeded}
                    currency={goal.currency}
                    className="font-semibold text-[var(--foreground)]"
                  />
                </p>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Goal" : "New Goal"}
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Template</Label>
            <div className="flex flex-wrap gap-1.5">
              {GOAL_TEMPLATES.map((t) => (
                <button
                  key={t.template}
                  type="button"
                  onClick={() => handleSelectTemplate(t.template)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium cursor-pointer ${
                    template === t.template
                      ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                      : "border-[var(--border)] text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="goal-name">Goal Name *</Label>
            <Input
              id="goal-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="goal-target">Target Amount *</Label>
              <Input
                id="goal-target"
                type="number"
                required
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                className="tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="goal-curr">Currency</Label>
              <Select
                id="goal-curr"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={inflationAdjusted}
              onChange={(e) => setInflationAdjusted(e.target.checked)}
              className="accent-[var(--primary)]"
            />
            Work out the amount with inflation
          </label>

          {inflationAdjusted && (
            <div className="space-y-1.5">
              <Label htmlFor="goal-inf">Annual inflation rate (%)</Label>
              <Input
                id="goal-inf"
                type="number"
                step="0.1"
                value={inflationRate}
                onChange={(e) => setInflationRate(e.target.value)}
                className="w-32 tabular-nums"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="goal-date">Target Date *</Label>
            <Input
              id="goal-date"
              type="date"
              required
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
            />
          </div>

          <div className="border-t border-[var(--border)] pt-3">
            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-medium text-[var(--primary)] hover:underline cursor-pointer"
            >
              {showMore ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              More options: what to track, notes
            </button>
            {showMore && (
              <div className="mt-3 space-y-3">
                {state.assets.length > 0 && (
                  <div className="space-y-1.5">
                    <Label>Track progress from assets</Label>
                    <div className="max-h-36 overflow-y-auto space-y-1 rounded-lg border border-[var(--border)] p-2">
                      {state.assets.map((a) => (
                        <label
                          key={a.id}
                          className="flex items-center justify-between gap-2 text-xs px-2 py-1 rounded hover:bg-[var(--surface-hover)] cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={trackedAssetIds.includes(a.id)}
                              onChange={(e) =>
                                setTrackedAssetIds((prev) =>
                                  e.target.checked
                                    ? [...prev, a.id]
                                    : prev.filter((id) => id !== a.id)
                                )
                              }
                              className="accent-[var(--primary)]"
                            />
                            {a.name}
                          </span>
                          <MoneyText amount={getEffectiveAssetValue(a)} currency={a.currency} compact />
                        </label>
                      ))}
                    </div>
                  </div>
                )}
                {trackableAccounts.length > 0 && (
                  <div className="space-y-1.5">
                    <Label>Track progress from accounts</Label>
                    <div className="max-h-36 overflow-y-auto space-y-1 rounded-lg border border-[var(--border)] p-2">
                      {trackableAccounts.map((a) => (
                        <label
                          key={a.id}
                          className="flex items-center justify-between gap-2 text-xs px-2 py-1 rounded hover:bg-[var(--surface-hover)] cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={trackedAccountIds.includes(a.id)}
                              onChange={(e) =>
                                setTrackedAccountIds((prev) =>
                                  e.target.checked
                                    ? [...prev, a.id]
                                    : prev.filter((id) => id !== a.id)
                                )
                              }
                              className="accent-[var(--primary)]"
                            />
                            {a.name}
                          </span>
                          <MoneyText amount={accountBalances[a.id] ?? 0} currency={a.currency} compact />
                        </label>
                      ))}
                    </div>
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="goal-notes">Notes</Label>
                  <Textarea
                    id="goal-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Strategy, milestone notes..."
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-3">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? "Save Goal" : "Create Goal"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
