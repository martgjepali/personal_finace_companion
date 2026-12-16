import {
  ArrowDownLeft,
  ArrowUpRight,
  FileUp,
  Landmark,
  House,
  Repeat,
  Settings,
  Sparkles,
  ShieldCheck,
  Trophy,
  TrendingDown,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  key: string; // i18n key under nav.*
  shortKey?: string;
  icon: LucideIcon;
  mobile?: boolean; // shown in the phone tab bar
  adminOnly?: boolean; // only admins see it (phones reach it from Settings)
}

export const NAV: NavItem[] = [
  { href: "/", key: "map", shortKey: "mapShort", icon: House, mobile: true },
  { href: "/income", key: "income", shortKey: "incomeShort", icon: ArrowDownLeft, mobile: true },
  { href: "/expenses", key: "expenses", shortKey: "expensesShort", icon: ArrowUpRight, mobile: true },
  { href: "/subscriptions", key: "subscriptions", shortKey: "subsShort", icon: Repeat, mobile: true },
  { href: "/debts", key: "debts", icon: TrendingDown, mobile: true },
  { href: "/accounts", key: "accounts", icon: Landmark },
  { href: "/import", key: "import", icon: FileUp },
  { href: "/assistant", key: "assistant", icon: Sparkles },
  { href: "/trophies", key: "trophies", icon: Trophy },
  { href: "/settings", key: "settings", icon: Settings },
  { href: "/admin", key: "admin", icon: ShieldCheck, adminOnly: true },
];
