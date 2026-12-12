"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Ear,
  FileText,
  GraduationCap,
  HeartHandshake,
  Languages,
  Lock,
  Printer,
  ShieldCheck,
  Smartphone,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { Badge, Button, Card, LanguageSwitch, cn } from "@/components/ui";
import { FloatingShapes, Illustration, Island, Owl } from "@/components/illustrations";
import { MathVisual } from "@/components/math-visuals";
import { AdaptiveLoop } from "@/components/adaptive-loop";

function SectionHeading({ eyebrow, title, intro, center = true }: { eyebrow: string; title: string; intro?: string; center?: boolean }) {
  return (
    <div className={cn("space-y-3 max-w-2xl", center && "mx-auto text-center")}>
      <p className="text-sm font-bold text-brand-600">{eyebrow}</p>
      <h2 className="text-3xl sm:text-4xl font-extrabold text-ink leading-tight">{title}</h2>
      {intro && <p className="text-lg text-ink-soft">{intro}</p>}
    </div>
  );
}

export default function LandingPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const dashboard = user ? (user.role === "teacher" ? "/teacher" : "/parent") : null;

  return (
    <div className="min-h-screen bg-cream text-ink overflow-x-clip">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-[100] focus:bg-white focus:px-4 focus:py-2 focus:rounded-xl focus:shadow-lift"
      >
        {t("common.skipToContent")}
      </a>

      {/* ------------------------------------------------------------ Header */}
      <header className="sticky top-0 z-40 bg-cream/85 backdrop-blur border-b border-line/70">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-[72px] flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2.5 font-extrabold text-lg text-ink shrink-0">
            <span className="grid place-items-center w-10 h-10 rounded-2xl bg-brand-50">
              <Owl size={32} mood="welcome" />
            </span>
            <span className="hidden sm:inline">{t("common.appName")}</span>
          </Link>
          <nav aria-label={t("common.mainNav")} className="hidden lg:flex items-center gap-6 text-sm font-semibold text-ink-soft ms-6">
            <a href="#how" className="hover:text-ink">{t("landing.navHow")}</a>
            <a href="#families" className="hover:text-ink">{t("landing.navFamilies")}</a>
            <a href="#teachers" className="hover:text-ink">{t("landing.navTeachers")}</a>
            <a href="#trust" className="hover:text-ink">{t("landing.navTrust")}</a>
          </nav>
          <div className="flex-1" />
          <LanguageSwitch compact />
          {dashboard ? (
            <Link href={dashboard}>
              <Button size="sm">{t("landing.openSpace")}</Button>
            </Link>
          ) : (
            <Link href="/auth/login" className="hidden sm:block">
              <Button size="sm" variant="outline">{t("auth.loginCta")}</Button>
            </Link>
          )}
        </div>
      </header>

      <main id="main">
        {/* ------------------------------------------------------------ Hero */}
        <section className="relative bg-hero">
          <FloatingShapes />
          <div className="relative max-w-7xl mx-auto px-5 sm:px-8 pt-14 pb-20 lg:pt-20 lg:pb-28 grid lg:grid-cols-[1.1fr_1fr] gap-12 items-center">
            <div className="space-y-7 motion-safe:animate-rise">
              <Badge tone="purple" className="text-sm px-3 py-1">
                <HeartHandshake className="h-4 w-4" aria-hidden="true" /> {t("landing.badge")}
              </Badge>
              <h1 className="text-[2.35rem] sm:text-5xl lg:text-[3.4rem] font-extrabold leading-[1.15] text-ink">
                {t("landing.heroTitle1")}{" "}
                <span className="text-brand-600">{t("landing.heroTitle2")}</span>
              </h1>
              <p className="text-lg sm:text-xl text-ink-soft max-w-xl">{t("landing.heroSubtitle")}</p>
              <div className="flex flex-col sm:flex-row gap-3">
                <Link href="/auth/register?role=parent">
                  <Button size="xl" className="w-full sm:w-auto">
                    <Users className="h-5 w-5" aria-hidden="true" /> {t("landing.ctaParent")}
                  </Button>
                </Link>
                <Link href="/auth/register?role=teacher">
                  <Button size="xl" variant="outline" className="w-full sm:w-auto">
                    <GraduationCap className="h-5 w-5" aria-hidden="true" /> {t("landing.ctaTeacher")}
                  </Button>
                </Link>
              </div>
              <p className="text-sm text-ink-soft">
                {t("landing.haveAccount")}{" "}
                <Link href="/auth/login" className="font-bold text-brand-700 hover:underline">
                  {t("auth.loginCta")}
                </Link>
              </p>
            </div>

            {/* Hero visual: guide + island map preview */}
            <div className="relative mx-auto w-full max-w-[520px] aspect-square">
              <div className="absolute inset-[6%] rounded-[44%_56%_52%_48%/48%_44%_56%_52%] bg-white shadow-lift" aria-hidden="true" />
              <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 place-items-center p-6">
                <Island kind="story" size={110} done className="col-start-1 row-start-1 decor" />
                <Island kind="shapes" size={118} className="col-start-3 row-start-1 decor" />
                <div className="col-start-2 row-start-2">
                  <Owl size={190} mood="welcome" className="motion-safe:animate-float" title={t("landing.guideAlt")} />
                </div>
                <Island kind="numbers" size={112} className="col-start-1 row-start-3 decor" />
                <Island kind="sounds" size={104} locked className="col-start-3 row-start-3 decor" />
              </div>
              <div className="absolute bottom-[12%] start-[50%] -translate-x-1/2 rtl:translate-x-1/2 bg-white rounded-2xl shadow-soft border border-line px-4 py-2.5 text-sm font-bold whitespace-nowrap">
                {t("landing.heroBubble")}
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------ Before / after */}
        <section className="max-w-7xl mx-auto px-5 sm:px-8 py-20 space-y-12">
          <SectionHeading eyebrow={t("landing.compareEyebrow")} title={t("landing.compareTitle")} intro={t("landing.compareIntro")} />
          <div className="grid lg:grid-cols-2 gap-6">
            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <Badge tone="neutral">{t("landing.before")}</Badge>
                <FileText className="h-5 w-5 text-ink-faint" aria-hidden="true" />
              </div>
              <p className="text-lg font-semibold leading-relaxed">{t("landing.beforeText")}</p>
              <p className="text-sm text-ink-soft">{t("landing.beforeNote")}</p>
            </Card>
            <Card className="space-y-4 border-brand-200 ring-4 ring-brand-50">
              <div className="flex items-center justify-between">
                <Badge tone="purple">{t("landing.after")}</Badge>
                <Badge tone="sky">{t("common.rep.objects")}</Badge>
              </div>
              <p className="text-lg font-semibold leading-relaxed">{t("landing.afterText")}</p>
              <div className="rounded-2xl bg-surface p-4 overflow-x-auto">
                <MathVisual visual={{ type: "object_groups", object: "apple", total: 12, groups: 4, highlight_groups: 3 }} />
              </div>
              <ol className="space-y-1.5 text-[0.95rem]">
                {(["afterStep1", "afterStep2", "afterStep3"] as const).map((k, i) => (
                  <li key={k} className="flex gap-2.5">
                    <span className="grid place-items-center w-6 h-6 rounded-full bg-brand-600 text-white text-xs font-bold shrink-0">{i + 1}</span>
                    <span>{t(`landing.${k}`)}</span>
                  </li>
                ))}
              </ol>
            </Card>
          </div>
          <p className="text-center text-sm text-ink-soft">{t("landing.compareFootnote")}</p>
        </section>

        {/* ------------------------------------------------------------ Adaptive loop */}
        <section id="how" className="bg-white border-y border-line py-20">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-12">
            <SectionHeading eyebrow={t("landing.loopEyebrow")} title={t("landing.loopTitle")} intro={t("landing.loopIntro")} />
            <AdaptiveLoop />
            <p className="text-center text-sm text-ink-soft max-w-2xl mx-auto">{t("landing.loopNote")}</p>
          </div>
        </section>

        {/* ------------------------------------------------------------ No device for the child */}
        <section id="families" className="max-w-7xl mx-auto px-5 sm:px-8 py-20 grid lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <SectionHeading center={false} eyebrow={t("landing.noDeviceEyebrow")} title={t("landing.noDeviceTitle")} intro={t("landing.noDeviceIntro")} />
            <ul className="space-y-4">
              {[
                { icon: Smartphone, k: "noDevice1" },
                { icon: Printer, k: "noDevice2" },
                { icon: Ear, k: "noDevice3" },
              ].map(({ icon: Icon, k }) => (
                <li key={k} className="flex gap-4">
                  <span className="grid place-items-center w-11 h-11 rounded-2xl bg-mint-100 text-mint-800 shrink-0">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block font-bold">{t(`landing.${k}Title`)}</span>
                    <span className="block text-ink-soft">{t(`landing.${k}Body`)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="relative">
            <Card className="p-8 bg-mint-50 border-mint-200 decor">
              <Illustration name="family" className="w-full h-72" />
            </Card>
          </div>
        </section>

        {/* ------------------------------------------------------------ Two audiences */}
        <section id="teachers" className="bg-surface py-20">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-12">
            <SectionHeading eyebrow={t("landing.rolesEyebrow")} title={t("landing.rolesTitle")} />
            <div className="grid md:grid-cols-2 gap-6">
              {[
                { role: "parent", icon: Users, ill: "family" as const, tone: "bg-mint-100 text-mint-800" },
                { role: "teacher", icon: GraduationCap, ill: "teacher" as const, tone: "bg-sky-100 text-sky-800" },
              ].map(({ role, icon: Icon, ill, tone }) => (
                <Card key={role} className="flex flex-col gap-5 p-7">
                  <div className="flex items-center gap-4">
                    <span className={cn("grid place-items-center w-12 h-12 rounded-2xl", tone)}>
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <h3 className="text-xl font-extrabold">{t(`landing.${role}Title`)}</h3>
                    <Illustration name={ill} className="decor w-16 h-16 ms-auto" />
                  </div>
                  <ul className="space-y-2.5 flex-1">
                    {[1, 2, 3, 4].map((n) => (
                      <li key={n} className="flex gap-2.5 text-ink-soft">
                        <span className="mt-2 w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0" aria-hidden="true" />
                        <span>{t(`landing.${role}Point${n}`)}</span>
                      </li>
                    ))}
                  </ul>
                  <Link href={`/auth/register?role=${role}`}>
                    <Button variant={role === "parent" ? "primary" : "soft"} className="w-full sm:w-auto">
                      {t(role === "parent" ? "landing.ctaParent" : "landing.ctaTeacher")}
                      <ArrowRight className="h-4 w-4 rtl-flip" aria-hidden="true" />
                    </Button>
                  </Link>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------ Trust: privacy & accessibility */}
        <section id="trust" className="max-w-7xl mx-auto px-5 sm:px-8 py-20 space-y-12">
          <SectionHeading eyebrow={t("landing.trustEyebrow")} title={t("landing.trustTitle")} />
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { icon: Lock, k: "trust1", tone: "bg-brand-50 text-brand-700" },
              { icon: ShieldCheck, k: "trust2", tone: "bg-mint-100 text-mint-800" },
              { icon: SlidersHorizontal, k: "trust3", tone: "bg-sky-100 text-sky-800" },
              { icon: Languages, k: "trust4", tone: "bg-peach-100 text-peach-800" },
            ].map(({ icon: Icon, k, tone }) => (
              <Card key={k} className="space-y-3">
                <span className={cn("grid place-items-center w-11 h-11 rounded-2xl", tone)}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="font-extrabold">{t(`landing.${k}Title`)}</h3>
                <p className="text-sm text-ink-soft">{t(`landing.${k}Body`)}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* ------------------------------------------------------------ Final CTA */}
        <section className="max-w-7xl mx-auto px-5 sm:px-8 pb-20">
          <div className="relative overflow-hidden rounded-[2rem] bg-brand-800 text-white p-10 sm:p-14 grid md:grid-cols-[1fr_auto] gap-8 items-center">
            <div className="space-y-3 relative">
              <h2 className="text-3xl font-extrabold leading-tight">{t("landing.finalTitle")}</h2>
              <p className="text-white/80 text-lg">{t("landing.finalBody")}</p>
              <div className="flex flex-wrap gap-3 pt-3">
                <Link href="/auth/register?role=parent">
                  <Button size="lg" variant="sun">{t("landing.ctaParent")}</Button>
                </Link>
                <Link href="/auth/register?role=teacher">
                  <Button size="lg" variant="outline">{t("landing.ctaTeacher")}</Button>
                </Link>
              </div>
            </div>
            <Owl size={150} mood="celebrating" className="decor relative" />
          </div>
        </section>
      </main>

      {/* ------------------------------------------------------------ Footer */}
      <footer className="border-t border-line bg-white">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10 grid gap-8 md:grid-cols-[1.5fr_1fr_1fr]">
          <div className="space-y-3">
            <p className="flex items-center gap-2 font-extrabold">
              <Owl size={28} mood="resting" /> {t("common.appName")}
            </p>
            <p className="text-sm text-ink-soft max-w-sm">{t("landing.footerAbout")}</p>
          </div>
          <div className="space-y-2 text-sm">
            <p className="font-bold">{t("landing.footerProduct")}</p>
            <a href="#how" className="block text-ink-soft hover:text-ink">{t("landing.navHow")}</a>
            <a href="#trust" className="block text-ink-soft hover:text-ink">{t("landing.navTrust")}</a>
            <Link href="/auth/login" className="block text-ink-soft hover:text-ink">{t("auth.loginCta")}</Link>
          </div>
          <div className="space-y-2 text-sm">
            <p className="font-bold">{t("common.language")}</p>
            <LanguageSwitch />
          </div>
        </div>
        <div className="border-t border-line">
          <p className="max-w-7xl mx-auto px-5 sm:px-8 py-5 text-xs text-ink-soft">{t("landing.footerNote")}</p>
        </div>
      </footer>
    </div>
  );
}
