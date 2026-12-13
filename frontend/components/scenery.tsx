/**
 * Illustrated environment system — the "learning universe".
 *
 * Every layer here is decorative: `aria-hidden`, `pointer-events-none`, and grouped under `.decor`
 * (hidden by Calm mode / reduce-distractions and in print). The soft colour wash stays in Calm mode so
 * pages keep their identity without patterns or movement.
 *
 * Components:
 *  - SceneBackground   : configurable page/section environment (wash + blobs + doodles + clouds + hills + objects)
 *  - OrganicBlob, Cloud, Hills, Rainbow, FloatingEducationObjects
 *  - WaveDivider       : organic transition between landing sections
 *  - SpeechBubble, MascotScene
 *  - WelcomeBanner     : illustrated greeting banner for dashboards
 *  - HeroScene         : landing illustration — children, family and school learning together
 *  - GameEnvironment   : full-screen "cloud islands" adventure world, tinted per mission
 */
import React from "react";
import { Kid, Owl, Star, type OwlMood } from "./illustrations";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

const cn = (...i: (string | undefined | false | null)[]) => twMerge(clsx(i));

const INK = "#243047";

/* ============================================================== palettes */

export type SceneVariant =
  | "hero"
  | "lavender"
  | "mint"
  | "sky"
  | "peach"
  | "yellow"
  | "pink"
  | "violet"
  | "parent"
  | "teacher"
  | "auth-parent"
  | "auth-teacher"
  | "library";

interface ScenePalette {
  wash: string; // CSS background (always visible, also in calm mode)
  blobs: [string, string, string];
  hills?: [string, string, string];
  clouds?: boolean;
  objects?: boolean;
  doodles?: boolean;
  dark?: boolean;
}

const PALETTES: Record<SceneVariant, ScenePalette> = {
  hero: {
    wash: "linear-gradient(180deg,#F3EDFF 0%,#FFFDF7 62%,#FFFDF7 100%)",
    blobs: ["#E4DAFF", "#FFF5D6", "#FFE3D6"],
    hills: ["#BDE49D", "#80D4B2", "#5FC39A"],
    clouds: true,
    objects: true,
  },
  lavender: { wash: "linear-gradient(180deg,#F3EDFF,#FFFDF7)", blobs: ["#E4DAFF", "#FDEBF5", "#EAF5FF"], doodles: true },
  mint: { wash: "linear-gradient(180deg,#E5F7EF,#F4FBF7)", blobs: ["#C9EEDC", "#F1F9E8", "#EAF5FF"], doodles: true },
  sky: { wash: "linear-gradient(180deg,#EAF5FF,#F6FBFF)", blobs: ["#CBE7FB", "#F3EDFF", "#E5F7EF"], clouds: true },
  peach: { wash: "linear-gradient(180deg,#FFF0E8,#FFFDF7)", blobs: ["#FFE0D2", "#FFF5D6", "#FDEBF5"], doodles: true },
  yellow: { wash: "linear-gradient(180deg,#FFF5D6,#FFFDF7)", blobs: ["#FFE9A8", "#FFF0E8", "#E5F7EF"], doodles: true },
  pink: { wash: "linear-gradient(180deg,#FDEBF5,#FFFDF7)", blobs: ["#FAD3E8", "#F3EDFF", "#FFF5D6"], doodles: true },
  violet: {
    wash: "radial-gradient(120% 90% at 85% 0%,#7B56D6 0%,#5A35AE 45%,#49338C 100%)",
    blobs: ["#6941C6", "#7B56D6", "#5A35AE"],
    dark: true,
    objects: true,
  },
  parent: {
    wash: "linear-gradient(170deg,#FFFDF7 0%,#F3EDFF 38%,#FFF0E8 72%,#E5F7EF 100%)",
    blobs: ["#EDE4FF", "#FFE7DA", "#D9F3E6"],
    doodles: true,
  },
  teacher: {
    wash: "linear-gradient(180deg,#F3EDFF 0%,#F8F5FF 55%,#FFFDF7 100%)",
    blobs: ["#E8DFFF", "#EAF5FF", "#F1F9E8"],
    doodles: true,
  },
  "auth-parent": {
    wash: "linear-gradient(160deg,#FFF0E8 0%,#F3EDFF 55%,#E5F7EF 100%)",
    blobs: ["#FFD9C8", "#DCCFFF", "#C3ECD9"],
    hills: ["#FFD66B", "#FFB59D", "#F5A9D0"],
    clouds: true,
    objects: true,
  },
  "auth-teacher": {
    wash: "linear-gradient(160deg,#EAF5FF 0%,#F3EDFF 55%,#F1F9E8 100%)",
    blobs: ["#CBE7FB", "#DCCFFF", "#DDF1C9"],
    hills: ["#B9AAED", "#7EC8F5", "#80D4B2"],
    clouds: true,
    objects: true,
  },
  library: {
    wash: "linear-gradient(180deg,#EAF5FF 0%,#FFF5D6 100%)",
    blobs: ["#CBE7FB", "#FFE9A8", "#FDEBF5"],
    doodles: true,
  },
};

/* ============================================================== primitives */

const BLOB_PATHS = [
  "M421 302c-23 84-118 118-205 110S38 353 25 265 74 92 160 54s208-36 250 34 34 130 11 214z",
  "M394 96c48 62 46 163-4 231s-156 98-238 70S6 289 21 197 107 31 196 16s150 18 198 80z",
  "M357 64c58 40 92 116 70 186s-102 128-184 132S64 340 39 262 39 86 112 44s187-20 245 20z",
];

export function OrganicBlob({ color, shape = 0, className, style }: { color: string; shape?: 0 | 1 | 2; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 450 420" className={cn("absolute", className)} style={style} aria-hidden="true" preserveAspectRatio="none">
      <path d={BLOB_PATHS[shape]} fill={color} />
    </svg>
  );
}

export function Cloud({ className, opacity = 1 }: { className?: string; opacity?: number }) {
  return (
    <svg viewBox="0 0 120 56" className={cn("absolute", className)} aria-hidden="true" style={{ opacity }}>
      <path d="M22 50h80c10 0 16-7 16-15s-7-15-16-14c-2-11-12-19-24-17-5-9-15-13-25-10-11 3-17 13-16 23-9-2-19 4-21 13-8 1-12 8-12 13 0 5 6 7 18 7z" fill="#FFFFFF" />
      <path d="M30 44h62" stroke="#EAF5FF" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function Hills({ colors, className }: { colors: [string, string, string]; className?: string }) {
  return (
    <svg viewBox="0 0 1440 220" preserveAspectRatio="none" className={cn("absolute inset-x-0 bottom-0 w-full rtl:-scale-x-100", className)} aria-hidden="true">
      <path d="M0 120 C220 40 420 60 620 110 S1040 170 1440 70 V220 H0Z" fill={colors[0]} />
      <path d="M0 160 C260 100 520 120 760 150 S1180 190 1440 120 V220 H0Z" fill={colors[1]} />
      <path d="M0 196 C300 160 560 176 860 186 S1260 200 1440 172 V220 H0Z" fill={colors[2]} />
    </svg>
  );
}

export function Rainbow({ className }: { className?: string }) {
  const bands = ["#F5A9D0", "#FFB59D", "#FFD66B", "#80D4B2", "#7EC8F5", "#B9AAED"];
  return (
    <svg viewBox="0 0 200 104" className={cn("absolute", className)} aria-hidden="true">
      {bands.map((c, i) => (
        <path key={c} d={`M${10 + i * 9} 100 A${90 - i * 9} ${90 - i * 9} 0 0 1 ${190 - i * 9} 100`} stroke={c} strokeWidth="9" fill="none" />
      ))}
    </svg>
  );
}

/* Small educational objects used as floating decorations. */
function Book({ c1 = "#6941C6", c2 = "#FFFFFF" }: { c1?: string; c2?: string }) {
  return (
    <svg viewBox="0 0 56 44" className="w-full h-full">
      <path d="M4 8q12-6 24 0v32q-12-6-24 0z" fill={c2} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M28 8q12-6 24 0v32q-12-6-24 0z" fill={c2} stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M2 10v32q13-5 26 0 13-5 26 0V10" stroke={c1} strokeWidth="3" fill="none" strokeLinejoin="round" />
      <path d="M9 16h13M9 22h10M33 16h13M33 22h11" stroke={c1} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
function Pencil() {
  return (
    <svg viewBox="0 0 64 20" className="w-full h-full">
      <rect x="10" y="4" width="40" height="12" rx="2" fill="#FFD66B" stroke={INK} strokeWidth="2" />
      <path d="M50 4l10 6-10 6z" fill="#FFB59D" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M57 8.2l3 1.8-3 1.8z" fill={INK} />
      <rect x="3" y="4" width="8" height="12" rx="2" fill="#F5A9D0" stroke={INK} strokeWidth="2" />
    </svg>
  );
}
function Glyph({ ch, bg, fg = INK }: { ch: string; bg: string; fg?: string }) {
  return (
    <svg viewBox="0 0 48 48" className="w-full h-full">
      <rect x="5" y="5" width="38" height="38" rx="10" fill={bg} stroke={INK} strokeWidth="2.2" />
      <text x="24" y="32" textAnchor="middle" fontSize="22" fontWeight="800" fill={fg} fontFamily="var(--font-tajawal), var(--font-jakarta), sans-serif">
        {ch}
      </text>
    </svg>
  );
}
function FractionDisc() {
  return (
    <svg viewBox="0 0 48 48" className="w-full h-full">
      <circle cx="24" cy="24" r="18" fill="#FFFFFF" stroke={INK} strokeWidth="2.2" />
      <path d="M24 6a18 18 0 0 1 18 18H24z" fill="#7EC8F5" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M24 6v36M6 24h36" stroke={INK} strokeWidth="2" />
    </svg>
  );
}
function Triangle() {
  return (
    <svg viewBox="0 0 40 40" className="w-full h-full">
      <path d="M20 5l16 29H4z" fill="#B9AAED" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
    </svg>
  );
}
function Sparkle({ fill = "#FFD66B" }: { fill?: string }) {
  return (
    <svg viewBox="0 0 40 40" className="w-full h-full">
      <path d="M20 3l4.5 10 11 1.5-8 7.5 2 11-9.5-5.2-9.5 5.2 2-11-8-7.5 11-1.5z" fill={fill} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

type ObjectSpec = { el: React.ReactNode; cls: string; anim?: string };

const OBJECT_SETS: Record<"learning" | "light" | "night", ObjectSpec[]> = {
  learning: [
    { el: <Book />, cls: "top-[9%] start-[4%] w-14 h-11", anim: "motion-safe:animate-bob" },
    { el: <Sparkle />, cls: "top-[6%] end-[32%] w-7 h-7", anim: "motion-safe:animate-twinkle" },
    { el: <Glyph ch="3" bg="#E5F7EF" />, cls: "top-[16%] end-[5%] w-11 h-11 rotate-6", anim: "motion-safe:animate-float-slow" },
    { el: <Glyph ch="ب" bg="#FFF5D6" />, cls: "hidden md:block top-[38%] end-[2%] w-11 h-11 -rotate-6", anim: "motion-safe:animate-float" },
    { el: <Pencil />, cls: "hidden md:block bottom-[30%] end-[3%] w-16 h-5 -rotate-12", anim: "motion-safe:animate-bob" },
    { el: <FractionDisc />, cls: "hidden lg:block top-[8%] start-[46%] w-9 h-9", anim: "motion-safe:animate-float-slow" },
    { el: <Glyph ch="A" bg="#FDEBF5" />, cls: "hidden lg:block bottom-[12%] start-[46%] w-9 h-9 rotate-12", anim: "motion-safe:animate-float" },
    { el: <Triangle />, cls: "hidden sm:block bottom-[10%] start-[3%] w-8 h-8", anim: "motion-safe:animate-float-slow" },
  ],
  light: [
    { el: <Sparkle />, cls: "top-[10%] end-[8%] w-7 h-7", anim: "motion-safe:animate-twinkle" },
    { el: <Glyph ch="7" bg="#EAF5FF" />, cls: "hidden md:block bottom-[14%] start-[4%] w-10 h-10 -rotate-6", anim: "motion-safe:animate-float-slow" },
    { el: <Book c1="#16794D" />, cls: "hidden lg:block top-[12%] start-[3%] w-12 h-10", anim: "motion-safe:animate-bob" },
    { el: <Sparkle fill="#F5A9D0" />, cls: "hidden sm:block bottom-[22%] end-[6%] w-6 h-6", anim: "motion-safe:animate-twinkle" },
  ],
  night: [
    { el: <Sparkle />, cls: "top-[12%] start-[6%] w-8 h-8", anim: "motion-safe:animate-twinkle" },
    { el: <Sparkle fill="#80D4B2" />, cls: "top-[18%] end-[12%] w-6 h-6", anim: "motion-safe:animate-twinkle" },
    { el: <Sparkle fill="#F5A9D0" />, cls: "bottom-[16%] start-[40%] w-5 h-5", anim: "motion-safe:animate-twinkle" },
    { el: <Book c1="#FFD66B" />, cls: "hidden md:block bottom-[18%] start-[4%] w-14 h-11 -rotate-6", anim: "motion-safe:animate-bob" },
    { el: <Glyph ch="ج" bg="#FFF5D6" />, cls: "hidden md:block top-[20%] end-[30%] w-10 h-10 rotate-6", anim: "motion-safe:animate-float" },
  ],
};

export function FloatingEducationObjects({ set = "learning" }: { set?: keyof typeof OBJECT_SETS }) {
  return (
    <>
      {OBJECT_SETS[set].map((o, i) => (
        <span key={i} className={cn("absolute max-sm:opacity-50", o.cls, o.anim)} aria-hidden="true">
          {o.el}
        </span>
      ))}
    </>
  );
}

/* ============================================================== SceneBackground */

/**
 * Absolute background layer for a page or a section. Put it as the first child of a `relative` container;
 * content siblings must be `relative` to sit above it.
 */
export function SceneBackground({
  variant,
  className,
  hills = true,
  objects,
  fixed,
}: {
  variant: SceneVariant;
  className?: string;
  hills?: boolean;
  objects?: boolean;
  fixed?: boolean;
}) {
  const p = PALETTES[variant];
  const showObjects = objects ?? p.objects;
  return (
    <div
      className={cn("scene-layer pointer-events-none overflow-hidden", fixed ? "fixed inset-0 -z-10" : "absolute inset-0", className)}
      style={{ background: p.wash }}
      aria-hidden="true"
    >
      <div className="decor absolute inset-0">
        <OrganicBlob color={p.blobs[0]} shape={0} className="-top-[18%] -start-[12%] w-[55%] h-[70%] opacity-90" />
        <OrganicBlob color={p.blobs[1]} shape={1} className="-top-[10%] -end-[14%] w-[42%] h-[55%] opacity-90" />
        <OrganicBlob color={p.blobs[2]} shape={2} className="-bottom-[22%] start-[30%] w-[48%] h-[60%] opacity-80" />
        {p.doodles && <div className="absolute inset-0 bg-doodles opacity-70" />}
        {p.dark && <div className="absolute inset-0 bg-doodles-light" />}
        {p.clouds && (
          <>
            <Cloud className="hidden sm:block top-[8%] start-[18%] w-28 motion-safe:animate-drift" opacity={0.95} />
            <Cloud className="top-[20%] end-[10%] w-20 motion-safe:animate-drift-slow" opacity={0.85} />
            <Cloud className="hidden md:block top-[4%] end-[38%] w-16 motion-safe:animate-drift-slow" opacity={0.7} />
          </>
        )}
        {showObjects && <FloatingEducationObjects set={p.dark ? "night" : variant === "hero" ? "learning" : "light"} />}
        {hills && p.hills && <Hills colors={p.hills} className="h-[18%] min-h-[70px] max-h-[200px]" />}
      </div>
    </div>
  );
}

/* ============================================================== section divider */

export function WaveDivider({ fill, className, flip }: { fill: string; className?: string; flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 1440 90"
      preserveAspectRatio="none"
      className={cn("block w-full h-12 sm:h-20 rtl:-scale-x-100", flip && "rotate-180", className)}
      aria-hidden="true"
    >
      <path d="M0 40 C240 90 480 0 720 36 S1200 80 1440 26 V90 H0Z" fill={fill} />
    </svg>
  );
}

/* ============================================================== mascot + speech */

export function SpeechBubble({
  children,
  tone = "white",
  tail = "start",
  className,
}: {
  children: React.ReactNode;
  tone?: "white" | "lavender" | "mint" | "yellow" | "peach";
  tail?: "start" | "bottom";
  className?: string;
}) {
  const tones = {
    white: "bg-white border-line text-ink",
    lavender: "bg-bg-lavender border-brand-200 text-brand-800",
    mint: "bg-bg-mint border-mint-300 text-mint-800",
    yellow: "bg-bg-yellow border-sun-300 text-sun-800",
    peach: "bg-bg-peach border-peach-300 text-peach-800",
  };
  return (
    <div className={cn("relative rounded-3xl border-2 px-4 py-3 font-bold shadow-soft", tones[tone], className)}>
      {children}
      <span
        aria-hidden="true"
        className={cn(
          "absolute w-4 h-4 rotate-45 border-2 bg-inherit",
          tones[tone],
          tail === "start" ? "top-1/2 -translate-y-1/2 -start-[9px] border-e-0 border-t-0" : "-bottom-[9px] start-8 border-s-0 border-t-0",
        )}
      />
    </div>
  );
}

export function MascotScene({
  mood = "welcome",
  message,
  size = 120,
  tone = "white",
  className,
  vertical,
}: {
  mood?: OwlMood;
  message?: React.ReactNode;
  size?: number;
  tone?: "white" | "lavender" | "mint" | "yellow" | "peach";
  className?: string;
  vertical?: boolean;
}) {
  return (
    <div className={cn("flex items-center gap-3", vertical && "flex-col", className)}>
      <Owl mood={mood} size={size} className="shrink-0 motion-safe:animate-float-slow" />
      {message && (
        <SpeechBubble tone={tone} tail={vertical ? "bottom" : "start"} className={cn(vertical && "order-first")}>
          {message}
        </SpeechBubble>
      )}
    </div>
  );
}

/* ============================================================== WelcomeBanner */

const BANNER_TONES = {
  lavender: { wash: "linear-gradient(120deg,#EEE7FF 0%,#F3EDFF 45%,#FDEBF5 100%)", blob1: "#DCCFFF", blob2: "#FFF5D6", hills: ["#B9AAED", "#C9B8F5", "#DCCFFF"] as [string, string, string] },
  peach: { wash: "linear-gradient(120deg,#FFF0E8 0%,#FFF5D6 60%,#FDEBF5 100%)", blob1: "#FFD9C8", blob2: "#E5F7EF", hills: ["#FFB59D", "#FFD66B", "#FFE9A8"] as [string, string, string] },
  mint: { wash: "linear-gradient(120deg,#E5F7EF 0%,#F1F9E8 55%,#EAF5FF 100%)", blob1: "#C3ECD9", blob2: "#FFF5D6", hills: ["#80D4B2", "#BDE49D", "#C3ECD9"] as [string, string, string] },
  sky: { wash: "linear-gradient(120deg,#EAF5FF 0%,#F3EDFF 70%)", blob1: "#CBE7FB", blob2: "#FFF0E8", hills: ["#7EC8F5", "#B9AAED", "#CBE7FB"] as [string, string, string] },
  violet: { wash: "linear-gradient(120deg,#5A35AE 0%,#6941C6 55%,#7B56D6 100%)", blob1: "#7B56D6", blob2: "#49338C", hills: ["#49338C", "#5A35AE", "#6941C6"] as [string, string, string] },
};

export function WelcomeBanner({
  tone = "lavender",
  eyebrow,
  title,
  subtitle,
  actions,
  side,
  mood = "welcome",
  message,
  className,
  compact,
}: {
  tone?: keyof typeof BANNER_TONES;
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  side?: React.ReactNode;
  mood?: OwlMood;
  message?: React.ReactNode;
  className?: string;
  compact?: boolean;
}) {
  const p = BANNER_TONES[tone];
  const dark = tone === "violet";
  return (
    <section
      className={cn("relative overflow-hidden rounded-[2rem] border shadow-[var(--shadow-soft)]", dark ? "border-brand-700 text-white" : "border-white/70 text-ink", className)}
      style={{ background: p.wash }}
    >
      <div className="decor pointer-events-none absolute inset-0" aria-hidden="true">
        <OrganicBlob color={p.blob1} shape={1} className="-top-[40%] -end-[8%] w-[46%] h-[150%] opacity-80" />
        <OrganicBlob color={p.blob2} shape={2} className="-bottom-[60%] start-[22%] w-[38%] h-[130%] opacity-70" />
        {dark ? <div className="absolute inset-0 bg-doodles-light" /> : <div className="absolute inset-0 bg-doodles opacity-60" />}
        <Hills colors={p.hills} className="h-10 opacity-70" />
        <span className="absolute top-5 end-[38%] w-6 h-6 motion-safe:animate-twinkle">
          <Sparkle />
        </span>
      </div>
      <div className={cn("relative grid gap-5 items-center", compact ? "p-5 sm:p-6" : "p-6 sm:p-8 lg:p-9", side !== null && "md:grid-cols-[1fr_auto]")}>
        <div className="space-y-2.5 min-w-0">
          {eyebrow && <div className={cn("text-xs font-extrabold uppercase tracking-wider", dark ? "text-sun-300" : "text-brand-700")}>{eyebrow}</div>}
          <h1 className={cn("font-extrabold leading-tight", compact ? "text-2xl sm:text-[1.75rem]" : "text-[1.75rem] sm:text-4xl")}>{title}</h1>
          {subtitle && <div className={cn("text-base sm:text-lg max-w-2xl", dark ? "text-white/85" : "text-ink-soft")}>{subtitle}</div>}
          {actions && <div className="flex flex-wrap gap-2.5 pt-2">{actions}</div>}
        </div>
        {side !== null && (
          <div className="flex items-end gap-3 justify-self-center md:justify-self-end">
            {side}
            <div className="relative">
              {message && (
                <SpeechBubble tone={dark ? "yellow" : "white"} tail="bottom" className="absolute -top-14 end-2 text-sm whitespace-nowrap hidden sm:block">
                  {message}
                </SpeechBubble>
              )}
              <Owl mood={mood} size={compact ? 92 : 124} className="motion-safe:animate-float-slow" />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/* ============================================================== HeroScene */

/** Landing illustration: a child reading with a parent, a classmate building fractions, the owl guide and a teacher's board. */
export function HeroScene({ title, className }: { title?: string; className?: string }) {
  return (
    <svg viewBox="0 0 560 480" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <clipPath id="hero-scene-clip">
          <path d="M60 40 C160 -6 420 -10 510 40 C566 72 562 200 558 300 C554 400 548 476 470 476 H90 C20 476 4 400 4 300 C4 190 -6 72 60 40Z" />
        </clipPath>
      </defs>
      <g clipPath="url(#hero-scene-clip)">
      {/* sun + rainbow */}
      <circle cx="430" cy="96" r="54" fill="#FFF5D6" />
      <circle cx="430" cy="96" r="34" fill="#FFD66B" stroke={INK} strokeWidth="3" />
      <g transform="translate(60 60)">
        {["#F5A9D0", "#FFB59D", "#FFD66B", "#80D4B2", "#7EC8F5", "#B9AAED"].map((c, i) => (
          <path key={c} d={`M${i * 10} 170 A${170 - i * 10} ${170 - i * 10} 0 0 1 ${340 - i * 10} 170`} stroke={c} strokeWidth="10" fill="none" opacity="0.9" />
        ))}
      </g>
      {/* clouds */}
      <path d="M70 120h70c9 0 14-6 14-13s-6-13-14-12c-2-10-11-17-21-15-5-8-14-11-22-9-10 3-15 12-14 20-8-2-17 4-19 12-7 1-10 7-10 11s5 6 16 6z" fill="#FFFFFF" stroke={INK} strokeWidth="2.5" />
      <path d="M380 210h56c8 0 12-5 12-11s-5-11-12-10c-2-8-9-14-17-13-4-7-11-9-18-7-8 2-12 10-11 16-7-1-14 3-15 10-6 1-8 5-8 9s4 6 13 6z" fill="#FFFFFF" stroke={INK} strokeWidth="2.5" />
      {/* hills */}
      <path d="M0 330 C120 270 260 280 340 318 S480 350 560 300 V480 H0Z" fill="#BDE49D" stroke={INK} strokeWidth="3" />
      <path d="M0 380 C140 340 300 350 420 372 S520 386 560 370 V480 H0Z" fill="#80D4B2" stroke={INK} strokeWidth="3" />
      {/* tree */}
      <path d="M498 330 q4 -40 -2 -70" stroke="#8A5A2B" strokeWidth="8" fill="none" strokeLinecap="round" />
      <circle cx="496" cy="244" r="34" fill="#5FC39A" stroke={INK} strokeWidth="3" />
      <circle cx="476" cy="226" r="6" fill="#FF9860" />
      <circle cx="514" cy="238" r="6" fill="#FF9860" />
      {/* school board on easel */}
      <g transform="translate(330 200)">
        <path d="M14 120 L34 40 M106 120 L86 40" stroke="#8A5A2B" strokeWidth="6" strokeLinecap="round" />
        <rect x="0" y="0" width="120" height="78" rx="10" fill="#1F5B44" stroke={INK} strokeWidth="3" />
        <text x="30" y="46" fontSize="26" fontWeight="800" fill="#FFFFFF" fontFamily="sans-serif">¾</text>
        <circle cx="86" cy="38" r="20" fill="none" stroke="#FFFFFF" strokeWidth="3" />
        <path d="M86 18 v40 M66 38 h40" stroke="#FFFFFF" strokeWidth="2.5" />
        <path d="M86 18 a20 20 0 1 1 -20 20 H86z" fill="#FFD66B" opacity="0.9" />
      </g>
      {/* picnic blanket */}
      <path d="M70 410 L290 392 L320 448 L60 462 Z" fill="#F3EDFF" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      <path d="M120 406 L116 458 M180 400 L182 455 M240 396 L250 451" stroke="#B9AAED" strokeWidth="4" />
      {/* adult (parent) reading */}
      <Kid x={130} y={318} skin="#E2B48C" hair="#5B3A29" shirt="#6941C6" scale={1.55} hijab />
      {/* child next to parent */}
      <Kid x={196} y={350} skin="#D9A57B" hair="#2E2020" shirt="#FFB59D" scale={1.15} />
      {/* open book on their knees */}
      <g transform="translate(140 400)">
        <path d="M0 6q20-10 40 0v30q-20-10-40 0z" fill="#FFFFFF" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M40 6q20-10 40 0v30q-20-10-40 0z" fill="#FFFFFF" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx="20" cy="18" r="7" fill="#7EC8F5" />
        <path d="M48 14h24M48 22h18" stroke="#6941C6" strokeWidth="3" strokeLinecap="round" />
      </g>
      {/* classmate building with blocks */}
      <Kid x={278} y={366} skin="#C68B5E" hair="#1E1A1A" shirt="#7EC8F5" scale={1.05} />
      <g transform="translate(250 420)">
        <rect x="0" y="0" width="22" height="22" rx="4" fill="#FFD66B" stroke={INK} strokeWidth="2.5" />
        <rect x="24" y="0" width="22" height="22" rx="4" fill="#FFD66B" stroke={INK} strokeWidth="2.5" />
        <rect x="48" y="0" width="22" height="22" rx="4" fill="#FFD66B" stroke={INK} strokeWidth="2.5" />
        <rect x="72" y="0" width="22" height="22" rx="4" fill="#FFFFFF" stroke={INK} strokeWidth="2.5" />
      </g>
      {/* book stack with the owl */}
      <g transform="translate(400 330)">
        <rect x="0" y="66" width="100" height="18" rx="4" fill="#F5A9D0" stroke={INK} strokeWidth="3" />
        <rect x="8" y="48" width="86" height="18" rx="4" fill="#7EC8F5" stroke={INK} strokeWidth="3" />
        <rect x="2" y="30" width="92" height="18" rx="4" fill="#FFD66B" stroke={INK} strokeWidth="3" />
        <path d="M14 39h40M20 57h30M12 75h50" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
      </g>
      <g transform="translate(398 238)">
        <Owl mood="welcome" size={110} />
      </g>
      {/* paper plane + stars */}
      <path d="M200 150 l60 -26 -18 52 -12 -16z" fill="#FFFFFF" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M150 170 q24 -6 44 -14" stroke="#B9AAED" strokeWidth="3" strokeDasharray="4 8" fill="none" strokeLinecap="round" />
      <Star x={40} y={240} s={1.6} />
      <Star x={300} y={70} s={1.3} fill="#80D4B2" />
      <Star x={530} y={170} s={1.1} fill="#F5A9D0" />
      </g>
    </svg>
  );
}

/* ============================================================== GameEnvironment */

export type MissionTheme = "story" | "shapes" | "numbers" | "sounds" | "discovery" | "creativity";

const GAME_SKY: Record<MissionTheme, { sky: string; sea: string; isles: string; accent: string }> = {
  story: { sky: "linear-gradient(180deg,#FFF5D6 0%,#FFFDF7 60%)", sea: "#CBE7FB", isles: "#FFE9A8", accent: "#FFD66B" },
  shapes: { sky: "linear-gradient(180deg,#EEE7FF 0%,#F8F5FF 60%)", sea: "#DCCFFF", isles: "#C9B8F5", accent: "#B9AAED" },
  numbers: { sky: "linear-gradient(180deg,#E5F7EF 0%,#F4FBF7 60%)", sea: "#C3ECD9", isles: "#BDE49D", accent: "#80D4B2" },
  sounds: { sky: "linear-gradient(180deg,#FFF0E8 0%,#FFFDF7 60%)", sea: "#FFD9C8", isles: "#FFC7B2", accent: "#FFB59D" },
  discovery: { sky: "linear-gradient(180deg,#FDEBF5 0%,#FFFDF7 60%)", sea: "#FAD3E8", isles: "#F5C0DD", accent: "#F5A9D0" },
  creativity: { sky: "linear-gradient(180deg,#FFEADC 0%,#FFFDF7 60%)", sea: "#FFD9C8", isles: "#FFB98F", accent: "#FF9860" },
};

/**
 * Full-screen adventure world ("cloud islands"). The educational task sits in a calm card on top;
 * the world only surrounds it. `calm` keeps a single soft colour and removes every moving or decorative layer.
 */
export function GameEnvironment({ theme = "shapes", calm, scene = "sea" }: { theme?: MissionTheme | "map"; calm?: boolean; scene?: "sea" | "sky" }) {
  const t = theme === "map" ? null : GAME_SKY[theme];
  const sky = t?.sky || "linear-gradient(180deg,#DFF1FF 0%,#EAF5FF 45%,#FFFDF7 100%)";
  if (calm) {
    return <div className="scene-layer fixed inset-0 -z-10" style={{ background: theme === "map" ? "#F6FBFF" : "#FFFDF7" }} aria-hidden="true" />;
  }
  return (
    <div className="scene-layer pointer-events-none fixed inset-0 -z-10 overflow-hidden" style={{ background: sky }} aria-hidden="true">
      <div className="decor absolute inset-0">
        {/* sun */}
        <svg viewBox="0 0 100 100" className="absolute top-[7%] end-[7%] w-20 sm:w-28">
          <g stroke="#FFD66B" strokeWidth="5" strokeLinecap="round">
            {Array.from({ length: 8 }).map((_, i) => (
              <line key={i} x1="50" y1="8" x2="50" y2="18" transform={`rotate(${i * 45} 50 50)`} />
            ))}
          </g>
          <circle cx="50" cy="50" r="24" fill="#FFD66B" stroke={INK} strokeWidth="3" />
          <path d="M41 52 q9 8 18 0" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
          <circle cx="42" cy="45" r="2.6" fill={INK} />
          <circle cx="58" cy="45" r="2.6" fill={INK} />
        </svg>
        <Cloud className="top-[12%] start-[6%] w-32 motion-safe:animate-drift" />
        <Cloud className="top-[26%] end-[22%] w-24 motion-safe:animate-drift-slow" opacity={0.9} />
        <Cloud className="hidden md:block top-[40%] start-[14%] w-20 motion-safe:animate-drift-slow" opacity={0.75} />
        <span className="absolute top-[20%] start-[38%] w-6 h-6 motion-safe:animate-twinkle">
          <Sparkle />
        </span>
        <span className="hidden sm:block absolute top-[34%] end-[8%] w-5 h-5 motion-safe:animate-twinkle">
          <Sparkle fill={t?.accent || "#F5A9D0"} />
        </span>
        {scene === "sea" ? (
          <svg viewBox="0 0 1440 260" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 w-full h-[26%] min-h-[110px] rtl:-scale-x-100">
            {/* distant islands */}
            <path d="M80 120 C120 70 200 70 240 120Z" fill={t?.isles || "#BDE49D"} stroke={INK} strokeWidth="3" />
            <path d="M1120 112 C1170 56 1270 56 1320 112Z" fill={t?.isles || "#B9AAED"} stroke={INK} strokeWidth="3" />
            <path d="M1180 70 q3 -26 -4 -44" stroke="#8A5A2B" strokeWidth="5" fill="none" />
            <path d="M1176 28 q-18 -6 -24 6 M1176 28 q18 -8 24 4" stroke="#16794D" strokeWidth="6" fill="none" strokeLinecap="round" />
            {/* sea */}
            <path d="M0 116 C200 96 360 136 560 118 S980 92 1180 116 1440 110 1440 110 V260 H0Z" fill={t?.sea || "#CBE7FB"} />
            <path d="M0 160 C220 140 420 178 640 162 S1060 140 1440 160 V260 H0Z" fill="#7EC8F5" opacity="0.55" />
            <path d="M120 150 q20 -10 40 0 M520 176 q20 -10 40 0 M960 150 q20 -10 40 0 M1300 186 q20 -10 40 0" stroke="#FFFFFF" strokeWidth="5" fill="none" strokeLinecap="round" />
          </svg>
        ) : (
          <Hills colors={[t?.isles || "#BDE49D", t?.accent || "#80D4B2", "#5FC39A"]} className="h-[20%] min-h-[90px]" />
        )}
      </div>
    </div>
  );
}
