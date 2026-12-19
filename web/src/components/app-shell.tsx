"use client";

import { AUTH_PATHS, useLedger } from "@/components/ledger-store";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";
import { KeyRound, MessageCircle } from "lucide-react";
import { NAV } from "./nav-items";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { t } = useTranslation();
  const { role, mustChangePassword } = useLedger();

  // Sign-in pages stand alone, without the app's navigation.
  if (AUTH_PATHS.includes(pathname)) return <main id="main">{children}</main>;

  return (
    <div className="lg:grid lg:grid-cols-[15rem_1fr]">
      {/* Desktop rail */}
      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 px-4 py-7 lg:flex">
        <Link href="/" className="flex items-center gap-2.5 px-3" aria-label={t("nav.map")}>
          <span className="grid size-9 place-items-center rounded-xl bg-lime text-on-lime">
            <svg
              viewBox="0 0 24 24"
              className="size-5"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M3 17c3-1 4-6 7-6s3 4 6 4 3-6 5-8" />
              <circle cx="10" cy="11" r="1.4" fill="currentColor" />
            </svg>
          </span>
          <span className="text-[0.95rem] font-bold leading-tight tracking-tight">
            Finance
            <br />
            Companion
          </span>
        </Link>
        <nav aria-label={t("nav.main")} className="flex flex-col gap-1">
          {NAV.filter((n) => !n.adminOnly || role === "admin").map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex h-11 items-center gap-3 rounded-full px-4 text-sm font-semibold transition-colors duration-150 ${
                  active ? "text-on-lime" : "text-text-2 hover:bg-surface-2 hover:text-text"
                }`}
              >
                {active && <motion.span layoutId="rail-active" className="absolute inset-0 rounded-full bg-lime" aria-hidden />}
                <Icon className="relative size-[1.15rem]" strokeWidth={1.9} aria-hidden />
                <span className="relative">{t(`nav.${item.key}`)}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      <main className={`min-w-0 lg:pb-10 ${role === "admin" ? "pb-40" : "pb-28"}`}>
        {/* After an admin reset: a calm, persistent reminder until they choose their own password. */}
        {mustChangePassword && (
          <div className="mx-auto w-full max-w-[60rem] px-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6 lg:px-8 lg:pt-6">
            <Link
              href="/settings#password"
              className="flex items-center gap-3 rounded-card bg-apricot/15 px-4 py-3 text-sm font-semibold text-text transition-colors hover:bg-apricot/25"
            >
              <KeyRound className="size-5 shrink-0 text-apricot" aria-hidden />
              <span className="flex-1">{t("settings.password.reminder")}</span>
              <span className="shrink-0 font-bold underline underline-offset-2">{t("settings.password.reminderCta")}</span>
            </Link>
          </div>
        )}
        {children}
      </main>

      {/* The owner's shortcut to the assistant chat (members get it later, as a paid feature). */}
      {role === "admin" && !pathname.startsWith("/assistant") && (
        <Link
          href="/assistant"
          aria-label={t("nav.chatShortcut")}
          title={t("nav.chatShortcut")}
          className="fixed right-4 bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+5.5rem)] z-40 grid size-13 place-items-center rounded-full bg-lime text-on-lime shadow-card ring-4 ring-bg transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime-ink lg:right-8 lg:bottom-8 lg:size-14"
        >
          <MessageCircle className="size-6" strokeWidth={2} aria-hidden />
        </Link>
      )}

      {/* Phone tab bar */}
      <nav
        aria-label={t("nav.main")}
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 rounded-full border border-line bg-surface/90 p-1.5 shadow-card backdrop-blur-md lg:hidden"
      >
        <ul className="grid grid-cols-5">
          {NAV.filter((n) => n.mobile).map((item) => {
            const active = isActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-full text-[0.68rem] font-semibold transition-colors duration-150 ${
                    active ? "text-on-lime" : "text-text-2 active:text-text"
                  }`}
                >
                  {active && <motion.span layoutId="tab-active" className="absolute inset-0 rounded-full bg-lime" aria-hidden />}
                  <Icon className="relative size-5" strokeWidth={1.9} aria-hidden />
                  <span className="relative max-w-full truncate px-1">{t(`nav.${item.shortKey ?? item.key}`)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
