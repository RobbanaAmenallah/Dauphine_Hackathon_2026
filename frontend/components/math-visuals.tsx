"use client";

import React, { useEffect, useState } from "react";
import { Pause, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { Button, cn } from "./ui";
import { Owl, type OwlMood } from "./illustrations";
import { useI18n } from "@/lib/i18n";

export interface VisualSpec {
  type: "fraction_bar" | "fraction_circle" | "objects" | "object_groups";
  parts?: number;
  shaded?: number;
  object?: string;
  count?: number;
  total?: number;
  groups?: number;
  highlight_groups?: number;
}

/**
 * Deterministic, grayscale-safe, accessible mathematical visual renderer.
 * Precise SVG/DOM rendering (never generated images) so counts are always exact.
 * Selected / highlighted items are marked with a pattern AND a check mark (never colour alone).
 */
export function MathVisual({
  visual,
  interactiveMode,
  selectedCount,
  onSelectCount,
  size = "md",
}: {
  visual?: VisualSpec | null;
  interactiveMode?: "tap_region" | "count_objects" | "drag_drop" | null;
  selectedCount?: number;
  onSelectCount?: (count: number) => void;
  size?: "md" | "lg";
}) {
  const { t } = useI18n();
  const [selectedSet, setSelectedSet] = useState<number[]>([]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset local selection when parent resets
    if (selectedCount === 0) setSelectedSet([]);
  }, [selectedCount]);

  if (!visual) return null;

  const toggleIdx = (idx: number) => {
    if (!onSelectCount) return;
    setSelectedSet((prev) => {
      const next = prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx];
      onSelectCount(next.length);
      return next;
    });
  };

  const hatch = {
    backgroundImage:
      "repeating-linear-gradient(45deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 6px, transparent 6px, transparent 12px)",
  };

  if (visual.type === "fraction_bar") {
    const parts = Math.max(1, Math.min(24, visual.parts || 4));
    const shaded = Math.max(0, Math.min(parts, visual.shaded || 0));
    const isInteractive = interactiveMode === "tap_region" && Boolean(onSelectCount);
    return (
      // Inherit the reading direction: in Arabic content, parts are counted (and shaded) from the right.
      <div className="w-full max-w-xl mx-auto">
        <div
          className="grid gap-1.5 p-2 bg-white rounded-2xl border-[3px] border-ink shadow-[0_6px_0_0_#ebe6f2]"
          style={{ gridTemplateColumns: `repeat(${parts}, minmax(0, 1fr))` }}
          role={isInteractive ? "group" : "img"}
          aria-label={t("visual.barAria", { parts, shaded })}
        >
          {Array.from({ length: parts }).map((_, i) => {
            const active = isInteractive ? selectedSet.includes(i) : i < shaded;
            return (
              <button
                key={i}
                type="button"
                disabled={!isInteractive}
                onClick={() => isInteractive && toggleIdx(i)}
                aria-pressed={isInteractive ? active : undefined}
                aria-label={t("visual.partAria", { n: i + 1, parts }) + (active ? ` — ${t("visual.selected")}` : "")}
                className={cn(
                  "rounded-xl border-2 border-ink flex items-center justify-center font-extrabold text-lg transition-all disabled:opacity-100",
                  size === "lg" ? "h-20 sm:h-24" : "h-16 sm:h-20",
                  active ? "bg-brand-600 text-white" : "bg-cream text-ink hover:bg-brand-50",
                  isInteractive ? "cursor-pointer hover:-translate-y-0.5" : "cursor-default"
                )}
                style={active ? hatch : undefined}
              >
                {active ? "✓" : i + 1}
              </button>
            );
          })}
        </div>
        {isInteractive && (
          <p className="text-center text-base text-ink-soft mt-3" dir="auto">
            {t("visual.partsColored")} <strong className="text-ink ltr-isolate">{selectedSet.length} / {parts}</strong>
          </p>
        )}
      </div>
    );
  }

  if (visual.type === "fraction_circle") {
    const parts = Math.max(1, Math.min(16, visual.parts || 4));
    const shaded = Math.max(0, Math.min(parts, visual.shaded || 0));
    const r = 80;
    return (
      <svg viewBox="0 0 180 180" className="w-44 h-44 mx-auto" role="img" aria-label={t("visual.circleAria", { parts, shaded })}>
        <defs>
          <pattern id="hatchFC" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="#6941C6" />
            <line x1="0" y1="0" x2="0" y2="8" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="3" />
          </pattern>
        </defs>
        {Array.from({ length: parts }).map((_, i) => {
          const a1 = (2 * Math.PI * i) / parts - Math.PI / 2;
          const a2 = (2 * Math.PI * (i + 1)) / parts - Math.PI / 2;
          const x1 = 90 + r * Math.cos(a1);
          const y1 = 90 + r * Math.sin(a1);
          const x2 = 90 + r * Math.cos(a2);
          const y2 = 90 + r * Math.sin(a2);
          return (
            <path
              key={i}
              d={`M90,90 L${x1},${y1} A${r},${r} 0 ${a2 - a1 > Math.PI ? 1 : 0},1 ${x2},${y2} Z`}
              fill={i < shaded ? "url(#hatchFC)" : "#FFFDF7"}
              stroke="#243047"
              strokeWidth="2.5"
            />
          );
        })}
      </svg>
    );
  }

  if (visual.type === "objects") {
    const count = Math.max(1, Math.min(40, visual.count || 8));
    const isInteractive = (interactiveMode === "count_objects" || interactiveMode === "drag_drop") && Boolean(onSelectCount);
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap justify-center gap-3 max-w-xl mx-auto" role="group" aria-label={t("visual.objectsAria", { count })}>
          {Array.from({ length: count }).map((_, i) => {
            const picked = selectedSet.includes(i);
            return (
              <button
                key={i}
                type="button"
                disabled={!isInteractive}
                onClick={() => isInteractive && toggleIdx(i)}
                aria-pressed={isInteractive ? picked : undefined}
                aria-label={t("visual.objectAria", { n: i + 1 }) + (picked ? ` — ${t("visual.selected")}` : "")}
                className={cn(
                  "relative w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl border-[3px] flex items-center justify-center transition-all disabled:opacity-100",
                  picked ? "bg-brand-100 border-brand-600 -translate-y-1 shadow-[0_6px_0_0_#c3acf7]" : "bg-mint-50 border-mint-300 hover:border-brand-400",
                  isInteractive ? "cursor-pointer" : "cursor-default"
                )}
              >
                <ObjectIcon kind={visual.object || "apple"} active={picked} />
                {picked && (
                  <span className="absolute -top-2 -end-2 w-6 h-6 rounded-full bg-brand-600 text-white text-xs font-bold flex items-center justify-center border-2 border-white" aria-hidden="true">
                    ✓
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {isInteractive && (
          <p className="text-center text-lg font-semibold text-ink" dir="auto">
            {t("visual.objectsChosen")}{" "}
            <span className="inline-block px-3 py-0.5 rounded-xl bg-brand-100 text-brand-800 font-extrabold ltr-isolate">
              {selectedSet.length} / {count}
            </span>
          </p>
        )}
      </div>
    );
  }

  if (visual.type === "object_groups") {
    const total = Math.max(1, Math.min(40, visual.total || 12));
    const groups = Math.max(1, Math.min(12, visual.groups || 4));
    const hi = Math.max(0, Math.min(groups, visual.highlight_groups || 0));
    const per = Math.max(1, Math.floor(total / groups));
    return (
      <div
        className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl mx-auto"
        role="img"
        aria-label={t("visual.groupsAria", { total, groups, per, hi })}
      >
        {Array.from({ length: groups }).map((_, g) => {
          const highlighted = g < hi;
          return (
            <div
              key={g}
              className={cn(
                "rounded-2xl p-3 border-[3px] space-y-2",
                highlighted ? "bg-brand-50 border-brand-600" : "bg-white border-dashed border-line-strong"
              )}
            >
              <div className="text-xs font-bold text-center text-ink flex items-center justify-center gap-1">
                {t("visual.group", { n: g + 1 })} {highlighted && <span aria-hidden="true">★</span>}
              </div>
              <div className="flex flex-wrap justify-center gap-1.5">
                {Array.from({ length: per }).map((__, j) => (
                  <span key={j} className="w-9 h-9 rounded-full bg-mint-50 border-2 border-ink/30 flex items-center justify-center">
                    <ObjectIcon kind={visual.object || "apple"} active={false} small />
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return null;
}

function ObjectIcon({ kind, active, small }: { kind: string; active: boolean; small?: boolean }) {
  const s = small ? 20 : 34;
  if (kind === "star") {
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
        <polygon points="12,2 15,9 22,9.5 16.5,14 18,21 12,17.5 6,21 7.5,14 2,9.5 9,9" fill="#FFD66B" stroke="#243047" strokeWidth="1.8" />
      </svg>
    );
  }
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="14" r="7.5" fill={active ? "#F0855F" : "#3FAE84"} stroke="#243047" strokeWidth="1.8" />
      <path d="M12 6.5 Q14.5 3 17 4.5" fill="none" stroke="#243047" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="9.5" cy="11.5" rx="1.6" ry="1" fill="#FFFFFF" opacity="0.7" />
    </svg>
  );
}

/** Companion characters the child may choose (the owl is the platform's recurring guide). */
export function GuideCharacter({ avatar = "owl", size = 72, mood = "welcome" }: { avatar?: string; size?: number; mood?: OwlMood }) {
  if (avatar === "fox") {
    return (
      <svg width={size} height={size} viewBox="0 0 80 80" aria-hidden="true">
        <circle cx="40" cy="40" r="36" fill="#FFF0E8" />
        <polygon points="20,36 16,12 36,26" fill="#F0855F" stroke="#243047" strokeWidth="2.5" strokeLinejoin="round" />
        <polygon points="60,36 64,12 44,26" fill="#F0855F" stroke="#243047" strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx="40" cy="44" r="20" fill="#F0855F" stroke="#243047" strokeWidth="2.5" />
        <ellipse cx="40" cy="52" rx="12" ry="9" fill="#FFFDF7" />
        {mood === "celebrating" || mood === "encouraging" ? (
          <>
            <path d="M29 43 q4 -5 8 0" stroke="#243047" strokeWidth="2.5" fill="none" strokeLinecap="round" />
            <path d="M43 43 q4 -5 8 0" stroke="#243047" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="33" cy="42" r="3" fill="#243047" />
            <circle cx="47" cy="42" r="3" fill="#243047" />
          </>
        )}
        <circle cx="40" cy="50" r="2.6" fill="#243047" />
      </svg>
    );
  }
  if (avatar === "turtle") {
    return (
      <svg width={size} height={size} viewBox="0 0 80 80" aria-hidden="true">
        <circle cx="40" cy="40" r="36" fill="#E5F7EF" />
        <ellipse cx="36" cy="48" rx="22" ry="15" fill="#3FAE84" stroke="#243047" strokeWidth="2.5" />
        <path d="M24 46 l8 -8 8 8 -8 8z M40 46 l8 -8 8 8 -8 8z" fill="#80D4B2" stroke="#243047" strokeWidth="1.5" />
        <circle cx="60" cy="38" r="9" fill="#80D4B2" stroke="#243047" strokeWidth="2.5" />
        {mood === "celebrating" || mood === "encouraging" ? (
          <path d="M59 36 q3 -3 6 0" stroke="#243047" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        ) : (
          <circle cx="62" cy="36" r="2.2" fill="#243047" />
        )}
        <path d="M58 42 Q61 44 64 42" fill="none" stroke="#243047" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return <Owl mood={mood} size={size} />;
}

/** Optional, user-controlled audio narration (NEVER autoplays). Text equivalent always available. */
export function AudioControls({
  text,
  lang = "fr",
  quietMode = false,
  showTranscript = true,
  onReplay,
  large,
}: {
  text?: string | null;
  lang?: "fr" | "ar";
  quietMode?: boolean;
  showTranscript?: boolean;
  onReplay?: () => void;
  large?: boolean;
}) {
  const { t } = useI18n();
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- feature detection after mount
    setSupported(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  const speak = () => {
    if (!text || muted || quietMode || !supported) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "ar" ? "ar-SA" : "fr-FR";
    const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));
    if (voice) u.voice = voice;
    u.rate = 0.9;
    u.onstart = () => setSpeaking(true);
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(u);
    onReplay?.();
  };

  const stop = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  };

  if (!text) return null;
  const disabled = muted || quietMode || !supported;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="soft"
          size={large ? "lg" : "md"}
          disabled={disabled}
          onClick={speaking ? stop : speak}
          aria-pressed={speaking}
        >
          {speaking ? <Pause className="h-5 w-5" aria-hidden="true" /> : <Volume2 className="h-5 w-5" aria-hidden="true" />}
          {speaking ? t("audio.stop") : t("audio.listen")}
        </Button>
        <Button variant="outline" size={large ? "lg" : "md"} disabled={disabled} onClick={speak}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          {t("audio.repeat")}
        </Button>
        <Button
          variant="ghost"
          size={large ? "lg" : "md"}
          onClick={() => {
            if (!muted) stop();
            setMuted((m) => !m);
          }}
          aria-pressed={muted}
        >
          <VolumeX className="h-4 w-4" aria-hidden="true" />
          {muted ? t("audio.muted") : t("audio.mute")}
        </Button>
      </div>
      {!supported && <p className="text-xs text-ink-soft">{t("audio.unsupported")}</p>}
      {showTranscript && (
        <p className="text-sm text-ink-soft bg-white/80 border border-line rounded-2xl px-3.5 py-2.5" lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
          <strong className="text-ink">{t("audio.transcript")}</strong> {text}
        </p>
      )}
    </div>
  );
}
