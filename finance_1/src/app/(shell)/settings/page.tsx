"use client";

import React, { useRef, useState } from "react";
import {
  Database,
  Download,
  Eye,
  EyeOff,
  Moon,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import { usePrivacy } from "@/components/providers/privacy-provider";
import { useStore } from "@/components/providers/store-provider";
import { useTheme } from "@/components/providers/theme-provider";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { CURRENCIES } from "@/lib/constants";
import type { AppState, CurrencyCode } from "@/lib/types";
import { todayISO } from "@/lib/utils";

export default function SettingsPage() {
  const { state, updateUser, replaceState, loadDemoData, clearAllData } =
    useStore();
  const { theme, setTheme } = useTheme();
  const { setPrivacyMode } = usePrivacy();
  const { toast } = useToast();

  const restoreInputRef = useRef<HTMLInputElement>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const handleBaseCurrencyChange = (currency: CurrencyCode) => {
    updateUser({ baseCurrency: currency });
    toast({
      title: "Base currency updated",
      description: `Default display currency set to ${currency}.`,
      variant: "success",
    });
  };

  const handlePrivacyDefaultToggle = () => {
    const next = !state.user.privacyDefault;
    updateUser({ privacyDefault: next });
    setPrivacyMode(next);
    toast({
      title: next ? "Privacy mode enabled" : "Privacy mode disabled",
      description: next
        ? "Monetary amounts are blurred by default."
        : "Monetary amounts are visible by default.",
      variant: "default",
    });
  };

  const handleExportBackup = () => {
    const json = JSON.stringify(state, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `finboom-backup-${todayISO()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast({
      title: "Backup exported",
      description: "Saved your complete workspace as JSON.",
      variant: "success",
    });
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<AppState>;
      if (
        !parsed ||
        typeof parsed !== "object" ||
        (!Array.isArray(parsed.assets) && !Array.isArray(parsed.transactions))
      ) {
        throw new Error("Invalid backup shape");
      }
      replaceState(parsed as AppState);
    } catch {
      toast({
        title: "Restore failed",
        description: "Please choose a valid FinBoom JSON backup file.",
        variant: "danger",
      });
    } finally {
      e.target.value = "";
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-10">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          Manage currency preferences, appearance, privacy, and local backups.
        </p>
      </div>

      {/* Preferences */}
      <Card>
        <CardHeader>
          <CardTitle>Preferences</CardTitle>
          <CardDescription>
            Customize how values and themes render across the app.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col divide-y divide-[var(--border)]">
          {/* Base Currency */}
          <div className="flex flex-col gap-2 py-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Label htmlFor="base-currency" className="text-sm text-[var(--foreground)]">
                Default Base Currency
              </Label>
              <p className="text-xs text-[var(--muted-foreground)]">
                Used for net worth totals, summaries, and default imports.
              </p>
            </div>
            <Select
              id="base-currency"
              value={state.user.baseCurrency}
              onChange={(e) =>
                handleBaseCurrencyChange(e.target.value as CurrencyCode)
              }
              className="sm:w-56"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </Select>
          </div>

          {/* Privacy Mode Default */}
          <div className="flex items-center justify-between gap-4 py-4">
            <div>
              <p className="text-sm font-medium">Privacy Mode Default</p>
              <p className="text-xs text-[var(--muted-foreground)]">
                Blur monetary figures until toggled off.
              </p>
            </div>
            <Button
              type="button"
              variant={state.user.privacyDefault ? "soft" : "secondary"}
              size="sm"
              onClick={handlePrivacyDefaultToggle}
            >
              {state.user.privacyDefault ? (
                <>
                  <EyeOff className="h-4 w-4" />
                  Enabled
                </>
              ) : (
                <>
                  <Eye className="h-4 w-4" />
                  Disabled
                </>
              )}
            </Button>
          </div>

          {/* Theme Switch */}
          <div className="flex items-center justify-between gap-4 py-4 last:pb-0">
            <div>
              <p className="text-sm font-medium">Appearance</p>
              <p className="text-xs text-[var(--muted-foreground)]">
                Switch between Light and Dark themes.
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] p-0.5">
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  theme === "light"
                    ? "bg-[var(--surface)] text-[var(--foreground)] shadow-xs"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                Light
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                  theme === "dark"
                    ? "bg-[var(--surface)] text-[var(--foreground)] shadow-xs"
                    : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                Dark
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Backup & Restore */}
      <Card>
        <CardHeader>
          <CardTitle>Backup &amp; Restore</CardTitle>
          <CardDescription>
            Export your entire local dataset to JSON or restore from a previous
            backup.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="secondary" onClick={handleExportBackup}>
            <Download className="h-4 w-4" />
            Export JSON Backup
          </Button>
          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleRestoreFile}
            className="hidden"
          />
          <Button
            type="button"
            variant="secondary"
            onClick={() => restoreInputRef.current?.click()}
          >
            <Upload className="h-4 w-4" />
            Restore JSON Backup
          </Button>
        </CardContent>
      </Card>

      {/* Data Controls */}
      <Card>
        <CardHeader>
          <CardTitle>Data Management</CardTitle>
          <CardDescription>
            Currently storing {state.accounts.length} accounts,{" "}
            {state.assets.length} assets, and {state.transactions.length}{" "}
            transactions locally.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button type="button" variant="soft" onClick={loadDemoData}>
            <Database className="h-4 w-4" />
            Load sample data
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => setConfirmClearOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            Clear all data
          </Button>
        </CardContent>
      </Card>

      {/* Confirm Clear Modal */}
      <Modal
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        title="Clear all data?"
        description="This permanently removes all accounts, assets, transactions, budgets, goals, and import history from local storage."
        maxWidth="sm"
      >
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setConfirmClearOpen(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => {
              clearAllData();
              setConfirmClearOpen(false);
            }}
          >
            Yes, clear everything
          </Button>
        </div>
      </Modal>
    </div>
  );
}
