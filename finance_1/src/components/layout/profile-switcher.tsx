"use client";

import React, { useMemo, useRef, useState, useEffect } from "react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { useStore } from "@/components/providers/store-provider";
import type { Member } from "@/lib/types";
import { cn } from "@/lib/utils";

const MAX_INLINE_AVATARS = 4;

export function MemberAvatar({
  member,
  size = "sm",
  active = false,
}: {
  member: Member;
  size?: "xs" | "sm" | "md";
  active?: boolean;
}) {
  const dims =
    size === "xs"
      ? "h-5 w-5 text-[10px]"
      : size === "md"
      ? "h-9 w-9 text-sm"
      : "h-7 w-7 text-[11px]";

  const src = member.signedAvatarUrl || member.avatarUrl;
  const initials = member.name
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <span
      title={member.name}
      style={{ backgroundColor: src ? undefined : member.color }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white overflow-hidden select-none transition-all",
        dims,
        active && "ring-2 ring-[var(--primary)] ring-offset-2 ring-offset-[var(--sidebar-bg)]"
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={member.name}
          className="h-full w-full object-cover"
        />
      ) : member.emoji ? (
        <span>{member.emoji}</span>
      ) : (
        initials || "M"
      )}
    </span>
  );
}

export function ProfileSwitcher({ onNavigate }: { onNavigate?: () => void }) {
  const { members, activeProfileId, setActiveProfileId } = useStore();
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOverflowOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const visibleMembers = members.slice(0, MAX_INLINE_AVATARS);
  const hiddenCount = Math.max(0, members.length - MAX_INLINE_AVATARS);
  const hiddenActive =
    activeProfileId !== "all" &&
    !visibleMembers.some((m) => m.id === activeProfileId);

  const filteredAll = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? members.filter((m) => m.name.toLowerCase().includes(q))
      : members;
  }, [members, query]);

  return (
    <div ref={ref} className="relative px-3 pb-2.5">
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => setActiveProfileId("all")}
          className={cn(
            "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer border",
            activeProfileId === "all"
              ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
              : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
          )}
        >
          All
        </button>

        {visibleMembers.map((member) => (
          <button
            key={member.id}
            type="button"
            onClick={() => setActiveProfileId(member.id)}
            aria-label={`Switch to profile ${member.name}`}
            className="shrink-0 rounded-full cursor-pointer focus:outline-none"
          >
            <MemberAvatar
              member={member}
              size="sm"
              active={activeProfileId === member.id}
            />
          </button>
        ))}

        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={() => setOverflowOpen((v) => !v)}
            className={cn(
              "inline-flex h-7 min-w-[28px] shrink-0 items-center justify-center rounded-full border px-1.5 text-[11px] font-semibold cursor-pointer transition-colors",
              hiddenActive || overflowOpen
                ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)]"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
            )}
          >
            +{hiddenCount}
          </button>
        )}

        <Link
          href="/settings#profiles"
          onClick={onNavigate}
          title="Manage profiles"
          aria-label="Manage profiles"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-dashed border-[var(--border)] text-[var(--muted-foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)] transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
        </Link>
      </div>

      {overflowOpen && (
        <div className="absolute left-3 right-3 top-full z-50 mt-1 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-2 shadow-[var(--shadow-popover)]">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-[var(--muted-foreground)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search profiles..."
              className="h-7 w-full rounded-lg border border-[var(--input-border)] bg-[var(--input-bg)] pl-7 pr-2 text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--ring)]"
            />
          </div>
          <div className="max-h-48 overflow-y-auto flex flex-col gap-0.5">
            {filteredAll.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setActiveProfileId(m.id);
                  setOverflowOpen(false);
                }}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-left cursor-pointer hover:bg-[var(--surface-hover)]",
                  activeProfileId === m.id &&
                    "bg-[var(--primary-soft)] text-[var(--primary-soft-foreground)] font-medium"
                )}
              >
                <MemberAvatar member={m} size="xs" />
                <span className="truncate">{m.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
