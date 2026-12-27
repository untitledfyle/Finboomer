"use client";

import { usePathname } from "next/navigation";
import { SectionTabs } from "@/components/ui/section-tabs";

export function MoneyTabs() {
  const pathname = usePathname();
  return (
    <SectionTabs
      tabs={[
        { label: "Transactions", href: "/transactions", active: pathname.startsWith("/transactions") || pathname.startsWith("/expenses") },
        { label: "Budget", href: "/budget", active: pathname.startsWith("/budget") },
        { label: "Insights", href: "/money/insights", active: pathname.startsWith("/money/insights") },
        { label: "Settings", href: "/money/settings", active: pathname.startsWith("/money/settings") },
      ]}
    />
  );
}
