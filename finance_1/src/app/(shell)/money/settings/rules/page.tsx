"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, Trash2, Sparkles } from "lucide-react";
import { useStore } from "@/components/providers/store-provider";
import { useToast } from "@/components/providers/toast-provider";
import { MoneyTabs } from "@/components/layout/money-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select } from "@/components/ui/input";
import { CategoryBadgeIcon } from "@/components/ui/category-icon";
import { matchCategorisationRule } from "@/lib/rules";
import { cn } from "@/lib/utils";

export default function CategorisationRulesPage() {
  const { state, addRule, deleteRule } = useStore();
  const { toast } = useToast();

  const [tab, setTab] = useState<"expense" | "income">("expense");
  const [keywordsText, setKeywordsText] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [testInput, setTestInput] = useState("");

  const catMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );

  const rulesForTab = useMemo(
    () => state.categorisationRules.filter((r) => r.type === tab),
    [state.categorisationRules, tab]
  );

  const testMatch = useMemo(() => {
    if (!testInput.trim()) return null;
    return matchCategorisationRule(testInput, tab, state.categorisationRules);
  }, [testInput, tab, state.categorisationRules]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const keywords = keywordsText
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (keywords.length === 0 || !categoryId) {
      toast({ title: "Enter keywords and pick a category", variant: "danger" });
      return;
    }
    addRule({ type: tab, keywords, categoryId });
    setKeywordsText("");
    toast({ title: "Rule added", variant: "success" });
  };

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/money/settings"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] mb-1"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Money Settings
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">Categorisation Rules</h1>
        <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
          Automatically categorize imported bank descriptions by keyword
        </p>
      </div>

      <MoneyTabs />

      {/* Tabs */}
      <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
        {(["expense", "income"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setTab(t);
              setCategoryId("");
            }}
            className={cn(
              "rounded-md px-4 py-1.5 text-xs font-medium capitalize cursor-pointer",
              tab === t
                ? "bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            )}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Add rule */}
      <Card className="p-5 space-y-4">
        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-6 space-y-1.5">
            <Label htmlFor="rule-kw">Keywords (comma-separated)</Label>
            <Input
              id="rule-kw"
              value={keywordsText}
              onChange={(e) => setKeywordsText(e.target.value)}
              placeholder="swiggy, zomato, netflix"
            />
          </div>
          <div className="sm:col-span-4 space-y-1.5">
            <Label htmlFor="rule-cat">Assign Category</Label>
            <Select
              id="rule-cat"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Choose category</option>
              {state.categories
                .filter((c) => c.type === tab)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </Select>
          </div>
          <Button type="submit" className="sm:col-span-2">
            <Plus className="h-4 w-4" />
            Add rule
          </Button>
        </form>
      </Card>

      {/* Live Tester */}
      <Card className="p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
          Test rule matcher
        </div>
        <Input
          value={testInput}
          onChange={(e) => setTestInput(e.target.value)}
          placeholder="Test description... (e.g. UPI-SWIGGY ORDER 4812)"
        />
        {testInput.trim() && (
          <div className="text-xs">
            {testMatch ? (
              <div className="inline-flex items-center gap-2">
                <span className="text-[var(--muted-foreground)]">Matches:</span>
                {catMap.get(testMatch.categoryId) && (
                  <CategoryBadgeIcon
                    icon={catMap.get(testMatch.categoryId)!.icon}
                    color={catMap.get(testMatch.categoryId)!.color}
                    size="sm"
                  />
                )}
                <span className="font-semibold">
                  {catMap.get(testMatch.categoryId)?.name}
                </span>
              </div>
            ) : (
              <span className="text-[var(--muted-foreground)]">
                No matching rule found for this description.
              </span>
            )}
          </div>
        )}
      </Card>

      {/* Rules list */}
      <Card className="divide-y divide-[var(--border)] overflow-hidden">
        {rulesForTab.length === 0 ? (
          <p className="p-6 text-center text-xs text-[var(--muted-foreground)]">
            No {tab} rules yet.
          </p>
        ) : (
          rulesForTab.map((rule) => {
            const cat = catMap.get(rule.categoryId);
            return (
              <div
                key={rule.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex flex-wrap items-center gap-2">
                  {cat && <CategoryBadgeIcon icon={cat.icon} color={cat.color} size="sm" />}
                  <span className="text-sm font-semibold">{cat?.name ?? "Unknown"}</span>
                  <div className="flex flex-wrap gap-1 ml-1">
                    {rule.keywords.map((kw) => (
                      <Badge key={kw} variant="neutral" className="text-[11px]">
                        {kw}
                      </Badge>
                    ))}
                  </div>
                </div>
                <Button
                  variant="danger-ghost"
                  size="icon-sm"
                  aria-label="Delete rule"
                  onClick={() => deleteRule(rule.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            );
          })
        )}
      </Card>
    </div>
  );
}
