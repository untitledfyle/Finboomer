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
import type { Asset, AssetTrade } from "@/lib/types";
import { formatDate, formatPercent } from "@/lib/formatters";
import { cn, isValidISODate, todayISO } from "@/lib/utils";

type TradeRow = Pick<
  AssetTrade,
  "id" | "side" | "date" | "quantity" | "price" | "accountId"
>;

/** What was held before any recorded trade, found by undoing them from the newest. */
function openingPosition(asset: Asset, trades: AssetTrade[], inUnits: boolean) {
  let quantity = asset.quantity ?? 0;
  let invested = asset.investedAmount;
  const newestFirst = [...trades].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const t of newestFirst) {
    const amount = t.quantity * t.price;
    if (t.side === "BUY") {
      quantity -= t.quantity;
      invested -= amount;
    } else if (inUnits) {
      const avg = quantity > 0 ? invested / quantity : asset.unitPrice ?? t.price;
      quantity += t.quantity;
      invested += t.quantity * avg;
    } else {
      invested += amount;
    }
  }
  return { quantity, invested };
}

export default function AssetDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { state, allState, hydrated, recordTrade, deleteAsset } = useStore();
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

  const trades = useMemo(
    () =>
      (allState.trades ?? [])
        .filter((t) => t.assetId === params.id)
        .sort(
          (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
        ),
    [allState.trades, params.id]
  );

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

  // Things like a property or a savings balance have a value but no units
  const inUnits =
    qty > 0 ||
    Boolean(asset.unitPrice) ||
    (asset.investedAmount === 0 && currentValue === 0);
  const opening = openingPosition(asset, trades, inUnits);
  const openingInUnits = opening.quantity > 0.000001;
  const openingRows: TradeRow[] =
    opening.invested > 0.005 && (openingInUnits || !inUnits)
      ? [
          {
            id: `initial_${asset.id}`,
            side: "BUY",
            date: asset.boughtOn ?? asset.createdAt.slice(0, 10),
            quantity: openingInUnits ? Number(opening.quantity.toFixed(6)) : 1,
            price: openingInUnits ? opening.invested / opening.quantity : opening.invested,
            accountId: asset.accountId,
          },
        ]
      : [];

  const allTrades: TradeRow[] = [...trades, ...openingRows];

  const handleRecordTrade = (e: React.FormEvent) => {
    e.preventDefault();
    const q = Number(tradeQty) || 0;
    const p = Number(tradePrice) || 0;
    if (q <= 0 || p <= 0) {
      toast({ title: "Enter valid quantity and price", variant: "danger" });
      return;
    }

    if (!isValidISODate(tradeDate) || tradeDate > todayISO()) {
      toast({ title: "Enter a valid date that isn't in the future", variant: "danger" });
      return;
    }

    const round = (n: number) => Math.round(n * 100) / 100;
    const delta = q * p;
    const buying = tradeSide === "BUY";
    let patch: Partial<Asset>;

    if (inUnits) {
      if (!buying && q > qty + 0.000001) {
        toast({
          title: "You can't sell more than you hold",
          description: `You hold ${qty} units.`,
          variant: "danger",
        });
        return;
      }
      const nextQty = Number((buying ? qty + q : Math.max(0, qty - q)).toFixed(6));
      const nextInvested =
        nextQty > 0 ? asset.investedAmount + (buying ? delta : -q * avgCost) : 0;
      // A live price, or a newer trade, says more about today's value than this one
      const linked = Boolean(asset.priceSymbol && asset.lastUnitPrice);
      const isLatest = trades.every((t) => t.date <= tradeDate);
      const marketPrice = qty > 0 && (linked || !isLatest) ? currentValue / qty : p;
      patch = {
        quantity: nextQty || undefined,
        unitPrice: nextQty > 0 ? nextInvested / nextQty : avgCost || undefined,
        investedAmount: round(nextInvested),
        currentValue: round(nextQty * marketPrice),
        ...(linked ? {} : { lastUnitPrice: marketPrice, priceCurrency: asset.currency }),
      };
    } else {
      if (!buying && delta > currentValue + 0.005) {
        toast({ title: "That is more than the current value", variant: "danger" });
        return;
      }
      const sign = buying ? 1 : -1;
      patch = {
        investedAmount: round(Math.max(0, asset.investedAmount + sign * delta)),
        currentValue: round(Math.max(0, asset.currentValue + sign * delta)),
      };
    }

    recordTrade(
      {
        assetId: asset.id,
        side: tradeSide,
        date: tradeDate,
        quantity: q,
        price: p,
        accountId: tradeAccountId || undefined,
      },
      patch
    );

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
