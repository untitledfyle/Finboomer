"use client";

import React, { createContext, useContext, useState, useCallback, useRef } from "react";
import { CheckCircle2, AlertCircle, Info, X, Undo2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "success" | "danger" | "warning" | "info";
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

interface ToastContextValue {
  toast: (msg: Omit<ToastMessage, "id">) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const toast = useCallback(
    (msg: Omit<ToastMessage, "id">) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const duration = msg.durationMs ?? (msg.onAction ? 6000 : 3500);
      setToasts((prev) => [...prev.slice(-3), { ...msg, id }]);
      const timer = setTimeout(() => dismiss(id), duration);
      timersRef.current.set(id, timer);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-5 right-5 z-[100] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={cn(
              "pointer-events-auto flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg transition-all",
              "bg-[var(--surface-elevated)] border-[var(--border)] text-[var(--foreground)]"
            )}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {t.variant === "danger" ? (
                <AlertCircle className="h-4 w-4 text-[var(--danger)] shrink-0 mt-0.5" />
              ) : t.variant === "warning" ? (
                <AlertCircle className="h-4 w-4 text-[var(--warning)] shrink-0 mt-0.5" />
              ) : t.variant === "success" ? (
                <CheckCircle2 className="h-4 w-4 text-[var(--success)] shrink-0 mt-0.5" />
              ) : t.variant === "info" ? (
                <Info className="h-4 w-4 text-[var(--info)] shrink-0 mt-0.5" />
              ) : (
                <Info className="h-4 w-4 text-[var(--muted-foreground)] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <p className="font-medium leading-snug">{t.title}</p>
                {t.description ? (
                  <p className="text-xs text-[var(--muted-foreground)] mt-0.5 leading-snug">
                    {t.description}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {t.onAction && t.actionLabel ? (
                <button
                  type="button"
                  onClick={() => {
                    t.onAction?.();
                    dismiss(t.id);
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary-soft)] transition-colors cursor-pointer"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  {t.actionLabel}
                </button>
              ) : null}
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(t.id)}
                className="rounded-md p-1 text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
