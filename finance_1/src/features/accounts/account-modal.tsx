"use client";

import React, { useState, useEffect } from "react";
import {
  Landmark,
  CreditCard,
  Banknote,
  Wallet,
  Briefcase,
  Package,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { useStore } from "@/components/providers/store-provider";
import { useToast } from "@/components/providers/toast-provider";
import { CURRENCIES } from "@/lib/constants";
import type { Account, AccountType, CurrencyCode } from "@/lib/types";
import { cn } from "@/lib/utils";

const ACCOUNT_TYPE_TILES: Array<{
  type: AccountType;
  label: string;
  icon: typeof Landmark;
}> = [
  { type: "bank", label: "Bank account", icon: Landmark },
  { type: "credit_card", label: "Credit card", icon: CreditCard },
  { type: "cash", label: "Cash", icon: Banknote },
  { type: "wallet", label: "Wallet", icon: Wallet },
  { type: "broker", label: "Broker", icon: Briefcase },
  { type: "other", label: "Other", icon: Package },
];

const BANK_SUGGESTIONS = [
  "Emirates NBD",
  "ADCB",
  "Wio Bank",
  "FAB",
  "Mashreq",
  "HDFC",
  "SBI",
  "ICICI",
  "Axis",
  "HSBC",
  "Revolut",
];

const ISSUER_SUGGESTIONS = [
  "HDFC",
  "ADCB",
  "Emirates NBD",
  "ICICI",
  "Axis",
  "SBI Card",
  "Amex",
  "Citibank",
  "HSBC",
];

const BROKER_SUGGESTIONS = [
  "Interactive Brokers",
  "Zerodha",
  "Groww",
  "INDmoney",
  "Sarwa",
  "Wio Invest",
  "Upstox",
  "Wealthsimple",
];

const WALLET_SUGGESTIONS = [
  "Apple Pay",
  "Careem Pay",
  "PayPal",
  "Paytm",
  "Google Pay",
  "Wise",
  "Revolut",
];

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  editingAccount?: Account | null;
  onCreated?: (account: Account) => void;
}

export function AccountModal({
  open,
  onClose,
  editingAccount,
  onCreated,
}: AccountModalProps) {
  const { state, addAccount, updateAccount } = useStore();
  const { toast } = useToast();

  const [type, setType] = useState<AccountType>("bank");
  const [name, setName] = useState("");
  const [institution, setInstitution] = useState("");
  const [last4, setLast4] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>(state.user.baseCurrency);
  const [openingBalance, setOpeningBalance] = useState("");
  const [creditLimit, setCreditLimit] = useState("");
  const [uninvestedCash, setUninvestedCash] = useState("");
  const [notes, setNotes] = useState("");
  const [showMore, setShowMore] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingAccount) {
      setType(editingAccount.type);
      setName(editingAccount.name);
      setInstitution(editingAccount.institution ?? "");
      setLast4(editingAccount.last4 ?? "");
      setCurrency(editingAccount.currency);
      setOpeningBalance(
        editingAccount.openingBalance ? String(editingAccount.openingBalance) : ""
      );
      setCreditLimit(
        editingAccount.creditLimit ? String(editingAccount.creditLimit) : ""
      );
      setUninvestedCash(
        editingAccount.uninvestedCash ? String(editingAccount.uninvestedCash) : ""
      );
      setNotes(editingAccount.notes ?? "");
      setShowMore(Boolean(editingAccount.notes));
    } else {
      setType("bank");
      setName("");
      setInstitution("");
      setLast4("");
      setCurrency(state.user.baseCurrency);
      setOpeningBalance("");
      setCreditLimit("");
      setUninvestedCash("");
      setNotes("");
      setShowMore(false);
    }
  }, [open, editingAccount, state.user.baseCurrency]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast({
        title: "Account name is required",
        variant: "danger",
      });
      return;
    }

    const parsedBalance = Number(openingBalance) || 0;
    const parsedLimit = Number(creditLimit) || undefined;
    const parsedCash = Number(uninvestedCash) || 0;

    const payload: Omit<Account, "id" | "createdAt"> = {
      type,
      name: name.trim(),
      institution: institution.trim() || undefined,
      last4: last4.trim().slice(-4) || undefined,
      currency,
      openingBalance: type === "broker" ? parsedCash : parsedBalance,
      creditLimit: type === "credit_card" ? parsedLimit : undefined,
      uninvestedCash: type === "broker" ? parsedCash : undefined,
      notes: notes.trim() || undefined,
    };

    if (editingAccount) {
      updateAccount(editingAccount.id, payload);
      toast({ title: "Account updated", description: payload.name, variant: "success" });
    } else {
      const created = addAccount(payload);
      toast({ title: "Account added", description: payload.name, variant: "success" });
      onCreated?.(created);
    }
    onClose();
  };

  const institutionLabel =
    type === "bank"
      ? "Bank"
      : type === "credit_card"
      ? "Issuer"
      : type === "wallet"
      ? "Provider"
      : "Broker";

  const suggestions =
    type === "bank"
      ? BANK_SUGGESTIONS
      : type === "credit_card"
      ? ISSUER_SUGGESTIONS
      : type === "wallet"
      ? WALLET_SUGGESTIONS
      : BROKER_SUGGESTIONS;

  const listId = `acc-inst-${type}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingAccount ? "Edit Account" : "Add Account"}
      description="Track bank accounts, cards, wallets, cash, and brokerages."
      maxWidth="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* 3x2 Type Selector */}
        <div className="space-y-2">
          <Label>Type *</Label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {ACCOUNT_TYPE_TILES.map((tile) => {
              const Icon = tile.icon;
              const active = type === tile.type;
              return (
                <button
                  key={tile.type}
                  type="button"
                  onClick={() => setType(tile.type)}
                  className={cn(
                    "flex flex-col items-start gap-2 rounded-xl border p-3 text-left transition-all cursor-pointer",
                    active
                      ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span className="text-xs font-medium">{tile.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Name */}
        <div className="space-y-1.5">
          <Label htmlFor="acc-name">Name *</Label>
          <Input
            id="acc-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              type === "credit_card"
                ? "e.g. HDFC Regalia"
                : type === "bank"
                ? "e.g. Emirates NBD Salary"
                : type === "broker"
                ? "e.g. Interactive Brokers"
                : type === "wallet"
                ? "e.g. Apple Pay Wallet"
                : "e.g. Wallet Cash"
            }
          />
        </div>

        {/* Institution / Issuer / Provider / Broker */}
        {(type === "bank" ||
          type === "credit_card" ||
          type === "wallet" ||
          type === "broker") && (
          <div className={cn("grid gap-3", type === "broker" ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-3")}>
            <div className={cn("space-y-1.5", type !== "broker" && "sm:col-span-2")}>
              <Label htmlFor="acc-inst">{institutionLabel}</Label>
              <Input
                id="acc-inst"
                list={listId}
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder={`Select or type ${institutionLabel.toLowerCase()}`}
              />
              <datalist id={listId}>
                {suggestions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
            {type !== "broker" && (
              <div className="space-y-1.5">
                <Label htmlFor="acc-last4">Last 4</Label>
                <Input
                  id="acc-last4"
                  maxLength={4}
                  value={last4}
                  onChange={(e) => setLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="4821"
                  className="tabular-nums"
                />
              </div>
            )}
          </div>
        )}

        {/* Balance / Outstanding / Uninvested cash */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="acc-balance">
              {type === "credit_card"
                ? "Opening Outstanding"
                : type === "broker"
                ? "Uninvested cash"
                : "Opening Balance"}
            </Label>
            <Input
              id="acc-balance"
              type="number"
              step="any"
              value={type === "broker" ? uninvestedCash : openingBalance}
              onChange={(e) =>
                type === "broker"
                  ? setUninvestedCash(e.target.value)
                  : setOpeningBalance(e.target.value)
              }
              placeholder={type === "credit_card" ? "0 if fully paid" : "0"}
              className="tabular-nums"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="acc-currency">Currency</Label>
            <Select
              id="acc-currency"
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
        </div>

        {/* Credit Limit (Credit card only) */}
        {type === "credit_card" && (
          <div className="space-y-1.5">
            <Label htmlFor="acc-limit">Credit Limit</Label>
            <Input
              id="acc-limit"
              type="number"
              step="any"
              value={creditLimit}
              onChange={(e) => setCreditLimit(e.target.value)}
              placeholder="e.g. 35000"
              className="tabular-nums"
            />
            <p className="text-[11px] text-[var(--muted-foreground)]">
              Optional. Shows a utilization bar on the card when set.
            </p>
          </div>
        )}

        {/* Collapsible More options */}
        <div className="border-t border-[var(--border)] pt-3">
          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            className="flex items-center gap-1.5 text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
          >
            {showMore ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            More options
          </button>
          {showMore && (
            <div className="mt-3 space-y-1.5">
              <Label htmlFor="acc-notes">Notes</Label>
              <Textarea
                id="acc-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Branch info, billing cycle date, or reminders..."
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">
            {editingAccount ? "Save changes" : "Add account"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
