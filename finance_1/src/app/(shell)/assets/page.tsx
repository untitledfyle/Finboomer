"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import {
  Search,
  LayoutGrid,
  List,
  MoreVertical,
  Plus,
  Layers,
  Upload,
  ArrowUpDown,
  ChevronDown,
  Pencil,
  Trash2,
  Download,
  TrendingUp,
  TrendingDown,
  RefreshCw,
} from "lucide-react";
import { useStore } from "@/components/providers/store-provider";
import { WealthTabs } from "@/components/layout/wealth-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { MoneyText } from "@/components/ui/money-text";
import { ASSET_CLASS_MAP, ASSET_PRODUCT_MAP, CURRENCIES } from "@/lib/constants";
import { getEffectiveAssetValue } from "@/lib/calculations";
import { convertCurrency, formatRelativeTime } from "@/lib/formatters";
import { useToast } from "@/components/providers/toast-provider";
import { downloadCSV } from "@/lib/csv-export";
import { cn } from "@/lib/utils";

export default function AssetsPage() {
  const { state, applyPriceQuotes, deleteAsset } = useStore();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [selectedClass, setSelectedClass] = useState("all");
  const [selectedTag, setSelectedTag] = useState("all");
  const [selectedCurrency, setSelectedCurrency] = useState("all");
  const [sortAsc, setSortAsc] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);

  const handleRefreshPrices = async () => {
    const now = Date.now();
    if (now < cooldownUntil) {
      const waitSec = Math.ceil((cooldownUntil - now) / 1000);
      toast({
        title: "Refresh on cooldown",
        description: `Please wait ${waitSec}s before refreshing prices again.`,
        variant: "info",
      });
      return;
    }
    const items = state.assets
      .filter((a) => {
        if (a.productType === "bank_fd" && a.autoUpdate) return false;
        if (a.priceProvider === "frankfurter_metal" && a.useSpotMetalPrice) return true;
        return Boolean(a.priceSymbol && a.priceProvider && a.priceProvider !== "frankfurter_metal");
      })
      .map((a) => ({
        assetId: a.id,
        symbol:
          a.priceProvider === "frankfurter_metal"
            ? a.metalType === "silver"
              ? "XAG"
              : "XAU"
            : a.priceSymbol!,
        provider: a.priceProvider!,
        purity: a.purity,
      }));
    if (items.length === 0) {
      toast({
        title: "No linked holdings",
        description: "Link a stock, mutual fund, or spot metal asset to enable daily sync.",
        variant: "info",
      });
      return;
    }
    setRefreshing(true);
    try {
      const res = await fetch("/api/prices/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{
            assetId: string;
            price: number;
            currency: string;
            asOf: string;
            ok: boolean;
          }>;
        };
        const updated = applyPriceQuotes(data.results ?? []);
        setCooldownUntil(Date.now() + 5 * 60 * 1000);
        toast({
          title: `${updated} of ${items.length} prices updated`,
          variant: updated > 0 ? "success" : "warning",
        });
      } else {
        throw new Error(`HTTP ${res.status}`);
      }
    } catch {
      toast({
        title: "Could not refresh prices",
        description: "Check your internet connection or try again later.",
        variant: "danger",
      });
    } finally {
      setRefreshing(false);
    }
  };

  const baseCurrency = state.user.baseCurrency;

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const a of state.assets) {
      for (const t of a.tags) set.add(t);
    }
    return Array.from(set).sort();
  }, [state.assets]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.assets
      .filter((a) => {
        if (selectedClass !== "all" && a.category !== selectedClass) return false;
        if (selectedTag !== "all" && !a.tags.includes(selectedTag)) return false;
        if (selectedCurrency !== "all" && a.currency !== selectedCurrency) return false;
        if (q) {
          const prod = ASSET_PRODUCT_MAP[a.productType]?.label ?? "";
          const cls = ASSET_CLASS_MAP[a.category]?.label ?? "";
          const match =
            a.name.toLowerCase().includes(q) ||
            prod.toLowerCase().includes(q) ||
            cls.toLowerCase().includes(q) ||
            (a.ticker?.toLowerCase().includes(q) ?? false);
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const va = convertCurrency(getEffectiveAssetValue(a), a.currency, baseCurrency, state.exchangeRates);
        const vb = convertCurrency(getEffectiveAssetValue(b), b.currency, baseCurrency, state.exchangeRates);
        return sortAsc ? va - vb : vb - va;
      });
  }, [state.assets, search, selectedClass, selectedTag, selectedCurrency, sortAsc, baseCurrency, state.exchangeRates]);

  const totalCurrent = useMemo(
    () =>
      filtered.reduce(
        (sum, a) =>
          sum +
          convertCurrency(
            getEffectiveAssetValue(a),
            a.currency,
            baseCurrency,
            state.exchangeRates
          ),
        0
      ),
    [filtered, baseCurrency]
  );

  const handleExportCSV = () => {
    downloadCSV(
      "finboomer-assets.csv",
      [
        "Name",
        "Asset Class",
        "Product Type",
        "Currency",
        "Quantity",
        "Unit Price",
        "Invested Amount",
        "Current Value",
        "Bought On",
        "Geography",
        "Tags",
        "Notes",
      ],
      filtered.map((a) => [
        a.name,
        ASSET_CLASS_MAP[a.category]?.label ?? a.category,
        ASSET_PRODUCT_MAP[a.productType]?.label ?? a.productType,
        a.currency,
        a.quantity ?? "",
        a.unitPrice ?? "",
        a.investedAmount,
        getEffectiveAssetValue(a),
        a.boughtOn ?? "",
        a.geography ?? "",
        a.tags.join(";"),
        a.notes ?? "",
      ])
    );
    setMenuOpen(false);
  };

  const count = filtered.length;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--foreground)]">
            Assets
          </h1>
          <p className="mt-0.5 text-sm text-[var(--muted-foreground)] tabular-nums">
            {count} {count === 1 ? "asset" : "assets"}
            {state.assets.length > 0 && (
              <>
                {" · "}
                <MoneyText
                  amount={totalCurrent}
                  currency={baseCurrency}
                  className="font-medium text-[var(--foreground)]"
                />
              </>
            )}
            {state.lastPortfolioPriceSyncAt && (
              <span className="ml-2 inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--muted-foreground)]">
                Prices updated {formatRelativeTime(state.lastPortfolioPriceSyncAt)}
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--subtle-foreground)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search..."
              aria-label="Search assets"
              className="h-9 w-full sm:w-52 rounded-lg border border-[var(--input-border)] bg-[var(--input-bg)] pl-9 pr-3 text-sm text-[var(--foreground)] placeholder:text-[var(--subtle-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            />
          </div>

          <div className="flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
            <button
              type="button"
              aria-label="Grid view"
              onClick={() => setViewMode("grid")}
              className={cn(
                "flex h-7 w-8 items-center justify-center rounded-md transition-colors cursor-pointer",
                viewMode === "grid"
                  ? "bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              )}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="List view"
              onClick={() => setViewMode("list")}
              className={cn(
                "flex h-7 w-8 items-center justify-center rounded-md transition-colors cursor-pointer",
                viewMode === "list"
                  ? "bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              )}
            >
              <List className="h-4 w-4" />
            </button>
          </div>

          {/* Overflow Menu */}
          <div className="relative" ref={menuRef}>
            <Button
              variant="secondary"
              size="icon"
              aria-label="More options"
              onClick={() => setMenuOpen((v) => !v)}
            >
              <MoreVertical className="h-4 w-4" />
            </Button>
            {menuOpen && (
              <div className="absolute right-0 top-[calc(100%+6px)] z-40 w-44 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-1.5 shadow-[var(--shadow-popover)]">
                <button
                  type="button"
                  onClick={handleExportCSV}
                  disabled={filtered.length === 0}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--foreground)] hover:bg-[var(--surface-hover)] disabled:opacity-50 cursor-pointer"
                >
                  <Download className="h-4 w-4 text-[var(--muted-foreground)]" />
                  Export CSV
                </button>
                <Link
                  href="/import"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--foreground)] hover:bg-[var(--surface-hover)]"
                >
                  <Upload className="h-4 w-4 text-[var(--muted-foreground)]" />
                  Import CSV
                </Link>
              </div>
            )}
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={handleRefreshPrices}
            disabled={refreshing}
            title="Refresh daily linked prices"
            className="h-9"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
            <span className="hidden sm:inline">Refresh prices</span>
          </Button>

          <Link href="/assets/new">
            <Button>
              <Plus className="h-4 w-4" />
              Add Asset
            </Button>
          </Link>
        </div>
      </div>

      {/* Section Tabs */}
      <WealthTabs />

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_200px_200px_auto]">
        <div className="relative">
          <span className="pointer-events-none absolute -top-2 left-2.5 bg-[var(--background)] px-1 text-[11px] font-medium text-[var(--muted-foreground)]">
            Filter
          </span>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            aria-label="Filter by asset class"
            className="h-11 w-full appearance-none rounded-lg border border-[var(--input-border)] bg-[var(--surface)] px-3.5 pr-9 text-sm text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <option value="all">Asset class, product type or asset name</option>
            <option value="equity">Equity</option>
            <option value="debt">Debt</option>
            <option value="real_estate">Real Estate</option>
            <option value="commodities">Commodities</option>
            <option value="cash">Cash &amp; Savings</option>
            <option value="crypto">Crypto</option>
            <option value="alternatives">Alternatives</option>
            <option value="other">Other</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--subtle-foreground)]" />
        </div>

        <div className="relative">
          <span className="pointer-events-none absolute -top-2 left-2.5 bg-[var(--background)] px-1 text-[11px] font-medium text-[var(--muted-foreground)]">
            Tags
          </span>
          <select
            value={selectedTag}
            onChange={(e) => setSelectedTag(e.target.value)}
            aria-label="Filter by tag"
            className="h-11 w-full appearance-none rounded-lg border border-[var(--input-border)] bg-[var(--surface)] px-3.5 pr-9 text-sm text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <option value="all">Filter by tag</option>
            {allTags.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--subtle-foreground)]" />
        </div>

        <div className="relative">
          <span className="pointer-events-none absolute -top-2 left-2.5 bg-[var(--background)] px-1 text-[11px] font-medium text-[var(--muted-foreground)]">
            Currency
          </span>
          <select
            value={selectedCurrency}
            onChange={(e) => setSelectedCurrency(e.target.value)}
            aria-label="Filter by currency"
            className="h-11 w-full appearance-none rounded-lg border border-[var(--input-border)] bg-[var(--surface)] px-3.5 pr-9 text-sm text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <option value="all">Filter by currency</option>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--subtle-foreground)]" />
        </div>

        <Button
          variant="secondary"
          aria-label="Toggle sort order"
          onClick={() => setSortAsc((v) => !v)}
          className="h-11 w-11 p-0"
          title={sortAsc ? "Value: Low to High" : "Value: High to Low"}
        >
          <ArrowUpDown className="h-4 w-4" />
        </Button>
      </div>

      {/* Empty or Populated */}
      {state.assets.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No assets yet"
          description="Investments, savings, property, gold, crypto. Anything you own counts toward your net worth."
          primaryAction={{
            label: "Add asset",
            href: "/assets/new",
            icon: Plus,
          }}
          secondaryAction={{
            label: "Import from CSV",
            href: "/import",
            icon: Upload,
          }}
        />
      ) : filtered.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium text-[var(--foreground)]">
            No matching assets
          </p>
          <p className="mt-1 text-xs text-[var(--muted-foreground)]">
            Try clearing your search or filter selections.
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-4"
            onClick={() => {
              setSearch("");
              setSelectedClass("all");
              setSelectedTag("all");
              setSelectedCurrency("all");
            }}
          >
            Reset filters
          </Button>
        </Card>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((asset) => {
            const effectiveVal = getEffectiveAssetValue(asset);
            const gain = effectiveVal - asset.investedAmount;
            const gainPct =
              asset.investedAmount > 0 ? (gain / asset.investedAmount) * 100 : 0;
            const clsMeta = ASSET_CLASS_MAP[asset.category];
            const prodMeta = ASSET_PRODUCT_MAP[asset.productType];
            const isAutoFD = asset.productType === "bank_fd" && asset.autoUpdate;

            return (
              <Card
                key={asset.id}
                className="p-5 flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: clsMeta?.color ?? "#64748b" }}
                      />
                      <span className="text-xs font-medium text-[var(--muted-foreground)] truncate">
                        {prodMeta?.label ?? asset.productType}
                      </span>
                      {isAutoFD && (
                        <Badge variant="info" className="text-[10px] px-1.5 py-0">
                          <RefreshCw className="h-2.5 w-2.5" />
                          Auto
                        </Badge>
                      )}
                      {asset.priceProvider === "yahoo" && asset.priceSymbol && (
                        <Badge variant="primary" className="text-[10px] px-1.5 py-0">
                          {asset.priceSymbol} · Daily
                        </Badge>
                      )}
                      {asset.priceProvider === "mfapi" && asset.priceSymbol && (
                        <Badge variant="primary" className="text-[10px] px-1.5 py-0">
                          AMFI · Daily
                        </Badge>
                      )}
                      {asset.priceProvider === "frankfurter_metal" && asset.useSpotMetalPrice && (
                        <Badge variant="warning" className="text-[10px] px-1.5 py-0">
                          {asset.metalType === "silver" ? "XAG" : "XAU"} Spot · Daily
                        </Badge>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-base font-semibold text-[var(--foreground)] truncate">
                      <Link
                        href={`/assets/${asset.id}`}
                        className="hover:text-[var(--primary)] hover:underline cursor-pointer"
                      >
                        {asset.name}
                      </Link>
                    </h3>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <Link href={`/assets/new?edit=${asset.id}`}>
                      <Button variant="ghost" size="icon-sm" aria-label={`Edit ${asset.name}`}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                    <Button
                      variant="danger-ghost"
                      size="icon-sm"
                      aria-label={`Delete ${asset.name}`}
                      onClick={() => deleteAsset(asset.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs text-[var(--muted-foreground)]">
                      Current value
                    </span>
                    <span className="text-xl font-bold text-[var(--foreground)]">
                      <MoneyText amount={effectiveVal} currency={asset.currency} />
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--muted-foreground)]">
                      Invested:{" "}
                      <MoneyText
                        amount={asset.investedAmount}
                        currency={asset.currency}
                        className="text-[var(--foreground)] font-medium"
                      />
                    </span>
                    {asset.investedAmount > 0 && (
                      <Badge variant={gain >= 0 ? "success" : "danger"} className="tabular-nums">
                        {gain >= 0 ? (
                          <TrendingUp className="h-3 w-3" />
                        ) : (
                          <TrendingDown className="h-3 w-3" />
                        )}
                        {gain >= 0 ? "+" : ""}
                        {gainPct.toFixed(1)}%
                      </Badge>
                    )}
                  </div>

                  {asset.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {asset.tags.map((tag) => (
                        <Badge key={tag} variant="neutral" className="text-[10px]">
                          #{tag}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-medium uppercase tracking-wider text-[var(--subtle-foreground)]">
                  <th className="px-4 py-3">Asset</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3 text-right">Invested</th>
                  <th className="px-4 py-3 text-right">Current Value</th>
                  <th className="px-4 py-3 text-right">Gain / Loss</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filtered.map((asset) => {
                  const effectiveVal = getEffectiveAssetValue(asset);
                  const gain = effectiveVal - asset.investedAmount;
                  const gainPct =
                    asset.investedAmount > 0 ? (gain / asset.investedAmount) * 100 : 0;
                  const clsMeta = ASSET_CLASS_MAP[asset.category];
                  const prodMeta = ASSET_PRODUCT_MAP[asset.productType];
                  const isAutoFD = asset.productType === "bank_fd" && asset.autoUpdate;

                  return (
                    <tr key={asset.id} className="hover:bg-[var(--surface-hover)] transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/assets/${asset.id}`}
                            className="font-medium text-[var(--foreground)] hover:text-[var(--primary)] hover:underline cursor-pointer"
                          >
                            {asset.name}
                          </Link>
                          {isAutoFD && (
                            <Badge variant="info" className="text-[10px] px-1.5 py-0">
                              Auto FD
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-[var(--muted-foreground)]">
                          {prodMeta?.label ?? asset.productType}
                          {asset.ticker ? ` · ${asset.ticker}` : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: clsMeta?.color ?? "#64748b" }}
                          />
                          {clsMeta?.label ?? asset.category}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <MoneyText amount={asset.investedAmount} currency={asset.currency} />
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">
                        <MoneyText amount={effectiveVal} currency={asset.currency} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {asset.investedAmount > 0 ? (
                          <Badge variant={gain >= 0 ? "success" : "danger"} className="tabular-nums">
                            {gain >= 0 ? "+" : ""}
                            {gainPct.toFixed(1)}%
                          </Badge>
                        ) : (
                          <span className="text-xs text-[var(--subtle-foreground)]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-0.5">
                          <Link href={`/assets/new?edit=${asset.id}`}>
                            <Button variant="ghost" size="icon-sm" aria-label={`Edit ${asset.name}`}>
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                          <Button
                            variant="danger-ghost"
                            size="icon-sm"
                            aria-label={`Delete ${asset.name}`}
                            onClick={() => deleteAsset(asset.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
