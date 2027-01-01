"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { APP_BRAND_NAME } from "@/lib/constants";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { useToast } from "@/components/providers/toast-provider";

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [callbackFailed, setCallbackFailed] = useState(false);

  useEffect(() => {
    setCallbackFailed(new URLSearchParams(window.location.search).has("error"));
  }, []);

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      if (!isSupabaseConfigured()) {
        toast({
          title: "Local workspace mode",
          description:
            "Add Supabase env vars to enable Google OAuth sign-in.",
          variant: "info",
        });
        router.push("/dashboard");
        return;
      }

      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (error) {
        toast({
          title: "Sign-in failed",
          description: error.message,
          variant: "danger",
        });
        setLoading(false);
      }
    } catch {
      toast({
        title: "Sign-in failed",
        description: "Unable to start Google sign-in.",
        variant: "danger",
      });
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--background)] text-[var(--foreground)] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 shadow-[var(--shadow-popover)]">
        <div className="text-center mb-8">
          <h1 className="font-serif text-3xl font-bold tracking-tight">
            {APP_BRAND_NAME}
          </h1>
          <p className="mt-2 text-sm text-[var(--muted-foreground)]">
            Know your true wealth at a glance
          </p>
        </div>

        {callbackFailed && (
          <p
            role="alert"
            className="mb-4 rounded-lg bg-[var(--danger-soft)] px-3 py-2 text-center text-sm text-[var(--danger)]"
          >
            Sign-in didn&apos;t complete. Please try again.
          </p>
        )}

        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={loading}
          className="flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <span className="font-bold text-base">G</span>
          )}
          Continue with Google
        </button>

        <p className="mt-6 text-center text-[11px] text-[var(--muted-foreground)]">
          By continuing, you agree to our{" "}
          <Link href="/help" className="underline hover:text-[var(--foreground)]">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/help" className="underline hover:text-[var(--foreground)]">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
