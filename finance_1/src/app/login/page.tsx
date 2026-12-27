"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, ArrowRight } from "lucide-react";
import { APP_BRAND_NAME } from "@/lib/constants";
import { useStore } from "@/components/providers/store-provider";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { useToast } from "@/components/providers/toast-provider";

export default function LoginPage() {
  const router = useRouter();
  const { updateUser } = useStore();
  const { toast } = useToast();
  const [mode, setMode] = useState<"register" | "login">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 8) {
      toast({
        title: "Check your details",
        description: "Enter a valid email and a password of at least 8 characters.",
        variant: "danger",
      });
      return;
    }
    const displayName = mode === "register" && name.trim() ? name.trim() : email.split("@")[0] ?? "User";
    const initials = displayName
      .split(" ")
      .map((s) => s[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
    updateUser({ name: displayName, email: email.trim(), avatarInitials: initials || "U" });
    toast({ title: mode === "register" ? "Account created" : "Signed in", variant: "success" });
    router.push("/dashboard");
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#101310] text-[#f0f2f0] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-[#282d28] bg-[#181c18] p-8 shadow-2xl">
        <div className="text-center mb-6">
          <h1 className="font-serif text-3xl font-bold tracking-tight text-white">
            {APP_BRAND_NAME}
          </h1>
          <p className="mt-1.5 text-sm text-[#9ca39c]">
            Know your true wealth at a glance
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            toast({ title: "Continuing with local workspace", variant: "info" });
            router.push("/dashboard");
          }}
          className="flex h-10 w-full items-center justify-center gap-2.5 rounded-lg border border-[#323832] bg-[#1e231e] text-sm font-medium text-[#f0f2f0] hover:bg-[#252b25] transition-colors cursor-pointer"
        >
          <span className="font-bold text-base">G</span>
          Continue with Google
        </button>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#282d28]" />
          <span className="text-xs text-[#747b74]">or use email</span>
          <div className="h-px flex-1 bg-[#282d28]" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div className="space-y-1.5">
              <Label htmlFor="name" className="text-[#b6bcb6]">
                Name
              </Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Sugesh Kumar"
                className="bg-[#131713] border-[#2c322c] text-[#f0f2f0]"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="email" className="text-[#b6bcb6]">
              Email
            </Label>
            <Input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="bg-[#131713] border-[#2c322c] text-[#f0f2f0]"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password" className="text-[#b6bcb6]">
              Password (min 8 chars)
            </Label>
            <div className="relative">
              <Input
                id="password"
                type={showPass ? "text" : "password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="bg-[#131713] border-[#2c322c] text-[#f0f2f0] pr-10"
              />
              <button
                type="button"
                aria-label={showPass ? "Hide password" : "Show password"}
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9ca39c] hover:text-white cursor-pointer"
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            className="w-full h-10 bg-[#42a86c] text-[#0b1810] hover:bg-[#52b87c] font-semibold"
          >
            {mode === "register" ? "Create account" : "Sign in"}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>

        <p className="mt-5 text-center text-xs text-[#9ca39c]">
          {mode === "register" ? "Already have an account? " : "New to FinBoom? "}
          <button
            type="button"
            onClick={() => setMode(mode === "register" ? "login" : "register")}
            className="font-semibold text-[#52c07f] hover:underline cursor-pointer"
          >
            {mode === "register" ? "Sign in" : "Create account"}
          </button>
        </p>

        <p className="mt-6 text-center text-[11px] text-[#747b74]">
          By continuing, you agree to our{" "}
          <Link href="/help" className="underline hover:text-[#b6bcb6]">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/help" className="underline hover:text-[#b6bcb6]">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
