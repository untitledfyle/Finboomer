"use client";

import React, { Suspense, useState, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Camera,
  Plus,
  Download,
  Trash2,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";
import { useStore } from "@/components/providers/store-provider";
import { usePrivacy } from "@/components/providers/privacy-provider";
import { WealthTabs } from "@/components/layout/wealth-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Input, Label } from "@/components/ui/input";
import { MoneyText } from "@/components/ui/money-text";
import { ASSET_CLASSES, ASSET_PRODUCT_MAP } from "@/lib/constants";
import { getEffectiveAssetValue } from "@/lib/calculations";
import { convertCurrency, formatCurrency, formatDate } from "@/lib/formatters";
import { downloadCSV } from "@/lib/csv-export";
import { useToast } from "@/components/providers/toast-provider";
import { cn, isValidISODate, todayISO } from "@/lib/utils";

function WealthInsightsInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const view = searchParams.get("view") === "snapshots" ? "snapshots" : "investments";

  const { state, takeSnapshot, addPastSnapshot, deleteSnapshot } = useStore();
  const { privacyMode } = usePrivacy();
  const { toast } = useToast();
  const baseCurrency = state.user.baseCurrency;
  const fxRates = state.exchangeRates;

  // Snapshot modal
  const [pastModalOpen, setPastModalOpen] = useState(false);
  const [pastDate, setPastDate] = useState(todayISO());
  const [pastAssets, setPastAssets] = useState("");
  const [pastLiab, setPastLiab] = useState("");
  const [pastNW, setPastNW] = useState("");

  // Toggleable chart series
  const [showNW, setShowNW] = useState(true);
  const [showAssets, setShowAssets] = useState(true);
  const [showLiab, setShowLiab] = useState(true);

  const investmentStats = useMemo(() => {
    let invested = 0;
    let current = 0;
    const byClass: Record<string, number> = {};

    const holdings = state.assets.map((a) => {
      const eff = convertCurrency(
        getEffectiveAssetValue(a),
        a.currency,
        baseCurrency,
        fxRates
      );
      const inv = convertCurrency(a.investedAmount, a.currency, baseCurrency, fxRates);
      invested += inv;
      current += eff;
      byClass[a.category] = (byClass[a.category] ?? 0) + eff;
      return { asset: a, eff, inv, gain: eff - inv, pct: inv > 0 ? ((eff - inv) / inv) * 100 : 0 };
    });

    const classBreakdown = ASSET_CLASSES.map((c) => ({
      name: c.label,
      value: Math.round(byClass[c.id] ?? 0),
      color: c.color,
    })).filter((c) => c.value > 0);

    holdings.sort((a, b) => b.eff - a.eff);
    return {
      invested,
      current,
      gain: current - invested,
      gainPct: invested > 0 ? ((current - invested) / invested) * 100 : 0,
      classBreakdown,
      holdings,
    };
  }, [state.assets, baseCurrency, fxRates]);

  const handleAddPast = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidISODate(pastDate) || pastDate > todayISO()) {
      toast({ title: "Enter a valid date that isn't in the future", variant: "danger" });
      return;
    }
    const assetsNum = Number(pastAssets) || 0;
    const liabNum = Number(pastLiab) || 0;
    const nwNum = pastNW !== "" ? Number(pastNW) : assetsNum - liabNum;
    addPastSnapshot({
      date: pastDate,
      totalAssets: assetsNum,
      totalLiabilities: liabNum,
      netWorth: nwNum,
    });
    setPastModalOpen(false);
    setPastAssets("");
    setPastLiab("");
    setPastNW("");
  };

  const handleExportSnapshots = () => {
    downloadCSV(
      "finboomer-wealth-snapshots.csv",
      ["Date", "Net Worth", "Total Assets", "Total Liabilities", "Currency"],
      state.snapshots.map((s) => [
        s.date,
        s.netWorth,
        s.totalAssets,
        s.totalLiabilities,
        baseCurrency,
      ])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Wealth Insights</h1>
          <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
            Portfolio performance and net worth history
          </p>
        </div>
        {view === "snapshots" && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportSnapshots}
              disabled={state.snapshots.length === 0}
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPastModalOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Past Entry
            </Button>
            <Button size="sm" onClick={() => takeSnapshot("Manual snapshot")}>
              <Camera className="h-3.5 w-3.5" />
              Take New Snapshot
            </Button>
          </div>
        )}
      </div>

      <WealthTabs />

      {/* Sub-tabs */}
      <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
        <button
          type="button"
          onClick={() => router.push("/wealth-insights")}
          className={cn(
            "rounded-md px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer",
            view === "investments"
              ? "bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
              : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
          )}
        >
          Investments
        </button>
        <button
          type="button"
          onClick={() => router.push("/wealth-insights?view=snapshots")}
          className={cn(
            "rounded-md px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer",
            view === "snapshots"
              ? "bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
              : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
          )}
        >
          Snapshots
        </button>
      </div>

      {view === "investments" ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card className="p-5">
              <p className="text-xs font-medium text-[var(--muted-foreground)]">
                Total Invested
              </p>
              <p className="mt-1 text-2xl font-bold">
                <MoneyText amount={investmentStats.invested} currency={baseCurrency} />
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-medium text-[var(--muted-foreground)]">
                Current Value
              </p>
              <p className="mt-1 text-2xl font-bold">
                <MoneyText amount={investmentStats.current} currency={baseCurrency} />
              </p>
            </Card>
            <Card className="p-5">
              <p className="text-xs font-medium text-[var(--muted-foreground)]">
                Total Gain / Loss
              </p>
              <div className="mt-1 flex items-center gap-2 flex-wrap">
                <MoneyText
                  amount={investmentStats.gain}
                  currency={baseCurrency}
                  showSign
                  className={cn(
                    "text-2xl font-bold",
                    investmentStats.gain >= 0
                      ? "text-[var(--success)]"
                      : "text-[var(--danger)]"
                  )}
                />
                {investmentStats.invested > 0 && (
                  <Badge
                    variant={investmentStats.gain >= 0 ? "success" : "danger"}
                    className="tabular-nums"
                  >
                    {investmentStats.gain >= 0 ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : (
                      <TrendingDown className="h-3 w-3" />
                    )}
                    {investmentStats.gainPct >= 0 ? "+" : ""}
                    {investmentStats.gainPct.toFixed(1)}%
                  </Badge>
                )}
              </div>
            </Card>
          </div>

          <Card className="p-5 space-y-4">
            <h2 className="text-sm font-semibold">Breakdown by Asset Class</h2>
            {investmentStats.classBreakdown.length === 0 ? (
              <p className="text-xs text-[var(--muted-foreground)] py-8 text-center">
                No assets added yet.
              </p>
            ) : (
              <div className={cn("h-64 w-full", privacyMode && "privacy-blur")}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={investmentStats.classBreakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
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
                      width={68}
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
                      {investmentStats.classBreakdown.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border)]">
              <h2 className="text-sm font-semibold">Biggest Holdings</h2>
            </div>
            {investmentStats.holdings.length === 0 ? (
              <p className="p-6 text-center text-xs text-[var(--muted-foreground)]">
                Add assets to view your top holdings.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--subtle-foreground)]">
                      <th className="px-5 py-3">Holding</th>
                      <th className="px-5 py-3 text-right">Invested</th>
                      <th className="px-5 py-3 text-right">Current</th>
                      <th className="px-5 py-3 text-right">Gain / Loss</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {investmentStats.holdings.map((h) => (
                      <tr key={h.asset.id} className="hover:bg-[var(--surface-hover)]">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-medium">{h.asset.name}</span>
                            {h.asset.priceProvider === "yahoo" && h.asset.priceSymbol && (
                              <Badge variant="primary" className="text-[10px] px-1.5 py-0">
                                {h.asset.priceSymbol}
                              </Badge>
                            )}
                            {h.asset.priceProvider === "mfapi" && (
                              <Badge variant="primary" className="text-[10px] px-1.5 py-0">
                                AMFI
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-[var(--muted-foreground)]">
                            {ASSET_PRODUCT_MAP[h.asset.productType]?.label ?? h.asset.productType}
                          </p>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <MoneyText amount={h.inv} currency={baseCurrency} />
                        </td>
                        <td className="px-5 py-3 text-right font-semibold">
                          <MoneyText amount={h.eff} currency={baseCurrency} />
                        </td>
                        <td className="px-5 py-3 text-right">
                          <Badge variant={h.gain >= 0 ? "success" : "danger"} className="tabular-nums">
                            {h.pct >= 0 ? "+" : ""}
                            {h.pct.toFixed(1)}%
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : (
        <div className="space-y-5">
          <Card className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold">Historical Net Worth</h2>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setShowNW((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 cursor-pointer",
                    showNW
                      ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                      : "border-[var(--border)] text-[var(--muted-foreground)]"
                  )}
                >
                  <span className="h-2 w-2 rounded-full bg-[var(--primary)]" />
                  Net Worth
                </button>
                <button
                  type="button"
                  onClick={() => setShowAssets((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 cursor-pointer",
                    showAssets
                      ? "border-[var(--info)] bg-[var(--info-soft)] text-[var(--info)]"
                      : "border-[var(--border)] text-[var(--muted-foreground)]"
                  )}
                >
                  <span className="h-2 w-2 rounded-full bg-[var(--info)]" />
                  Assets
                </button>
                <button
                  type="button"
                  onClick={() => setShowLiab((v) => !v)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 cursor-pointer",
                    showLiab
                      ? "border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]"
                      : "border-[var(--border)] text-[var(--muted-foreground)]"
                  )}
                >
                  <span className="h-2 w-2 rounded-full bg-[var(--danger)]" />
                  Liabilities
                </button>
              </div>
            </div>

            {state.snapshots.length === 0 ? (
              <p className="py-12 text-center text-xs text-[var(--muted-foreground)]">
                No snapshots recorded yet. Click &ldquo;Take New Snapshot&rdquo; to log today&apos;s totals.
              </p>
            ) : (
              <div className={cn("h-72 w-full", privacyMode && "privacy-blur")}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={state.snapshots}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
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
                      width={68}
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
                    {showNW && (
                      <Line
                        type="monotone"
                        dataKey="netWorth"
                        name="Net Worth"
                        stroke="var(--primary)"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                    )}
                    {showAssets && (
                      <Line
                        type="monotone"
                        dataKey="totalAssets"
                        name="Assets"
                        stroke="var(--info)"
                        strokeWidth={2}
                        dot={{ r: 2.5 }}
                      />
                    )}
                    {showLiab && (
                      <Line
                        type="monotone"
                        dataKey="totalLiabilities"
                        name="Liabilities"
                        stroke="var(--danger)"
                        strokeWidth={2}
                        dot={{ r: 2.5 }}
                      />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border)]">
              <h2 className="text-sm font-semibold">Snapshot History</h2>
            </div>
            {state.snapshots.length === 0 ? (
              <p className="p-6 text-center text-xs text-[var(--muted-foreground)]">
                Empty history.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--subtle-foreground)]">
                      <th className="px-5 py-3">Date</th>
                      <th className="px-5 py-3 text-right">Net Worth</th>
                      <th className="px-5 py-3 text-right">Assets</th>
                      <th className="px-5 py-3 text-right">Liabilities</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {[...state.snapshots].reverse().map((s) => (
                      <tr key={s.id} className="hover:bg-[var(--surface-hover)]">
                        <td className="px-5 py-3 text-xs tabular-nums">
                          {formatDate(s.date, state.user.dateFormat)}
                        </td>
                        <td className="px-5 py-3 text-right font-bold">
                          <MoneyText amount={s.netWorth} currency={baseCurrency} />
                        </td>
                        <td className="px-5 py-3 text-right text-[var(--success)]">
                          <MoneyText amount={s.totalAssets} currency={baseCurrency} />
                        </td>
                        <td className="px-5 py-3 text-right text-[var(--danger)]">
                          <MoneyText amount={s.totalLiabilities} currency={baseCurrency} />
                        </td>
                        <td className="px-5 py-3 text-right">
                          <Button
                            variant="danger-ghost"
                            size="icon-sm"
                            aria-label="Delete snapshot"
                            onClick={() => deleteSnapshot(s.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      <Modal
        open={pastModalOpen}
        onClose={() => setPastModalOpen(false)}
        title="Add Past Snapshot"
        maxWidth="sm"
      >
        <form onSubmit={handleAddPast} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="snap-date">Date *</Label>
            <Input
              id="snap-date"
              type="date"
              required
              value={pastDate}
              onChange={(e) => setPastDate(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="snap-assets">Total Assets ({baseCurrency})</Label>
            <Input
              id="snap-assets"
              type="number"
              value={pastAssets}
              onChange={(e) => setPastAssets(e.target.value)}
              className="tabular-nums"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="snap-liab">Total Liabilities ({baseCurrency})</Label>
            <Input
              id="snap-liab"
              type="number"
              value={pastLiab}
              onChange={(e) => setPastLiab(e.target.value)}
              className="tabular-nums"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="snap-nw">Net Worth (optional override)</Label>
            <Input
              id="snap-nw"
              type="number"
              value={pastNW}
              onChange={(e) => setPastNW(e.target.value)}
              placeholder="Auto: Assets - Liabilities"
              className="tabular-nums"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setPastModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Add Entry</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function WealthInsightsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-[var(--muted-foreground)]">
          Loading wealth insights...
        </div>
      }
    >
      <WealthInsightsInner />
    </Suspense>
  );
}
