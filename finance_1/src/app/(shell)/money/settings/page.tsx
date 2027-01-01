"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { Repeat, Wand2, ChevronRight, Plus, Trash2 } from "lucide-react";
import { useStore } from "@/components/providers/store-provider";
import { useToast } from "@/components/providers/toast-provider";
import { MoneyTabs } from "@/components/layout/money-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select } from "@/components/ui/input";
import { CategoryBadgeIcon } from "@/components/ui/category-icon";
import { cn } from "@/lib/utils";

const COLORS = [
  "#1e6f43",
  "#2b6cb0",
  "#0d9488",
  "#ea580c",
  "#d97706",
  "#dc2626",
  "#7c3aed",
  "#db2777",
];

export default function MoneySettingsPage() {
  const { state, allState, addCategory, updateCategory, deleteCategory } = useStore();
  const { toast } = useToast();

  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState<"expense" | "income">("expense");
  const [newColor, setNewColor] = useState(COLORS[0] ?? "#1e6f43");

  const usageCount = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tx of allState.transactions) {
      if (tx.categoryId) map[tx.categoryId] = (map[tx.categoryId] ?? 0) + 1;
    }
    for (const b of state.budgets) {
      map[b.categoryId] = (map[b.categoryId] ?? 0) + 1;
    }
    return map;
  }, [allState.transactions, allState.budgets]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    addCategory({
      name: newName.trim(),
      type: newType,
      icon: "Tag",
      color: newColor,
      excludedFromTotals: false,
    });
    setNewName("");
    toast({ title: "Category added", variant: "success" });
  };

  const handleDelete = (id: string, name: string) => {
    const count = usageCount[id] ?? 0;
    if (count > 0) {
      toast({
        title: `"${name}" is in use`,
        description: `Referenced by ${count} transaction/budget entries. Reassign them first or exclude it from totals instead.`,
        variant: "warning",
      });
      return;
    }
    deleteCategory(id);
    toast({ title: "Category deleted", variant: "default" });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Money Settings</h1>
        <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
          Automation rules, recurring payments, and category exclusions
        </p>
      </div>

      <MoneyTabs />

      {/* Automation Navigation Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Link href="/money/settings/recurring">
          <Card className="p-5 flex items-center justify-between gap-4 hover:border-[var(--primary)] transition-colors">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)] shrink-0">
                <Repeat className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold">Recurring payments</h2>
                <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                  {state.recurringPayments.length}{" "}
                  {state.recurringPayments.length === 1 ? "template" : "templates"} configured for rent, salary, and subscriptions
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-[var(--muted-foreground)] shrink-0" />
          </Card>
        </Link>

        <Link href="/money/settings/rules">
          <Card className="p-5 flex items-center justify-between gap-4 hover:border-[var(--primary)] transition-colors">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)] shrink-0">
                <Wand2 className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold">Categorisation rules</h2>
                <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                  {state.categorisationRules.length} keyword matchers applied automatically on CSV import
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-[var(--muted-foreground)] shrink-0" />
          </Card>
        </Link>
      </div>

      {/* Add Custom Category */}
      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-semibold">Create custom category</h2>
        <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-4 space-y-1.5">
            <Label htmlFor="cat-new-name">Name</Label>
            <Input
              id="cat-new-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Pets, Gifts"
            />
          </div>
          <div className="sm:col-span-3 space-y-1.5">
            <Label htmlFor="cat-new-type">Type</Label>
            <Select
              id="cat-new-type"
              value={newType}
              onChange={(e) => setNewType(e.target.value as "expense" | "income")}
            >
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </Select>
          </div>
          <div className="sm:col-span-3 space-y-1.5">
            <Label>Color</Label>
            <div className="flex items-center gap-1.5 h-9">
              {COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setNewColor(col)}
                  className={cn(
                    "h-5 w-5 rounded-full cursor-pointer",
                    newColor === col && "ring-2 ring-offset-2 ring-[var(--primary)]"
                  )}
                  style={{ backgroundColor: col }}
                  aria-label={`Color ${col}`}
                />
              ))}
            </div>
          </div>
          <Button type="submit" className="sm:col-span-2">
            <Plus className="h-4 w-4" />
            Add
          </Button>
        </form>
      </Card>

      {/* Categories & Excluded from totals manager */}
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border)]">
          <h2 className="text-sm font-semibold">Categories &amp; Excluded from totals</h2>
          <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
            Excluded categories (e.g. Investment, Credit Card Payment) are omitted from Money Insights expense/income totals.
          </p>
        </div>
        <div className="divide-y divide-[var(--border)]">
          {state.categories.map((cat) => (
            <div
              key={cat.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-[var(--surface-hover)]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <CategoryBadgeIcon icon={cat.icon} color={cat.color} size="sm" />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{cat.name}</span>
                    <Badge variant="neutral" className="text-[10px] capitalize">
                      {cat.type}
                    </Badge>
                    {cat.excludedFromTotals && (
                      <Badge variant="warning" className="text-[10px]">
                        Excluded from totals
                      </Badge>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cat.excludedFromTotals}
                    onChange={(e) =>
                      updateCategory(cat.id, {
                        excludedFromTotals: e.target.checked,
                      })
                    }
                    className="accent-[var(--primary)]"
                  />
                  Exclude from totals
                </label>
                {!cat.isDefault && (
                  <Button
                    variant="danger-ghost"
                    size="icon-sm"
                    aria-label={`Delete ${cat.name}`}
                    onClick={() => handleDelete(cat.id, cat.name)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
