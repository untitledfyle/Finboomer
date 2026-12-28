"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { useStore } from "@/components/providers/store-provider";
import { useToast } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { MoneyText } from "@/components/ui/money-text";
import { ASSET_PRODUCT_MAP } from "@/lib/constants";
import { getEffectiveAssetValue } from "@/lib/calculations";
import { formatDate, formatPercent } from "@/lib/formatters";
import { cn, todayISO } from "@/lib/utils";

interface LocalTrade {
  id: string;
  side: "BUY" | "SELL";
  date: string;
  quantity: number;
  price: number;
  accountId?: string;
}

export default function AssetDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { state, hydrated, updateAsset, deleteAsset } = useStore();
  const { toast } = useToast();

  const asset = useMemo(
    () => state.assets.find((a) => a.id === params.id) ?? null,
    [state.assets, params.id]
  );

  const [recordOpen, setRecordOpen] = useState(false);
  const [tradeSide, setTradeSide] = useState<"BUY" | "SELL">("BUY");
  const [tradeDate, setTradeDate] = useState(todayISO());
  const [tradeQty, setTradeQty] = useState("");
  const [tradePrice, setTradePrice] = useState("");
  const [tradeAccountId, setTradeAccountId] = useState("");
  const [extraTrades, setExtraTrades] = useState<LocalTrade[]>([]);

  if (!hydrated) {
    return (
      <div className="mx-auto flex max-w-4xl flex-col gap-4 py-12 text-center text-sm text-[var(--muted-foreground)]">
        Loading asset details...
      </div>
    );
  }

  if (!asset) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 py-16 text-center">
        <p className="text-lg font-semibold">Asset not found</p>
        <p className="text-sm text-[var(--muted-foreground)]">
          It may have been deleted or belongs to a different profile.
        </p>
        <Link href="/assets">
          <Button variant="secondary">
            <ArrowLeft className="h-4 w-4" />
            Back to Assets
          </Button>
        </Link>
      </div>
    );
  }

  const productMeta = ASSET_PRODUCT_MAP[asset.productType];
  const currentValue = getEffectiveAssetValue(asset);
  const pnl = currentValue - asset.investedAmount;
  const pnlPct =
    asset.investedAmount > 0 ? (pnl / asset.investedAmount) * 100 : 0;
  const qty = asset.quantity ?? 0;
  const avgCost = qty > 0 ? asset.investedAmount / qty : asset.unitPrice ?? 0;
  const lastPrice =
    asset.lastUnitPrice ?? (qty > 0 ? currentValue / qty : asset.unitPrice ?? 0);

  const baseTrades: LocalTrade[] =
    asset.investedAmount > 0
      ? [
          {
            id: `initial_${asset.id}`,
            side: "BUY",
            date: asset.boughtOn ?? asset.createdAt.slice(0, 10),
            quantity: qty > 0 ? qty : 1,
            price: qty > 0 ? avgCost : asset.investedAmount,
            accountId: asset.accountId,
          },
        ]
      : [];

  const allTrades = [...extraTrades, ...baseTrades];

  const handleRecordTrade = (e: React.FormEvent) => {
    e.preventDefault();
    const q = Number(tradeQty) || 0;
    const p = Number(tradePrice) || 0;
    if (q <= 0 || p <= 0) {
      toast({ title: "Enter valid quantity and price", variant: "danger" });
      return;
    }

    const delta = q * p;
    const nextQty = tradeSide === "BUY" ? qty + q : Math.max(0, qty - q);
    const nextInvested =
      tradeSide === "BUY"
        ? asset.investedAmount + delta
        : Math.max(0, asset.investedAmount - q * avgCost);
    const nextCurrent =
      nextQty > 0 ? Math.round(nextQty * p * 100) / 100 : 0;

    updateAsset(asset.id, {
      quantity: nextQty || undefined,
      unitPrice: p,
      lastUnitPrice: p,
      investedAmount: Math.round(nextInvested * 100) / 100,
      currentValue: nextCurrent,
    });

    setExtraTrades((prev) => [
      {
        id: crypto.randomUUID(),
        side: tradeSide,
        date: tradeDate,
        quantity: q,
        price: p,
        accountId: tradeAccountId || undefined,
      },
      ...prev,
    ]);

    setRecordOpen(false);
    setTradeQty("");
    setTradePrice("");
    toast({
      title: `Recorded ${tradeSide} trade`,
      description: `${q} units @ ${p}`,
      variant: "success",
    });
  };

  const handleDelete = () => {
    deleteAsset(asset.id);
    router.push("/assets");
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/assets"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            aria-label="Back to Assets"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold tracking-tight">
              {asset.name}
            </h1>
            <p className="text-xs text-[var(--muted-foreground)]">
              {productMeta?.label ?? asset.productType}
              {asset.ticker ? ` · ${asset.ticker}` : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => setRecordOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Record
          </Button>
          <Link href={`/assets/new?edit=${asset.id}`}>
            <Button variant="secondary" size="sm">
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
          </Link>
          <Button variant="danger-ghost" size="sm" onClick={handleDelete}>
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        </div>
      </div>

      {/* Big Value Summary */}
      <Card className="p-5">
        <p className="text-xs font-medium uppercase tracking-wider text-[var(--muted-foreground)]">
          Current Value
        </p>
        <p className="mt-1 text-3xl font-bold tracking-tight">
          <MoneyText amount={currentValue} currency={asset.currency} />
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
          <span className="text-[var(--muted-foreground)]">
            INVESTED{" "}
            <strong className="text-[var(--foreground)]">
              <MoneyText
                amount={asset.investedAmount}
                currency={asset.currency}
              />
            </strong>
          </span>
          <span
            className={cn(
              "font-semibold",
              pnl >= 0 ? "text-[var(--success)]" : "text-[var(--danger)]"
            )}
          >
            <MoneyText
              amount={pnl}
              currency={asset.currency}
              showSign
            />{" "}
            ({pnl >= 0 ? "+" : ""}
            {formatPercent(pnlPct)})
          </span>
        </div>
      </Card>

      {/* Units / Avg Cost / Last Price */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            Units
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums">
            {qty > 0 ? qty.toLocaleString("en-IN", { maximumFractionDigits: 4 }) : "—"}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            Avg Cost
          </p>
          <p className="mt-1 text-xl font-bold">
            {avgCost > 0 ? (
              <MoneyText
                amount={avgCost}
                currency={asset.currency}
                maximumFractionDigits={2}
              />
            ) : (
              "—"
            )}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            Last Price
          </p>
          <p className="mt-1 text-xl font-bold">
            {lastPrice > 0 ? (
              <MoneyText
                amount={lastPrice}
                currency={asset.priceCurrency ?? asset.currency}
                maximumFractionDigits={2}
              />
            ) : (
              "—"
            )}
          </p>
        </Card>
      </div>

      {/* Details Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm uppercase tracking-wider text-[var(--muted-foreground)]">
            Details
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
          <div>
            <p className="text-[11px] font-medium uppercase text-[var(--muted-foreground)]">
              Product Type
            </p>
            <p className="mt-0.5 font-medium">
              {productMeta?.label ?? asset.productType}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase text-[var(--muted-foreground)]">
              Ticker
            </p>
            <p className="mt-0.5 font-medium">
              {asset.priceSymbol || asset.ticker || "—"}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase text-[var(--muted-foreground)]">
              Purchase Price
            </p>
            <p className="mt-0.5 font-medium">
              {avgCost > 0 ? (
                <MoneyText
                  amount={avgCost}
                  currency={asset.currency}
                  maximumFractionDigits={2}
                />
              ) : (
                "—"
              )}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase text-[var(--muted-foreground)]">
              Purchase Date
            </p>
            <p className="mt-0.5 font-medium">
              {asset.boughtOn
                ? formatDate(asset.boughtOn, state.user.dateFormat)
                : "—"}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase text-[var(--muted-foreground)]">
              Geography
            </p>
            <p className="mt-0.5 font-medium">{asset.geography || "—"}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase text-[var(--muted-foreground)]">
              Currency
            </p>
            <p className="mt-0.5 font-medium">{asset.currency}</p>
          </div>
        </CardContent>
      </Card>

      {/* Trades Ledger */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm uppercase tracking-wider text-[var(--muted-foreground)]">
            Trades
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {allTrades.length === 0 ? (
            <p className="py-4 text-center text-sm text-[var(--muted-foreground)]">
              No trades recorded yet.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border)] text-[var(--muted-foreground)]">
                <tr>
                  <th className="pb-2 pr-3 font-medium">Side</th>
                  <th className="pb-2 pr-3 font-medium">Date</th>
                  <th className="pb-2 pr-3 font-medium">Qty @ Price</th>
                  <th className="pb-2 pr-3 font-medium">Account</th>
                  <th className="pb-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {allTrades.map((t) => {
                  const acc = state.accounts.find((a) => a.id === t.accountId);
                  return (
                    <tr key={t.id}>
                      <td className="py-2.5 pr-3">
                        <Badge variant={t.side === "BUY" ? "success" : "danger"}>
                          {t.side}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums">
                        {formatDate(t.date, state.user.dateFormat)}
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums">
                        {t.quantity} @{" "}
                        <MoneyText
                          amount={t.price}
                          currency={asset.currency}
                          maximumFractionDigits={2}
                        />
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--muted-foreground)]">
                        {acc?.name ?? "—"}
                      </td>
                      <td className="py-2.5 text-right font-medium">
                        <MoneyText
                          amount={t.quantity * t.price}
                          currency={asset.currency}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Record Trade Modal */}
      <Modal
        open={recordOpen}
        onClose={() => setRecordOpen(false)}
        title={`Record Trade · ${asset.name}`}
        maxWidth="sm"
      >
        <form onSubmit={handleRecordTrade} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(["BUY", "SELL"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setTradeSide(s)}
                className={cn(
                  "rounded-lg border py-2 text-xs font-semibold cursor-pointer",
                  tradeSide === s
                    ? s === "BUY"
                      ? "border-[var(--success)] bg-[var(--success-soft)] text-[var(--success)]"
                      : "border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]"
                    : "border-[var(--border)] text-[var(--muted-foreground)]"
                )}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Quantity</Label>
              <Input
                type="number"
                min="0"
                step="any"
                required
                value={tradeQty}
                onChange={(e) => setTradeQty(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Price ({asset.currency})</Label>
              <Input
                type="number"
                min="0"
                step="any"
                required
                value={tradePrice}
                onChange={(e) => setTradePrice(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Date</Label>
              <Input
                type="date"
                value={tradeDate}
                onChange={(e) => setTradeDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Account</Label>
              <Select
                value={tradeAccountId}
                onChange={(e) => setTradeAccountId(e.target.value)}
              >
                <option value="">None</option>
                {state.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setRecordOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Save Trade</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
