"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, Trash2, CheckCircle2 } from "lucide-react";
import { useStore } from "@/components/providers/store-provider";
import { useToast } from "@/components/providers/toast-provider";
import { MoneyTabs } from "@/components/layout/money-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { MoneyText } from "@/components/ui/money-text";
import { CategoryBadgeIcon } from "@/components/ui/category-icon";
import { CURRENCIES } from "@/lib/constants";
import { formatDate } from "@/lib/formatters";
import type { CurrencyCode, RecurringPayment } from "@/lib/types";
import { addMonthsISO, isValidISODate, toLocalISODate, todayISO } from "@/lib/utils";

function advanceDate(dateStr: string, freq: RecurringPayment["frequency"]): string {
  if (freq === "weekly") {
    const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return todayISO();
    d.setDate(d.getDate() + 7);
    return toLocalISODate(d);
  }
  return addMonthsISO(dateStr, freq === "quarterly" ? 3 : freq === "yearly" ? 12 : 1);
}

export default function RecurringPaymentsPage() {
  const {
    state,
    addRecurring,
    updateRecurring,
    toggleRecurring,
    deleteRecurring,
    addTransaction,
  } = useStore();
  const { toast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<"expense" | "income">("expense");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>(state.user.baseCurrency);
  const [categoryId, setCategoryId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [frequency, setFrequency] = useState<RecurringPayment["frequency"]>("monthly");
  const [nextDueDate, setNextDueDate] = useState(todayISO());

  const catMap = new Map(state.categories.map((c) => [c.id, c]));

  const openNew = () => {
    setName("");
    setType("expense");
    setAmount("");
    setCurrency(state.user.baseCurrency);
    setCategoryId("");
    setAccountId("");
    setFrequency("monthly");
    setNextDueDate(todayISO());
    setModalOpen(true);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (!(Number(amount) > 0)) {
      toast({ title: "Enter an amount greater than 0", variant: "danger" });
      return;
    }
    if (!isValidISODate(nextDueDate)) {
      toast({ title: "Enter a valid due date", variant: "danger" });
      return;
    }
    addRecurring({
      name: name.trim(),
      type,
      amount: Number(amount),
      currency,
      categoryId: categoryId || undefined,
      accountId: accountId || undefined,
      frequency,
      nextDueDate,
      active: true,
    });
    setModalOpen(false);
    toast({ title: "Recurring template saved", variant: "success" });
  };

  const handleConfirmLog = (rec: RecurringPayment) => {
    addTransaction({
      type: rec.type,
      amount: rec.amount,
      currency: rec.currency,
      date: todayISO(),
      categoryId: rec.categoryId,
      accountId: rec.accountId,
      profileId: rec.profileId,
      description: rec.name,
      tags: ["recurring"],
    });
    updateRecurring(rec.id, { nextDueDate: advanceDate(rec.nextDueDate, rec.frequency) });
    toast({ title: "Logged transaction", description: rec.name, variant: "success" });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/money/settings"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Money Settings
          </Link>
          <h1 className="text-2xl font-bold tracking-tight">Recurring Payments</h1>
        </div>
        <Button onClick={openNew}>
          <Plus className="h-4 w-4" />
          New template
        </Button>
      </div>

      <MoneyTabs />

      {state.recurringPayments.length === 0 ? (
        <Card className="p-10 text-center text-sm text-[var(--muted-foreground)]">
          No recurring templates yet. Add rent, salary, SIPs, or subscriptions.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {state.recurringPayments.map((rec) => {
            const cat = rec.categoryId ? catMap.get(rec.categoryId) : null;
            return (
              <Card key={rec.id} className="p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {cat ? (
                      <CategoryBadgeIcon icon={cat.icon} color={cat.color} size="sm" />
                    ) : (
                      <CategoryBadgeIcon icon="Repeat" color="#1e6f43" size="sm" />
                    )}
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold truncate">{rec.name}</h3>
                      <p className="text-xs text-[var(--muted-foreground)] capitalize">
                        {rec.frequency} · Next due {formatDate(rec.nextDueDate, state.user.dateFormat)}
                      </p>
                    </div>
                  </div>
                  <MoneyText
                    amount={rec.type === "expense" ? -rec.amount : rec.amount}
                    currency={rec.currency}
                    showSign
                    className={
                      rec.type === "expense"
                        ? "text-sm font-bold text-[var(--danger)]"
                        : "text-sm font-bold text-[var(--success)]"
                    }
                  />
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleRecurring(rec.id)}
                      className="cursor-pointer"
                    >
                      <Badge variant={rec.active ? "success" : "neutral"}>
                        {rec.active ? "Active" : "Paused"}
                      </Badge>
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={() => handleConfirmLog(rec)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirm &amp; log
                    </Button>
                    <Button
                      variant="danger-ghost"
                      size="icon-sm"
                      aria-label="Delete template"
                      onClick={() => deleteRecurring(rec.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Recurring Template"
        maxWidth="md"
      >
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="rec-name">Name *</Label>
            <Input id="rec-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Apartment Rent" />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="rec-type">Type</Label>
              <Select
                id="rec-type"
                value={type}
                onChange={(e) => {
                  setType(e.target.value as "expense" | "income");
                  setCategoryId("");
                }}
              >
                <option value="expense">Expense</option>
                <option value="income">Income</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rec-amount">Amount *</Label>
              <Input id="rec-amount" type="number" step="any" required value={amount} onChange={(e) => setAmount(e.target.value)} className="tabular-nums" />
            </div>
            <div className="space-y-1.5">
              <Label>Currency</Label>
              <Select value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)}>
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.code}</option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">None</option>
                {state.categories.filter((c) => c.type === type).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Account</Label>
              <Select
                value={accountId}
                onChange={(e) => {
                  setAccountId(e.target.value);
                  const acc = state.accounts.find((a) => a.id === e.target.value);
                  if (acc) setCurrency(acc.currency);
                }}
              >
                <option value="">None</option>
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Frequency</Label>
              <Select value={frequency} onChange={(e) => setFrequency(e.target.value as RecurringPayment["frequency"])}>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="yearly">Yearly</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Next Due Date</Label>
              <Input type="date" value={nextDueDate} onChange={(e) => setNextDueDate(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save template</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
