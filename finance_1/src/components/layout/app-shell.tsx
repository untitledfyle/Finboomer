"use client";

import React, { useState } from "react";
import { SidebarContent } from "./sidebar";
import { Header } from "./header";
import { Button } from "@/components/ui/button";
import { useStore } from "@/components/providers/store-provider";
import { useDailyPriceSync } from "@/features/prices/use-daily-price-sync";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { hydrated, loadError, activeProfileId } = useStore();
  useDailyPriceSync();

  return (
    <div className="flex min-h-screen w-full bg-[var(--background)] text-[var(--foreground)]">
      {/* Desktop Fixed Sidebar (~236px) */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-[236px] lg:flex-col">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-[260px] shadow-2xl">
            <SidebarContent
              onNavigate={() => setMobileOpen(false)}
              onCloseMobile={() => setMobileOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0 lg:pl-[236px]">
        <Header onOpenMobileMenu={() => setMobileOpen(true)} />
        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {!hydrated ? (
            <p role="status" className="py-24 text-center text-sm text-[var(--muted-foreground)]">
              Loading your data...
            </p>
          ) : loadError ? (
            <div role="alert" className="mx-auto max-w-md space-y-3 py-24 text-center">
              <h1 className="text-lg font-semibold">Your data could not be loaded</h1>
              <p className="text-sm text-[var(--muted-foreground)]">
                Nothing has been changed or deleted. Check your connection and try again.
              </p>
              <p className="text-xs text-[var(--subtle-foreground)]">{loadError}</p>
              <Button onClick={() => window.location.reload()}>Try again</Button>
            </div>
          ) : (
            // A new key per profile, so forms don't keep another profile's values
            <React.Fragment key={activeProfileId}>{children}</React.Fragment>
          )}
        </main>
      </div>
    </div>
  );
}
