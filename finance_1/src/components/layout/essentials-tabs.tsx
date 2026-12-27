"use client";

import { usePathname } from "next/navigation";
import { SectionTabs } from "@/components/ui/section-tabs";

export function EssentialsTabs() {
  const pathname = usePathname();
  return (
    <SectionTabs
      tabs={[
        { label: "Essentials", href: "/essentials", active: pathname.startsWith("/essentials") },
        { label: "Goals", href: "/goals", active: pathname.startsWith("/goals") },
      ]}
    />
  );
}
