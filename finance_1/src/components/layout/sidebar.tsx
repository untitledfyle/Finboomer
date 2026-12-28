"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  TrendingUp,
  Landmark,
  Wallet,
  Target,
  Upload,
  Calculator,
  Sparkles,
  HelpCircle,
  Settings,
  Smartphone,
  MessageSquare,
  ChevronRight,
  X,
} from "lucide-react";
import { APP_BRAND_NAME } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { AddDropdown } from "./add-dropdown";
import { ProfileSwitcher } from "./profile-switcher";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/providers/toast-provider";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const PRIMARY_NAV = [
  {
    label: "Overview",
    href: "/dashboard",
    icon: LayoutGrid,
    match: ["/dashboard", "/"],
  },
  {
    label: "Wealth",
    href: "/assets",
    icon: TrendingUp,
    match: ["/assets", "/liabilities", "/wealth-insights", "/allocation"],
  },
  {
    label: "Accounts",
    href: "/accounts",
    icon: Landmark,
    match: ["/accounts"],
  },
  {
    label: "Money",
    href: "/transactions",
    icon: Wallet,
    match: ["/transactions", "/expenses", "/budget", "/money"],
  },
  {
    label: "Essentials",
    href: "/essentials",
    icon: Target,
    match: ["/essentials", "/goals"],
  },
];

const TOOLS_NAV = [
  { label: "Import", href: "/import", icon: Upload },
  { label: "Calculators", href: "/calculators", icon: Calculator },
  { label: "What's New", href: "/whats-new", icon: Sparkles },
  { label: "Help", href: "/help", icon: HelpCircle },
  { label: "Settings", href: "/settings", icon: Settings },
  { label: "Feedback", href: "/feedback", icon: MessageSquare },
];

interface SidebarContentProps {
  onNavigate?: () => void;
  onCloseMobile?: () => void;
}

export function SidebarContent({ onNavigate, onCloseMobile }: SidebarContentProps) {
  const pathname = usePathname();
  const { toast } = useToast();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installModalOpen, setInstallModalOpen] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const isActive = (prefixes: string[]) =>
    prefixes.some((p) => (p === "/" ? pathname === "/" : pathname.startsWith(p)));

  const handleInstallApp = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (outcome === "accepted") {
        toast({
          title: "FinBoomer installed",
          description: "Launch FinBoomer anytime from your home screen.",
          variant: "success",
        });
      }
      return;
    }
    setInstallModalOpen(true);
  };

  return (
    <div className="flex h-full flex-col bg-[var(--sidebar-bg)] border-r border-[var(--sidebar-border)]">
      {/* Brand Wordmark */}
      <div className="flex h-14 items-center justify-between px-5 shrink-0">
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="font-serif text-[21px] font-bold tracking-tight text-[var(--foreground)]"
        >
          {APP_BRAND_NAME}
        </Link>
        {onCloseMobile ? (
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)] lg:hidden cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Multi-profile Switcher */}
      <ProfileSwitcher onNavigate={onNavigate} />

      {/* Primary + Add Split Dropdown */}
      <div className="px-3 pb-3 pt-1 shrink-0">
        <AddDropdown onNavigate={onNavigate} />
      </div>

      {/* Scrollable Navigation */}
      <div className="flex-1 overflow-y-auto px-3 pb-4">
        <nav aria-label="Primary navigation" className="flex flex-col gap-0.5">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.match);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                    : "text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
                )}
              >
                <Icon
                  className={cn(
                    "h-[18px] w-[18px] shrink-0",
                    active ? "text-[var(--primary-soft-foreground)]" : "text-[var(--muted-foreground)]"
                  )}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* TOOLS Section */}
        <div className="mt-5">
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--subtle-foreground)]">
            Tools
          </p>
          <nav aria-label="Tools navigation" className="flex flex-col gap-0.5">
            {TOOLS_NAV.slice(0, 5).map((item) => {
              const Icon = item.icon;
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                      : "text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
                  )}
                >
                  <Icon className="h-[17px] w-[17px] shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}

            <button
              type="button"
              onClick={handleInstallApp}
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[var(--primary)] hover:bg-[var(--primary-soft)] transition-colors text-left cursor-pointer"
            >
              <Smartphone className="h-[17px] w-[17px] shrink-0" />
              <span>Install App</span>
            </button>

            <Link
              href="/feedback"
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                pathname.startsWith("/feedback")
                  ? "bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                  : "text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
              )}
            >
              <MessageSquare className="h-[17px] w-[17px] shrink-0" />
              <span>Feedback</span>
            </Link>
          </nav>
        </div>
      </div>

      {/* Bottom Upgrade Promo Card */}
      <div className="p-3 pt-2 shrink-0">
        <Link
          href="/settings"
          onClick={onNavigate}
          className="flex items-center justify-between gap-2 rounded-xl border border-[var(--promo-border)] bg-[var(--promo-bg)] px-3 py-2.5 hover:opacity-95 transition-opacity"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="h-4 w-4 text-[var(--promo-text)] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--promo-text)] leading-tight truncate">
                Upgrade to Pro
              </p>
              <p className="text-[11px] text-[var(--promo-text)] opacity-85 truncate">
                Unlock live feeds &amp; PDF sync
              </p>
            </div>
          </div>
          <ChevronRight className="h-3.5 w-3.5 text-[var(--promo-text)] shrink-0" />
        </Link>
      </div>

      <Modal
        open={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        title="Install FinBoomer"
        description="Run FinBoomer as a standalone app on your device."
        maxWidth="sm"
      >
        <div className="flex flex-col gap-3 text-sm text-[var(--muted-foreground)]">
          <p>
            <strong className="text-[var(--foreground)]">Chrome / Edge:</strong>{" "}
            Open the browser menu and select <em>Install FinBoomer</em> or{" "}
            <em>Add to Home Screen</em>.
          </p>
          <p>
            <strong className="text-[var(--foreground)]">Safari (iOS):</strong>{" "}
            Tap the <em>Share</em> icon and choose <em>Add to Home Screen</em>.
          </p>
          <div className="flex justify-end pt-1">
            <Button
              type="button"
              size="sm"
              onClick={() => setInstallModalOpen(false)}
            >
              Got it
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
