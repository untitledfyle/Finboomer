"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  Sun,
  Moon,
  Eye,
  EyeOff,
  Bell,
  ChevronDown,
  Menu,
  Settings,
  LogOut,
  CheckCheck,
  CloudOff,
} from "lucide-react";
import { useTheme } from "@/components/providers/theme-provider";
import { usePrivacy } from "@/components/providers/privacy-provider";
import { useStore } from "@/components/providers/store-provider";
import { useToast } from "@/components/providers/toast-provider";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface HeaderProps {
  onOpenMobileMenu: () => void;
}

export function Header({ onOpenMobileMenu }: HeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const { privacyMode, togglePrivacy } = usePrivacy();
  const {
    state,
    unreadNotifications,
    markAllNotificationsRead,
    resetSessionState,
    saveStatus,
    saveNow,
  } = useStore();
  const { toast } = useToast();
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const handleSignOut = async () => {
    setProfileOpen(false);
    if (isSupabaseConfigured()) {
      if (saveStatus !== "saved") {
        const saved = await saveNow();
        if (
          !saved.ok &&
          !window.confirm(
            "Some changes could not be saved yet. Sign out anyway and lose them?"
          )
        ) {
          return;
        }
      }
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();
      if (error) {
        toast({
          title: "Could not sign out",
          description: "Check your internet connection and try again.",
          variant: "danger",
        });
        return;
      }
    }
    resetSessionState();
    window.location.href = "/login";
  };

  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[var(--header-border)] bg-[var(--header-bg)] px-4 sm:px-6 shrink-0">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label="Open navigation menu"
          onClick={onOpenMobileMenu}
          className="rounded-lg p-2 text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)] lg:hidden cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      {/* Right-aligned global controls */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        {saveStatus === "error" && (
          <button
            type="button"
            onClick={() => void saveNow()}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--danger-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--danger)] cursor-pointer"
          >
            <CloudOff className="h-3.5 w-3.5" />
            Not saved · Retry
          </button>
        )}
        <button
          type="button"
          onClick={toggleTheme}
          title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
        >
          {theme === "dark" ? (
            <Sun className="h-[18px] w-[18px]" />
          ) : (
            <Moon className="h-[18px] w-[18px]" />
          )}
        </button>

        <button
          type="button"
          onClick={togglePrivacy}
          title={privacyMode ? "Show monetary amounts" : "Hide monetary amounts"}
          aria-label={privacyMode ? "Show monetary amounts" : "Hide monetary amounts"}
          aria-pressed={privacyMode}
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer",
            privacyMode
              ? "bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
              : "text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]"
          )}
        >
          {privacyMode ? (
            <EyeOff className="h-[18px] w-[18px]" />
          ) : (
            <Eye className="h-[18px] w-[18px]" />
          )}
        </button>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setProfileOpen(false);
            }}
            aria-label="Notifications"
            className="relative flex h-9 w-9 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
          >
            <Bell className="h-[18px] w-[18px]" />
            {unreadNotifications > 0 && (
              <span className="absolute right-1.5 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--badge-notification)] px-1 text-[10px] font-bold text-white leading-none">
                {unreadNotifications}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-[calc(100%+6px)] z-50 w-80 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] shadow-[var(--shadow-popover)] overflow-hidden">
              <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
                <span className="text-sm font-semibold">Notifications</span>
                {unreadNotifications > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border)]">
                {state.notifications.length === 0 ? (
                  <p className="p-4 text-center text-xs text-[var(--muted-foreground)]">
                    You&apos;re all caught up.
                  </p>
                ) : (
                  state.notifications.map((n) => (
                    <Link
                      key={n.id}
                      href={n.href ?? "/dashboard"}
                      onClick={() => setNotifOpen(false)}
                      className={cn(
                        "block px-4 py-3 hover:bg-[var(--surface-hover)] transition-colors",
                        !n.read && "bg-[var(--primary-soft)]/35"
                      )}
                    >
                      <p className="text-xs font-semibold text-[var(--foreground)]">
                        {n.title}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--muted-foreground)] leading-snug">
                        {n.message}
                      </p>
                    </Link>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="mx-1 h-5 w-px bg-[var(--border)] hidden sm:block" />

        {/* Profile Dropdown */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setNotifOpen(false);
            }}
            className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
          >
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--primary-soft)] text-xs font-semibold text-[var(--primary-soft-foreground)] border border-[var(--primary-soft-border)]">
              {state.user.avatarInitials}
            </div>
            <span className="hidden sm:inline font-medium text-[var(--foreground)] max-w-[140px] truncate">
              {state.user.name}
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-[var(--muted-foreground)]" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 top-[calc(100%+6px)] z-50 w-56 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-1.5 shadow-[var(--shadow-popover)]">
              <div className="px-3 py-2 border-b border-[var(--border)] mb-1">
                <p className="text-sm font-semibold truncate">{state.user.name}</p>
                <p className="text-xs text-[var(--muted-foreground)] truncate">
                  {state.user.email}
                </p>
              </div>
              <Link
                href="/settings"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[var(--foreground)] hover:bg-[var(--surface-hover)]"
              >
                <Settings className="h-4 w-4 text-[var(--muted-foreground)]" />
                Settings
              </Link>
              {/* Without an account there is nothing to sign out of, and this browser holds
                  the only copy of the data */}
              {isSupabaseConfigured() && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[var(--foreground)] hover:bg-[var(--surface-hover)] cursor-pointer text-left"
                >
                  <LogOut className="h-4 w-4 text-[var(--muted-foreground)]" />
                  Sign out
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
