"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

export interface SectionTab {
  label: string;
  href: string;
  active: boolean;
}

export function SectionTabs({ tabs }: { tabs: SectionTab[] }) {
  return (
    <nav
      aria-label="Section navigation"
      className="flex items-center gap-6 border-b border-[var(--border)] overflow-x-auto"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className={cn(
            "relative pb-2.5 text-sm font-medium whitespace-nowrap transition-colors",
            tab.active
              ? "text-[var(--foreground)]"
              : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
          )}
        >
          {tab.label}
          {tab.active && (
            <span className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full bg-[var(--primary)]" />
          )}
        </Link>
      ))}
    </nav>
  );
}
