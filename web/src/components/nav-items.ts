import {
  ArrowDownLeft, ArrowUpRight, FileUp, Landmark, Map, Repeat, Settings, Trophy, TrendingDown,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  key: string; // i18n key under nav.*
  shortKey?: string;
  icon: LucideIcon;
  mobile?: boolean; // shown in the phone tab bar
}

export const NAV: NavItem[] = [
  { href: "/", key: "map", shortKey: "mapShort", icon: Map, mobile: true },
  { href: "/income", key: "income", shortKey: "incomeShort", icon: ArrowDownLeft, mobile: true },
  { href: "/expenses", key: "expenses", shortKey: "expensesShort", icon: ArrowUpRight, mobile: true },
  { href: "/subscriptions", key: "subscriptions", shortKey: "subsShort", icon: Repeat, mobile: true },
  { href: "/debts", key: "debts", icon: TrendingDown, mobile: true },
  { href: "/accounts", key: "accounts", icon: Landmark },
  { href: "/import", key: "import", icon: FileUp },
  { href: "/trophies", key: "trophies", icon: Trophy },
  { href: "/settings", key: "settings", icon: Settings },
];

// Sections with a screen of their own are left out of the placeholder route.
const BUILT = new Set(["/", "/income", "/expenses", "/subscriptions", "/debts", "/accounts", "/import", "/settings"]);
export const SECTION_SLUGS = NAV.filter((n) => !BUILT.has(n.href)).map((n) => n.href.slice(1));
