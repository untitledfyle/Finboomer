"use client";

import React from "react";
import {
  Home,
  Utensils,
  ShoppingBasket,
  Car,
  HeartPulse,
  GraduationCap,
  ShieldCheck,
  Landmark,
  Percent,
  Film,
  Zap,
  ShoppingBag,
  TrendingUp,
  Plane,
  Repeat,
  Sparkles,
  ArrowLeftRight,
  CreditCard,
  Receipt,
  Banknote,
  Baby,
  MoreHorizontal,
  Briefcase,
  Laptop,
  Coins,
  Building2,
  Gift,
  PlusCircle,
  Tag,
  Layers,
  Gem,
  Wallet,
  PiggyBank,
  BarChart3,
  Shield,
  FileText,
  CalendarClock,
  Droplets,
  Building,
  Cpu,
  Users,
  Package,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICON_MAP: Record<string, LucideIcon> = {
  Home,
  Utensils,
  ShoppingBasket,
  Car,
  HeartPulse,
  GraduationCap,
  ShieldCheck,
  Landmark,
  Percent,
  Film,
  Zap,
  ShoppingBag,
  TrendingUp,
  Plane,
  Repeat,
  Sparkles,
  ArrowLeftRight,
  CreditCard,
  Receipt,
  Banknote,
  Baby,
  MoreHorizontal,
  Briefcase,
  Laptop,
  Coins,
  Building2,
  Gift,
  PlusCircle,
  Tag,
  Layers,
  Gem,
  Wallet,
  PiggyBank,
  BarChart3,
  Shield,
  FileText,
  CalendarClock,
  Droplets,
  Building,
  Cpu,
  Users,
  Package,
};

export function DynamicIcon({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const Icon = ICON_MAP[name] ?? Tag;
  return <Icon className={className} />;
}

export function CategoryBadgeIcon({
  icon,
  color,
  size = "md",
  className,
}: {
  icon: string;
  color: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const dims =
    size === "sm"
      ? "h-7 w-7 rounded-lg"
      : size === "lg"
      ? "h-10 w-10 rounded-xl"
      : "h-8 w-8 rounded-lg";
  const iconDims =
    size === "sm" ? "h-3.5 w-3.5" : size === "lg" ? "h-5 w-5" : "h-4 w-4";

  return (
    <span
      className={cn("inline-flex items-center justify-center shrink-0", dims, className)}
      style={{
        backgroundColor: `${color}1f`,
        color,
      }}
    >
      <DynamicIcon name={icon} className={iconDims} />
    </span>
  );
}
