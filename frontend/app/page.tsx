"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Compass,
  Ear,
  KeyRound,
  Sparkles,
  Sprout,
  UserRoundPlus,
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
import { useAuth, homeFor } from "@/lib/auth";
import { Badge, Button, LanguageSwitch, cn } from "@/components/ui";
import { Illustration, Owl } from "@/components/illustrations";
import { Cloud, HeroScene, OrganicBlob, Rainbow, SceneBackground, SpeechBubble, WaveDivider } from "@/components/scenery";
import { MathVisual } from "@/components/math-visuals";
import { AdaptiveLoop } from "@/components/adaptive-loop";

const HOW_STEPS = [
  { k: "how1", icon: UserRoundPlus, bg: "bg-peach-300" },
  { k: "how2", icon: Compass, bg: "bg-sun-300" },
  { k: "how3", icon: KeyRound, bg: "bg-sky-300" },
  { k: "how4", icon: Sparkles, bg: "bg-lilac" },
  { k: "how5", icon: Sprout, bg: "bg-mint-300" },
] as const;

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
  const dashboard = user ? homeFor(user.role) : null;

  return (
    <div className="min-h-screen bg-bg-cream text-ink overflow-x-clip">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-[100] focus:bg-white focus:px-4 focus:py-2 focus:rounded-xl focus:shadow-lift"
      >
        {t("common.skipToContent")}
      </a>

      {/* ------------------------------------------------------------ Header */}
      <header className="sticky top-0 z-40 bg-white/60 backdrop-blur-md border-b border-white/70">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-[72px] flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2.5 font-extrabold text-lg text-ink shrink-0">
            <span className="grid place-items-center w-11 h-11 rounded-2xl bg-white shadow-soft">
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
          <Link href="/child/login" className="hidden sm:inline text-sm font-bold text-brand-700 hover:underline">
            {t("childSpace.title")}
          </Link>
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
        {/* ------------------------------------------------------------ Hero: storybook cover */}
        <section className="relative isolate -mt-[72px] pt-[72px]">
          <SceneBackground variant="hero" />
          <div className="relative max-w-7xl mx-auto px-5 sm:px-8 pt-12 pb-28 lg:pt-16 lg:pb-40 grid lg:grid-cols-[1.02fr_1fr] gap-10 items-center">
            <div className="space-y-7 motion-safe:animate-rise">
              <Badge tone="purple" className="text-sm px-3 py-1 bg-white/80">
                <HeartHandshake className="h-4 w-4" aria-hidden="true" /> {t("landing.badge")}
              </Badge>
              <h1 className="text-[2.4rem] sm:text-5xl lg:text-[3.6rem] font-extrabold leading-[1.12] text-ink">
                <span className="block">{t("design.heroTitleA")}</span>
                <span className="relative inline-block text-brand-600">
                  {t("design.heroTitleB")}
                  <svg viewBox="0 0 300 18" className="decor absolute -bottom-3 start-0 w-full h-4" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M4 12 C80 2 200 2 296 10" stroke="#FFD66B" strokeWidth="7" fill="none" strokeLinecap="round" />
                  </svg>
                </span>
              </h1>
              <p className="text-lg sm:text-xl text-ink-soft max-w-xl">{t("landing.heroSubtitle")}</p>
              <div className="flex flex-col sm:flex-row gap-3">
                <Link href="/auth/register?role=parent">
                  <Button size="xl" className="w-full sm:w-auto">
                    <Users className="h-5 w-5" aria-hidden="true" /> {t("design.iAmParent")}
                  </Button>
                </Link>
                <Link href="/auth/register?role=teacher">
                  <Button size="xl" variant="sun" className="w-full sm:w-auto">
                    <GraduationCap className="h-5 w-5" aria-hidden="true" /> {t("design.iAmTeacher")}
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

            <div className="relative mx-auto w-full max-w-[600px]">
              <div className="absolute inset-[4%] rounded-[46%_54%_50%_50%/52%_46%_54%_48%] bg-white/75 shadow-lift" aria-hidden="true" />
              <HeroScene title={t("design.heroAlt")} className="relative w-full h-auto" />
              <SpeechBubble className="absolute top-[30%] end-[2%] text-sm max-w-[200px] hidden sm:block">{t("landing.heroBubble")}</SpeechBubble>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------ How it works: soft mint journey */}
        <section id="how" className="relative isolate bg-bg-mint -mt-px">
          <WaveDivider fill="#E5F7EF" className="absolute -top-[46px] sm:-top-[78px] inset-x-0" />
          <div className="decor pointer-events-none absolute inset-0 bg-doodles opacity-60" aria-hidden="true" />
          <div className="relative max-w-7xl mx-auto px-5 sm:px-8 py-16 sm:py-20 space-y-12">
            <SectionHeading eyebrow={t("design.howEyebrow")} title={t("design.howTitle")} intro={t("design.howIntro")} />
            <ol className="relative grid gap-5 md:grid-cols-5">
              <svg viewBox="0 0 1000 120" preserveAspectRatio="none" className="decor hidden md:block absolute top-6 inset-x-[6%] h-24 w-[88%] rtl:-scale-x-100" aria-hidden="true">
                <path d="M10 60 C120 0 200 120 300 60 S480 0 600 60 S800 120 990 50" stroke="#6941C6" strokeWidth="4" strokeDasharray="4 12" fill="none" strokeLinecap="round" />
              </svg>
              {HOW_STEPS.map((step, i) => (
                <li key={step.k} className="relative flex flex-col items-center text-center gap-3">
                  <span className={cn("relative grid place-items-center w-24 h-24 rounded-[2rem] border-[3px] border-white shadow-lift", step.bg)}>
                    <step.icon className="h-10 w-10 text-ink" aria-hidden="true" />
                    <span className="absolute -top-2 -end-2 grid place-items-center w-9 h-9 rounded-full bg-brand-600 text-white font-extrabold border-[3px] border-white">
                      {i + 1}
                    </span>
                  </span>
                  <h3 className="font-extrabold text-lg">{t(`design.${step.k}Title`)}</h3>
                  <p className="text-sm text-ink-soft max-w-[230px]">{t(`design.${step.k}Body`)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ------------------------------------------------------------ AI personalisation: sky environment */}
        <section className="relative isolate bg-bg-sky">
          <WaveDivider fill="#EAF5FF" className="absolute -top-[46px] sm:-top-[78px] inset-x-0" />
          <div className="decor pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <Cloud className="top-[6%] start-[4%] w-28 motion-safe:animate-drift" />
            <Cloud className="top-[38%] end-[3%] w-24 motion-safe:animate-drift-slow" />
            <Rainbow className="hidden lg:block bottom-[6%] start-[2%] w-40 opacity-70" />
          </div>
          <div className="relative max-w-7xl mx-auto px-5 sm:px-8 py-16 sm:py-20 space-y-12">
            <SectionHeading eyebrow={t("landing.compareEyebrow")} title={t("landing.compareTitle")} intro={t("landing.compareIntro")} />
            <div className="grid lg:grid-cols-[1fr_auto_1.15fr] gap-6 items-stretch">
              <div className="rounded-[1.75rem] bg-white border-2 border-line p-6 space-y-4 shadow-soft">
                <div className="flex items-center justify-between">
                  <Badge tone="neutral">{t("landing.before")}</Badge>
                  <FileText className="h-5 w-5 text-ink-faint" aria-hidden="true" />
                </div>
                <div className="rounded-2xl border border-dashed border-line-strong bg-[repeating-linear-gradient(180deg,#fff_0_31px,#ECEAF2_31px_32px)] p-5">
                  <p className="text-lg font-semibold leading-[32px]">{t("landing.beforeText")}</p>
                </div>
                <p className="text-sm text-ink-soft">{t("landing.beforeNote")}</p>
              </div>
              <div className="decor hidden lg:flex flex-col items-center justify-center gap-2" aria-hidden="true">
                <Owl size={86} mood="helping" />
                <ArrowRight className="h-9 w-9 text-brand-600 rtl-flip motion-safe:animate-bob" />
              </div>
              <div className="relative rounded-[1.75rem] bg-white border-[3px] border-brand-300 p-6 space-y-4 shadow-lift overflow-hidden">
                <span className="decor pointer-events-none absolute -top-12 -end-12 w-40 h-40 rounded-full bg-bg-yellow" aria-hidden="true" />
                <div className="relative flex items-center justify-between">
                  <Badge tone="purple">{t("landing.after")}</Badge>
                  <Badge tone="sky">{t("common.rep.objects")}</Badge>
                </div>
                <p className="relative text-lg font-bold leading-relaxed">{t("landing.afterText")}</p>
                <div className="relative rounded-2xl bg-bg-mint p-4 overflow-x-auto">
                  <MathVisual visual={{ type: "object_groups", object: "apple", total: 12, groups: 4, highlight_groups: 3 }} />
                </div>
                <ol className="relative space-y-1.5 text-[0.95rem]">
                  {(["afterStep1", "afterStep2", "afterStep3"] as const).map((k, i) => (
                    <li key={k} className="flex gap-2.5">
                      <span className={cn("grid place-items-center w-7 h-7 rounded-full text-xs font-bold shrink-0", ["bg-sky-300", "bg-sun-300", "bg-mint-300"][i])}>{i + 1}</span>
                      <span>{t(`landing.${k}`)}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
            <p className="text-center text-sm text-ink-soft">{t("landing.compareFootnote")}</p>

            <div className="rounded-[2rem] bg-white/85 border border-white p-6 sm:p-8 space-y-8 shadow-soft">
              <SectionHeading eyebrow={t("landing.loopEyebrow")} title={t("landing.loopTitle")} intro={t("landing.loopIntro")} />
              <AdaptiveLoop />
              <p className="text-center text-sm text-ink-soft max-w-2xl mx-auto">{t("landing.loopNote")}</p>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------ Inclusion + collaboration: peach & cream */}
        <section id="families" className="relative isolate bg-bg-peach">
          <WaveDivider fill="#FFF0E8" className="absolute -top-[46px] sm:-top-[78px] inset-x-0" />
          <div className="decor pointer-events-none absolute inset-0 bg-doodles opacity-50" aria-hidden="true" />
          <div className="relative max-w-7xl mx-auto px-5 sm:px-8 py-16 sm:py-20 grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-6">
              <SectionHeading center={false} eyebrow={t("landing.noDeviceEyebrow")} title={t("landing.noDeviceTitle")} intro={t("landing.noDeviceIntro")} />
              <ul className="space-y-4">
                {[
                  { icon: Smartphone, k: "noDevice1", tone: "bg-candy-100 text-candy-800" },
                  { icon: Printer, k: "noDevice2", tone: "bg-sun-100 text-sun-800" },
                  { icon: Ear, k: "noDevice3", tone: "bg-mint-100 text-mint-800" },
                ].map(({ icon: Icon, k, tone }) => (
                  <li key={k} className="flex gap-4 rounded-3xl bg-white/80 p-4 shadow-soft">
                    <span className={cn("grid place-items-center w-12 h-12 rounded-2xl shrink-0", tone)}>
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block font-extrabold">{t(`landing.${k}Title`)}</span>
                      <span className="block text-ink-soft">{t(`landing.${k}Body`)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative decor">
              <OrganicBlob color="#FFD9C8" shape={2} className="inset-0 w-full h-full" />
              <Illustration name="family" className="relative w-full h-80" />
            </div>
          </div>
        </section>

        <section aria-labelledby="engines-title" className="bg-white">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 space-y-8">
            <h2 id="engines-title" className="text-3xl font-extrabold text-center">{t("landing.enginesTitle")}</h2>
            <ul className="grid gap-5 md:grid-cols-3">
              {(["engine1", "engine2", "engine3"] as const).map((k) => (
                <li key={k} className="rounded-3xl border-2 border-brand-100 bg-bg-cream p-6">
                  <h3 className="text-lg font-extrabold">{t(`landing.${k}Title`)}</h3>
                  <p className="mt-2 text-ink-soft">{t(`landing.${k}Body`)}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="teachers" className="relative isolate bg-bg-cream">
          <WaveDivider fill="#FFFDF7" className="absolute -top-[46px] sm:-top-[78px] inset-x-0" />
          <div className="relative max-w-7xl mx-auto px-5 sm:px-8 py-16 sm:py-20 space-y-12">
            <SectionHeading eyebrow={t("landing.rolesEyebrow")} title={t("landing.rolesTitle")} />
            <div className="grid md:grid-cols-2 gap-6">
              {[
                { role: "parent", icon: Users, ill: "family" as const, surface: "bg-bg-peach border-peach-200", chip: "bg-peach-300 text-ink" },
                { role: "teacher", icon: GraduationCap, ill: "teacher" as const, surface: "bg-bg-lavender border-brand-200", chip: "bg-brand-600 text-white" },
              ].map(({ role, icon: Icon, ill, surface, chip }) => (
                <div key={role} className={cn("relative overflow-hidden rounded-[2rem] border-2 flex flex-col gap-5 p-7 shadow-soft", surface)}>
                  <Illustration name={ill} className="decor absolute -bottom-4 -end-4 w-40 h-32 opacity-90" />
                  <div className="relative flex items-center gap-4">
                    <span className={cn("grid place-items-center w-14 h-14 rounded-2xl shadow-soft", chip)}>
                      <Icon className="h-7 w-7" aria-hidden="true" />
                    </span>
                    <h3 className="text-xl font-extrabold">{t(`landing.${role}Title`)}</h3>
                  </div>
                  <ul className="relative space-y-2.5 flex-1 sm:pe-28">
                    {[1, 2, 3, 4].map((n) => (
                      <li key={n} className="flex gap-2.5 text-ink">
                        <Check className="mt-1 h-4 w-4 text-success shrink-0" aria-hidden="true" />
                        <span>{t(`landing.${role}Point${n}`)}</span>
                      </li>
                    ))}
                  </ul>
                  <Link href={`/auth/register?role=${role}`} className="relative">
                    <Button variant={role === "parent" ? "primary" : "sun"} className="w-full sm:w-auto">
                      {t(role === "parent" ? "design.iAmParent" : "design.iAmTeacher")}
                      <ArrowRight className="h-4 w-4 rtl-flip" aria-hidden="true" />
                    </Button>
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------ Trust: privacy & accessibility */}
        <section id="trust" className="relative isolate bg-bg-lavender">
          <WaveDivider fill="#F3EDFF" className="absolute -top-[46px] sm:-top-[78px] inset-x-0" />
          <div className="relative max-w-7xl mx-auto px-5 sm:px-8 py-16 sm:py-20 space-y-12">
            <SectionHeading eyebrow={t("landing.trustEyebrow")} title={t("landing.trustTitle")} />
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                { icon: Lock, k: "trust1", tone: "bg-brand-600 text-white", surface: "bg-white" },
                { icon: ShieldCheck, k: "trust2", tone: "bg-mint-600 text-white", surface: "bg-white" },
                { icon: SlidersHorizontal, k: "trust3", tone: "bg-sky-600 text-white", surface: "bg-white" },
                { icon: Languages, k: "trust4", tone: "bg-tangerine-400 text-ink", surface: "bg-white" },
              ].map(({ icon: Icon, k, tone, surface }, i) => (
                <div key={k} className={cn("rounded-[1.75rem] p-6 space-y-3 shadow-soft border border-white", surface, i % 2 === 1 && "lg:translate-y-6")}>
                  <span className={cn("grid place-items-center w-12 h-12 rounded-2xl shadow-soft", tone)}>
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                  <h3 className="font-extrabold">{t(`landing.${k}Title`)}</h3>
                  <p className="text-sm text-ink-soft">{t(`landing.${k}Body`)}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------------ Final CTA: rich violet */}
        <section className="relative isolate overflow-hidden text-white">
          <SceneBackground variant="violet" />
          <WaveDivider fill="#F3EDFF" flip className="relative" />
          <div className="relative max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-20 grid md:grid-cols-[1fr_auto] gap-10 items-center">
            <div className="space-y-4">
              <h2 className="text-3xl sm:text-4xl font-extrabold leading-tight">{t("landing.finalTitle")}</h2>
              <p className="text-white/85 text-lg max-w-xl">{t("landing.finalBody")}</p>
              <div className="flex flex-wrap gap-3 pt-3">
                <Link href="/auth/register?role=parent">
                  <Button size="xl" variant="sun">
                    <Users className="h-5 w-5" aria-hidden="true" /> {t("design.iAmParent")}
                  </Button>
                </Link>
                <Link href="/auth/register?role=teacher">
                  <Button size="xl" className="bg-white text-brand-800 hover:bg-bg-lavender">
                    <GraduationCap className="h-5 w-5" aria-hidden="true" /> {t("design.iAmTeacher")}
                  </Button>
                </Link>
              </div>
            </div>
            <div className="relative decor">
              <span className="absolute inset-0 m-auto w-56 h-56 rounded-full bg-white/10" aria-hidden="true" />
              <Owl size={200} mood="celebrating" className="relative motion-safe:animate-float" />
            </div>
          </div>
        </section>
      </main>

      {/* ------------------------------------------------------------ Footer */}
      <footer className="bg-brand-900 text-white/90 [&_a]:text-white/75 [&_a:hover]:text-white">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10 grid gap-8 md:grid-cols-[1.5fr_1fr_1fr]">
          <div className="space-y-3">
            <p className="flex items-center gap-2 font-extrabold">
              <span className="grid place-items-center w-9 h-9 rounded-xl bg-white">
                <Owl size={30} mood="resting" />
              </span>{" "}
              {t("common.appName")}
            </p>
            <p className="text-sm text-white/75 max-w-sm">{t("landing.footerAbout")}</p>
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
        <div className="border-t border-white/10">
          <p className="max-w-7xl mx-auto px-5 sm:px-8 py-5 text-xs text-white/65">{t("landing.footerNote")}</p>
        </div>
      </footer>
    </div>
  );
}
