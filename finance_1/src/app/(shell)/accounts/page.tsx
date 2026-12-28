"use client";

import React, { useState, useMemo } from "react";
import {
  Landmark,
  CreditCard,
  Banknote,
  Wallet,
  Briefcase,
  Package,
  Plus,
  Pencil,
  Trash2,
} from "lucide-react";
import { useStore } from "@/components/providers/store-provider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { MoneyText } from "@/components/ui/money-text";
import { AccountModal } from "@/features/accounts/account-modal";
import { computeAccountBalance } from "@/lib/calculations";
import { convertCurrency } from "@/lib/formatters";
import type { Account, AccountType } from "@/lib/types";
import { cn } from "@/lib/utils";

const TYPE_META: Record<AccountType, { label: string; icon: typeof Landmark; group: string }> = {
  bank: { label: "Bank account", icon: Landmark, group: "Bank accounts" },
  credit_card: { label: "Credit card", icon: CreditCard, group: "Credit cards" },
  broker: { label: "Broker", icon: Briefcase, group: "Brokerages" },
  wallet: { label: "Wallet", icon: Wallet, group: "Wallets" },
  cash: { label: "Cash", icon: Banknote, group: "Cash & other" },
  other: { label: "Other", icon: Package, group: "Cash & other" },
};

export default function AccountsPage() {
  const { state, deleteAccount } = useStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const baseCurrency = state.user.baseCurrency;

  const grouped = useMemo(() => {
    const groups: Record<string, Account[]> = {};
    for (const acc of state.accounts) {
      const groupName = TYPE_META[acc.type].group;
      if (!groups[groupName]) groups[groupName] = [];
      groups[groupName].push(acc);
    }
    return groups;
  }, [state.accounts]);

  const balancesById = useMemo(() => {
    const map = new Map<string, number>();
    for (const acc of state.accounts) {
      map.set(
        acc.id,
        computeAccountBalance(acc, state.transactions, state.exchangeRates)
      );
    }
    return map;
  }, [state.accounts, state.transactions, state.exchangeRates]);

  const totals = useMemo(() => {
    let liquid = 0;
    let cardOutstanding = 0;
    for (const acc of state.accounts) {
      const nativeBal = balancesById.get(acc.id) ?? acc.openingBalance;
      const val = convertCurrency(
        nativeBal,
        acc.currency,
        baseCurrency,
        state.exchangeRates
      );
      if (acc.type === "credit_card") cardOutstanding += val;
      else liquid += val;
    }
    return { liquid, cardOutstanding };
  }, [state.accounts, balancesById, baseCurrency, state.exchangeRates]);

  const openNew = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (acc: Account) => {
    setEditing(acc);
    setModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Accounts</h1>
          <p className="mt-0.5 text-sm text-[var(--muted-foreground)] tabular-nums">
            {state.accounts.length}{" "}
            {state.accounts.length === 1 ? "account" : "accounts"}
          </p>
        </div>
        <Button onClick={openNew}>
          <Plus className="h-4 w-4" />
          Add account
        </Button>
      </div>

      {state.accounts.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="No accounts yet"
          description="Add your banks and brokers to manage balances, holdings and transactions in one place."
          primaryAction={{
            label: "Add account",
            onClick: openNew,
            icon: Plus,
          }}
        />
      ) : (
        <>
          {/* Summary strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card className="p-4">
              <p className="text-xs font-medium text-[var(--muted-foreground)]">
                Total Cash &amp; Balances
              </p>
              <p className="mt-1 text-xl font-bold text-[var(--foreground)]">
                <MoneyText amount={totals.liquid} currency={baseCurrency} />
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-[var(--muted-foreground)]">
                Credit Card Outstanding
              </p>
              <p className="mt-1 text-xl font-bold text-[var(--danger)]">
                <MoneyText amount={totals.cardOutstanding} currency={baseCurrency} />
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium text-[var(--muted-foreground)]">
                Net Account Balance
              </p>
              <p className="mt-1 text-xl font-bold text-[var(--success)]">
                <MoneyText
                  amount={totals.liquid - totals.cardOutstanding}
                  currency={baseCurrency}
                />
              </p>
            </Card>
          </div>

          {/* Grouped account cards */}
          <div className="space-y-6">
            {Object.entries(grouped).map(([groupLabel, items]) => (
              <section key={groupLabel} className="space-y-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--subtle-foreground)]">
                  {groupLabel}
                </h2>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {items.map((acc) => {
                    const meta = TYPE_META[acc.type];
                    const Icon = meta.icon;
                    const displayAmount =
                      balancesById.get(acc.id) ??
                      (acc.type === "broker"
                        ? acc.uninvestedCash ?? acc.openingBalance
                        : acc.openingBalance);
                    const utilization =
                      acc.type === "credit_card" && acc.creditLimit && acc.creditLimit > 0
                        ? Math.min(100, Math.max(0, (displayAmount / acc.creditLimit) * 100))
                        : null;

                    return (
                      <Card
                        key={acc.id}
                        className="p-4 flex flex-col justify-between gap-4 hover:border-[var(--border-strong)] transition-colors"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)] shrink-0">
                              <Icon className="h-5 w-5" />
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-[var(--foreground)] truncate">
                                {acc.name}
                              </h3>
                              <p className="text-xs text-[var(--muted-foreground)] truncate">
                                {[acc.institution, acc.last4 ? `•••• ${acc.last4}` : null]
                                  .filter(Boolean)
                                  .join(" · ") || meta.label}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Edit ${acc.name}`}
                              onClick={() => openEdit(acc)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="danger-ghost"
                              size="icon-sm"
                              aria-label={`Delete ${acc.name}`}
                              onClick={() => deleteAccount(acc.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-xs text-[var(--muted-foreground)]">
                              {acc.type === "credit_card"
                                ? "Outstanding"
                                : acc.type === "broker"
                                ? "Uninvested cash"
                                : "Balance"}
                            </span>
                            <span
                              className={cn(
                                "text-lg font-bold",
                                acc.type === "credit_card" && displayAmount > 0
                                  ? "text-[var(--danger)]"
                                  : "text-[var(--foreground)]"
                              )}
                            >
                              <MoneyText amount={displayAmount} currency={acc.currency} />
                            </span>
                          </div>

                          {utilization !== null && acc.creditLimit ? (
                            <div className="space-y-1.5 pt-1">
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]">
                                <div
                                  className={cn(
                                    "h-full rounded-full transition-all",
                                    utilization >= 70
                                      ? "bg-[var(--danger)]"
                                      : utilization >= 30
                                      ? "bg-[var(--warning)]"
                                      : "bg-[var(--success)]"
                                  )}
                                  style={{ width: `${utilization}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[11px] text-[var(--muted-foreground)]">
                                <span className="tabular-nums">
                                  {utilization.toFixed(0)}% utilized
                                </span>
                                <span>
                                  Limit:{" "}
                                  <MoneyText
                                    amount={acc.creditLimit}
                                    currency={acc.currency}
                                  />
                                </span>
                              </div>
                            </div>
                          ) : null}

                          {acc.notes && (
                            <Badge variant="neutral" className="max-w-full truncate">
                              {acc.notes}
                            </Badge>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </>
      )}

      <AccountModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        editingAccount={editing}
      />
    </div>
  );
}
