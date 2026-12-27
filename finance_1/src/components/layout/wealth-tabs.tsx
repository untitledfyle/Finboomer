"use client";

import { usePathname } from "next/navigation";
import { SectionTabs } from "@/components/ui/section-tabs";

export function WealthTabs() {
  const pathname = usePathname();
  return (
    <SectionTabs
      tabs={[
        { label: "Assets", href: "/assets", active: pathname.startsWith("/assets") },
        { label: "Liabilities", href: "/liabilities", active: pathname.startsWith("/liabilities") },
        { label: "Insights", href: "/wealth-insights", active: pathname.startsWith("/wealth-insights") },
        { label: "Allocation", href: "/allocation", active: pathname.startsWith("/allocation") },
      ]}
    />
  );
}
