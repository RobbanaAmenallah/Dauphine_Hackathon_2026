"use client";

import React, { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Check } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Illustration, Owl } from "./illustrations";
import { SceneBackground, SpeechBubble } from "./scenery";
import { LanguageSwitch } from "./ui";

type PanelVariant = "login" | "parent" | "teacher";

/** Illustrated half of the split screen. Parent and teacher registration get their own coordinated world. */
function IllustratedPanel({ variant }: { variant: PanelVariant }) {
  const { t } = useI18n();
  const scene = variant === "teacher" ? "auth-teacher" : variant === "parent" ? "auth-parent" : "hero";
  const bubbleKey = variant === "teacher" ? "design.authBubbleTeacher" : variant === "parent" ? "design.authBubbleParent" : "design.authBubbleLogin";
  return (
    <aside className="relative isolate hidden lg:flex flex-col justify-between overflow-hidden p-10 xl:p-12">
      <SceneBackground variant={scene} />
      <Link href="/" className="relative inline-flex items-center gap-3 font-extrabold text-lg text-ink">
        <span className="grid place-items-center w-12 h-12 rounded-2xl bg-white shadow-soft">
          <Owl size={40} mood="welcome" />
        </span>
        {t("common.appName")}
      </Link>

      <div className="relative grid gap-6 max-w-lg">
        <div className="flex items-end gap-4">
          <Owl size={150} mood={variant === "teacher" ? "explaining" : variant === "parent" ? "happy" : "welcome"} className="motion-safe:animate-float-slow shrink-0" />
          <SpeechBubble tone="white" className="mb-12 text-base">
            {t(bubbleKey)}
          </SpeechBubble>
        </div>
        <p className="text-3xl xl:text-[2.1rem] font-extrabold leading-snug text-ink">{t("auth.panelTitle")}</p>
        <ul className="space-y-2.5">
          {(["panelPoint1", "panelPoint2", "panelPoint3"] as const).map((k, i) => (
            <li key={k} className="flex gap-3 rounded-2xl bg-white/80 px-4 py-3 shadow-soft">
              <span className={`grid place-items-center w-7 h-7 rounded-full shrink-0 ${["bg-mint-300", "bg-sun-300", "bg-peach-300"][i]}`}>
                <Check className="h-4 w-4 text-ink" aria-hidden="true" />
              </span>
              <span className="text-ink">{t(`auth.${k}`)}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="relative flex items-end justify-between gap-4">
        <p className="text-sm text-ink-soft max-w-xs">{t("auth.panelFooter")}</p>
        <Illustration name={variant === "teacher" ? "classroom" : "family"} className="decor w-40 h-32 shrink-0" />
      </div>
    </aside>
  );
}

function PanelFromQuery({ fallback }: { fallback: PanelVariant }) {
  const params = useSearchParams();
  const role = params.get("role");
  return <IllustratedPanel variant={fallback === "login" ? "login" : role === "teacher" ? "teacher" : "parent"} />;
}

/** Split layout for login/register: colourful illustrated world + focused form card. */
export function AuthLayout({
  title,
  subtitle,
  children,
  variant = "login",
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  variant?: "login" | "register";
}) {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-bg-cream grid lg:grid-cols-[1.05fr_1fr]">
      <Suspense fallback={<IllustratedPanel variant={variant === "login" ? "login" : "parent"} />}>
        <PanelFromQuery fallback={variant === "login" ? "login" : "parent"} />
      </Suspense>

      <div className="relative isolate flex flex-col min-h-screen">
        <div className="decor pointer-events-none absolute inset-0 -z-10 bg-doodles opacity-60" aria-hidden="true" />
        <header className="w-full px-5 sm:px-8 py-5 flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-ink-soft hover:text-ink rounded-lg">
            <ArrowLeft className="h-4 w-4 rtl-flip" aria-hidden="true" /> {t("errors.backHome")}
          </Link>
          <LanguageSwitch />
        </header>
        {/* Mobile: a simplified version of the illustrated world */}
        <div className="lg:hidden relative isolate mx-5 mb-2 overflow-hidden rounded-[1.75rem] h-36">
          <SceneBackground variant={variant === "login" ? "hero" : "auth-parent"} objects={false} />
          <div className="relative h-full flex items-center justify-center gap-3">
            <Owl size={92} mood="welcome" className="motion-safe:animate-float-slow" />
            <SpeechBubble className="text-sm max-w-[190px]">{t(variant === "login" ? "design.authBubbleLogin" : "design.authBubbleParent")}</SpeechBubble>
          </div>
        </div>
        <main id="main" className="flex-1 flex items-center justify-center px-5 pb-10 pt-2">
          <div className="w-full max-w-md space-y-6 rounded-[2rem] bg-white/95 border border-white shadow-lift p-6 sm:p-8">
            <div className="text-center space-y-2">
              <h1 className="text-[1.85rem] font-extrabold text-ink">{title}</h1>
              <p className="text-ink-soft">{subtitle}</p>
            </div>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
