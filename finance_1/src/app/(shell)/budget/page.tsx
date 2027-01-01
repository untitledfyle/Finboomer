"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Copy,
  Trash2,
  Plus,
  Pencil,
} from "lucide-react";
import { useStore } from "@/components/providers/store-provider";
import { useToast } from "@/components/providers/toast-provider";
import { MoneyTabs } from "@/components/layout/money-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { MoneyText } from "@/components/ui/money-text";
import { CategoryBadgeIcon } from "@/components/ui/category-icon";
import { convertCurrency, formatMonthLabel, shiftMonth } from "@/lib/formatters";
import { cn, currentMonthKey } from "@/lib/utils";

export default function BudgetPage() {
  const {
    state,
    allState,
    members,
    activeProfileId,
    writeProfileId,
    saveMonthBudget,
    clearMonthBudget,
    addCategory,
  } = useStore();
  const { toast } = useToast();
  const baseCurrency = state.user.baseCurrency;

  const [monthYear, setMonthYear] = useState<string>(currentMonthKey());
  // Each profile has its own budget. With "All" selected this is the default profile's, the
  // same one that gets edited, rather than every profile's rows mixed together.
  const defaultMemberId = members.find((m) => m.isDefault)?.id ?? members[0]!.id;
  const budgets = useMemo(
    () =>
      allState.budgets.filter((b) => (b.profileId ?? defaultMemberId) === writeProfileId),
    [allState.budgets, defaultMemberId, writeProfileId]
  );
  const savedForMonth = useMemo(
    () => budgets.filter((b) => b.monthYear === monthYear),
    [budgets, monthYear]
  );

  const [editMode, setEditMode] = useState<boolean>(savedForMonth.length === 0);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [showAddPills, setShowAddPills] = useState<boolean>(true);
  const [newCatModal, setNewCatModal] = useState(false);
  const [newCatName, setNewCatName] = useState("");

  const resetDraft = useCallback(() => {
    const map: Record<string, string> = {};
    for (const item of savedForMonth) {
      map[item.categoryId] = String(item.plannedAmount);
    }
    setDraft(map);
    setEditMode(savedForMonth.length === 0);
  }, [savedForMonth]);

  useEffect(() => resetDraft(), [monthYear, resetDraft]);

  const expenseCategories = useMemo(
    () => state.categories.filter((c) => c.type === "expense"),
    [state.categories]
  );

  const catMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );

  const spentByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tx of state.transactions) {
      if (tx.type !== "expense" || !tx.date.startsWith(monthYear) || !tx.categoryId) {
        continue;
      }
      if (activeProfileId === "all" && tx.isInternalTransfer) continue;
      const amt = convertCurrency(tx.amount, tx.currency, baseCurrency, state.exchangeRates);
      map[tx.categoryId] = (map[tx.categoryId] ?? 0) + amt;
    }
    return map;
  }, [state.transactions, state.exchangeRates, activeProfileId, monthYear, baseCurrency]);

  const selectedCatIds = Object.keys(draft);
  const remainingCategories = expenseCategories.filter(
    (c) => !selectedCatIds.includes(c.id)
  );

  const totalPlannedDraft = useMemo(
    () => selectedCatIds.reduce((sum, id) => sum + (Number(draft[id]) || 0), 0),
    [selectedCatIds, draft]
  );

  const totalPlannedSaved = useMemo(
    () => savedForMonth.reduce((sum, b) => sum + b.plannedAmount, 0),
    [savedForMonth]
  );

  const totalSpentForPlanned = useMemo(
    () =>
      savedForMonth.reduce(
        (sum, b) => sum + (spentByCategory[b.categoryId] ?? 0),
        0
      ),
    [savedForMonth, spentByCategory]
  );

  const handleAutoSuggest = () => {
    const past3 = [1, 2, 3].map((d) => shiftMonth(monthYear, -d));
    const totals: Record<string, number> = {};
    let txCount = 0;
    for (const tx of state.transactions) {
      if (tx.type !== "expense" || !tx.categoryId) continue;
      const m = tx.date.slice(0, 7);
      if (!past3.includes(m)) continue;
      if (activeProfileId === "all" && tx.isInternalTransfer) continue;
      txCount++;
      totals[tx.categoryId] =
        (totals[tx.categoryId] ?? 0) +
        convertCurrency(tx.amount, tx.currency, baseCurrency, state.exchangeRates);
    }
    if (txCount === 0) {
      toast({
        title: "Not enough recent expense history to suggest amounts.",
        description: "Add some transactions first or pick categories manually.",
        variant: "warning",
      });
      return;
    }
    const next: Record<string, string> = {};
    for (const [catId, total] of Object.entries(totals)) {
      const avg = Math.round(total / past3.length / 50) * 50;
      if (avg > 0) next[catId] = String(avg);
    }
    setDraft(next);
    toast({ title: "Suggested from recent spending", variant: "success" });
  };

  const handleCopyLastMonth = () => {
    const prevMonth = shiftMonth(monthYear, -1);
    const prevItems = budgets.filter((b) => b.monthYear === prevMonth);
    if (prevItems.length === 0) {
      toast({
        title: `No budget found for ${formatMonthLabel(prevMonth)}`,
        variant: "info",
      });
      return;
    }
    const next: Record<string, string> = {};
    for (const item of prevItems) {
      next[item.categoryId] = String(item.plannedAmount);
    }
    setDraft(next);
    toast({ title: "Copied from last month", variant: "success" });
  };

  const handleSave = () => {
    const items = Object.entries(draft)
      .map(([categoryId, val]) => ({
        categoryId,
        plannedAmount: Number(val) || 0,
      }))
      .filter((i) => i.plannedAmount > 0);
    if (items.length === 0) {
      if (savedForMonth.length > 0) {
        clearMonthBudget(monthYear);
      } else {
        toast({ title: "Enter an amount for at least one category", variant: "danger" });
      }
      return;
    }
    saveMonthBudget(monthYear, items);
    setEditMode(false);
  };

  const handleCreateCategory = () => {
    if (!newCatName.trim()) return;
    const created = addCategory({
      name: newCatName.trim(),
      type: "expense",
      icon: "Tag",
      color: "#1e6f43",
      excludedFromTotals: false,
    });
    setDraft((prev) => ({ ...prev, [created.id]: prev[created.id] ?? "" }));
    setNewCatName("");
    setNewCatModal(false);
  };

  // Day D of M calculation
  const [yNum, mNum] = monthYear.split("-").map(Number);
  const daysInMonth = yNum && mNum ? new Date(yNum, mNum, 0).getDate() : 30;
  const now = new Date();
  const isThisMonth = monthYear === currentMonthKey();
  const dayOfMonth = isThisMonth ? Math.min(now.getDate(), daysInMonth) : daysInMonth;

  const overallPct =
    totalPlannedSaved > 0 ? (totalSpentForPlanned / totalPlannedSaved) * 100 : 0;
  const remainingAmt = totalPlannedSaved - totalSpentForPlanned;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Budget</h1>
          <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
            Plan your month, then watch how it goes
          </p>
        </div>

        {/* Month Navigator */}
        <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-1 py-0.5 self-start sm:self-auto">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Previous month"
            onClick={() => setMonthYear((m) => shiftMonth(m, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="px-3 text-sm font-semibold whitespace-nowrap">
            {formatMonthLabel(monthYear)}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Next month"
            onClick={() => setMonthYear((m) => shiftMonth(m, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <MoneyTabs />

      {editMode ? (
        <Card className="p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="soft" size="sm" onClick={handleAutoSuggest}>
              <Sparkles className="h-3.5 w-3.5" />
              Auto-suggest
            </Button>
            <Button variant="secondary" size="sm" onClick={handleCopyLastMonth}>
              <Copy className="h-3.5 w-3.5" />
              Copy from last month
            </Button>
          </div>

          {/* Planned rows */}
          <div className="space-y-2.5">
            {selectedCatIds.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border-strong)] p-6 text-center text-sm text-[var(--muted-foreground)]">
                Pick categories below to start building your {formatMonthLabel(monthYear)} budget.
              </div>
            ) : (
              selectedCatIds.map((catId) => {
                const cat = catMap.get(catId);
                if (!cat) return null;
                return (
                  <div
                    key={catId}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CategoryBadgeIcon icon={cat.icon} color={cat.color} size="sm" />
                      <span className="text-sm font-medium truncate">{cat.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="relative flex items-center">
                        <span className="pointer-events-none absolute left-2.5 text-xs text-[var(--subtle-foreground)]">
                          {baseCurrency}
                        </span>
                        <Input
                          type="number"
                          min={0}
                          step="any"
                          value={draft[catId] ?? ""}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              [catId]: e.target.value,
                            }))
                          }
                          className="w-36 pl-12 text-right tabular-nums h-9"
                          placeholder="0"
                        />
                      </div>
                      <Button
                        variant="danger-ghost"
                        size="icon-sm"
                        aria-label={`Remove ${cat.name}`}
                        onClick={() =>
                          setDraft((prev) => {
                            const next = { ...prev };
                            delete next[catId];
                            return next;
                          })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* + Add categories pill selector */}
          <div className="space-y-3 border-t border-[var(--border)] pt-4">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowAddPills((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary)] hover:underline cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add categories
              </button>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setNewCatModal(true)}
                  className="font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                >
                  + New category
                </button>
                <Link
                  href="/money/settings"
                  className="font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                >
                  Manage categories
                </Link>
              </div>
            </div>

            {showAddPills && remainingCategories.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {remainingCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, [cat.id]: "" }))
                    }
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] hover:border-[var(--primary)] hover:bg-[var(--primary-soft)] transition-colors cursor-pointer"
                  >
                    <Plus className="h-3 w-3 text-[var(--muted-foreground)]" />
                    {cat.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Total Row + Footer */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-[var(--border)] pt-4">
            <div className="flex items-baseline gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--subtle-foreground)]">
                Total
              </span>
              <MoneyText
                amount={totalPlannedDraft}
                currency={baseCurrency}
                className="text-lg font-bold"
              />
            </div>

            <div className="flex items-center gap-2">
              {savedForMonth.length > 0 && (
                <Button variant="secondary" onClick={resetDraft}>
                  Cancel
                </Button>
              )}
              <Button onClick={handleSave}>
                {savedForMonth.length > 0 ? "Save changes" : "Save budget"}
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Summary Card */}
          <Card className="p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[var(--muted-foreground)]">
                  Spent this month
                </p>
                <div className="mt-1 flex items-baseline gap-2 flex-wrap">
                  <MoneyText
                    amount={totalSpentForPlanned}
                    currency={baseCurrency}
                    className="text-2xl font-bold"
                  />
                  <span className="text-sm text-[var(--muted-foreground)]">
                    of{" "}
                    <MoneyText
                      amount={totalPlannedSaved}
                      currency={baseCurrency}
                      className="font-medium text-[var(--foreground)]"
                    />
                  </span>
                </div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setEditMode(true)}>
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </Button>
            </div>

            <div className="space-y-2">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    overallPct > 100
                      ? "bg-[var(--danger)]"
                      : overallPct >= 80
                      ? "bg-[var(--warning)]"
                      : "bg-[var(--success)]"
                  )}
                  style={{ width: `${Math.min(100, overallPct)}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted-foreground)]">
                <span className="tabular-nums font-medium">
                  {overallPct.toFixed(0)}% of plan used · Day {dayOfMonth} of {daysInMonth}
                </span>
                <span
                  className={cn(
                    "font-semibold",
                    remainingAmt < 0 ? "text-[var(--danger)]" : "text-[var(--success)]"
                  )}
                >
                  <MoneyText amount={Math.abs(remainingAmt)} currency={baseCurrency} />{" "}
                  {remainingAmt < 0 ? "over plan" : "left in plan"}
                </span>
              </div>
            </div>
          </Card>

          {/* Per-category bars */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {savedForMonth.map((b) => {
              const cat = catMap.get(b.categoryId);
              if (!cat) return null;
              const spent = spentByCategory[b.categoryId] ?? 0;
              const pct = b.plannedAmount > 0 ? (spent / b.plannedAmount) * 100 : 0;
              const left = b.plannedAmount - spent;

              return (
                <Card key={b.id} className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CategoryBadgeIcon icon={cat.icon} color={cat.color} size="sm" />
                      <span className="text-sm font-semibold truncate">{cat.name}</span>
                    </div>
                    <span className="text-xs font-medium tabular-nums text-[var(--muted-foreground)]">
                      {pct.toFixed(0)}%
                    </span>
                  </div>

                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        pct > 100
                          ? "bg-[var(--danger)]"
                          : pct >= 80
                          ? "bg-[var(--warning)]"
                          : "bg-[var(--primary)]"
                      )}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span>
                      <MoneyText amount={spent} currency={baseCurrency} className="font-semibold" />{" "}
                      <span className="text-[var(--muted-foreground)]">
                        / <MoneyText amount={b.plannedAmount} currency={baseCurrency} />
                      </span>
                    </span>
                    <span
                      className={cn(
                        "font-medium",
                        left < 0 ? "text-[var(--danger)]" : "text-[var(--muted-foreground)]"
                      )}
                    >
                      <MoneyText amount={Math.abs(left)} currency={baseCurrency} />{" "}
                      {left < 0 ? "over" : "left"}
                    </span>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* New Category Modal */}
      <Modal
        open={newCatModal}
        onClose={() => setNewCatModal(false)}
        title="New expense category"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="bgt-new-cat">Name</Label>
            <Input
              id="bgt-new-cat"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="e.g. Pets"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setNewCatModal(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateCategory}>Add category</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
