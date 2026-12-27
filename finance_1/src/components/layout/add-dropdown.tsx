"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  Plus,
  ChevronDown,
  ArrowDownRight,
  ArrowUpRight,
  ArrowLeftRight,
  TrendingUp,
  CreditCard,
  Upload,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ADD_OPTIONS = [
  { label: "Expense", href: "/expenses/new?type=expense", icon: ArrowDownRight, color: "text-[var(--danger)]" },
  { label: "Income", href: "/expenses/new?type=income", icon: ArrowUpRight, color: "text-[var(--success)]" },
  { label: "Transfer", href: "/transactions?action=transfer", icon: ArrowLeftRight, color: "text-[var(--info)]" },
  { label: "Asset", href: "/assets/new?mode=asset", icon: TrendingUp, color: "text-[var(--primary)]" },
  { label: "Liability", href: "/liabilities?new=1", icon: CreditCard, color: "text-[var(--warning)]" },
  { label: "Import statement", href: "/import", icon: Upload, color: "text-[var(--muted-foreground)]" },
];

export function AddDropdown({ onNavigate }: { onNavigate?: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="relative w-full" ref={ref}>
      <div className="flex w-full overflow-hidden rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] shadow-xs">
        <Link
          href="/expenses/new?type=expense"
          onClick={() => {
            setOpen(false);
            onNavigate?.();
          }}
          className="flex flex-1 items-center gap-2 px-3.5 py-2.5 text-sm font-semibold hover:bg-[var(--primary-hover)] transition-colors"
        >
          <Plus className="h-4 w-4 stroke-[2.25]" />
          <span>Add</span>
        </Link>
        <button
          type="button"
          aria-label="Open quick add menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex items-center justify-center px-2.5 border-l border-black/15 hover:bg-[var(--primary-hover)] transition-colors cursor-pointer"
        >
          <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
        </button>
      </div>

      {open && (
        <div
          role="menu"
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-1.5 shadow-[var(--shadow-popover)]"
        >
          {ADD_OPTIONS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                href={item.href}
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onNavigate?.();
                }}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[var(--foreground)] hover:bg-[var(--surface-hover)] transition-colors"
              >
                <Icon className={cn("h-4 w-4 shrink-0", item.color)} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
