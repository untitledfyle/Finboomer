"use client";

import React, { Suspense, useState, useMemo, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Plus, Trash2, Check, AlertCircle } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { useStore } from "@/components/providers/store-provider";
import { usePrivacy } from "@/components/providers/privacy-provider";
import { useToast } from "@/components/providers/toast-provider";
import { WealthTabs } from "@/components/layout/wealth-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { MoneyText } from "@/components/ui/money-text";
import { ASSET_CLASSES, ASSET_CLASS_MAP } from "@/lib/constants";
import { getEffectiveAssetValue } from "@/lib/calculations";
import { convertCurrency, formatCurrency } from "@/lib/formatters";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import type { AssetClass, SipPlanItem } from "@/lib/types";
import { cn, generateId } from "@/lib/utils";

function AllocationInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const rawTab = searchParams.get("tab");
  const tab = rawTab === "geography" ? "geography" : rawTab === "sip" ? "sip" : "allocation";

  const {
    state,
    wealth,
    totalAssets,
    setAllocationTargets,
    setMonthlySipBudget,
    setSipPlanItems,
  } = useStore();
  const { privacyMode } = usePrivacy();
  const { toast } = useToast();
  const baseCurrency = state.user.baseCurrency;
  const fxRates = state.exchangeRates;

  // Target allocation draft
  const [targetDraft, setTargetDraft] = useState<Record<AssetClass, string>>(() => {
    const init = {} as Record<AssetClass, string>;
    for (const c of ASSET_CLASSES) {
      const found = state.allocationTargets.find((t) => t.assetClass === c.id);
      init[c.id] = found ? String(found.targetPct) : "0";
    }
    return init;
  });

  useEffect(() => {
    const next = {} as Record<AssetClass, string>;
    for (const c of ASSET_CLASSES) {
      const found = state.allocationTargets.find((t) => t.assetClass === c.id);
      next[c.id] = found ? String(found.targetPct) : "0";
    }
    setTargetDraft(next);
  }, [state.allocationTargets]);

  // Money in accounts counts as cash, as it does in the totals
  const actualByClass = wealth.byClass;

  const visibleClasses = useMemo(
    () =>
      ASSET_CLASSES.filter(
        (c) =>
          ["equity", "debt", "real_estate", "commodities", "cash"].includes(c.id) ||
          (actualByClass[c.id] ?? 0) > 0 ||
          Number(targetDraft[c.id] ?? 0) > 0
      ),
    [actualByClass, targetDraft]
  );

  const targetSum = useMemo(
    () =>
      ASSET_CLASSES.reduce((sum, c) => sum + (Number(targetDraft[c.id]) || 0), 0),
    [targetDraft]
  );

  const isTargetValid = Math.abs(targetSum - 100) < 0.01;

  const handleSaveTargets = () => {
    if (!isTargetValid) return;
    setAllocationTargets(
      ASSET_CLASSES.map((c) => ({
        assetClass: c.id,
        targetPct: Number(targetDraft[c.id]) || 0,
      })).filter((t) => t.targetPct > 0)
    );
    toast({ title: "Saved", description: "Target allocation updated", variant: "success" });
  };

  // Geography breakdown
  const geoBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    for (const a of state.assets) {
      const g = a.geography?.trim() || "Unspecified";
      map[g] =
        (map[g] ?? 0) +
        convertCurrency(getEffectiveAssetValue(a), a.currency, baseCurrency, fxRates);
    }
    return Object.entries(map)
      .map(([region, value]) => ({ region, value: Math.round(value) }))
      .sort((a, b) => b.value - a.value);
  }, [state.assets, baseCurrency, fxRates]);

  // SIP Plan state
  const [sipBudgetInput, setSipBudgetInput] = useState(
    state.monthlySipBudget ? String(state.monthlySipBudget) : ""
  );
  const [sipDraft, setSipDraft] = useState<SipPlanItem[]>(state.sipPlanItems);
  const [newSipName, setNewSipName] = useState("");
  const [newSipClass, setNewSipClass] = useState<AssetClass>("equity");
  const [newSipPct, setNewSipPct] = useState("");

  useEffect(() => {
    setSipDraft(state.sipPlanItems);
    setSipBudgetInput(state.monthlySipBudget ? String(state.monthlySipBudget) : "");
  }, [state.sipPlanItems, state.monthlySipBudget]);

  const sipSum = useMemo(
    () => sipDraft.reduce((s, i) => s + (Number(i.targetPct) || 0), 0),
    [sipDraft]
  );
  const sipValid = sipDraft.length === 0 || Math.abs(sipSum - 100) < 0.01;
  const sipBudget = Number(sipBudgetInput) || 0;

  const handleAddSip = () => {
    if (!newSipName.trim()) return;
    setSipDraft((prev) => [
      ...prev,
      {
        id: generateId("sip"),
        instrument: newSipName.trim(),
        assetClass: newSipClass,
        targetPct: Number(newSipPct) || 0,
      },
    ]);
    setNewSipName("");
    setNewSipPct("");
  };

  const handleSaveSip = () => {
    if (!sipValid) return;
    if (sipDraft.length === 0 && sipBudget > 0 && isSupabaseConfigured()) {
      // The cloud keeps the budget together with the plan's instruments
      toast({
        title: "Add at least one instrument",
        description: "The monthly budget is saved as part of the plan.",
        variant: "warning",
      });
      return;
    }
    setMonthlySipBudget(sipBudget);
    setSipPlanItems(sipDraft);
    toast({ title: "Saved", description: "Monthly SIP plan updated", variant: "success" });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Allocation</h1>
        <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
          Balance your portfolio targets, geography, and monthly SIPs
        </p>
      </div>

      <WealthTabs />

      {/* Sub-tabs */}
      <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 overflow-x-auto">
        {(
          [
            { id: "allocation", label: "Asset Allocation", href: "/allocation" },
            { id: "geography", label: "Geography", href: "/allocation?tab=geography" },
            { id: "sip", label: "Monthly SIP Plan", href: "/allocation?tab=sip" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => router.push(item.href)}
            className={cn(
              "rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer",
              tab === item.id
                ? "bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "allocation" && (
        <div className="space-y-5">
          {/* Target stacked horizontal bar */}
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Target Allocation</h2>
                <p className="text-xs text-[var(--muted-foreground)]">
                  Must sum to exactly 100%
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!isTargetValid && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--warning)] tabular-nums">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {targetSum > 100
                      ? `${(targetSum - 100).toFixed(0)}% over`
                      : `${(100 - targetSum).toFixed(0)}% remaining`}
                  </span>
                )}
                <Button size="sm" disabled={!isTargetValid} onClick={handleSaveTargets}>
                  <Check className="h-3.5 w-3.5" />
                  Save targets
                </Button>
              </div>
            </div>

            <div className="flex h-4 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
              {visibleClasses.map((c) => {
                const pct = Math.max(0, Number(targetDraft[c.id]) || 0);
                if (pct === 0) return null;
                return (
                  <div
                    key={c.id}
                    style={{ width: `${Math.min(100, pct)}%`, backgroundColor: c.color }}
                    title={`${c.label}: ${pct}%`}
                  />
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {visibleClasses.map((c) => (
                <div key={c.id} className="space-y-1">
                  <Label className="flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: c.color }}
                    />
                    {c.label}
                  </Label>
                  <div className="relative">
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={targetDraft[c.id] ?? "0"}
                      onChange={(e) =>
                        setTargetDraft((prev) => ({
                          ...prev,
                          [c.id]: e.target.value,
                        }))
                      }
                      className="pr-7 tabular-nums h-9"
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[var(--subtle-foreground)]">
                      %
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Actual vs Target Rebalance Table */}
          <Card className="overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border)]">
              <h2 className="text-sm font-semibold">Actual vs Target Rebalancing</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--subtle-foreground)]">
                    <th className="px-5 py-3">Asset Class</th>
                    <th className="px-5 py-3 text-right">Current</th>
                    <th className="px-5 py-3 text-right">Actual %</th>
                    <th className="px-5 py-3 text-right">Target %</th>
                    <th className="px-5 py-3 text-right">Variance</th>
                    <th className="px-5 py-3 text-right">Suggested Rebalance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {visibleClasses.map((c) => {
                    const actualVal = actualByClass[c.id] ?? 0;
                    const actualPct = totalAssets > 0 ? (actualVal / totalAssets) * 100 : 0;
                    const targetPct = Number(targetDraft[c.id]) || 0;
                    const variance = actualPct - targetPct;
                    const targetVal = (totalAssets * targetPct) / 100;
                    const delta = targetVal - actualVal;

                    return (
                      <tr key={c.id} className="hover:bg-[var(--surface-hover)]">
                        <td className="px-5 py-3">
                          <span className="inline-flex items-center gap-2 font-medium">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: c.color }}
                            />
                            {c.label}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <MoneyText amount={actualVal} currency={baseCurrency} />
                        </td>
                        <td className="px-5 py-3 text-right tabular-nums">
                          {actualPct.toFixed(1)}%
                        </td>
                        <td className="px-5 py-3 text-right tabular-nums">
                          {targetPct.toFixed(1)}%
                        </td>
                        <td
                          className={cn(
                            "px-5 py-3 text-right tabular-nums font-medium",
                            Math.abs(variance) < 1
                              ? "text-[var(--muted-foreground)]"
                              : variance > 0
                              ? "text-[var(--warning)]"
                              : "text-[var(--info)]"
                          )}
                        >
                          {variance >= 0 ? "+" : ""}
                          {variance.toFixed(1)}%
                        </td>
                        <td
                          className={cn(
                            "px-5 py-3 text-right font-semibold",
                            delta > 0 ? "text-[var(--success)]" : delta < 0 ? "text-[var(--danger)]" : ""
                          )}
                        >
                          <MoneyText amount={delta} currency={baseCurrency} showSign />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === "geography" && (
        <div className="space-y-5">
          <Card className="p-5 space-y-4">
            <h2 className="text-sm font-semibold">Exposure by Geography</h2>
            {geoBreakdown.length === 0 ? (
              <p className="py-10 text-center text-xs text-[var(--muted-foreground)]">
                Add assets with geography details to see your regional breakdown.
              </p>
            ) : (
              <div className={cn("h-64 w-full", privacyMode && "privacy-blur")}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={geoBreakdown} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      tickFormatter={(v) =>
                        formatCurrency(Number(v), baseCurrency, { compact: true })
                      }
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="region"
                      width={110}
                      tick={{ fontSize: 12, fill: "var(--foreground)" }}
                      axisLine={false}
                      tickLine={false}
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
                    <Bar dataKey="value" fill="var(--primary)" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "sip" && (
        <Card className="p-5 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="sip-budget">Monthly SIP Budget ({baseCurrency})</Label>
              <Input
                id="sip-budget"
                type="number"
                value={sipBudgetInput}
                onChange={(e) => setSipBudgetInput(e.target.value)}
                placeholder="50000"
                className="w-48 tabular-nums"
              />
            </div>
            <div className="flex items-center gap-3">
              {!sipValid && (
                <span className="text-xs font-medium text-[var(--warning)] tabular-nums">
                  Total: {sipSum.toFixed(0)}% (must equal 100%)
                </span>
              )}
              <Button size="sm" disabled={!sipValid} onClick={handleSaveSip}>
                <Check className="h-3.5 w-3.5" />
                Save SIP plan
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            {sipDraft.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{
                      backgroundColor:
                        ASSET_CLASS_MAP[item.assetClass]?.color ?? "#64748b",
                    }}
                  />
                  <span className="text-sm font-medium truncate">
                    {item.instrument}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="relative w-20">
                    <Input
                      type="number"
                      min={0}
                      max={100}
                      value={item.targetPct}
                      onChange={(e) =>
                        setSipDraft((prev) =>
                          prev.map((s) =>
                            s.id === item.id
                              ? { ...s, targetPct: Number(e.target.value) || 0 }
                              : s
                          )
                        )
                      }
                      className="h-8 pr-6 text-right tabular-nums"
                    />
                    <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-[var(--subtle-foreground)]">
                      %
                    </span>
                  </div>
                  <MoneyText
                    amount={Math.round((sipBudget * item.targetPct) / 100)}
                    currency={baseCurrency}
                    className="w-28 text-right text-sm font-semibold"
                  />
                  <Button
                    variant="danger-ghost"
                    size="icon-sm"
                    onClick={() =>
                      setSipDraft((prev) => prev.filter((s) => s.id !== item.id))
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-3 border-t border-[var(--border)]">
            <Input
              className="sm:col-span-5"
              placeholder="Instrument (e.g. Nifty 50 Index Direct)"
              value={newSipName}
              onChange={(e) => setNewSipName(e.target.value)}
            />
            <Select
              className="sm:col-span-3"
              value={newSipClass}
              onChange={(e) => setNewSipClass(e.target.value as AssetClass)}
            >
              {ASSET_CLASSES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </Select>
            <Input
              className="sm:col-span-2 tabular-nums"
              type="number"
              placeholder="%"
              value={newSipPct}
              onChange={(e) => setNewSipPct(e.target.value)}
            />
            <Button
              type="button"
              variant="soft"
              className="sm:col-span-2"
              onClick={handleAddSip}
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

export default function AllocationPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-[var(--muted-foreground)]">
          Loading allocation...
        </div>
      }
    >
      <AllocationInner />
    </Suspense>
  );
}
