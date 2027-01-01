"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { useStore } from "@/components/providers/store-provider";
import { useToast } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { MoneyText } from "@/components/ui/money-text";
import { ASSET_CLASSES } from "@/lib/constants";
import { downloadCSV } from "@/lib/csv-export";
import {
  ASSET_TEMPLATE_HEADERS,
  BANK_IMPORT_PRESETS,
  BROKER_IMPORT_PRESETS,
  mapAssetRows,
  mapTransactionRows,
  parseSpreadsheetFile,
  TX_TEMPLATE_HEADERS,
  type DraftAsset,
  type DraftTransaction,
  type PreviewResult,
} from "@/lib/csv-import";
import { formatDate } from "@/lib/formatters";
import type { AssetClass } from "@/lib/types";
import { cn } from "@/lib/utils";

type DomainTab = "assets" | "transactions";
type AssetSubTab = "broker" | "standard";
type TxSubTab = "bank" | "standard";
type AssetImportMode = "append" | "update_by_name";

const SOURCE_LABELS: Record<string, string> = {
  asset_broker: "Broker Import",
  asset_standard: "Standard Assets",
  tx_bank: "Bank Statement",
  tx_standard: "Standard Transactions",
};

export default function ImportPage() {
  const {
    state,
    importAssetsBulk,
    importTransactionsBulk,
    undoImportBatch,
  } = useStore();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [domain, setDomain] = useState<DomainTab>("assets");
  const [assetSubTab, setAssetSubTab] = useState<AssetSubTab>("broker");
  const [txSubTab, setTxSubTab] = useState<TxSubTab>("bank");
  const [assetMode, setAssetMode] = useState<AssetImportMode>("append");

  const [brokerQuery, setBrokerQuery] = useState("");
  const [selectedBrokerId, setSelectedBrokerId] = useState(
    BROKER_IMPORT_PRESETS[0]!.id
  );
  const [defaultAssetClass, setDefaultAssetClass] =
    useState<AssetClass>("equity");

  const [bankQuery, setBankQuery] = useState("");
  const [selectedBankId, setSelectedBankId] = useState(
    BANK_IMPORT_PRESETS[0]!.id
  );
  // null until the user picks one, because "" means "Unassigned"
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);

  const [fileName, setFileName] = useState("");
  const [assetPreview, setAssetPreview] =
    useState<PreviewResult<DraftAsset> | null>(null);
  const [txPreview, setTxPreview] =
    useState<PreviewResult<DraftTransaction> | null>(null);
  const [parsing, setParsing] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(true);

  const activeBroker =
    BROKER_IMPORT_PRESETS.find((b) => b.id === selectedBrokerId) ??
    BROKER_IMPORT_PRESETS[0]!;
  const activeBank =
    BANK_IMPORT_PRESETS.find((b) => b.id === selectedBankId) ??
    BANK_IMPORT_PRESETS[0]!;

  const filteredBrokers = useMemo(() => {
    const q = brokerQuery.trim().toLowerCase();
    return q
      ? BROKER_IMPORT_PRESETS.filter(
          (b) =>
            b.name.toLowerCase().includes(q) ||
            b.region.toLowerCase().includes(q)
        )
      : BROKER_IMPORT_PRESETS;
  }, [brokerQuery]);

  const filteredBanks = useMemo(() => {
    const q = bankQuery.trim().toLowerCase();
    return q
      ? BANK_IMPORT_PRESETS.filter(
          (b) =>
            b.name.toLowerCase().includes(q) ||
            b.region.toLowerCase().includes(q) ||
            b.hint.toLowerCase().includes(q)
        )
      : BANK_IMPORT_PRESETS;
  }, [bankQuery]);

  const categoryMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c.name])),
    [state.categories]
  );

  const effectiveAccountId =
    selectedAccountId ??
    (state.accounts.find((a) => a.type === "bank") ?? state.accounts[0])?.id ??
    "";

  const clearPreview = () => {
    setFileName("");
    setAssetPreview(null);
    setTxPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const switchDomain = (next: DomainTab) => {
    setDomain(next);
    clearPreview();
  };

  const handleDownloadAssetTemplate = () => {
    downloadCSV("finboomer-assets-template.csv", ASSET_TEMPLATE_HEADERS, [
      [
        "HDFC Bank Ltd",
        "HDFCBANK",
        "equity",
        "10",
        "1520",
        "1740",
        "15200",
        "17400",
        state.user.baseCurrency,
        "2025-01-15",
        "Sample holding",
      ],
    ]);
  };

  const handleDownloadTxTemplate = () => {
    const sampleAccount = state.accounts[0]?.name ?? "Primary Bank";
    downloadCSV("finboomer-transactions-template.csv", TX_TEMPLATE_HEADERS, [
      [
        "2026-01-10",
        "Swiggy dinner",
        "650",
        state.user.baseCurrency,
        "OUT",
        "Food & Dining",
        sampleAccount,
        "",
        "",
        "Friday order",
        "food;online",
      ],
      [
        "2026-01-01",
        "Monthly Salary",
        "120000",
        state.user.baseCurrency,
        "IN",
        "Salary",
        sampleAccount,
        "",
        "",
        "",
        "salary",
      ],
    ]);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/\.(csv|tsv)$/i.test(file.name)) {
      toast({
        title: "Unsupported file",
        description: "Please upload a .csv or .tsv file.",
        variant: "danger",
      });
      e.target.value = "";
      return;
    }

    setParsing(true);
    setFileName(file.name);
    setAssetPreview(null);
    setTxPreview(null);

    try {
      const table = await parseSpreadsheetFile(file);
      if (domain === "assets") {
        const preview = mapAssetRows(table, {
          maxRows: assetSubTab === "broker" ? 35 : 500,
          defaultCategory:
            assetSubTab === "broker" ? "equity" : defaultAssetClass,
          defaultCurrency:
            assetSubTab === "broker"
              ? activeBroker.defaultCurrency
              : state.user.baseCurrency,
          sourceLabel:
            assetSubTab === "broker" ? activeBroker.name : "Standard CSV",
        });
        setAssetPreview(preview);
      } else {
        const preview = mapTransactionRows(table, {
          mode: txSubTab,
          maxRows: 500,
          defaultAccountId: effectiveAccountId,
          defaultCurrency:
            txSubTab === "bank"
              ? activeBank.defaultCurrency
              : state.user.baseCurrency,
          accounts: state.accounts,
          categories: state.categories,
          rules: state.categorisationRules,
        });
        setTxPreview(preview);
      }
    } catch {
      toast({
        title: "Could not parse file",
        description: "Verify the CSV/TSV format and try again.",
        variant: "danger",
      });
    } finally {
      setParsing(false);
    }
  };

  const handleConfirmImport = () => {
    if (domain === "assets" && assetPreview && assetPreview.items.length > 0) {
      importAssetsBulk(assetPreview.items, assetMode, {
        sourceType: assetSubTab === "broker" ? "asset_broker" : "asset_standard",
        sourceName:
          assetSubTab === "broker" ? activeBroker.name : "Standard CSV",
        fileName,
      });
      clearPreview();
    } else if (
      domain === "transactions" &&
      txPreview &&
      txPreview.items.length > 0
    ) {
      importTransactionsBulk(txPreview.items, {
        sourceType: txSubTab === "bank" ? "tx_bank" : "tx_standard",
        sourceName: txSubTab === "bank" ? activeBank.name : "Standard CSV",
        fileName,
      });
      clearPreview();
    }
  };

  const activePreview = domain === "assets" ? assetPreview : txPreview;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Import Data</h1>
          <p className="text-sm text-[var(--muted-foreground)]">
            Bulk-import broker holdings, bank statements, or standard CSV/TSV
            files with instant batch undo.
          </p>
        </div>

        {/* Top Toggle */}
        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-1">
          {(
            [
              { id: "assets", label: "Assets" },
              { id: "transactions", label: "Income & Expenses" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchDomain(tab.id)}
              className={cn(
                "rounded-lg px-4 py-1.5 text-sm font-medium transition-colors cursor-pointer",
                domain === tab.id
                  ? "bg-[var(--surface)] text-[var(--foreground)] shadow-xs"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Import Card */}
      <Card>
        <CardHeader className="gap-4 border-b border-[var(--border)] pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Sub-tabs */}
            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-0.5">
              {domain === "assets" ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setAssetSubTab("broker");
                      clearPreview();
                    }}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors",
                      assetSubTab === "broker"
                        ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                        : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    )}
                  >
                    Import from Broker
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAssetSubTab("standard");
                      clearPreview();
                    }}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors",
                      assetSubTab === "standard"
                        ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                        : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    )}
                  >
                    Standard Import
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setTxSubTab("bank");
                      clearPreview();
                    }}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors",
                      txSubTab === "bank"
                        ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                        : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    )}
                  >
                    Import from Bank
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTxSubTab("standard");
                      clearPreview();
                    }}
                    className={cn(
                      "rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors",
                      txSubTab === "standard"
                        ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                        : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    )}
                  >
                    Standard Import
                  </button>
                </>
              )}
            </div>

            {/* Asset Mode Toggle */}
            {domain === "assets" && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-[var(--muted-foreground)]">
                  Mode:
                </span>
                <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-0.5">
                  {(
                    [
                      { id: "append", label: "Append" },
                      { id: "update_by_name", label: "Update by Name" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setAssetMode(m.id)}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors",
                        assetMode === m.id
                          ? "bg-[var(--surface)] text-[var(--foreground)] shadow-xs"
                          : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="flex flex-col gap-5 pt-5">
          {/* ASSETS -> BROKER */}
          {domain === "assets" && assetSubTab === "broker" && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <Label>Select Broker Preset (max 35 rows per file)</Label>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--muted-foreground)]" />
                  <Input
                    value={brokerQuery}
                    onChange={(e) => setBrokerQuery(e.target.value)}
                    placeholder="Search broker..."
                    className="pl-8"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5">
                {filteredBrokers.map((broker) => (
                  <button
                    key={broker.id}
                    type="button"
                    onClick={() => {
                      setSelectedBrokerId(broker.id);
                      clearPreview();
                    }}
                    className={cn(
                      "flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer",
                      selectedBrokerId === broker.id
                        ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                        : "border-[var(--border)] hover:bg-[var(--surface-hover)]"
                    )}
                  >
                    <span className="text-xs font-semibold">{broker.name}</span>
                    <span className="text-[11px] text-[var(--muted-foreground)]">
                      {broker.region} · {broker.defaultCurrency}
                    </span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-[var(--muted-foreground)]">
                Auto-maps columns like <code>symbol</code>/<code>name</code>,{" "}
                <code>qty</code>, <code>avg cost</code>, <code>ltp</code>,{" "}
                <code>invested</code>, and <code>current value</code>.
              </p>
            </div>
          )}

          {/* ASSETS -> STANDARD */}
          {domain === "assets" && assetSubTab === "standard" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="default-asset-class">Default Asset Class</Label>
                <Select
                  id="default-asset-class"
                  value={defaultAssetClass}
                  onChange={(e) => {
                    setDefaultAssetClass(e.target.value as AssetClass);
                    clearPreview();
                  }}
                >
                  {ASSET_CLASSES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex flex-col justify-end gap-1.5">
                <Label>CSV Template (up to 500 rows)</Label>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleDownloadAssetTemplate}
                  className="w-fit"
                >
                  <Download className="h-4 w-4" />
                  Download Asset CSV Template
                </Button>
              </div>
            </div>
          )}

          {/* TX -> BANK */}
          {domain === "transactions" && txSubTab === "bank" && (
            <div className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="bank-account">Target Account</Label>
                  <Select
                    id="bank-account"
                    value={effectiveAccountId}
                    onChange={(e) => {
                      setSelectedAccountId(e.target.value);
                      clearPreview();
                    }}
                  >
                    <option value="">Unassigned</option>
                    {state.accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.currency})
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="bank-search">Search Bank Preset</Label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[var(--muted-foreground)]" />
                    <Input
                      id="bank-search"
                      value={bankQuery}
                      onChange={(e) => setBankQuery(e.target.value)}
                      placeholder="HDFC, SBI, ICICI, Revolut..."
                      className="pl-8"
                    />
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                {filteredBanks.map((bank) => (
                  <button
                    key={bank.id}
                    type="button"
                    onClick={() => {
                      setSelectedBankId(bank.id);
                      clearPreview();
                    }}
                    className={cn(
                      "flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer",
                      selectedBankId === bank.id
                        ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                        : "border-[var(--border)] hover:bg-[var(--surface-hover)]"
                    )}
                  >
                    <span className="text-xs font-semibold">{bank.name}</span>
                    <span className="text-[11px] text-[var(--muted-foreground)]">
                      {bank.region} · {bank.defaultCurrency}
                    </span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-[var(--muted-foreground)]">
                Auto-maps <code>date</code>, <code>narration</code>/
                <code>particulars</code>, <code>debit</code>/
                <code>withdrawal</code>, and <code>credit</code>/
                <code>deposit</code>. Blank categories run your keyword rules (
                {state.categorisationRules.length} active).
              </p>
            </div>
          )}

          {/* TX -> STANDARD (4-step guide) */}
          {domain === "transactions" && txSubTab === "standard" && (
            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-lg border border-[var(--border)] p-3.5">
                <p className="text-xs font-semibold text-[var(--primary)]">
                  Step 1 · Select Account
                </p>
                <div className="mt-2">
                  <Select
                    aria-label="Default account"
                    value={effectiveAccountId}
                    onChange={(e) => {
                      setSelectedAccountId(e.target.value);
                      clearPreview();
                    }}
                  >
                    <option value="">Unassigned</option>
                    {state.accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.currency})
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="rounded-lg border border-[var(--border)] p-3.5">
                <p className="text-xs font-semibold text-[var(--primary)]">
                  Step 2 · Download Template
                </p>
                <p className="mt-1 text-[11px] text-[var(--muted-foreground)]">
                  <code>{TX_TEMPLATE_HEADERS.join(", ")}</code>
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleDownloadTxTemplate}
                  className="mt-2.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  Template CSV
                </Button>
              </div>

              <div className="rounded-lg border border-[var(--border)] p-3.5">
                <p className="text-xs font-semibold text-[var(--primary)]">
                  Step 3 · Type &amp; Tag Rules
                </p>
                <ul className="mt-1.5 space-y-1 text-[11px] text-[var(--muted-foreground)]">
                  <li>
                    Income: <code>IN</code>, <code>INCOME</code>,{" "}
                    <code>CR</code>, <code>CREDIT</code>
                  </li>
                  <li>
                    Expense: <code>OUT</code>, <code>EXPENSE</code>,{" "}
                    <code>DR</code>, <code>DEBIT</code>
                  </li>
                  <li>
                    Transfer: <code>TRANSFER</code> · Tags split by{" "}
                    <code>;</code>
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* Upload Dropzone */}
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-muted)] px-4 py-7 text-center">
            <FileSpreadsheet className="h-7 w-7 text-[var(--muted-foreground)]" />
            <div className="text-sm font-medium">
              {domain === "transactions" && txSubTab === "standard"
                ? "Step 4 · Upload CSV or TSV (up to 500 rows)"
                : `Upload .csv or .tsv (up to ${
                    domain === "assets" && assetSubTab === "broker" ? 35 : 500
                  } rows)`}
            </div>
            <p className="text-xs text-[var(--muted-foreground)]">
              {fileName
                ? `Selected: ${fileName}`
                : "Parsed locally in your browser — nothing is uploaded externally."}
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,text/csv,text/tab-separated-values"
              onChange={handleFileChange}
              className="hidden"
            />
            <div className="mt-1 flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={parsing}
              >
                <Upload className="h-3.5 w-3.5" />
                {parsing ? "Parsing..." : fileName ? "Choose another file" : "Select CSV / TSV"}
              </Button>
              {activePreview && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearPreview}
                >
                  Clear
                </Button>
              )}
            </div>
          </div>

          {/* Preview Section */}
          {activePreview && (
            <div className="flex flex-col gap-3 rounded-xl border border-[var(--border)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="success">
                    <CheckCircle2 className="h-3 w-3" />
                    {activePreview.items.length} ready
                  </Badge>
                  {activePreview.skipped > 0 && (
                    <Badge variant="warning">
                      {activePreview.skipped} skipped
                    </Badge>
                  )}
                  {domain === "transactions" &&
                    (txPreview?.autoMatchedCount ?? 0) > 0 && (
                      <Badge variant="info">
                        {txPreview?.autoMatchedCount} auto-categorised
                      </Badge>
                    )}
                </div>
                <Button
                  type="button"
                  onClick={handleConfirmImport}
                  disabled={activePreview.items.length === 0}
                >
                  Confirm &amp; Import {activePreview.items.length} Rows
                </Button>
              </div>

              {activePreview.warnings.length > 0 && (
                <div className="flex flex-col gap-1 rounded-lg bg-[var(--warning-soft)] p-3 text-xs text-[var(--warning)]">
                  {activePreview.warnings.map((w, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {activePreview.items.length > 0 && (
                <div className="max-h-72 overflow-auto rounded-lg border border-[var(--border)]">
                  {domain === "assets" && assetPreview ? (
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-[var(--surface-muted)] text-[var(--muted-foreground)]">
                        <tr>
                          <th className="px-3 py-2 font-medium">Name</th>
                          <th className="px-3 py-2 font-medium">Class</th>
                          <th className="px-3 py-2 font-medium text-right">
                            Qty
                          </th>
                          <th className="px-3 py-2 font-medium text-right">
                            Invested
                          </th>
                          <th className="px-3 py-2 font-medium text-right">
                            Current
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {assetPreview.items.slice(0, 50).map((row, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-2 font-medium">
                              {row.name}
                              {row.ticker && (
                                <span className="ml-1.5 text-[var(--muted-foreground)]">
                                  ({row.ticker})
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 capitalize">
                              {row.category.replace("_", " ")}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {row.quantity ?? "—"}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <MoneyText
                                amount={row.investedAmount}
                                currency={row.currency}
                              />
                            </td>
                            <td className="px-3 py-2 text-right font-medium">
                              <MoneyText
                                amount={row.currentValue}
                                currency={row.currency}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : txPreview ? (
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 bg-[var(--surface-muted)] text-[var(--muted-foreground)]">
                        <tr>
                          <th className="px-3 py-2 font-medium">Date</th>
                          <th className="px-3 py-2 font-medium">Description</th>
                          <th className="px-3 py-2 font-medium">Type</th>
                          <th className="px-3 py-2 font-medium">Category</th>
                          <th className="px-3 py-2 font-medium text-right">
                            Amount
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {txPreview.items.slice(0, 50).map((row, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                              {formatDate(row.date, state.user.dateFormat)}
                            </td>
                            <td className="px-3 py-2 max-w-[240px] truncate font-medium">
                              {row.description}
                            </td>
                            <td className="px-3 py-2 capitalize">
                              <Badge
                                variant={
                                  row.type === "income"
                                    ? "success"
                                    : row.type === "expense"
                                    ? "danger"
                                    : "neutral"
                                }
                              >
                                {row.type}
                              </Badge>
                            </td>
                            <td className="px-3 py-2 text-[var(--muted-foreground)]">
                              {row.categoryId
                                ? categoryMap.get(row.categoryId) ?? "Matched"
                                : "—"}
                            </td>
                            <td className="px-3 py-2 text-right font-medium">
                              <MoneyText
                                amount={row.amount}
                                currency={row.currency}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : null}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Imports Accordion */}
      <Card>
        <button
          type="button"
          onClick={() => setHistoryOpen((o) => !o)}
          className="flex w-full items-center justify-between px-5 py-4 text-left cursor-pointer"
        >
          <div>
            <CardTitle>Recent Imports</CardTitle>
            <CardDescription className="mt-1">
              {state.importBatches.length} batch
              {state.importBatches.length === 1 ? "" : "es"} recorded · 1-click
              undo deletes all records from that batch.
            </CardDescription>
          </div>
          {historyOpen ? (
            <ChevronUp className="h-4 w-4 text-[var(--muted-foreground)]" />
          ) : (
            <ChevronDown className="h-4 w-4 text-[var(--muted-foreground)]" />
          )}
        </button>

        {historyOpen && (
          <CardContent className="border-t border-[var(--border)] pt-4">
            {state.importBatches.length === 0 ? (
              <p className="py-4 text-center text-sm text-[var(--muted-foreground)]">
                No import batches yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {state.importBatches.map((batch) => (
                  <div
                    key={batch.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {batch.fileName}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--muted-foreground)]">
                        <span>
                          {batch.sourceName ||
                            SOURCE_LABELS[batch.sourceType] ||
                            batch.sourceType}
                        </span>
                        <span>·</span>
                        <span>{batch.rowCount} rows</span>
                        <span>·</span>
                        <span>
                          {formatDate(batch.createdAt, state.user.dateFormat)}
                        </span>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="danger-ghost"
                      size="sm"
                      onClick={() => undoImportBatch(batch.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Undo batch
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        )}
      </Card>
    </div>
  );
}
