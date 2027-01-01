"use client";

import React, { Suspense, useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Plus,
  Search,
  ChevronRight,
  Trash2,
} from "lucide-react";
import { useStore } from "@/components/providers/store-provider";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { CategoryBadgeIcon } from "@/components/ui/category-icon";
import { CURRENCIES } from "@/lib/constants";
import { convertCurrency, formatCurrency } from "@/lib/formatters";
import type { CurrencyCode } from "@/lib/types";
import { cn, isValidISODate, todayISO } from "@/lib/utils";

const NEW_CAT_COLORS = [
  "#1e6f43",
  "#2b6cb0",
  "#0d9488",
  "#ea580c",
  "#d97706",
  "#dc2626",
  "#7c3aed",
  "#db2777",
];

function ExpenseFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialType =
    searchParams.get("type") === "income" ? "income" : "expense";
  const editId = searchParams.get("edit");
  const {
    state,
    allState,
    addTransaction,
    addTransactionsBulk,
    updateTransaction,
    addCategory,
  } = useStore();
  const { toast } = useToast();

  const editingTx = useMemo(
    () =>
      editId
        ? allState.transactions.find((t) => t.id === editId && t.type !== "transfer") ?? null
        : null,
    [editId, allState.transactions]
  );

  const [type, setType] = useState<"expense" | "income">(
    editingTx?.type === "income" ? "income" : initialType
  );
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>(state.user.baseCurrency);
  const [accountId, setAccountId] = useState("");
  const [date, setDate] = useState(todayISO());
  const [categoryId, setCategoryId] = useState("");
  const [description, setDescription] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [note, setNote] = useState("");

  // Category picker modal
  const [catPickerOpen, setCatPickerOpen] = useState(false);
  const [catSearch, setCatSearch] = useState("");
  const [newCatName, setNewCatName] = useState("");
  const [newCatColor, setNewCatColor] = useState(NEW_CAT_COLORS[0] ?? "#1e6f43");
  const [showCreateCat, setShowCreateCat] = useState(false);

  // Bulk entry mode
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkRows, setBulkRows] = useState<
    Array<{ date: string; description: string; amount: string; categoryId: string }>
  >([
    { date: todayISO(), description: "", amount: "", categoryId: "" },
    { date: todayISO(), description: "", amount: "", categoryId: "" },
  ]);

  useEffect(() => {
    if (!editingTx) return;
    setType(editingTx.type === "income" ? "income" : "expense");
    setAmount(String(editingTx.amount));
    setCurrency(editingTx.currency);
    setAccountId(editingTx.accountId ?? "");
    setDate(editingTx.date);
    setCategoryId(editingTx.categoryId ?? "");
    setDescription(editingTx.description);
    setTagsText(editingTx.tags.join(", "));
    setNote(editingTx.notes ?? "");
  }, [editingTx]);

  const categoriesForType = useMemo(
    () => state.categories.filter((c) => c.type === type),
    [state.categories, type]
  );

  const filteredCategories = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    if (!q) return categoriesForType;
    return categoriesForType.filter((c) => c.name.toLowerCase().includes(q));
  }, [categoriesForType, catSearch]);

  const selectedCategory = useMemo(
    () => state.categories.find((c) => c.id === categoryId) ?? null,
    [state.categories, categoryId]
  );

  const parsedAmount = Number(amount) || 0;

  const selectedAccount = useMemo(
    () => state.accounts.find((a) => a.id === accountId) ?? null,
    [state.accounts, accountId]
  );

  const convertedToAccount = useMemo(() => {
    if (!selectedAccount || parsedAmount <= 0) return null;
    if (currency === selectedAccount.currency) return null;
    return convertCurrency(
      parsedAmount,
      currency,
      selectedAccount.currency,
      state.exchangeRates
    );
  }, [selectedAccount, parsedAmount, currency, state.exchangeRates]);

  const handleAccountChange = (nextId: string) => {
    setAccountId(nextId);
    if (!editingTx && nextId) {
      const acc = state.accounts.find((a) => a.id === nextId);
      if (acc) setCurrency(acc.currency);
    }
  };

  const handleCreateCategory = () => {
    if (!newCatName.trim()) return;
    const created = addCategory({
      name: newCatName.trim(),
      type,
      icon: "Tag",
      color: newCatColor,
      excludedFromTotals: false,
    });
    setCategoryId(created.id);
    setNewCatName("");
    setShowCreateCat(false);
    setCatPickerOpen(false);
    toast({ title: "Category created", description: created.name, variant: "success" });
  };

  const handleSave = (saveAndNext: boolean) => {
    if (parsedAmount <= 0) {
      toast({ title: "Enter an amount greater than 0", variant: "danger" });
      return;
    }
    if (!isValidISODate(date)) {
      toast({ title: "Enter a valid date", variant: "danger" });
      return;
    }

    const tags = tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const payload = {
      type,
      amount: parsedAmount,
      currency,
      date,
      accountId: accountId || undefined,
      categoryId: categoryId || undefined,
      description: description.trim() || selectedCategory?.name || (type === "income" ? "Income" : "Expense"),
      tags,
      notes: note.trim() || undefined,
    };

    if (editingTx) {
      updateTransaction(editingTx.id, payload);
      toast({ title: "Saved", variant: "success" });
      router.push("/transactions");
    } else {
      addTransaction(payload);
      toast({ title: "Saved", description: formatCurrency(parsedAmount, currency), variant: "success" });
      if (saveAndNext) {
        setAmount("");
        setDescription("");
        setNote("");
        setTagsText("");
      } else {
        router.push("/transactions");
      }
    }
  };

  const handleBulkSave = () => {
    const valid = bulkRows.filter((r) => Number(r.amount) > 0);
    if (valid.length === 0) {
      toast({ title: "Add at least one row with an amount", variant: "danger" });
      return;
    }
    if (valid.some((r) => !isValidISODate(r.date))) {
      toast({ title: "Every row needs a valid date", variant: "danger" });
      return;
    }
    addTransactionsBulk(
      valid.map((r) => ({
        type,
        amount: Number(r.amount),
        currency,
        date: r.date,
        accountId: accountId || undefined,
        categoryId: r.categoryId || undefined,
        description: r.description.trim() || (type === "income" ? "Income" : "Expense"),
        tags: [],
      }))
    );
    toast({ title: `Saved ${valid.length} entries`, variant: "success" });
    router.push("/transactions");
  };

  if (editId && !editingTx) {
    return (
      <div className="mx-auto max-w-2xl space-y-3 py-16 text-center">
        <h1 className="text-lg font-semibold">This entry no longer exists</h1>
        <Link
          href="/transactions"
          className="text-sm font-medium text-[var(--primary)] hover:underline"
        >
          Back to transactions
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      {/* Header */}
      <div className="space-y-2">
        <Link
          href="/transactions"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Expenses
        </Link>
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold tracking-tight">
            {editingTx
              ? type === "income"
                ? "Edit Income"
                : "Edit Expense"
              : type === "income"
              ? "Add Income"
              : "Add Expense"}
          </h1>

          {/* Expense | Income toggle */}
          <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
            <button
              type="button"
              onClick={() => {
                setType("expense");
                setCategoryId("");
              }}
              className={cn(
                "rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                type === "expense"
                  ? "bg-[var(--danger-soft)] text-[var(--danger)]"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              )}
            >
              Expense
            </button>
            <button
              type="button"
              onClick={() => {
                setType("income");
                setCategoryId("");
              }}
              className={cn(
                "rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                type === "income"
                  ? "bg-[var(--success-soft)] text-[var(--success)]"
                  : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              )}
            >
              Income
            </button>
          </div>
        </div>
      </div>

      {!bulkMode ? (
        <>
          {/* DETAILS card */}
          <Card className="p-5 space-y-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--subtle-foreground)]">
              Details
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="tx-amount">Amount</Label>
                <Input
                  id="tx-amount"
                  type="number"
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  className="h-11 text-lg font-semibold tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tx-curr">Currency</Label>
                <Select
                  id="tx-curr"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="h-11"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="tx-acc">Account</Label>
                {state.accounts.length === 0 ? (
                  <div className="flex h-9 items-center justify-between rounded-lg border border-dashed border-[var(--border-strong)] px-3 text-xs">
                    <span className="text-[var(--muted-foreground)]">
                      No accounts yet
                    </span>
                    <Link
                      href="/accounts"
                      className="font-semibold text-[var(--primary)] hover:underline"
                    >
                      Add your first account
                    </Link>
                  </div>
                ) : (
                  <Select
                    id="tx-acc"
                    value={accountId}
                    onChange={(e) => handleAccountChange(e.target.value)}
                  >
                    <option value="">None</option>
                    {state.accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.currency})
                      </option>
                    ))}
                  </Select>
                )}
                {convertedToAccount !== null && selectedAccount && (
                  <p className="text-[11px] text-[var(--muted-foreground)]">
                    ≈{" "}
                    <span className="font-medium text-[var(--foreground)]">
                      {formatCurrency(convertedToAccount, selectedAccount.currency, {
                        maximumFractionDigits: 2,
                      })}
                    </span>{" "}
                    will be {type === "income" ? "added to" : "deducted from"}{" "}
                    {selectedAccount.name}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tx-date">Date</Label>
                <Input
                  id="tx-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
            </div>

            {/* Category Picker Chip */}
            <div className="space-y-1.5">
              <Label>Category</Label>
              <button
                type="button"
                onClick={() => setCatPickerOpen(true)}
                className="flex h-11 w-full items-center justify-between rounded-lg border border-[var(--input-border)] bg-[var(--input-bg)] px-3 text-sm hover:border-[var(--primary)] transition-colors cursor-pointer"
              >
                {selectedCategory ? (
                  <span className="flex items-center gap-2.5">
                    <CategoryBadgeIcon
                      icon={selectedCategory.icon}
                      color={selectedCategory.color}
                      size="sm"
                    />
                    <span className="font-medium text-[var(--foreground)]">
                      {selectedCategory.name}
                    </span>
                  </span>
                ) : (
                  <span className="text-[var(--subtle-foreground)]">
                    Choose a category
                  </span>
                )}
                <ChevronRight className="h-4 w-4 text-[var(--subtle-foreground)]" />
              </button>
            </div>
          </Card>

          {/* NOTES card */}
          <Card className="p-5 space-y-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--subtle-foreground)]">
              Notes
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="tx-desc">Description</Label>
              <Input
                id="tx-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  type === "income" ? "Monthly salary, dividend..." : "Grocery run, coffee..."
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tx-tags">Tags</Label>
              <Input
                id="tx-tags"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="comma, separated"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tx-note">Note</Label>
              <Textarea
                id="tx-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Extra details"
              />
            </div>
          </Card>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {!editingTx ? (
              <button
                type="button"
                onClick={() => setBulkMode(true)}
                className="text-xs font-medium text-[var(--primary)] hover:underline cursor-pointer"
              >
                Add several at once →
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <Link href="/transactions">
                <Button type="button" variant="secondary">
                  Cancel
                </Button>
              </Link>
              {!editingTx && (
                <Button
                  type="button"
                  variant="soft"
                  onClick={() => handleSave(true)}
                >
                  <Plus className="h-4 w-4" />
                  Save &amp; next
                </Button>
              )}
              <Button
                type="button"
                disabled={parsedAmount <= 0}
                onClick={() => handleSave(false)}
                className="tabular-nums"
              >
                {parsedAmount > 0
                  ? `Save ${formatCurrency(parsedAmount, currency)}`
                  : "Save"}
              </Button>
            </div>
          </div>
        </>
      ) : (
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Add several entries at once</h2>
            <button
              type="button"
              onClick={() => setBulkMode(false)}
              className="text-xs font-medium text-[var(--primary)] hover:underline cursor-pointer"
            >
              ← Single entry mode
            </button>
          </div>
          <div className="space-y-2">
            {bulkRows.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <Input
                  type="date"
                  className="col-span-3"
                  value={row.date}
                  onChange={(e) =>
                    setBulkRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, date: e.target.value } : r))
                    )
                  }
                />
                <Input
                  placeholder="Description"
                  className="col-span-4"
                  value={row.description}
                  onChange={(e) =>
                    setBulkRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r))
                    )
                  }
                />
                <Select
                  className="col-span-2"
                  value={row.categoryId}
                  onChange={(e) =>
                    setBulkRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, categoryId: e.target.value } : r))
                    )
                  }
                >
                  <option value="">Cat.</option>
                  {categoriesForType.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
                <Input
                  type="number"
                  placeholder="Amt"
                  className="col-span-2 tabular-nums"
                  value={row.amount}
                  onChange={(e) =>
                    setBulkRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, amount: e.target.value } : r))
                    )
                  }
                />
                <Button
                  variant="danger-ghost"
                  size="icon-sm"
                  className="col-span-1"
                  onClick={() =>
                    setBulkRows((prev) => prev.filter((_, i) => i !== idx))
                  }
                  disabled={bulkRows.length <= 1}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() =>
              setBulkRows((prev) => [
                ...prev,
                { date: todayISO(), description: "", amount: "", categoryId: "" },
              ])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Add row
          </Button>
          <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-3">
            <Button variant="secondary" onClick={() => setBulkMode(false)}>
              Cancel
            </Button>
            <Button onClick={handleBulkSave}>Save all entries</Button>
          </div>
        </Card>
      )}

      {/* Searchable Category Picker Modal */}
      <Modal
        open={catPickerOpen}
        onClose={() => {
          setCatPickerOpen(false);
          setShowCreateCat(false);
        }}
        title={type === "income" ? "Choose income category" : "Choose expense category"}
        maxWidth="lg"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--subtle-foreground)]" />
              <Input
                value={catSearch}
                onChange={(e) => setCatSearch(e.target.value)}
                placeholder="Search categories..."
                className="pl-9"
              />
            </div>
            <Button
              type="button"
              variant="soft"
              size="icon"
              aria-label="Create category"
              onClick={() => setShowCreateCat((v) => !v)}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          {showCreateCat && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 space-y-3">
              <Input
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="New category name"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {NEW_CAT_COLORS.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setNewCatColor(col)}
                      className={cn(
                        "h-6 w-6 rounded-full cursor-pointer",
                        newCatColor === col && "ring-2 ring-offset-2 ring-[var(--primary)]"
                      )}
                      style={{ backgroundColor: col }}
                      aria-label={`Select color ${col}`}
                    />
                  ))}
                </div>
                <Button size="sm" onClick={handleCreateCategory}>
                  Create
                </Button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {filteredCategories.map((cat) => {
              const active = categoryId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategoryId(cat.id);
                    setCatPickerOpen(false);
                  }}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition-all cursor-pointer",
                    active
                      ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                      : "border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)]"
                  )}
                >
                  <CategoryBadgeIcon icon={cat.icon} color={cat.color} size="md" />
                  <span className="text-xs font-medium leading-tight">
                    {cat.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function NewExpensePage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-[var(--muted-foreground)]">
          Loading entry form...
        </div>
      }
    >
      <ExpenseFormInner />
    </Suspense>
  );
}
