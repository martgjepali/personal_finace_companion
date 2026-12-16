"use client";

import Link from "next/link";
import { useTranslation } from "react-i18next";
import { Map } from "lucide-react";
import { NAV } from "./nav-items";

export function ComingSoon({ section }: { section: string }) {
  const { t } = useTranslation();
  const item = NAV.find((n) => n.href === `/${section}`);
  const Icon = item?.icon ?? Map;
  const page = t(`nav.${item?.key ?? "map"}`);
  return (
    <div className="mx-auto grid min-h-[70dvh] max-w-md place-items-center px-6 text-center">
      <div>
        <span className="hue-peri icon-dot mx-auto grid size-16 place-items-center rounded-full" aria-hidden>
          <Icon className="size-7" strokeWidth={1.8} />
        </span>
        <h1 className="mt-5 text-2xl font-bold tracking-[-0.03em]">{t("soon.title", { page })}</h1>
        <p className="mt-2 text-sm text-text-2">{t("soon.body")}</p>
        <Link href="/" className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-lime px-5 text-sm font-bold text-on-lime transition-transform duration-150 active:scale-[0.98]">
          <Map className="size-4" aria-hidden /> {t("soon.back")}
        </Link>
      </div>
    </div>
  );
}
