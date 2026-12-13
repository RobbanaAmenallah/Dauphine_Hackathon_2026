"use client";

import React from "react";
import { ArrowRight, ClipboardList, Eye, MessageCircleHeart, PenLine, Repeat2, Shapes } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Owl } from "./illustrations";
import { cn } from "./ui";

const STEPS = [
  { key: "exercise", icon: ClipboardList, chip: "bg-brand-600 text-white", surface: "bg-bg-lavender border-brand-200" },
  { key: "answer", icon: PenLine, chip: "bg-sky-600 text-white", surface: "bg-bg-sky border-sky-200" },
  { key: "observation", icon: Eye, chip: "bg-mint-600 text-white", surface: "bg-bg-mint border-mint-200" },
  { key: "decision", icon: MessageCircleHeart, chip: "bg-peach-600 text-white", surface: "bg-bg-peach border-peach-200" },
  { key: "representation", icon: Shapes, chip: "bg-sun-500 text-ink", surface: "bg-bg-yellow border-sun-200" },
  { key: "newExercise", icon: Repeat2, chip: "bg-candy-500 text-white", surface: "bg-bg-pink border-candy-200" },
] as const;

/**
 * The continuous adaptation loop: exercise → answer → observation → adaptation decision →
 * new representation → new exercise. `active` highlights the real current step (0-based) inside a
 * homework flow; `compact` renders a connected horizontal strip. Explanatory only: no scores.
 */
export function AdaptiveLoop({ active, compact, className }: { active?: number; compact?: boolean; className?: string }) {
  const { t } = useI18n();

  if (compact) {
    return (
      <ol aria-label={t("loop.aria")} className={cn("flex flex-wrap items-center gap-1.5", className)}>
        {STEPS.map((s, i) => {
          const Icon = s.icon;
          const isActive = active === i;
          return (
            <li key={s.key} aria-current={isActive ? "step" : undefined} className="flex items-center gap-1.5">
              <span
                className={cn(
                  "inline-flex items-center gap-2 rounded-2xl border px-2.5 py-1.5",
                  s.surface,
                  isActive && "ring-4 ring-brand-200 border-brand-500",
                  active !== undefined && i < active && "opacity-75",
                )}
              >
                <span className={cn("grid place-items-center w-7 h-7 rounded-lg shrink-0", s.chip)}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="text-xs font-bold text-ink">{t(`loop.${s.key}`)}</span>
              </span>
              {i < STEPS.length - 1 && <ArrowRight className="h-3.5 w-3.5 text-ink-faint rtl-flip" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
    );
  }

  // Large screens: six stations around a ring with the guide in the centre. Smaller screens: a 2–3 column grid.
  const R = 41; // % radius of the ring
  return (
    <div className={cn("relative mx-auto w-full lg:max-w-[720px] lg:aspect-square", className)}>
      <svg viewBox="0 0 100 100" className="decor hidden lg:block absolute inset-0 w-full h-full rtl:-scale-x-100" aria-hidden="true">
        <defs>
          <marker id="loop-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto">
            <path d="M0 0 L10 5 L0 10z" fill="#6941C6" />
          </marker>
        </defs>
        <circle cx="50" cy="50" r={R} fill="none" stroke="#DCCFFF" strokeWidth="5" />
        <circle cx="50" cy="50" r={R} fill="none" stroke="#6941C6" strokeWidth="0.8" strokeDasharray="1.2 3" className="motion-safe:animate-[spin_60s_linear_infinite] origin-center" />
        {STEPS.map((_, i) => {
          const a = ((i + 0.5) / STEPS.length) * Math.PI * 2 - Math.PI / 2;
          const x = 50 + R * Math.cos(a);
          const y = 50 + R * Math.sin(a);
          const tx = -Math.sin(a);
          const ty = Math.cos(a);
          return <path key={i} d={`M${x - tx * 0.1} ${y - ty * 0.1} L${x + tx * 0.6} ${y + ty * 0.6}`} stroke="#6941C6" strokeWidth="0.8" markerEnd="url(#loop-arrow)" />;
        })}
      </svg>
      <div className="decor hidden lg:flex absolute inset-0 m-auto w-[34%] h-[34%] flex-col items-center justify-center text-center rounded-full bg-white shadow-lift border-4 border-bg-lavender" aria-hidden="true">
        <Owl size={96} mood="explaining" />
        <span className="text-sm font-extrabold text-brand-800 px-4">{t("design.loopCenter")}</span>
      </div>
      <ol aria-label={t("loop.aria")} className="grid gap-3 sm:grid-cols-2 lg:block">
        {STEPS.map((s, i) => {
          const Icon = s.icon;
          const isActive = active === i;
          const a = (i / STEPS.length) * Math.PI * 2 - Math.PI / 2;
          const x = 50 + R * Math.cos(a);
          const y = 50 + R * Math.sin(a);
          return (
            <li
              key={s.key}
              aria-current={isActive ? "step" : undefined}
              style={{ ["--x" as string]: `${x}%`, ["--y" as string]: `${y}%` }}
              className={cn(
                "relative flex items-center gap-3 rounded-3xl border-2 p-3.5 shadow-soft",
                "lg:absolute lg:w-[37%] lg:start-[var(--x)] lg:top-[var(--y)] lg:-translate-x-1/2 lg:rtl:translate-x-1/2 lg:-translate-y-1/2",
                s.surface,
                isActive && "ring-4 ring-brand-300 border-brand-500",
                active !== undefined && i < active && "opacity-80",
              )}
            >
              <span className={cn("relative grid place-items-center w-11 h-11 rounded-2xl shrink-0 shadow-soft", s.chip)}>
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="absolute -top-1.5 -end-1.5 grid place-items-center w-5 h-5 rounded-full bg-white text-[11px] font-extrabold text-ink border border-line">{i + 1}</span>
              </span>
              <span className="min-w-0">
                <span className="block font-extrabold text-ink text-[0.95rem]">{t(`loop.${s.key}`)}</span>
                <span className="block text-sm text-ink-soft leading-snug">{t(`loop.${s.key}Hint`)}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
