"use client";

import React, { Suspense, useState, useEffect, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CreditCard,
  Plus,
  Download,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useStore } from "@/components/providers/store-provider";
import { useToast } from "@/components/providers/toast-provider";
import { WealthTabs } from "@/components/layout/wealth-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { MoneyText } from "@/components/ui/money-text";
import { CURRENCIES, LIABILITY_TYPES } from "@/lib/constants";
import { convertCurrency, formatDate } from "@/lib/formatters";
import { downloadCSV } from "@/lib/csv-export";
import type { CurrencyCode, Liability, LiabilityType } from "@/lib/types";
import { isValidISODate, todayISO } from "@/lib/utils";

function LiabilitiesInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { state, addLiability, updateLiability, deleteLiability } = useStore();
  const { toast } = useToast();
  const baseCurrency = state.user.baseCurrency;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Liability | null>(null);
  const [showMore, setShowMore] = useState(false);

  // Form state
  const [name, setName] = useState("");
  const [type, setType] = useState<LiabilityType>("home_loan");
  const [currency, setCurrency] = useState<CurrencyCode>(baseCurrency);
  const [outstanding, setOutstanding] = useState("");
  const [principal, setPrincipal] = useState("");
  const [interestRate, setInterestRate] = useState("");
  const [monthlyEmi, setMonthlyEmi] = useState("");
  const [startDate, setStartDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState("");
  const [firstEmiDate, setFirstEmiDate] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (searchParams.get("new") === "1" || searchParams.get("action") === "new") {
      openNew();
      // Drop the parameter, so the same menu item works again and a reload doesn't reopen it
      router.replace("/liabilities", { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const openNew = () => {
    setEditing(null);
    setName("");
    setType("home_loan");
    setCurrency(baseCurrency);
    setOutstanding("");
    setPrincipal("");
    setInterestRate("");
    setMonthlyEmi("");
    setStartDate(todayISO());
    setDueDate("");
    setFirstEmiDate("");
    setNotes("");
    setShowMore(false);
    setModalOpen(true);
  };

  const openEdit = (l: Liability) => {
    setEditing(l);
    setName(l.name);
    setType(l.type);
    setCurrency(l.currency);
    setOutstanding(String(l.outstandingAmount));
    setPrincipal(String(l.principalAmount));
    setInterestRate(String(l.interestRate));
    setMonthlyEmi(String(l.monthlyEmi));
    setStartDate(l.startDate);
    setDueDate(l.dueDate);
    setFirstEmiDate(l.firstEmiDate ?? "");
    setNotes(l.notes ?? "");
    setShowMore(Boolean(l.notes));
    setModalOpen(true);
  };

  const totalOutstanding = useMemo(
    () =>
      state.liabilities.reduce(
        (sum, l) =>
          sum +
          convertCurrency(l.outstandingAmount, l.currency, baseCurrency, state.exchangeRates),
        0
      ),
    [state.liabilities, baseCurrency, state.exchangeRates]
  );

  const totalEmi = useMemo(
    () =>
      state.liabilities.reduce(
        (sum, l) =>
          sum + convertCurrency(l.monthlyEmi, l.currency, baseCurrency, state.exchangeRates),
        0
      ),
    [state.liabilities, baseCurrency, state.exchangeRates]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !startDate || !dueDate) {
      toast({
        title: "Please fill required fields",
        description: "Name, start date, and due date are required.",
        variant: "danger",
      });
      return;
    }

    if (
      !isValidISODate(startDate) ||
      !isValidISODate(dueDate) ||
      (firstEmiDate && !isValidISODate(firstEmiDate))
    ) {
      toast({ title: "Enter valid dates", variant: "danger" });
      return;
    }
    if (dueDate < startDate) {
      toast({ title: "The due date can't be before the start date", variant: "danger" });
      return;
    }

    const payload: Omit<Liability, "id" | "createdAt"> = {
      name: name.trim(),
      type,
      currency,
      outstandingAmount: Number(outstanding) || 0,
      principalAmount: Number(principal) || Number(outstanding) || 0,
      interestRate: Number(interestRate) || 0,
      monthlyEmi: Number(monthlyEmi) || 0,
      startDate,
      dueDate,
      firstEmiDate: firstEmiDate || undefined,
      notes: notes.trim() || undefined,
    };

    if (editing) {
      updateLiability(editing.id, payload);
      toast({ title: "Liability updated", variant: "success" });
    } else {
      addLiability(payload);
      toast({ title: "Liability added", variant: "success" });
    }
    setModalOpen(false);
  };

  const handleExport = () => {
    downloadCSV(
      "finboomer-liabilities.csv",
      [
        "Name",
        "Type",
        "Currency",
        "Principal",
        "Outstanding",
        "Interest Rate %",
        "Monthly EMI",
        "Start Date",
        "Due Date",
        "Notes",
      ],
      state.liabilities.map((l) => [
        l.name,
        LIABILITY_TYPES.find((t) => t.id === l.type)?.label ?? l.type,
        l.currency,
        l.principalAmount,
        l.outstandingAmount,
        l.interestRate,
        l.monthlyEmi,
        l.startDate,
        l.dueDate,
        l.notes ?? "",
      ])
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Liabilities</h1>
          <p className="mt-0.5 text-sm text-[var(--muted-foreground)] tabular-nums">
            {state.liabilities.length}{" "}
            {state.liabilities.length === 1 ? "liability" : "liabilities"}
            {state.liabilities.length > 0 && (
              <>
                {" · "}
                <MoneyText
                  amount={totalOutstanding}
                  currency={baseCurrency}
                  className="font-medium text-[var(--danger)]"
                />{" "}
                outstanding
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={handleExport}
            disabled={state.liabilities.length === 0}
          >
            <Download className="h-4 w-4" />
            Export
          </Button>
          <Button onClick={openNew}>
            <Plus className="h-4 w-4" />
            Add Liability
          </Button>
        </div>
      </div>

      <WealthTabs />

      {state.liabilities.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="No liabilities yet"
          description="Track home loans, auto loans, personal loans, and EMIs to see your true net worth and payoff progress."
          primaryAction={{
            label: "Add Liability",
            onClick: openNew,
            icon: Plus,
          }}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Card className="p-4">
              <p className="text-xs font-medium text-[var(--muted-foreground)]">
                Total Outstanding
              </p>
              <p className="mt-1 text-2xl font-bold text-[var(--danger)]">
                <MoneyText amount={totalOutstanding} currency={baseCurrency} />
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-[var(--muted-foreground)]">
                Total Monthly EMI
              </p>
              <p className="mt-1 text-2xl font-bold text-[var(--foreground)]">
                <MoneyText amount={totalEmi} currency={baseCurrency} />
              </p>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {state.liabilities.map((item) => {
              const paid = Math.max(0, item.principalAmount - item.outstandingAmount);
              const pct =
                item.principalAmount > 0
                  ? Math.min(100, (paid / item.principalAmount) * 100)
                  : 0;
              const typeLabel =
                LIABILITY_TYPES.find((t) => t.id === item.type)?.label ?? item.type;

              return (
                <Card key={item.id} className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Badge variant="neutral" className="mb-1.5">
                        {typeLabel}
                      </Badge>
                      <h3 className="text-base font-semibold">{item.name}</h3>
                      <p className="text-xs text-[var(--muted-foreground)] mt-0.5 tabular-nums">
                        {item.interestRate}% APR · Due{" "}
                        {formatDate(item.dueDate, state.user.dateFormat)}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Edit ${item.name}`}
                        onClick={() => openEdit(item)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="danger-ghost"
                        size="icon-sm"
                        aria-label={`Delete ${item.name}`}
                        onClick={() => deleteLiability(item.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <p className="text-[var(--muted-foreground)]">Outstanding</p>
                      <p className="mt-0.5 text-sm font-bold text-[var(--danger)]">
                        <MoneyText amount={item.outstandingAmount} currency={item.currency} />
                      </p>
                    </div>
                    <div>
                      <p className="text-[var(--muted-foreground)]">Principal</p>
                      <p className="mt-0.5 text-sm font-semibold">
                        <MoneyText amount={item.principalAmount} currency={item.currency} />
                      </p>
                    </div>
                    <div>
                      <p className="text-[var(--muted-foreground)]">Monthly EMI</p>
                      <p className="mt-0.5 text-sm font-semibold">
                        <MoneyText amount={item.monthlyEmi} currency={item.currency} />
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                      <div
                        className="h-full rounded-full bg-[var(--success)] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-[var(--muted-foreground)]">
                      <span className="tabular-nums">{pct.toFixed(0)}% paid off</span>
                      <span>
                        <MoneyText amount={paid} currency={item.currency} /> repaid
                      </span>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}

      {/* Add / Edit Liability Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Liability" : "Add Liability"}
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="liab-name">Name *</Label>
              <Input
                id="liab-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Home Loan - SBI"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="liab-type">Type *</Label>
              <Select
                id="liab-type"
                value={type}
                onChange={(e) => setType(e.target.value as LiabilityType)}
              >
                {LIABILITY_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="liab-currency">Currency</Label>
              <Select
                id="liab-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="liab-out">Outstanding Amount</Label>
              <Input
                id="liab-out"
                type="number"
                step="any"
                value={outstanding}
                onChange={(e) => setOutstanding(e.target.value)}
                placeholder="0"
                className="tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="liab-prin">Principal Amount</Label>
              <Input
                id="liab-prin"
                type="number"
                step="any"
                value={principal}
                onChange={(e) => setPrincipal(e.target.value)}
                placeholder="0"
                className="tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="liab-rate">Interest Rate (%)</Label>
              <Input
                id="liab-rate"
                type="number"
                step="any"
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
                placeholder="8.5"
                className="tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="liab-emi">Monthly EMI</Label>
              <Input
                id="liab-emi"
                type="number"
                step="any"
                value={monthlyEmi}
                onChange={(e) => setMonthlyEmi(e.target.value)}
                placeholder="0"
                className="tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="liab-start">Start Date *</Label>
              <Input
                id="liab-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="liab-due">Due Date *</Label>
              <Input
                id="liab-due"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="liab-first-emi">First EMI Date (optional)</Label>
            <Input
              id="liab-first-emi"
              type="date"
              value={firstEmiDate}
              onChange={(e) => setFirstEmiDate(e.target.value)}
            />
            <p className="text-[11px] text-[var(--muted-foreground)]">
              Optional. Set this if the first EMI was due more than a month after the loan started, or the schedule matches your bank&apos;s.
            </p>
          </div>

          <div className="border-t border-[var(--border)] pt-3">
            <button
              type="button"
              onClick={() => setShowMore((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
            >
              {showMore ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              More details
            </button>
            {showMore && (
              <div className="mt-3 space-y-1.5">
                <Label htmlFor="liab-notes">Notes</Label>
                <Textarea
                  id="liab-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Lender account number, prepayment terms..."
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">
              {editing ? "Save changes" : "Add Liability"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function LiabilitiesPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-[var(--muted-foreground)]">
          Loading liabilities...
        </div>
      }
    >
      <LiabilitiesInner />
    </Suspense>
  );
}
