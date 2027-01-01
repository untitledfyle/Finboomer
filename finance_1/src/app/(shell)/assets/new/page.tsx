"use client";

import React, { Suspense, useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Search,
  ChevronDown,
  ChevronUp,
  Plus,
  Check,
  Radio,
} from "lucide-react";
import { useStore } from "@/components/providers/store-provider";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { DynamicIcon } from "@/components/ui/category-icon";
import { AccountModal } from "@/features/accounts/account-modal";
import { MoneyText } from "@/components/ui/money-text";
import {
  ASSET_CLASSES,
  ASSET_PRODUCT_MAP,
  ASSET_PRODUCT_TYPES,
  COMMON_ASSET_TYPES,
  CURRENCIES,
  CURRENCY_MAP,
  GEOGRAPHY_OPTIONS,
} from "@/lib/constants";
import {
  calculateFDAccruedValue,
  calculateTotalInvested,
} from "@/lib/calculations";
import type {
  AssetClass,
  AssetProductType,
  CompoundingFrequency,
  CurrencyCode,
} from "@/lib/types";
import { convertCurrency } from "@/lib/formatters";
import { cn, isValidISODate, todayISO } from "@/lib/utils";

function AssetWizardInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit");
  const { state, addAsset, updateAsset } = useStore();
  const { toast } = useToast();

  const editingAsset = useMemo(
    () => (editId ? state.assets.find((a) => a.id === editId) ?? null : null),
    [editId, state.assets]
  );

  const [step, setStep] = useState<1 | 2>(editingAsset ? 2 : 1);
  const [typeSearch, setTypeSearch] = useState("");
  const [expandedCategory, setExpandedCategory] = useState<AssetClass | null>(null);
  const [selectedType, setSelectedType] = useState<AssetProductType>(
    editingAsset?.productType ?? "direct_stock"
  );

  // Form fields
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>(state.user.baseCurrency);
  const [currentValue, setCurrentValue] = useState("");
  const [accountId, setAccountId] = useState("");
  const [countInMonthly, setCountInMonthly] = useState(true);
  const [showDetails, setShowDetails] = useState(false);
  const [geography, setGeography] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [notes, setNotes] = useState("");

  // Dynamic type-specific fields
  const [ticker, setTicker] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [boughtOn, setBoughtOn] = useState("");
  const [investedManual, setInvestedManual] = useState("");
  // Gold / Silver
  const [metalType, setMetalType] = useState<"gold" | "silver">("gold");
  const [purity, setPurity] = useState<"24K" | "22K" | "18K" | "999">("24K");
  // FD
  const [interestRate, setInterestRate] = useState("");
  const [compounding, setCompounding] = useState<CompoundingFrequency>("quarterly");
  const [maturityDate, setMaturityDate] = useState("");
  const [autoUpdate, setAutoUpdate] = useState(true);
  // EPF/VPF split
  const [showEpfSplit, setShowEpfSplit] = useState(false);
  const [epfEquityPct, setEpfEquityPct] = useState("15");

  // Live price linking
  const [priceSymbol, setPriceSymbol] = useState("");
  const [priceProvider, setPriceProvider] = useState<
    "yahoo" | "mfapi" | "frankfurter_metal" | undefined
  >(undefined);
  const [priceCurrency, setPriceCurrency] = useState<CurrencyCode | undefined>(undefined);
  const [lastUnitPrice, setLastUnitPrice] = useState<number | undefined>(undefined);
  const [useSpotMetalPrice, setUseSpotMetalPrice] = useState(false);
  const [stockScope, setStockScope] = useState<"india" | "all">("india");
  const [mfDirectOnly, setMfDirectOnly] = useState(true);
  const [searchResults, setSearchResults] = useState<
    Array<{
      symbol: string;
      name: string;
      exchange: string;
      quoteType: string;
      plan?: "Direct" | "Regular" | "Other";
    }>
  >([]);
  const [searchingPrice, setSearchingPrice] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [fetchingSpot, setFetchingSpot] = useState(false);

  // Inline create account modal
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  useEffect(() => {
    if (!editingAsset) return;
    setStep(2);
    setSelectedType(editingAsset.productType);
    setName(editingAsset.name);
    setCurrency(editingAsset.currency);
    setCurrentValue(String(editingAsset.currentValue));
    setAccountId(editingAsset.accountId ?? "");
    setCountInMonthly(editingAsset.countInMonthly);
    setGeography(editingAsset.geography ?? "");
    setTagsText(editingAsset.tags.join(", "));
    setNotes(editingAsset.notes ?? "");
    setShowDetails(
      Boolean(editingAsset.geography || editingAsset.tags.length || editingAsset.notes)
    );
    setTicker(editingAsset.ticker ?? "");
    setQuantity(editingAsset.quantity ? String(editingAsset.quantity) : "");
    setUnitPrice(editingAsset.unitPrice ? String(editingAsset.unitPrice) : "");
    setBoughtOn(editingAsset.boughtOn ?? "");
    setInvestedManual(editingAsset.investedAmount ? String(editingAsset.investedAmount) : "");
    setMetalType(editingAsset.metalType ?? "gold");
    setPurity(editingAsset.purity ?? "24K");
    setInterestRate(editingAsset.interestRate ? String(editingAsset.interestRate) : "");
    setCompounding(editingAsset.compounding ?? "quarterly");
    setMaturityDate(editingAsset.maturityDate ?? "");
    setAutoUpdate(editingAsset.autoUpdate ?? false);
    setPriceSymbol(editingAsset.priceSymbol ?? "");
    setPriceProvider(editingAsset.priceProvider);
    setPriceCurrency(editingAsset.priceCurrency);
    setLastUnitPrice(editingAsset.lastUnitPrice);
    setUseSpotMetalPrice(Boolean(editingAsset.useSpotMetalPrice));
  }, [editingAsset]);

  // Debounced live price autocomplete (Stock/ETF via Yahoo, MF via MFapi)
  useEffect(() => {
    const isStock = selectedType === "direct_stock" || selectedType === "etf";
    const isMf = selectedType === "equity_mutual_fund";
    if (!isStock && !isMf) return;
    const q = ticker.trim();
    if (q.length < 2 || priceSymbol === q) {
      setSearchResults([]);
      setSearchError("");
      return;
    }
    const timer = setTimeout(async () => {
      setSearchingPrice(true);
      setSearchError("");
      try {
        const res = await fetch(
          `/api/prices/search?q=${encodeURIComponent(q)}&type=${isMf ? "mf" : "stock"}&scope=${stockScope}`
        );
        const data = (await res.json()) as {
          results?: typeof searchResults;
          error?: string;
        };
        if (data.error) setSearchError(data.error);
        setSearchResults(data.results ?? []);
      } catch {
        setSearchError("Offline or search unavailable — enter value manually.");
        setSearchResults([]);
      } finally {
        setSearchingPrice(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [ticker, selectedType, stockScope, priceSymbol]);

  /** Works out the current value from a live price, in the asset's own currency. */
  const applyLiveValue = (
    price: number | undefined,
    quoted: CurrencyCode | undefined,
    qty: number,
    to: CurrencyCode
  ) => {
    if (!price || !(qty > 0)) return;
    const value = convertCurrency(qty * price, quoted ?? to, to, state.exchangeRates);
    setCurrentValue(String(Math.round(value * 100) / 100));
  };

  const clearPriceLink = () => {
    setPriceSymbol("");
    setPriceProvider(undefined);
    setPriceCurrency(undefined);
    setLastUnitPrice(undefined);
    setUseSpotMetalPrice(false);
    setTicker("");
    setSearchResults([]);
    setSearchError("");
  };

  const handleSelectLiveMatch = async (match: {
    symbol: string;
    name: string;
    exchange: string;
    plan?: "Direct" | "Regular" | "Other";
  }) => {
    const isMf = selectedType === "equity_mutual_fund";
    const provider: "yahoo" | "mfapi" = isMf ? "mfapi" : "yahoo";
    setPriceSymbol(match.symbol);
    setPriceProvider(provider);
    setTicker(match.symbol);
    setSearchResults([]);
    if (!name.trim()) setName(match.name);

    try {
      const res = await fetch("/api/prices/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: [{ assetId: "preview", symbol: match.symbol, provider }],
        }),
      });
      const data = (await res.json()) as {
        results?: Array<{ price: number; currency: string; ok: boolean; error?: string }>;
      };
      const q = data.results?.[0];
      if (q?.ok && q.price > 0 && !(q.currency in CURRENCY_MAP)) {
        clearPriceLink();
        setSearchError(
          `${match.symbol} is priced in ${q.currency}, which isn't supported. Enter the value manually.`
        );
      } else if (q?.ok && q.price > 0) {
        const quoted = q.currency as CurrencyCode;
        setLastUnitPrice(q.price);
        setPriceCurrency(quoted);
        applyLiveValue(q.price, quoted, Number(quantity) || 0, currency);
        toast({
          title: `Linked ${match.symbol}`,
          description: `Latest price: ${q.currency} ${q.price}`,
          variant: "success",
        });
      } else {
        setSearchError(q?.error ?? "Quote unavailable — enter current value manually.");
      }
    } catch {
      setSearchError("Could not fetch live quote — enter value manually.");
    }
  };

  const handleToggleSpotMetal = async (
    checked: boolean,
    metal: "gold" | "silver" = metalType,
    fineness: typeof purity = purity
  ) => {
    if (!checked) {
      clearPriceLink();
      return;
    }
    setUseSpotMetalPrice(true);
    setLastUnitPrice(undefined);
    const sym = metal === "silver" ? "XAG" : "XAU";
    setPriceProvider("frankfurter_metal");
    setPriceSymbol(sym);
    setFetchingSpot(true);
    try {
      const res = await fetch("/api/prices/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: [
            {
              assetId: "spot",
              symbol: sym,
              provider: "frankfurter_metal",
              purity: fineness,
            },
          ],
        }),
      });
      const data = (await res.json()) as {
        results?: Array<{ price: number; currency: string; ok: boolean }>;
      };
      const q = data.results?.[0];
      if (q?.ok && q.price > 0) {
        setLastUnitPrice(q.price);
        setPriceCurrency("INR");
        applyLiveValue(q.price, "INR", Number(quantity) || 0, currency);
      } else {
        throw new Error("No spot rate");
      }
    } catch {
      toast({
        title: "Spot rate unavailable",
        description: "Enter your local jeweller rate manually.",
        variant: "warning",
      });
    } finally {
      setFetchingSpot(false);
    }
  };

  const productMeta = ASSET_PRODUCT_MAP[selectedType];

  const isUnitBased =
    selectedType === "direct_stock" ||
    selectedType === "equity_mutual_fund" ||
    selectedType === "etf" ||
    selectedType === "physical_gold_silver" ||
    selectedType === "gold_etf" ||
    selectedType === "crypto_coin";

  const autoInvested = useMemo(
    () => calculateTotalInvested(Number(quantity), Number(unitPrice)),
    [quantity, unitPrice]
  );

  const previewFDValue = useMemo(() => {
    if (selectedType !== "bank_fd") return 0;
    return calculateFDAccruedValue(
      Number(investedManual) || 0,
      Number(interestRate) || 0,
      compounding,
      boughtOn || todayISO(),
      maturityDate || undefined
    );
  }, [selectedType, investedManual, interestRate, compounding, boughtOn, maturityDate]);

  useEffect(() => {
    if (selectedType === "bank_fd" && autoUpdate && previewFDValue > 0 && !editingAsset) {
      setCurrentValue(String(Math.round(previewFDValue)));
    }
  }, [selectedType, autoUpdate, previewFDValue, editingAsset]);

  const filteredCommon = useMemo(() => {
    const q = typeSearch.trim().toLowerCase();
    if (!q) return COMMON_ASSET_TYPES;
    return COMMON_ASSET_TYPES.filter(
      (a) =>
        a.label.toLowerCase().includes(q) || a.shortDesc.toLowerCase().includes(q)
    );
  }, [typeSearch]);

  const typesByClass = useMemo(() => {
    const q = typeSearch.trim().toLowerCase();
    return ASSET_CLASSES.map((cls) => ({
      ...cls,
      types: ASSET_PRODUCT_TYPES.filter((t) => {
        if (t.assetClass !== cls.id) return false;
        if (!q) return true;
        return (
          t.label.toLowerCase().includes(q) ||
          t.shortDesc.toLowerCase().includes(q) ||
          cls.label.toLowerCase().includes(q)
        );
      }),
    }));
  }, [typeSearch]);

  const handleSelectType = (type: AssetProductType) => {
    // A price link belongs to one kind of asset
    if (type !== selectedType) clearPriceLink();
    setSelectedType(type);
    setStep(2);
    if (!editingAsset) {
      setCountInMonthly(
        ["direct_stock", "equity_mutual_fund", "etf", "epf_vpf", "ppf", "nps", "recurring_deposit"].includes(type)
      );
    }
  };

  const resetFormForNext = () => {
    setName("");
    setCurrentValue("");
    setQuantity("");
    setUnitPrice("");
    setBoughtOn("");
    setInvestedManual("");
    clearPriceLink();
    setInterestRate("");
    setMaturityDate("");
    setGeography("");
    setTagsText("");
    setNotes("");
    setShowDetails(false);
    setStep(1);
  };

  const handleSave = (addAnother: boolean) => {
    if (!name.trim()) {
      toast({ title: "Asset name is required", variant: "danger" });
      return;
    }
    if (
      (boughtOn && !isValidISODate(boughtOn)) ||
      (selectedType === "bank_fd" && maturityDate && !isValidISODate(maturityDate))
    ) {
      toast({ title: "Enter valid dates", variant: "danger" });
      return;
    }
    const usesFDValue = selectedType === "bank_fd" && autoUpdate && previewFDValue > 0;
    if (!usesFDValue && currentValue.trim() === "") {
      toast({ title: "Current value is required", variant: "danger" });
      return;
    }
    const effectiveVal = usesFDValue
      ? Math.round(previewFDValue)
      : Number(currentValue) || 0;

    const invested = isUnitBased
      ? autoInvested || Number(investedManual) || 0
      : Number(investedManual) || effectiveVal;

    const tags = tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      category: productMeta.assetClass,
      productType: selectedType,
      name: name.trim(),
      currency,
      ticker: ticker.trim() || undefined,
      quantity: isUnitBased && Number(quantity) > 0 ? Number(quantity) : undefined,
      unitPrice: isUnitBased && Number(unitPrice) > 0 ? Number(unitPrice) : undefined,
      investedAmount: invested,
      currentValue: effectiveVal,
      // A fixed deposit needs a start date to grow from
      boughtOn: boughtOn || (selectedType === "bank_fd" ? todayISO() : undefined),
      accountId: accountId || undefined,
      countInMonthly,
      interestRate: selectedType === "bank_fd" ? Number(interestRate) || undefined : undefined,
      compounding: selectedType === "bank_fd" ? compounding : undefined,
      maturityDate: selectedType === "bank_fd" && maturityDate ? maturityDate : undefined,
      autoUpdate: selectedType === "bank_fd" ? autoUpdate : undefined,
      metalType: selectedType === "physical_gold_silver" ? metalType : undefined,
      purity: selectedType === "physical_gold_silver" ? purity : undefined,
      geography: geography || undefined,
      tags,
      notes: notes.trim() || undefined,
      priceSymbol: priceSymbol || undefined,
      priceProvider: priceProvider || undefined,
      priceCurrency: priceCurrency || undefined,
      lastUnitPrice: lastUnitPrice || undefined,
      lastPriceSyncAt: !lastUnitPrice
        ? undefined
        : lastUnitPrice === editingAsset?.lastUnitPrice
        ? editingAsset.lastPriceSyncAt
        : new Date().toISOString(),
      useSpotMetalPrice:
        selectedType === "physical_gold_silver" ? useSpotMetalPrice : undefined,
    };

    if (editingAsset) {
      updateAsset(editingAsset.id, payload);
      toast({ title: "Saved", description: payload.name, variant: "success" });
      router.push("/assets");
    } else {
      addAsset(payload);
      toast({ title: "Saved", description: payload.name, variant: "success" });
      if (addAnother) {
        resetFormForNext();
      } else {
        router.push("/assets");
      }
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <Link
          href="/assets"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Assets
        </Link>
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold tracking-tight">
            {editingAsset ? "Edit Asset" : "Add Asset"}
          </h1>
          <Badge variant="neutral" className="tabular-nums">
            Step {step} of 2
          </Badge>
        </div>
      </div>

      {step === 1 ? (
        <div className="space-y-6">
          {/* Asset | Liability Toggle */}
          <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1">
            <button
              type="button"
              className="rounded-md bg-[var(--primary-soft)] px-4 py-1.5 text-sm font-medium text-[var(--primary-soft-foreground)]"
            >
              Asset
            </button>
            <button
              type="button"
              onClick={() => router.push("/liabilities?new=1")}
              className="rounded-md px-4 py-1.5 text-sm font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
            >
              Liability
            </button>
          </div>

          {/* Search types */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--subtle-foreground)]" />
            <Input
              value={typeSearch}
              onChange={(e) => setTypeSearch(e.target.value)}
              placeholder="Search types"
              className="pl-9 h-10"
            />
          </div>

          {/* COMMON quick grid (8 cards) */}
          <section className="space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--subtle-foreground)]">
              Common
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {filteredCommon.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => handleSelectType(item.type)}
                  className="flex flex-col items-start gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left hover:border-[var(--primary)] hover:bg-[var(--primary-soft)]/30 transition-all cursor-pointer"
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]">
                    <DynamicIcon name={item.icon} className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[var(--foreground)] leading-snug">
                      {item.label}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)] leading-snug">
                      {item.shortDesc}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* ALL CATEGORIES grouped grid */}
          <section className="space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--subtle-foreground)]">
              All Categories
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {typesByClass.map((group) => {
                if (group.types.length === 0 && typeSearch.trim()) return null;
                const isExpanded =
                  expandedCategory === group.id || typeSearch.trim().length > 0;
                return (
                  <Card key={group.id} className="overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCategory(isExpanded ? null : group.id)
                      }
                      className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="h-3 w-3 rounded-full shrink-0"
                          style={{ backgroundColor: group.color }}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--foreground)]">
                            {group.label}
                          </p>
                          <p className="text-xs text-[var(--muted-foreground)] truncate">
                            {group.description}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge variant="neutral" className="tabular-nums">
                          {group.types.length}
                        </Badge>
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4 text-[var(--muted-foreground)]" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-[var(--muted-foreground)]" />
                        )}
                      </div>
                    </button>
                    {isExpanded && group.types.length > 0 && (
                      <div className="border-t border-[var(--border)] bg-[var(--background)]/50 p-2 grid grid-cols-1 gap-1">
                        {group.types.map((t) => (
                          <button
                            key={t.type}
                            type="button"
                            onClick={() => handleSelectType(t.type)}
                            className="flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--primary-soft)] hover:text-[var(--primary-soft-foreground)] transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2 font-medium">
                              <DynamicIcon name={t.icon} className="h-3.5 w-3.5" />
                              {t.label}
                            </span>
                            <span className="text-[11px] text-[var(--muted-foreground)]">
                              {t.shortDesc}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        <Card className="p-6 space-y-5">
          {/* Selected type pill */}
          <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]">
                <DynamicIcon name={productMeta.icon} className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold">{productMeta.label}</h2>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {productMeta.shortDesc}
                </p>
              </div>
            </div>
            {!editingAsset && (
              <Button variant="ghost" size="sm" onClick={() => setStep(1)}>
                Change type
              </Button>
            )}
          </div>

          {/* Link to Live Price (Yahoo NSE/BSE + MFapi AMFI) */}
          {(selectedType === "direct_stock" ||
            selectedType === "equity_mutual_fund" ||
            selectedType === "etf") && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <Radio className="h-3.5 w-3.5 text-[var(--primary)]" />
                  Link to Live Price
                  <Badge variant="primary" className="text-[10px] px-1.5 py-0">
                    Daily Sync
                  </Badge>
                </span>

                {selectedType === "equity_mutual_fund" ? (
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={mfDirectOnly}
                      onChange={(e) => setMfDirectOnly(e.target.checked)}
                      className="accent-[var(--primary)]"
                    />
                    Direct only
                  </label>
                ) : (
                  <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setStockScope("india")}
                      className={cn(
                        "rounded px-2 py-0.5 font-medium cursor-pointer",
                        stockScope === "india"
                          ? "bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                          : "text-[var(--muted-foreground)]"
                      )}
                    >
                      India (NSE/BSE)
                    </button>
                    <button
                      type="button"
                      onClick={() => setStockScope("all")}
                      className={cn(
                        "rounded px-2 py-0.5 font-medium cursor-pointer",
                        stockScope === "all"
                          ? "bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                          : "text-[var(--muted-foreground)]"
                      )}
                    >
                      Global
                    </button>
                  </div>
                )}
              </div>

              {priceSymbol && priceProvider ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--primary-soft-border)] bg-[var(--primary-soft)]/50 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-semibold text-[var(--primary-soft-foreground)]">
                      {priceProvider === "mfapi" ? `AMFI #${priceSymbol}` : priceSymbol}
                    </span>
                    {lastUnitPrice ? (
                      <span className="ml-2 text-[var(--muted-foreground)] tabular-nums">
                        Latest: <MoneyText amount={lastUnitPrice} currency={priceCurrency ?? "INR"} maximumFractionDigits={2} />
                      </span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={clearPriceLink}
                    className="font-semibold text-[var(--danger)] hover:underline cursor-pointer shrink-0"
                  >
                    Unlink
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <Input
                    value={ticker}
                    onChange={(e) => setTicker(e.target.value)}
                    placeholder={
                      selectedType === "equity_mutual_fund"
                        ? "Search mutual fund (e.g. Parag Parikh, HDFC Flexi)"
                        : "Search stock/ETF (e.g. RELIANCE, TCS, GOLDBEES)"
                    }
                  />
                  {searchingPrice && (
                    <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">
                      Searching...
                    </p>
                  )}
                  {searchError && (
                    <p className="mt-1 text-[11px] text-[var(--warning)]">
                      {searchError}
                    </p>
                  )}
                  {searchResults.length > 0 && (
                    <div className="mt-1.5 max-h-56 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] divide-y divide-[var(--border)] shadow-lg">
                      {searchResults
                        .filter((r) =>
                          selectedType === "equity_mutual_fund" && mfDirectOnly
                            ? r.plan === "Direct"
                            : true
                        )
                        .slice(0, 12)
                        .map((item) => (
                          <button
                            key={item.symbol}
                            type="button"
                            onClick={() => handleSelectLiveMatch(item)}
                            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-[var(--surface-hover)] cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-[var(--foreground)] truncate">
                                {item.name}
                              </p>
                              <p className="text-[11px] text-[var(--muted-foreground)]">
                                {item.symbol}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {item.plan && (
                                <Badge
                                  variant={item.plan === "Direct" ? "success" : "neutral"}
                                  className="text-[10px] px-1.5 py-0"
                                >
                                  {item.plan}
                                </Badge>
                              )}
                              <Badge variant="neutral" className="text-[10px] px-1.5 py-0">
                                {item.symbol.endsWith(".NS")
                                  ? "NSE"
                                  : item.symbol.endsWith(".BO")
                                  ? "BSE"
                                  : item.exchange}
                              </Badge>
                            </div>
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Shared: Name & Currency */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="asset-name">Name *</Label>
              <Input
                id="asset-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`e.g. ${
                  selectedType === "bank_fd"
                    ? "Wio Fixed Deposit 5.25%"
                    : selectedType === "physical_gold_silver"
                    ? "24K Gold Bullion Coins"
                    : "Vanguard FTSE All-World"
                }`}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="asset-currency">Currency</Label>
              <Select
                id="asset-currency"
                value={currency}
                onChange={(e) => {
                  const next = e.target.value as CurrencyCode;
                  setCurrency(next);
                  applyLiveValue(lastUnitPrice, priceCurrency, Number(quantity) || 0, next);
                }}
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {/* Physical Gold / Silver specific */}
          {selectedType === "physical_gold_silver" && (
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Metal Type</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(["gold", "silver"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMetalType(m);
                        if (useSpotMetalPrice) void handleToggleSpotMetal(true, m, purity);
                      }}
                      className={cn(
                        "h-9 rounded-lg border text-sm font-medium capitalize cursor-pointer",
                        metalType === m
                          ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                          : "border-[var(--border)] text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)]"
                      )}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Purity</Label>
                <div className="grid grid-cols-2 gap-2">
                  {(["24K", "22K"] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setPurity(p);
                        if (useSpotMetalPrice) void handleToggleSpotMetal(true, metalType, p);
                      }}
                      className={cn(
                        "h-9 rounded-lg border text-sm font-medium cursor-pointer",
                        purity === p
                          ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                          : "border-[var(--border)] text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)]"
                      )}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
              <label className="col-span-2 flex items-start gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--background)] p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useSpotMetalPrice}
                  onChange={(e) => void handleToggleSpotMetal(e.target.checked)}
                  className="mt-0.5 accent-[var(--primary)]"
                />
                <div className="text-xs space-y-0.5">
                  <p className="font-semibold text-[var(--foreground)]">
                    Track international spot benchmark (daily)
                    {fetchingSpot ? " · Loading..." : ""}
                    {useSpotMetalPrice && lastUnitPrice ? (
                      <span className="ml-2 text-[var(--success)] tabular-nums">
                        <MoneyText amount={lastUnitPrice} currency="INR" maximumFractionDigits={2} />/g
                      </span>
                    ) : null}
                  </p>
                  <p className="text-[var(--muted-foreground)]">
                    Spot reference only — excludes Indian customs duty, GST, and making charges. Uncheck to enter local jeweller rate manually.
                  </p>
                </div>
              </label>
            </div>
          )}

          {/* Unit-based fields (Stock, MF, ETF, Gold/Silver, Crypto) */}
          {isUnitBased && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="asset-qty">
                    {selectedType === "physical_gold_silver"
                      ? "Weight (grams)"
                      : selectedType === "equity_mutual_fund"
                      ? "Units Held"
                      : "No. of Shares"}
                  </Label>
                  <Input
                    id="asset-qty"
                    type="number"
                    step="any"
                    value={quantity}
                    onChange={(e) => {
                      setQuantity(e.target.value);
                      applyLiveValue(
                        lastUnitPrice,
                        priceCurrency,
                        Number(e.target.value) || 0,
                        currency
                      );
                    }}
                    placeholder="0"
                    className="tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="asset-price">
                    {selectedType === "physical_gold_silver"
                      ? "Price per Gram"
                      : selectedType === "equity_mutual_fund"
                      ? "Avg. NAV"
                      : "Avg. Purchase Price"}
                  </Label>
                  <Input
                    id="asset-price"
                    type="number"
                    step="any"
                    value={unitPrice}
                    onChange={(e) => setUnitPrice(e.target.value)}
                    placeholder="0"
                    className="tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="asset-bought">Bought On</Label>
                  <Input
                    id="asset-bought"
                    type="date"
                    value={boughtOn}
                    onChange={(e) => setBoughtOn(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 text-xs">
                <span className="text-[var(--muted-foreground)]">
                  Total Invested (auto-calculated)
                  <span className="ml-2 hidden sm:inline opacity-75">
                    · Units held on this date. Blank means today.
                  </span>
                </span>
                <span className="font-semibold text-sm text-[var(--foreground)]">
                  <MoneyText amount={autoInvested} currency={currency} />
                </span>
              </div>
            </div>
          )}

          {/* Bank FD specific fields */}
          {selectedType === "bank_fd" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="fd-principal">Principal Amount</Label>
                  <Input
                    id="fd-principal"
                    type="number"
                    step="any"
                    value={investedManual}
                    onChange={(e) => setInvestedManual(e.target.value)}
                    placeholder="100000"
                    className="tabular-nums"
                  />
                  <p className="text-[11px] text-[var(--muted-foreground)]">
                    Enables gain/loss tracking against maturity value
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="fd-rate">Interest Rate (%)</Label>
                  <Input
                    id="fd-rate"
                    type="number"
                    step="any"
                    value={interestRate}
                    onChange={(e) => setInterestRate(e.target.value)}
                    placeholder="5.25"
                    className="tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="fd-comp">Compounding</Label>
                  <Select
                    id="fd-comp"
                    value={compounding}
                    onChange={(e) =>
                      setCompounding(e.target.value as CompoundingFrequency)
                    }
                  >
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="half_yearly">Half-Yearly</option>
                    <option value="yearly">Yearly</option>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="fd-start">Investment Date</Label>
                  <Input
                    id="fd-start"
                    type="date"
                    value={boughtOn}
                    onChange={(e) => setBoughtOn(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="fd-maturity">Maturity Date</Label>
                  <Input
                    id="fd-maturity"
                    type="date"
                    value={maturityDate}
                    onChange={(e) => setMaturityDate(e.target.value)}
                  />
                </div>
              </div>
              <label className="flex items-start gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--background)] p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoUpdate}
                  onChange={(e) => setAutoUpdate(e.target.checked)}
                  className="mt-0.5 accent-[var(--primary)]"
                />
                <div className="text-xs">
                  <p className="font-semibold text-[var(--foreground)]">
                    Keep the value updated automatically
                  </p>
                  <p className="text-[var(--muted-foreground)] mt-0.5">
                    Updates daily from the rate and dates.
                    {previewFDValue > 0 && (
                      <span className="ml-1 font-medium text-[var(--success)]">
                        Projected value today:{" "}
                        <MoneyText amount={Math.round(previewFDValue)} currency={currency} />
                      </span>
                    )}
                  </p>
                </div>
              </label>
            </div>
          )}

          {/* Savings / Property / EPF / PPF manual invested */}
          {!isUnitBased && selectedType !== "bank_fd" && (
            <div className="space-y-1.5">
              <Label htmlFor="asset-invested">
                {selectedType === "property"
                  ? "Purchase Price"
                  : selectedType === "savings_account"
                  ? "Amount Deposited (optional)"
                  : "Total Contributions"}
              </Label>
              <Input
                id="asset-invested"
                type="number"
                step="any"
                value={investedManual}
                onChange={(e) => setInvestedManual(e.target.value)}
                placeholder="0"
                className="tabular-nums"
              />
              {selectedType === "epf_vpf" && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowEpfSplit((v) => !v)}
                    className="text-xs font-medium text-[var(--primary)] hover:underline cursor-pointer"
                  >
                    Customize asset allocation split
                  </button>
                  {showEpfSplit && (
                    <div className="mt-2 flex items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--background)] p-3 text-xs">
                      <Label htmlFor="epf-eq">Equity %</Label>
                      <Input
                        id="epf-eq"
                        type="number"
                        min={0}
                        max={100}
                        value={epfEquityPct}
                        onChange={(e) => setEpfEquityPct(e.target.value)}
                        className="w-20 h-8 tabular-nums"
                      />
                      <span className="text-[var(--muted-foreground)] tabular-nums">
                        Debt: {Math.max(0, 100 - (Number(epfEquityPct) || 0))}%
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Current Value & Held in account */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="asset-val">Current Value *</Label>
              <Input
                id="asset-val"
                type="number"
                step="any"
                required
                value={currentValue}
                onChange={(e) => setCurrentValue(e.target.value)}
                placeholder="0"
                className="tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="asset-acc">Held in account</Label>
                <button
                  type="button"
                  onClick={() => setAccountModalOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--primary)] hover:underline cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  Create account
                </button>
              </div>
              <Select
                id="asset-acc"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                <option value="">None</option>
                {state.accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency})
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {/* Monthly investment toggle */}
          <div className="space-y-2">
            <Label>Count this in your monthly investments?</Label>
            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--background)] p-1">
              <button
                type="button"
                onClick={() => setCountInMonthly(true)}
                className={cn(
                  "rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                  countInMonthly
                    ? "bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                )}
              >
                Yes, count it
              </button>
              <button
                type="button"
                onClick={() => setCountInMonthly(false)}
                className={cn(
                  "rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                  !countInMonthly
                    ? "bg-[var(--surface-elevated)] text-[var(--foreground)] shadow-xs"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                )}
              >
                No, just track it
              </button>
            </div>
          </div>

          {/* Collapsible details */}
          <div className="border-t border-[var(--border)] pt-3">
            <button
              type="button"
              onClick={() => setShowDetails((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-medium text-[var(--primary)] hover:underline cursor-pointer"
            >
              {showDetails ? <ChevronUp className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              Add details (geography, tags, notes)
            </button>
            {showDetails && (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="asset-geo">Geography</Label>
                    <Select
                      id="asset-geo"
                      value={geography}
                      onChange={(e) => setGeography(e.target.value)}
                    >
                      <option value="">Select region</option>
                      {GEOGRAPHY_OPTIONS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="asset-tags">Tags (comma-separated)</Label>
                    <Input
                      id="asset-tags"
                      value={tagsText}
                      onChange={(e) => setTagsText(e.target.value)}
                      placeholder="core, sip, retirement"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="asset-notes">Notes</Label>
                  <Textarea
                    id="asset-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Folio number, broker notes, lock-in period..."
                  />
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
            <Link href="/assets">
              <Button type="button" variant="secondary">
                Cancel
              </Button>
            </Link>
            {!editingAsset && (
              <Button
                type="button"
                variant="soft"
                onClick={() => handleSave(true)}
              >
                <Plus className="h-4 w-4" />
                Save &amp; Add
              </Button>
            )}
            <Button type="button" onClick={() => handleSave(false)}>
              <Check className="h-4 w-4" />
              Save
            </Button>
          </div>
        </Card>
      )}

      <AccountModal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        onCreated={(acc) => setAccountId(acc.id)}
      />
    </div>
  );
}

export default function NewAssetPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-3xl mx-auto p-6 text-sm text-[var(--muted-foreground)]">
          Loading asset wizard...
        </div>
      }
    >
      <AssetWizardInner />
    </Suspense>
  );
}
