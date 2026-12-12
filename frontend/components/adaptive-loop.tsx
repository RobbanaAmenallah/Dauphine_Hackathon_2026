"use client";

import React from "react";
import { ClipboardList, Eye, MessageCircleHeart, PenLine, Repeat2, Shapes } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "./ui";

const STEPS = [
  { key: "exercise", icon: ClipboardList, tone: "bg-brand-50 text-brand-700 border-brand-200" },
  { key: "answer", icon: PenLine, tone: "bg-sky-50 text-sky-800 border-sky-200" },
  { key: "observation", icon: Eye, tone: "bg-mint-50 text-mint-800 border-mint-200" },
  { key: "decision", icon: MessageCircleHeart, tone: "bg-peach-50 text-peach-800 border-peach-200" },
  { key: "representation", icon: Shapes, tone: "bg-sun-50 text-sun-800 border-sun-200" },
  { key: "newExercise", icon: Repeat2, tone: "bg-brand-50 text-brand-700 border-brand-200" },
] as const;

/**
 * The continuous adaptation loop: exercise → answer → observation → adaptation decision →
 * new representation → new exercise. `active` highlights the current step (0-based) when used
 * inside a real homework flow; `compact` renders a horizontal strip.
 */
export function AdaptiveLoop({ active, compact, className }: { active?: number; compact?: boolean; className?: string }) {
  const { t } = useI18n();
  return (
    <ol
      aria-label={t("loop.aria")}
      className={cn(
        compact ? "flex flex-wrap items-center gap-2" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3",
        className,
      )}
    >
      {STEPS.map((s, i) => {
        const Icon = s.icon;
        const isActive = active === i;
        const done = active !== undefined && i < active;
        return (
          <li
            key={s.key}
            aria-current={isActive ? "step" : undefined}
            className={cn(
              "relative flex items-center gap-3 rounded-2xl border bg-white",
              compact ? "px-3 py-2" : "p-4",
              isActive && "ring-4 ring-brand-200 border-brand-400",
              done && "opacity-80",
            )}
          >
            <span className={cn("grid place-items-center rounded-xl border shrink-0", compact ? "w-8 h-8" : "w-11 h-11", s.tone)}>
              <Icon className={compact ? "h-4 w-4" : "h-5 w-5"} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-[11px] font-bold text-ink-faint">{i + 1}</span>
              <span className={cn("block font-bold text-ink", compact ? "text-xs" : "text-[0.95rem]")}>{t(`loop.${s.key}`)}</span>
              {!compact && <span className="block text-sm text-ink-soft">{t(`loop.${s.key}Hint`)}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
