"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Owl } from "./illustrations";
import { LanguageSwitch } from "./ui";

/** Split layout for login/register: friendly illustrated panel + focused form. */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-cream grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-brand-800 text-white p-10 decor">
        <div className="absolute inset-0 bg-hero opacity-30" aria-hidden="true" />
        <Link href="/" className="relative inline-flex items-center gap-3 font-extrabold text-lg">
          <span className="grid place-items-center w-11 h-11 rounded-2xl bg-white/15">
            <Owl size={34} mood="welcome" />
          </span>
          {t("common.appName")}
        </Link>
        <div className="relative space-y-6 max-w-md">
          <Owl size={150} mood="explaining" className="motion-safe:animate-float-slow" />
          <p className="text-3xl font-extrabold leading-snug">{t("auth.panelTitle")}</p>
          <ul className="space-y-3 text-white/85">
            {(["panelPoint1", "panelPoint2", "panelPoint3"] as const).map((k) => (
              <li key={k} className="flex gap-3">
                <span className="mt-2 w-2 h-2 rounded-full bg-mint-300 shrink-0" aria-hidden="true" />
                <span>{t(`auth.${k}`)}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-white/70">{t("auth.panelFooter")}</p>
      </aside>

      <div className="flex flex-col min-h-screen">
        <header className="w-full px-5 sm:px-8 py-5 flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-ink-soft hover:text-ink rounded-lg">
            <ArrowLeft className="h-4 w-4 rtl-flip" aria-hidden="true" /> {t("errors.backHome")}
          </Link>
          <LanguageSwitch />
        </header>
        <main id="main" className="flex-1 flex items-center justify-center px-5 pb-10">
          <div className="w-full max-w-md space-y-6">
            <div className="text-center space-y-2">
              <div className="lg:hidden flex justify-center">
                <Owl size={84} mood="welcome" />
              </div>
              <h1 className="text-[1.75rem] font-extrabold text-ink">{title}</h1>
              <p className="text-ink-soft">{subtitle}</p>
            </div>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
