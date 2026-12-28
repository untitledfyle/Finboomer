"use client";

import React, { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CloudUpload,
  Database,
  Download,
  Eye,
  EyeOff,
  Moon,
  Plus,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import { MemberAvatar } from "@/components/layout/profile-switcher";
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
import { Input, Label, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { CURRENCIES } from "@/lib/constants";
import {
  MEMBER_COLORS,
  syncLocalBackupToSupabase,
  uploadMemberAvatar,
} from "@/lib/supabase/repository";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import type { AppState, CurrencyCode } from "@/lib/types";
import { todayISO } from "@/lib/utils";

export default function SettingsPage() {
  const {
    state,
    members,
    activeProfileId,
    addMember,
    updateMember,
    deleteMember,
    reorderMembers,
    updateUser,
    replaceState,
    loadDemoData,
    clearAllData,
  } = useStore();
  const { theme, setTheme } = useTheme();
  const { setPrivacyMode } = usePrivacy();
  const { toast } = useToast();

  const restoreInputRef = useRef<HTMLInputElement>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmoji, setNewEmoji] = useState("");
  const [newColor, setNewColor] = useState(MEMBER_COLORS[0]!);
  const [syncing, setSyncing] = useState(false);

  const handleAddProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    addMember({
      name: newName.trim(),
      color: newColor,
      emoji: newEmoji.trim() || undefined,
    });
    setNewName("");
    setNewEmoji("");
  };

  const handleMoveMember = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= members.length) return;
    const ids = members.map((m) => m.id);
    const [moved] = ids.splice(idx, 1);
    ids.splice(target, 0, moved!);
    reorderMembers(ids);
  };

  const handleAvatarUpload = async (memberId: string, file: File) => {
    if (isSupabaseConfigured()) {
      const uploaded = await uploadMemberAvatar(memberId, file);
      if (uploaded) {
        updateMember(memberId, {
          avatarUrl: uploaded.path,
          signedAvatarUrl: uploaded.signedUrl,
        });
        toast({ title: "Avatar updated", variant: "success" });
        return;
      }
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        updateMember(memberId, { avatarUrl: reader.result });
        toast({ title: "Avatar updated", variant: "success" });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCloudSync = async () => {
    setSyncing(true);
    const target =
      activeProfileId === "all"
        ? members.find((m) => m.isDefault)?.id ?? members[0]!.id
        : activeProfileId;
    const res = await syncLocalBackupToSupabase(state, target);
    setSyncing(false);
    toast({
      title: res.ok ? "Synced to Supabase" : "Sync unavailable",
      description: res.ok ? "Local records migrated to your cloud account." : res.error,
      variant: res.ok ? "success" : "warning",
    });
  };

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
    link.download = `finboomer-backup-${todayISO()}.json`;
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
        description: "Please choose a valid FinBoomer JSON backup file.",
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

      {/* Profiles Manager */}
      <Card id="profiles">
        <CardHeader>
          <CardTitle>Profiles ({members.length})</CardTitle>
          <CardDescription>
            Add unlimited household or personal profiles. Switch anytime from
            the sidebar.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
            {members.map((member, idx) => (
              <div
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <label className="cursor-pointer" title="Upload avatar">
                    <MemberAvatar member={member} size="md" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleAvatarUpload(member.id, f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <div className="min-w-0">
                    <Input
                      value={member.name}
                      onChange={(e) =>
                        updateMember(member.id, { name: e.target.value })
                      }
                      className="h-8 w-40 text-xs font-medium"
                    />
                  </div>
                  <div className="hidden sm:flex items-center gap-1">
                    {MEMBER_COLORS.slice(0, 5).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => updateMember(member.id, { color: c })}
                        style={{ backgroundColor: c }}
                        className={`h-4 w-4 rounded-full cursor-pointer ${
                          member.color === c
                            ? "ring-2 ring-[var(--foreground)] ring-offset-1 ring-offset-[var(--surface)]"
                            : ""
                        }`}
                        aria-label={`Set color ${c}`}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={idx === 0}
                    onClick={() => handleMoveMember(idx, -1)}
                    aria-label="Move up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={idx === members.length - 1}
                    onClick={() => handleMoveMember(idx, 1)}
                    aria-label="Move down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="danger-ghost"
                    size="icon-sm"
                    disabled={members.length <= 1}
                    onClick={() => deleteMember(member.id)}
                    aria-label={`Delete ${member.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddProfile}
            className="flex flex-wrap items-end gap-2"
          >
            <div className="flex flex-col gap-1 flex-1 min-w-[160px]">
              <Label htmlFor="new-member-name">New Profile Name</Label>
              <Input
                id="new-member-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Spouse, Mom, Side Hustle"
              />
            </div>
            <div className="flex flex-col gap-1 w-20">
              <Label htmlFor="new-member-emoji">Emoji</Label>
              <Input
                id="new-member-emoji"
                value={newEmoji}
                onChange={(e) => setNewEmoji(e.target.value)}
                placeholder="🙂"
                maxLength={2}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label>Color</Label>
              <div className="flex h-9 items-center gap-1 rounded-lg border border-[var(--input-border)] px-2">
                {MEMBER_COLORS.slice(0, 4).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewColor(c)}
                    style={{ backgroundColor: c }}
                    className={`h-4 w-4 rounded-full cursor-pointer ${
                      newColor === c ? "ring-2 ring-[var(--foreground)]" : ""
                    }`}
                  />
                ))}
              </div>
            </div>
            <Button type="submit" size="default">
              <Plus className="h-4 w-4" />
              Add Profile
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Backup & Restore */}
      <Card>
        <CardHeader>
          <CardTitle>Backup &amp; Restore</CardTitle>
          <CardDescription>
            Export your entire local dataset to JSON, restore from a previous
            backup, or migrate to Supabase cloud.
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
          <Button
            type="button"
            variant="soft"
            onClick={handleCloudSync}
            disabled={syncing}
          >
            <CloudUpload className="h-4 w-4" />
            {syncing ? "Syncing..." : "Sync Local Data to Supabase"}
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
