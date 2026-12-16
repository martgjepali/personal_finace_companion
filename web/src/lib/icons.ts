import {
  Briefcase, Car, CarFront, Cloud, CreditCard, Droplets, Dumbbell, Home, Landmark,
  Music, PenTool, PiggyBank, ShoppingBasket, Stethoscope, Tv, Wallet, Wifi, Zap,
  CircleDollarSign, HeartHandshake, Repeat, Shield, Gamepad2, Newspaper, BookOpen, Smartphone,
  Film, Headphones, Package, Languages, Globe, Sparkles, FileUp, Gift, GraduationCap, Plane, Utensils, Fuel, Bus, Shirt, PawPrint, Building2, Laptop, Coins, Banknote, Receipt, Baby, Map, ArrowDownLeft, Radar, Swords, CalendarCheck, BookCheck, Umbrella, type LucideIcon,
} from "lucide-react";

// Curated registry; the full 60+ icon picker extends this map.
const REGISTRY: Record<string, LucideIcon> = {
  briefcase: Briefcase,
  car: Car,
  "car-front": CarFront,
  "circle-dollar-sign": CircleDollarSign,
  cloud: Cloud,
  "credit-card": CreditCard,
  droplets: Droplets,
  dumbbell: Dumbbell,
  home: Home,
  landmark: Landmark,
  music: Music,
  "pen-tool": PenTool,
  "heart-handshake": HeartHandshake,
  "piggy-bank": PiggyBank,
  repeat: Repeat,
  "shopping-basket": ShoppingBasket,
  stethoscope: Stethoscope,
  tv: Tv,
  wallet: Wallet,
  wifi: Wifi,
  zap: Zap,
  shield: Shield,
  "gamepad-2": Gamepad2,
  newspaper: Newspaper,
  "book-open": BookOpen,
  smartphone: Smartphone,
  film: Film,
  headphones: Headphones,
  package: Package,
  languages: Languages,
  globe: Globe,
  sparkles: Sparkles,
  fileUp: FileUp,
  gift: Gift,
  "graduation-cap": GraduationCap,
  plane: Plane,
  utensils: Utensils,
  fuel: Fuel,
  bus: Bus,
  shirt: Shirt,
  "paw-print": PawPrint,
  "building-2": Building2,
  laptop: Laptop,
  coins: Coins,
  banknote: Banknote,
  receipt: Receipt,
  baby: Baby,
  map: Map,
  "arrow-down-left": ArrowDownLeft,
  radar: Radar,
  swords: Swords,
  "calendar-check": CalendarCheck,
  "book-check": BookCheck,
  umbrella: Umbrella,
};

export const INCOME_ICONS = ["briefcase", "pen-tool", "laptop", "building-2", "coins", "banknote", "gift", "landmark", "piggy-bank", "heart-handshake", "car", "sparkles"] as const;
export const EXPENSE_ICONS = [
  "home", "zap", "droplets", "wifi", "shopping-basket", "utensils", "car", "fuel", "bus", "stethoscope", "graduation-cap", "baby",
  "paw-print", "shirt", "plane", "gift", "receipt", "circle-dollar-sign",
] as const;
export const ACCOUNT_ICONS = ["landmark", "piggy-bank", "wallet", "credit-card", "coins", "banknote", "building-2", "smartphone"] as const;
export const DEBT_ICONS = ["car-front", "credit-card", "home", "heart-handshake", "landmark", "graduation-cap", "laptop", "smartphone"] as const;

/** Brand-neutral icons offered for subscriptions. */
export const SUBSCRIPTION_ICONS = [
  "music", "headphones", "tv", "film", "gamepad-2", "cloud", "shield", "newspaper",
  "book-open", "languages", "dumbbell", "smartphone", "globe", "package", "sparkles", "wifi",
] as const;

export function iconFor(key: string): LucideIcon {
  return REGISTRY[key] ?? CircleDollarSign;
}
