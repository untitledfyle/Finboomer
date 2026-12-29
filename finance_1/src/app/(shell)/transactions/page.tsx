"use client";

import React, { Suspense, useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Search,
  Download,
  Plus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Copy,
  Pencil,
  Trash2,
  ArrowUpDown,
  ArrowDownRight,
  ArrowUpRight,
  ArrowLeftRight,
  Upload,
  Repeat,
  Receipt,
} from "lucide-react";
import { useStore } from "@/components/providers/store-provider";
import { useToast } from "@/components/providers/toast-provider";
import { MoneyTabs } from "@/components/layout/money-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { MoneyText } from "@/components/ui/money-text";
import { CategoryBadgeIcon } from "@/components/ui/category-icon";
import { CURRENCIES } from "@/lib/constants";
import {
  convertCurrency,
  formatDate,
  formatMonthLabel,
  shiftMonth,
} from "@/lib/formatters";
import { downloadCSV } from "@/lib/csv-export";
import type { CurrencyCode, Transaction, TransactionType } from "@/lib/types";
import { cn, currentMonthKey, todayISO } from "@/lib/utils";

type FilterType = TransactionType | "all";

function TransactionsInner() {
  const searchParams = useSearchParams();
  const {
    state,
    addTransaction,
    updateAccount,
    deleteTransaction,
  } = useStore();
  const { toast } = useToast();
  const baseCurrency = state.user.baseCurrency;

  const [filterType, setFilterType] = useState<FilterType>("all");
  const [filterAccountId, setFilterAccountId] = useState<string>("all");
  const [monthYear, setMonthYear] = useState<string>(currentMonthKey());
  const [search, setSearch] = useState("");
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const addMenuRef = useRef<HTMLDivElement>(null);

  // Record Transfer Modal
  const [transferOpen, setTransferOpen] = useState(false);
  const [trAmount, setTrAmount] = useState("");
  const [trCurrency, setTrCurrency] = useState<CurrencyCode>(baseCurrency);
  const [trFrom, setTrFrom] = useState("");
  const [trTo, setTrTo] = useState("");
  const [trDate, setTrDate] = useState(todayISO());
  const [trDesc, setTrDesc] = useState("");
  const [trNotes, setTrNotes] = useState("");

  useEffect(() => {
    if (searchParams.get("action") === "transfer") {
      setTransferOpen(true);
    }
  }, [searchParams]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) {
        setAddMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    if (
      filterAccountId !== "all" &&
      filterAccountId !== "unassigned" &&
      !state.accounts.some((a) => a.id === filterAccountId)
    ) {
      setFilterAccountId("all");
    }
  }, [filterAccountId, state.accounts]);

  const catMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );
  const accMap = useMemo(
    () => new Map(state.accounts.map((a) => [a.id, a])),
    [state.accounts]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.transactions
      .filter((t) => {
        if (!t.date.startsWith(monthYear)) return false;
        if (filterType !== "all" && t.type !== filterType) return false;
        if (filterAccountId === "unassigned") {
          if (t.accountId || t.fromAccountId || t.toAccountId) return false;
        } else if (filterAccountId !== "all") {
          if (
            t.accountId !== filterAccountId &&
            t.fromAccountId !== filterAccountId &&
            t.toAccountId !== filterAccountId
          ) {
            return false;
          }
        }
        if (q) {
          const catName = t.categoryId ? catMap.get(t.categoryId)?.name ?? "" : "";
          const accName = t.accountId ? accMap.get(t.accountId)?.name ?? "" : "";
          const match =
            t.description.toLowerCase().includes(q) ||
            catName.toLowerCase().includes(q) ||
            accName.toLowerCase().includes(q) ||
            t.tags.some((tag) => tag.toLowerCase().includes(q));
          if (!match) return false;
        }
        return true;
      })
      .sort((a, b) =>
        sortAsc ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)
      );
  }, [state.transactions, monthYear, filterType, filterAccountId, search, sortAsc, catMap, accMap]);

  const totalForFilter = useMemo(() => {
    return filtered.reduce((sum, t) => {
      const converted = convertCurrency(t.amount, t.currency, baseCurrency);
      if (t.type === "expense") return sum - converted;
      if (t.type === "income") return sum + converted;
      return sum;
    }, 0);
  }, [filtered, baseCurrency]);

  const allSelected =
    filtered.length > 0 && filtered.every((t) => selectedIds.includes(t.id));

  const toggleAll = () => {
    if (allSelected) setSelectedIds([]);
    else setSelectedIds(filtered.map((t) => t.id));
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkDelete = () => {
    for (const id of selectedIds) deleteTransaction(id);
    setSelectedIds([]);
  };

  const handleDuplicate = (tx: Transaction) => {
    addTransaction({
      type: tx.type,
      amount: tx.amount,
      currency: tx.currency,
      date: todayISO(),
      categoryId: tx.categoryId,
      accountId: tx.accountId,
      fromAccountId: tx.fromAccountId,
      toAccountId: tx.toAccountId,
      description: tx.description,
      tags: tx.tags,
      notes: tx.notes,
    });
    toast({ title: "Entry duplicated", variant: "success" });
  };

  const handleTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(trAmount);
    if (!amt || amt <= 0) {
      toast({ title: "Enter a valid amount", variant: "danger" });
      return;
    }
    if (!trFrom || !trTo || trFrom === trTo) {
      toast({ title: "Select two different accounts", variant: "danger" });
      return;
    }
    addTransaction({
      type: "transfer",
      amount: amt,
      currency: trCurrency,
      date: trDate,
      fromAccountId: trFrom,
      toAccountId: trTo,
      description:
        trDesc.trim() ||
        `Transfer to ${accMap.get(trTo)?.name ?? "account"}`,
      tags: ["transfer"],
      notes: trNotes.trim() || undefined,
    });

    const fromAcc = accMap.get(trFrom);
    const toAcc = accMap.get(trTo);
    if (fromAcc) {
      const delta = convertCurrency(amt, trCurrency, fromAcc.currency);
      updateAccount(fromAcc.id, {
        openingBalance:
          fromAcc.type === "credit_card"
            ? fromAcc.openingBalance + delta
            : fromAcc.openingBalance - delta,
      });
    }
    if (toAcc) {
      const delta = convertCurrency(amt, trCurrency, toAcc.currency);
      updateAccount(toAcc.id, {
        openingBalance:
          toAcc.type === "credit_card"
            ? Math.max(0, toAcc.openingBalance - delta)
            : toAcc.openingBalance + delta,
      });
    }

    toast({ title: "Transfer recorded", variant: "success" });
    setTransferOpen(false);
    setTrAmount("");
    setTrDesc("");
    setTrNotes("");
  };

  const handleExport = () => {
    downloadCSV(
      `finboomer-transactions-${monthYear}.csv`,
      ["Date", "Type", "Category", "Amount", "Currency", "Description", "Account", "Tags", "Notes"],
      filtered.map((t) => [
        t.date,
        t.type,
        t.categoryId ? catMap.get(t.categoryId)?.name ?? "" : "",
        t.amount,
        t.currency,
        t.description,
        t.accountId ? accMap.get(t.accountId)?.name ?? "" : "",
        t.tags.join(";"),
        t.notes ?? "",
      ])
    );
  };

  const isCurrentMonth = monthYear === currentMonthKey();

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Transactions</h1>
          <p className="mt-0.5 text-sm text-[var(--muted-foreground)] tabular-nums">
            {filtered.length} {filtered.length === 1 ? "entry" : "entries"}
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
              aria-label="Search transactions"
              className="h-9 w-full sm:w-52 rounded-lg border border-[var(--input-border)] bg-[var(--input-bg)] pl-9 pr-3 text-sm text-[var(--foreground)] placeholder:text-[var(--subtle-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            />
          </div>

          <Select
            aria-label="Filter by account"
            value={filterAccountId}
            onChange={(e) => setFilterAccountId(e.target.value)}
            className="h-9 w-auto min-w-[140px]"
          >
            <option value="all">All accounts</option>
            <option value="unassigned">Unassigned</option>
            {state.accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.name}
              </option>
            ))}
          </Select>

          <Button
            variant="secondary"
            onClick={handleExport}
            disabled={filtered.length === 0}
          >
            <Download className="h-4 w-4" />
            Export
          </Button>

          {/* + Add Dropdown */}
          <div className="relative" ref={addMenuRef}>
            <Button onClick={() => setAddMenuOpen((v) => !v)}>
              <Plus className="h-4 w-4" />
              Add
              <ChevronDown className="h-3.5 w-3.5" />
            </Button>
            {addMenuOpen && (
              <div className="absolute right-0 top-[calc(100%+6px)] z-40 w-56 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-1.5 shadow-[var(--shadow-popover)]">
                <Link
                  href="/expenses/new?type=expense"
                  onClick={() => setAddMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-[var(--surface-hover)]"
                >
                  <ArrowDownRight className="h-4 w-4 text-[var(--danger)]" />
                  Add Expense
                </Link>
                <Link
                  href="/expenses/new?type=income"
                  onClick={() => setAddMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-[var(--surface-hover)]"
                >
                  <ArrowUpRight className="h-4 w-4 text-[var(--success)]" />
                  Add Income
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setAddMenuOpen(false);
                    setTransferOpen(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-[var(--surface-hover)] cursor-pointer"
                >
                  <ArrowLeftRight className="h-4 w-4 text-[var(--info)]" />
                  Record Transfer
                </button>
                <div className="my-1 border-t border-[var(--border)]" />
                <Link
                  href="/import"
                  onClick={() => setAddMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-[var(--surface-hover)]"
                >
                  <Upload className="h-4 w-4 text-[var(--muted-foreground)]" />
                  Import from CSV
                </Link>
                <Link
                  href="/money/settings/recurring"
                  onClick={() => setAddMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-[var(--surface-hover)]"
                >
                  <Repeat className="h-4 w-4 text-[var(--muted-foreground)]" />
                  Manage recurring templates
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>

      <MoneyTabs />

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          {/* Segmented Filter */}
          <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
            {(
              [
                { id: "expense", label: "Expense" },
                { id: "income", label: "Income" },
                { id: "transfer", label: "Transfer" },
                { id: "all", label: "All" },
              ] as Array<{ id: FilterType; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilterType(tab.id);
                  setSelectedIds([]);
                }}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                  filterType === tab.id
                    ? "bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Period Navigator */}
          <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-1 py-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Previous month"
              onClick={() => setMonthYear((m) => shiftMonth(m, -1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="px-2 text-xs font-medium whitespace-nowrap">
              {isCurrentMonth ? "This Month" : formatMonthLabel(monthYear)}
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

        <div className="inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" />
          Up to date
        </div>
      </div>

      {/* Summary Bar */}
      {filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--subtle-foreground)]">
              Total
            </span>
            <MoneyText
              amount={totalForFilter}
              currency={baseCurrency}
              showSign
              className={cn(
                "text-base font-bold",
                totalForFilter < 0
                  ? "text-[var(--danger)]"
                  : totalForFilter > 0
                  ? "text-[var(--success)]"
                  : "text-[var(--foreground)]"
              )}
            />
          </div>

          {selectedIds.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-[var(--muted-foreground)] tabular-nums">
                {selectedIds.length} selected
              </span>
              <Button variant="danger" size="sm" onClick={handleBulkDelete}>
                <Trash2 className="h-3.5 w-3.5" />
                Delete selected
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Content */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title={
            filterType === "transfer"
              ? "No transfers yet"
              : filterType === "income"
              ? "No income entries yet"
              : filterType === "expense"
              ? "No expenses yet"
              : "No transactions yet"
          }
          description="Tap + to add your first entry, or import a bank statement."
          primaryAction={
            filterType === "transfer"
              ? {
                  label: "Record Transfer",
                  onClick: () => setTransferOpen(true),
                  icon: Plus,
                }
              : {
                  label:
                    filterType === "income" ? "Add Income" : "Add Expense",
                  href:
                    filterType === "income"
                      ? "/expenses/new?type=income"
                      : "/expenses/new?type=expense",
                  icon: Plus,
                }
          }
          secondaryAction={{
            label: "Import CSV",
            href: "/import",
            icon: Upload,
          }}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-[11px] font-semibold uppercase tracking-wider text-[var(--subtle-foreground)]">
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      aria-label="Select all transactions"
                      className="accent-[var(--primary)] cursor-pointer"
                    />
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setSortAsc((v) => !v)}
                      className="inline-flex items-center gap-1 hover:text-[var(--foreground)] cursor-pointer"
                    >
                      Date
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Account</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filtered.map((tx) => {
                  const cat = tx.categoryId ? catMap.get(tx.categoryId) : null;
                  const acc = tx.accountId ? accMap.get(tx.accountId) : null;
                  const fromAcc = tx.fromAccountId ? accMap.get(tx.fromAccountId) : null;
                  const toAcc = tx.toAccountId ? accMap.get(tx.toAccountId) : null;
                  const signedAmt =
                    tx.type === "expense" ? -tx.amount : tx.type === "income" ? tx.amount : tx.amount;

                  return (
                    <tr
                      key={tx.id}
                      className="hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(tx.id)}
                          onChange={() => toggleOne(tx.id)}
                          aria-label={`Select ${tx.description}`}
                          className="accent-[var(--primary)] cursor-pointer"
                        />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-[var(--muted-foreground)] tabular-nums">
                        {formatDate(tx.date, state.user.dateFormat)}
                      </td>
                      <td className="px-4 py-3">
                        {tx.type === "transfer" ? (
                          <div className="inline-flex items-center gap-2">
                            <CategoryBadgeIcon
                              icon="ArrowLeftRight"
                              color="#2364aa"
                              size="sm"
                            />
                            <span className="font-medium text-xs">Transfer</span>
                          </div>
                        ) : cat ? (
                          <div className="inline-flex items-center gap-2">
                            <CategoryBadgeIcon
                              icon={cat.icon}
                              color={cat.color}
                              size="sm"
                            />
                            <span className="font-medium text-xs">{cat.name}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--subtle-foreground)]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap font-semibold">
                        <MoneyText
                          amount={signedAmt}
                          currency={tx.currency}
                          showSign={tx.type !== "transfer"}
                          className={
                            tx.type === "expense"
                              ? "text-[var(--danger)]"
                              : tx.type === "income"
                              ? "text-[var(--success)]"
                              : "text-[var(--info)]"
                          }
                        />
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-sm text-[var(--foreground)] max-w-[260px] truncate">
                          {tx.description || "—"}
                        </p>
                        {tx.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-0.5">
                            {tx.tags.map((tag) => (
                              <Badge key={tag} variant="neutral" className="text-[10px] px-1.5 py-0">
                                {tag}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--muted-foreground)] whitespace-nowrap">
                        {tx.type === "transfer"
                          ? `${fromAcc?.name ?? "—"} → ${toAcc?.name ?? "—"}`
                          : acc?.name ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="Duplicate"
                            aria-label="Duplicate entry"
                            onClick={() => handleDuplicate(tx)}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                          {tx.type !== "transfer" && (
                            <Link href={`/expenses/new?edit=${tx.id}`}>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                title="Edit"
                                aria-label="Edit entry"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            </Link>
                          )}
                          <Button
                            variant="danger-ghost"
                            size="icon-sm"
                            title="Delete"
                            aria-label="Delete entry"
                            onClick={() => deleteTransaction(tx.id)}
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

      {/* Record Transfer Modal */}
      <Modal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title="Record Transfer"
        description="Move money between two of your accounts."
        maxWidth="md"
      >
        <form onSubmit={handleTransferSubmit} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="tr-amount">Amount *</Label>
              <Input
                id="tr-amount"
                type="number"
                step="any"
                required
                value={trAmount}
                onChange={(e) => setTrAmount(e.target.value)}
                placeholder="0"
                className="tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tr-curr">Currency</Label>
              <Select
                id="tr-curr"
                value={trCurrency}
                onChange={(e) => setTrCurrency(e.target.value as CurrencyCode)}
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="tr-from">From Account *</Label>
              <Select
                id="tr-from"
                required
                value={trFrom}
                onChange={(e) => setTrFrom(e.target.value)}
              >
                <option value="">Select account</option>
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tr-to">To Account *</Label>
              <Select
                id="tr-to"
                required
                value={trTo}
                onChange={(e) => setTrTo(e.target.value)}
              >
                <option value="">Select account</option>
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tr-date">Date</Label>
            <Input
              id="tr-date"
              type="date"
              value={trDate}
              onChange={(e) => setTrDate(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tr-desc">Description</Label>
            <Input
              id="tr-desc"
              value={trDesc}
              onChange={(e) => setTrDesc(e.target.value)}
              placeholder="Credit card bill payment, savings move..."
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tr-notes">Notes</Label>
            <Textarea
              id="tr-notes"
              value={trNotes}
              onChange={(e) => setTrNotes(e.target.value)}
              placeholder="Optional reference number or memo"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border)]">
            <Button type="button" variant="secondary" onClick={() => setTransferOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Record Transfer</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function TransactionsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-[var(--muted-foreground)]">
          Loading transactions...
        </div>
      }
    >
      <TransactionsInner />
    </Suspense>
  );
}
