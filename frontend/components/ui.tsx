"use client";

import React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  ChevronDown,
  FlaskConical,
  Globe2,
  Info,
  Loader2,
  PenLine,
  RefreshCw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { DEFAULT_DISPLAY, useDisplayPrefs } from "@/lib/a11y";
import { Illustration, type IllustrationName } from "./illustrations";
import { Hills, OrganicBlob } from "./scenery";

export function cn(...inputs: (string | undefined | false | null)[]) {
  return twMerge(clsx(inputs));
}

/* ================================================================== Buttons */

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "child" | "soft" | "sun";

export const Button = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: ButtonVariant;
    size?: "sm" | "md" | "lg" | "xl";
    loading?: boolean;
  }
>(function Button({ className, variant = "primary", size = "md", loading, disabled, children, type = "button", ...props }, ref) {
  const variants: Record<ButtonVariant, string> = {
    primary:
      "bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800 shadow-[0_6px_16px_-8px_rgba(105,65,198,0.8)] hover:-translate-y-px",
    secondary: "bg-mint-100 text-mint-800 hover:bg-mint-200 border border-mint-300/70",
    soft: "bg-brand-50 text-brand-800 hover:bg-brand-100 border border-brand-200",
    sun: "bg-sun-300 text-ink hover:bg-sun-500 shadow-[0_6px_16px_-8px_rgba(201,138,0,0.8)]",
    outline: "bg-white text-ink border border-line-strong hover:border-brand-400 hover:bg-brand-50/50",
    ghost: "bg-transparent text-ink hover:bg-ink/5",
    danger: "bg-danger text-white hover:bg-[#911b12]",
    child:
      "bg-brand-600 text-white hover:bg-brand-700 rounded-2xl min-h-[60px] min-w-[60px] px-8 text-xl font-bold shadow-[0_8px_0_0_#49338c] active:translate-y-1 active:shadow-[0_4px_0_0_#49338c]",
  };
  const sizes = {
    sm: "text-sm px-3 py-1.5 rounded-xl gap-1.5 min-h-[38px] font-semibold",
    md: "text-sm font-semibold px-4 py-2.5 rounded-xl gap-2 min-h-[44px]",
    lg: "text-base font-bold px-6 py-3 rounded-2xl gap-2.5 min-h-[52px]",
    xl: "text-lg font-bold px-8 py-4 rounded-2xl gap-3 min-h-[60px]",
  };
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex items-center justify-center transition-all duration-150 cursor-pointer select-none disabled:opacity-50 disabled:cursor-not-allowed disabled:translate-y-0 disabled:shadow-none whitespace-nowrap",
        sizes[size],
        variants[variant],
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
});

/* ================================================================== Surfaces */

export type SurfaceTone = "white" | "lavender" | "mint" | "sky" | "peach" | "yellow" | "pink" | "pistachio";

export const SURFACE_TONES: Record<SurfaceTone, string> = {
  white: "bg-white border-line",
  lavender: "bg-bg-lavender border-brand-200/80",
  mint: "bg-bg-mint border-mint-200",
  sky: "bg-bg-sky border-sky-200",
  peach: "bg-bg-peach border-peach-200",
  yellow: "bg-bg-yellow border-sun-200",
  pink: "bg-bg-pink border-candy-200",
  pistachio: "bg-pistachio-100 border-pistachio-300/70",
};

export function Card({
  className,
  children,
  as: Tag = "div",
  interactive,
  tone = "white",
  ...rest
}: {
  className?: string;
  children: React.ReactNode;
  as?: "div" | "section" | "article" | "aside";
  interactive?: boolean;
  /** Pastel surface identity: varies dashboard sections instead of repeating identical white cards. */
  tone?: SurfaceTone;
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <Tag
      className={cn(
        "border rounded-[var(--radius-card)] p-5 shadow-[var(--shadow-soft)]",
        SURFACE_TONES[tone],
        interactive && "transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)] hover:border-brand-200",
        className
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}

type Tone = "neutral" | "purple" | "sage" | "warm" | "success" | "error" | "sky" | "peach";

export function Badge({ children, tone = "neutral", className }: { children: React.ReactNode; tone?: Tone; className?: string }) {
  const tones: Record<Tone, string> = {
    neutral: "bg-[#F2F0F7] text-[#3b4257] border-line-strong",
    purple: "bg-brand-50 text-brand-800 border-brand-200",
    sage: "bg-mint-50 text-mint-800 border-mint-200",
    success: "bg-mint-100 text-mint-800 border-mint-300",
    warm: "bg-sun-50 text-sun-800 border-sun-200",
    sky: "bg-sky-50 text-sky-800 border-sky-200",
    peach: "bg-peach-50 text-peach-800 border-peach-200",
    error: "bg-danger-50 text-[#8a1c12] border-[#f5c2bd]",
  };
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}

const HEADER_TONES: Record<string, { wash: string; blob: string; hills: [string, string, string] }> = {
  lavender: { wash: "linear-gradient(115deg,#F3EDFF 0%,#EEE7FF 55%,#FDEBF5 100%)", blob: "#DCCFFF", hills: ["#B9AAED", "#C9B8F5", "#DCCFFF"] },
  yellow: { wash: "linear-gradient(115deg,#FFF5D6 0%,#FFF0E8 100%)", blob: "#FFE9A8", hills: ["#FFD66B", "#FFE29A", "#FFEFC2"] },
  sky: { wash: "linear-gradient(115deg,#EAF5FF 0%,#F3EDFF 100%)", blob: "#CBE7FB", hills: ["#7EC8F5", "#A9D9F8", "#CBE7FB"] },
  peach: { wash: "linear-gradient(115deg,#FFF0E8 0%,#FDEBF5 100%)", blob: "#FFD9C8", hills: ["#FFB59D", "#FFC9B4", "#FFDCCD"] },
  mint: { wash: "linear-gradient(115deg,#E5F7EF 0%,#F1F9E8 100%)", blob: "#C3ECD9", hills: ["#80D4B2", "#A6E1C8", "#C3ECD9"] },
  pink: { wash: "linear-gradient(115deg,#FDEBF5 0%,#F3EDFF 100%)", blob: "#FAD3E8", hills: ["#F5A9D0", "#F8C2DE", "#FAD3E8"] },
};

const ILLUSTRATION_TONE: Partial<Record<IllustrationName, keyof typeof HEADER_TONES>> = {
  books: "yellow",
  bookshelf: "yellow",
  classroom: "sky",
  teacher: "sky",
  print: "sky",
  search: "sky",
  family: "peach",
  connect: "pink",
  messages: "pink",
  envelope: "pink",
  progress: "mint",
  done: "mint",
  upload: "lavender",
};

/** Page header as a small illustrated banner: each section of the product gets its own colour environment. */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  illustration,
  tone,
}: {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  illustration?: IllustrationName;
  tone?: keyof typeof HEADER_TONES;
}) {
  const p = HEADER_TONES[tone || (illustration && ILLUSTRATION_TONE[illustration]) || "lavender"];
  return (
    <div className="relative overflow-hidden rounded-[1.75rem] border border-white/80 shadow-[var(--shadow-soft)]" style={{ background: p.wash }}>
      <div className="decor pointer-events-none absolute inset-0" aria-hidden="true">
        <OrganicBlob color={p.blob} shape={1} className="-top-[70%] -end-[6%] w-[40%] h-[220%] opacity-80" />
        <div className="absolute inset-0 bg-doodles opacity-50" />
        <Hills colors={p.hills} className="h-7 opacity-60" />
      </div>
      <div className="relative flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6 sm:pe-7">
        <div className="flex items-center gap-4 min-w-0">
          {illustration && (
            <div className="decor hidden sm:grid place-items-center shrink-0 w-24 h-24 rounded-[1.6rem] bg-white/70 shadow-soft">
              <Illustration name={illustration} className="w-[5.25rem] h-[5.25rem]" />
            </div>
          )}
          <div className="min-w-0 space-y-1">
            {eyebrow && <div className="text-xs font-extrabold uppercase tracking-wider text-brand-700">{eyebrow}</div>}
            <h1 className="text-2xl sm:text-[1.85rem] font-extrabold tracking-tight text-ink leading-tight">{title}</h1>
            {description && <p className="text-sm sm:text-base text-ink-soft max-w-2xl">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
      </div>
    </div>
  );
}

export function SectionTitle({ children, action, icon }: { children: React.ReactNode; action?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <h2 className="max-w-full text-base sm:text-lg font-extrabold text-ink flex items-center gap-2.5">
        {icon && <span className="grid place-items-center w-8 h-8 rounded-xl bg-white/80 shadow-soft shrink-0 [&>svg]:h-[18px] [&>svg]:w-[18px]">{icon}</span>}
        {children}
      </h2>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  tone = "purple",
  icon,
  hint,
}: {
  label: string;
  value: React.ReactNode;
  tone?: "purple" | "mint" | "sky" | "peach" | "sun" | "pink";
  icon?: React.ReactNode;
  hint?: string;
}) {
  const tones = {
    purple: { box: "bg-bg-lavender border-brand-200 text-brand-800", chip: "bg-brand-600 text-white", ring: "#DCCFFF" },
    mint: { box: "bg-bg-mint border-mint-200 text-mint-800", chip: "bg-mint-600 text-white", ring: "#C3ECD9" },
    sky: { box: "bg-bg-sky border-sky-200 text-sky-800", chip: "bg-sky-600 text-white", ring: "#CBE7FB" },
    peach: { box: "bg-bg-peach border-peach-200 text-peach-800", chip: "bg-peach-600 text-white", ring: "#FFD9C8" },
    sun: { box: "bg-bg-yellow border-sun-200 text-sun-800", chip: "bg-sun-500 text-ink", ring: "#FFE9A8" },
    pink: { box: "bg-bg-pink border-candy-200 text-candy-800", chip: "bg-candy-500 text-white", ring: "#FAD3E8" },
  }[tone];
  return (
    <div className={cn("relative overflow-hidden rounded-[var(--radius-card)] border p-4 sm:p-5 shadow-[var(--shadow-soft)]", tones.box)}>
      <span className="decor pointer-events-none absolute -bottom-8 -end-8 w-24 h-24 rounded-full" style={{ background: tones.ring }} aria-hidden="true" />
      <div className="relative flex items-start justify-between gap-3">
        <p className="text-xs sm:text-sm font-bold text-ink-soft">{label}</p>
        {icon && <span className={cn("w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-soft", tones.chip)}>{icon}</span>}
      </div>
      <p className="relative text-3xl font-extrabold mt-1 tabular-nums">{value}</p>
      {hint && <p className="relative text-xs text-ink-soft mt-1">{hint}</p>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} aria-hidden="true" />;
}

export function PageSkeleton() {
  const { t } = useI18n();
  return (
    <div className="space-y-5" role="status" aria-live="polite">
      <span className="sr-only">{t("common.loading")}</span>
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <div className="grid sm:grid-cols-3 gap-4">
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
        <Skeleton className="h-28" />
      </div>
      <Skeleton className="h-56" />
    </div>
  );
}

/* ================================================================== Form fields */

function FieldError({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <p className="text-sm text-danger flex items-center gap-1.5 font-medium" role="alert">
      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" /> {error}
    </p>
  );
}

const fieldBase =
  "w-full rounded-[var(--radius-control)] border border-line-strong bg-white px-3.5 py-2.5 text-[0.95rem] text-ink placeholder:text-ink-faint transition-colors focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100";

export function Input({
  label,
  error,
  hint,
  className,
  id,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string; hint?: string }) {
  const autoId = React.useId();
  const inputId = id || autoId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-semibold text-ink">
          {label}
        </label>
      )}
      <input
        id={inputId}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={hintId}
        className={cn(fieldBase, error && "border-danger focus:ring-danger-50", className)}
        {...props}
      />
      {hint && (
        <p id={hintId} className="text-xs text-ink-soft">
          {hint}
        </p>
      )}
      <FieldError error={error} />
    </div>
  );
}

export function Textarea({
  label,
  error,
  hint,
  className,
  id,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; error?: string; hint?: string }) {
  const autoId = React.useId();
  const inputId = id || autoId;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-semibold text-ink">
          {label}
        </label>
      )}
      <textarea
        id={inputId}
        aria-invalid={Boolean(error) || undefined}
        className={cn(fieldBase, "min-h-[96px] leading-relaxed", error && "border-danger", className)}
        {...props}
      />
      {hint && <p className="text-xs text-ink-soft">{hint}</p>}
      <FieldError error={error} />
    </div>
  );
}

export function Select({
  label,
  className,
  id,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  const autoId = React.useId();
  const selId = id || autoId;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={selId} className="block text-sm font-semibold text-ink">
          {label}
        </label>
      )}
      <div className="relative">
        <select id={selId} className={cn(fieldBase, "appearance-none pe-10 font-medium cursor-pointer", className)} {...props}>
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-3 h-4 w-4 text-ink-soft" aria-hidden="true" />
      </div>
    </div>
  );
}

/** Large selectable card (onboarding, choices). Uses aria-pressed and a check mark (never colour alone). */
export function ChoiceCard({
  selected,
  onClick,
  children,
  className,
  tone = "brand",
}: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
  tone?: "brand" | "mint" | "sky" | "peach" | "sun";
}) {
  const sel = {
    brand: "border-brand-500 bg-brand-50 ring-4 ring-brand-100",
    mint: "border-mint-500 bg-mint-50 ring-4 ring-mint-100",
    sky: "border-sky-500 bg-sky-50 ring-4 ring-sky-100",
    peach: "border-peach-500 bg-peach-50 ring-4 ring-peach-100",
    sun: "border-sun-500 bg-sun-50 ring-4 ring-sun-100",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "relative text-start rounded-2xl border-2 p-4 transition-all cursor-pointer bg-white hover:border-brand-300 hover:-translate-y-0.5",
        selected ? sel[tone] : "border-line",
        className
      )}
    >
      {selected && (
        <span className="absolute top-2.5 end-2.5 w-6 h-6 rounded-full bg-brand-600 text-white flex items-center justify-center text-xs font-bold" aria-hidden="true">
          ✓
        </span>
      )}
      {children}
    </button>
  );
}

/* ================================================================== Language switch */

export function LanguageSwitch({ className, compact }: { className?: string; compact?: boolean }) {
  const { locale, setLocale, t } = useI18n();
  const opts: { id: "fr" | "ar"; label: string; lang: string }[] = [
    { id: "fr", label: compact ? "FR" : "Français", lang: "fr" },
    { id: "ar", label: "العربية", lang: "ar" },
  ];
  return (
    <div
      className={cn("inline-flex items-center gap-0.5 rounded-xl border border-line bg-white p-1 shadow-[var(--shadow-soft)]", className)}
      role="group"
      aria-label={t("common.language")}
      data-testid="language-switch"
    >
      <Globe2 className="h-4 w-4 text-ink-soft mx-1.5 hidden sm:block" aria-hidden="true" />
      {opts.map((o) => (
        <button
          key={o.id}
          type="button"
          lang={o.lang}
          onClick={() => setLocale(o.id)}
          aria-pressed={locale === o.id}
          className={cn(
            "px-2.5 py-1 text-sm font-bold rounded-lg transition-colors cursor-pointer min-h-[32px]",
            locale === o.id ? "bg-brand-600 text-white" : "text-ink-soft hover:text-ink hover:bg-brand-50"
          )}
          style={o.id === "ar" ? { fontFamily: "var(--font-tajawal), sans-serif" } : { fontFamily: "var(--font-jakarta), sans-serif" }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ================================================================== Labels for structured data */

const STATUS_TONE: Record<string, Tone> = {
  published: "success",
  approved: "success",
  ready: "sky",
  verified: "sky",
  in_review: "warm",
  requires_review: "warm",
  generating: "purple",
  pending: "neutral",
  draft: "neutral",
  extracted: "purple",
  failed: "error",
  active: "sky",
  used: "success",
  revoked: "neutral",
  proposed: "warm",
  accepted: "success",
  rejected: "neutral",
};

export function StatusBadge({ status }: { status?: string | null }) {
  const { t, has } = useI18n();
  if (!status) return null;
  const key = `common.status.${status}`;
  return <Badge tone={STATUS_TONE[status] || "neutral"}>{has(key) ? t(key) : status}</Badge>;
}

export function useLabels() {
  const { t, has } = useI18n();
  const pick = (ns: string, id?: string | null) => {
    if (!id) return "";
    const k = `common.${ns}.${id}`;
    return has(k) ? t(k) : id.replace(/_/g, " ");
  };
  return {
    rep: (id?: string | null) => pick("rep", id),
    acc: (id?: string | null) => pick("acc", id),
    assist: (id?: string | null) => pick("assist", id),
    action: (id?: string | null) => pick("action", id),
    concept: (id?: string | null) => pick("concept", id),
    grade: (g?: string | null) => {
      if (!g) return "";
      const k = `common.grade.${g.replace(/\s+/g, "_").replace(/[^\p{L}\p{N}_]/gu, "")}`;
      return has(k) ? t(k) : g;
    },
    subject: (s?: string | null) => {
      if (!s) return "";
      const k = `common.subject.${s.replace(/\s+/g, "_").replace(/[^\p{L}\p{N}_]/gu, "")}`;
      return has(k) ? t(k) : s;
    },
  };
}

export function RepresentationBadge({ rep }: { rep?: string | null }) {
  const { rep: label } = useLabels();
  if (!rep) return null;
  return <Badge tone="sky">{label(rep)}</Badge>;
}

export function AccommodationChips({ items, empty }: { items?: string[] | null; empty?: string }) {
  const { acc } = useLabels();
  if (!items || items.length === 0) return empty ? <span className="text-sm text-ink-soft">{empty}</span> : null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((a) => (
        <Badge key={a} tone="sage">
          {acc(a)}
        </Badge>
      ))}
    </div>
  );
}

export function ProvenanceBadge({ provenance }: { provenance?: string | null }) {
  const { t } = useI18n();
  if (!provenance) return null;
  if (provenance === "demo_fixture") {
    return (
      <Badge tone="warm">
        <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
        {t("common.provenance.demo")}
      </Badge>
    );
  }
  if (provenance === "teacher_edit") {
    return (
      <Badge tone="sage">
        <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
        {t("common.provenance.teacher")}
      </Badge>
    );
  }
  return (
    <Badge tone="purple">
      <Bot className="h-3.5 w-3.5" aria-hidden="true" />
      {t("common.provenance.live")}
    </Badge>
  );
}

/** Marks text produced by AI so it is never confused with human-written messages. */
export function AiLabel() {
  const { t } = useI18n();
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-brand-700 bg-brand-50 border border-brand-200 rounded-md px-1.5 py-0.5">
      <Bot className="h-3 w-3" aria-hidden="true" /> {t("common.aiGenerated")}
    </span>
  );
}

/**
 * Renders user/AI text with bidi isolation: mathematical expressions (3/4 × 12 = 9),
 * codes and e-mails stay left-to-right inside Arabic sentences.
 */
const MATH_RE = /(\d+(?:[.,]\d+)?(?:\s*[/÷×xX*+\-=:]\s*\d+(?:[.,]\d+)?)+|\d+\s*%|[A-Z0-9]{3,5}-[A-Z0-9]{3,5}|[\w.+-]+@[\w-]+\.[\w.]+)/g;

export function MathText({ text, className, as: Tag = "span" }: { text?: string | null; className?: string; as?: "span" | "p" | "div" }) {
  if (!text) return null;
  const parts = String(text).split(MATH_RE);
  return (
    <Tag className={className} dir="auto">
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <bdi key={i} dir="ltr" className="ltr-isolate font-semibold">
            {p}
          </bdi>
        ) : (
          <React.Fragment key={i}>{p}</React.Fragment>
        )
      )}
    </Tag>
  );
}

/** Content whose language may differ from the interface (AI content, teacher documents, messages). */
export function ForeignText({ text, lang, className }: { text?: string | null; lang?: string | null; className?: string }) {
  if (!text) return null;
  const l = lang === "ar" || lang === "fr" ? lang : undefined;
  return (
    <span lang={l} dir={l ? (l === "ar" ? "rtl" : "ltr") : "auto"} className={cn("[unicode-bidi:isolate]", className)}>
      <MathText text={text} />
    </span>
  );
}

/* ================================================================== Banners & states */

export function DemoModeBanner({ mode, storage }: { mode?: string; storage?: string }) {
  const { t } = useI18n();
  if (mode !== "demo" && storage !== "local_dev_memory") return null;
  return (
    <div className="no-print bg-sun-50 border-b border-sun-200 px-4 py-1.5 text-xs text-sun-800 flex items-center justify-center gap-2 text-center">
      <FlaskConical className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>
        {t("common.demoBanner")}
        {storage === "local_dev_memory" ? ` · ${t("common.demoStorage")}` : ""}
      </span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  illustration = "notebook",
  className,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  illustration?: IllustrationName;
  className?: string;
}) {
  return (
    <div className={cn("relative overflow-hidden rounded-[1.75rem] border-2 border-dashed border-brand-200 bg-bg-lavender/70 p-8 sm:p-10 text-center", className)}>
      <div className="decor pointer-events-none absolute inset-0 bg-doodles opacity-60" aria-hidden="true" />
      <div className="relative flex justify-center mb-3">
        <span className="grid place-items-center w-40 h-40 rounded-full bg-white/80 shadow-soft">
          <Illustration name={illustration} className="w-36 h-36" />
        </span>
      </div>
      <h3 className="relative text-lg font-extrabold text-ink">{title}</h3>
      <p className="relative text-sm text-ink-soft max-w-md mx-auto mt-1.5">{description}</p>
      {action && <div className="relative pt-5 flex justify-center flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ title, description, onRetry }: { title?: string; description?: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="rounded-[var(--radius-card)] border border-[#f5c2bd] bg-danger-50 p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4">
      <span className="w-11 h-11 rounded-2xl bg-white border border-[#f5c2bd] flex items-center justify-center shrink-0">
        <AlertTriangle className="h-5 w-5 text-danger" aria-hidden="true" />
      </span>
      <div className="flex-1 space-y-0.5">
        <p className="font-bold text-ink">{title || t("errors.loadFailedTitle")}</p>
        <p className="text-sm text-ink-soft">{description || t("errors.loadFailedBody")}</p>
      </div>
      {onRetry && (
        <Button variant="outline" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> {t("common.retry")}
        </Button>
      )}
    </div>
  );
}

export function InfoNote({ children, tone = "sky", icon }: { children: React.ReactNode; tone?: "sky" | "mint" | "sun" | "brand" | "peach"; icon?: React.ReactNode }) {
  const tones = {
    sky: "bg-sky-50 border-sky-200 text-sky-800",
    mint: "bg-mint-50 border-mint-200 text-mint-800",
    sun: "bg-sun-50 border-sun-200 text-sun-800",
    brand: "bg-brand-50 border-brand-200 text-brand-800",
    peach: "bg-peach-50 border-peach-200 text-peach-800",
  };
  return (
    <div className={cn("rounded-2xl border p-3.5 text-sm flex items-start gap-2.5", tones[tone])}>
      <span className="shrink-0 mt-0.5">{icon || <Info className="h-4 w-4" aria-hidden="true" />}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/* ================================================================== Dialog */

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "md" | "lg" | "xl";
}) {
  const { t, dir } = useI18n();
  const widths = { md: "max-w-md", lg: "max-w-2xl", xl: "max-w-5xl" };
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px] data-[state=open]:animate-[rise_.2s_ease-out]" />
        <Dialog.Content
          dir={dir}
          className={cn(
            "fixed z-50 top-1/2 start-1/2 -translate-y-1/2 w-[calc(100vw-1.5rem)] bg-white rounded-3xl border border-line shadow-2xl flex flex-col max-h-[90vh]",
            dir === "rtl" ? "translate-x-1/2" : "-translate-x-1/2",
            widths[size]
          )}
        >
          <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-3 border-b border-line">
            <div className="space-y-0.5">
              <Dialog.Title className="text-lg font-bold text-ink">{title}</Dialog.Title>
              {description ? (
                <Dialog.Description className="text-sm text-ink-soft">{description}</Dialog.Description>
              ) : (
                <Dialog.Description className="sr-only">{title}</Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <button type="button" aria-label={t("common.close")} className="p-2 rounded-xl hover:bg-brand-50 cursor-pointer text-ink-soft">
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>
          <div className="px-6 py-5 overflow-y-auto flex-1 min-h-0">{children}</div>
          {footer && <div className="px-6 py-4 border-t border-line flex flex-wrap justify-end gap-2">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/* ================================================================== Tabs (segmented) */

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { id: T; label: React.ReactNode }[];
  label: string;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className={cn("inline-flex flex-wrap gap-1 rounded-2xl bg-brand-50 p-1 border border-brand-100", className)}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            "px-3.5 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer min-h-[40px]",
            value === o.id ? "bg-white text-brand-800 shadow-[var(--shadow-soft)]" : "text-ink-soft hover:text-ink"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ================================================================== Child accessibility prefs */

export interface A11yPrefs {
  text_scale: number;
  comfortable_spacing: boolean;
  audio_enabled: boolean;
  show_transcript: boolean;
  reduced_motion: boolean;
  quiet_mode: boolean;
  high_contrast: boolean;
  show_guide: boolean;
}

export const DEFAULT_A11Y: A11yPrefs = {
  text_scale: 1.0,
  comfortable_spacing: false,
  audio_enabled: true,
  show_transcript: true,
  reduced_motion: false,
  quiet_mode: false,
  high_contrast: false,
  show_guide: true,
};

function ToggleRow({ checked, onChange, label, description }: { checked: boolean; onChange: () => void; label: string; description?: string }) {
  const id = React.useId();
  return (
    <label htmlFor={id} className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-line hover:bg-brand-50/40 cursor-pointer">
      <span>
        <span className="block text-sm font-semibold text-ink">{label}</span>
        {description && <span className="block text-xs text-ink-soft">{description}</span>}
      </span>
      <span className="relative inline-flex shrink-0">
        <input id={id} type="checkbox" role="switch" checked={checked} onChange={onChange} className="peer sr-only" />
        <span className="w-11 h-6 rounded-full bg-line-strong peer-checked:bg-brand-600 transition-colors peer-focus-visible:ring-4 peer-focus-visible:ring-brand-200" />
        <span className="absolute top-0.5 start-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5 rtl:peer-checked:-translate-x-5" />
      </span>
    </label>
  );
}

export function AccessibilityPanel({
  prefs,
  onChange,
  open,
  onClose,
}: {
  prefs: A11yPrefs;
  onChange: (next: A11yPrefs) => void;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const toggle = (k: keyof A11yPrefs) => onChange({ ...prefs, [k]: !prefs[k] });
  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t("a11y.childTitle")}
      description={t("a11y.childDescription")}
      footer={<Button onClick={onClose}>{t("a11y.saveClose")}</Button>}
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <div className="flex justify-between text-sm font-semibold">
            <label htmlFor="text-scale-range">{t("a11y.textSize")}</label>
            <span className="ltr-isolate">{Math.round(prefs.text_scale * 100)}%</span>
          </div>
          <input
            id="text-scale-range"
            type="range"
            min={0.9}
            max={1.5}
            step={0.1}
            value={prefs.text_scale}
            onChange={(e) => onChange({ ...prefs, text_scale: parseFloat(e.target.value) })}
            className="w-full accent-brand-600"
          />
        </div>
        <div className="space-y-2">
          <ToggleRow checked={prefs.quiet_mode} onChange={() => toggle("quiet_mode")} label={t("a11y.calmMode")} description={t("a11y.calmModeHint")} />
          <ToggleRow checked={prefs.comfortable_spacing} onChange={() => toggle("comfortable_spacing")} label={t("a11y.spacing")} />
          <ToggleRow checked={prefs.high_contrast} onChange={() => toggle("high_contrast")} label={t("a11y.highContrast")} />
          <ToggleRow checked={prefs.reduced_motion} onChange={() => toggle("reduced_motion")} label={t("a11y.reducedMotion")} />
          <ToggleRow checked={prefs.audio_enabled} onChange={() => toggle("audio_enabled")} label={t("a11y.audio")} />
          <ToggleRow checked={prefs.show_transcript} onChange={() => toggle("show_transcript")} label={t("a11y.transcript")} />
          <ToggleRow checked={prefs.show_guide} onChange={() => toggle("show_guide")} label={t("a11y.showGuide")} />
        </div>
      </div>
    </Modal>
  );
}

/** Adult display settings (applies to parent and teacher workspaces). */
export function DisplaySettingsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const { prefs, setPrefs } = useDisplayPrefs();
  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={t("a11y.adultTitle")}
      description={t("a11y.adultDescription")}
      footer={
        <>
          <Button variant="ghost" onClick={() => setPrefs(DEFAULT_DISPLAY)}>
            {t("a11y.reset")}
          </Button>
          <Button onClick={onClose}>{t("a11y.saveClose")}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-2">
          <span className="block text-sm font-semibold">{t("a11y.textSize")}</span>
          <Segmented
            label={t("a11y.textSize")}
            value={String(prefs.textScale)}
            onChange={(v) => setPrefs({ ...prefs, textScale: Number(v) })}
            options={[
              { id: "1", label: "100%" },
              { id: "1.125", label: "112%" },
              { id: "1.25", label: "125%" },
              { id: "1.375", label: "137%" },
            ]}
          />
        </div>
        <ToggleRow checked={prefs.highContrast} onChange={() => setPrefs({ ...prefs, highContrast: !prefs.highContrast })} label={t("a11y.highContrast")} />
        <ToggleRow
          checked={prefs.comfortableSpacing}
          onChange={() => setPrefs({ ...prefs, comfortableSpacing: !prefs.comfortableSpacing })}
          label={t("a11y.spacing")}
        />
        <ToggleRow checked={prefs.reducedMotion} onChange={() => setPrefs({ ...prefs, reducedMotion: !prefs.reducedMotion })} label={t("a11y.reducedMotion")} />
        <ToggleRow checked={prefs.calm} onChange={() => setPrefs({ ...prefs, calm: !prefs.calm })} label={t("a11y.reduceDistractions")} description={t("a11y.reduceDistractionsHint")} />
      </div>
    </Modal>
  );
}

export function A11yButton({ onClick, className }: { onClick: () => void; className?: string }) {
  const { t } = useI18n();
  return (
    <Button variant="outline" size="sm" onClick={onClick} className={className} aria-label={t("a11y.open")}>
      <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
      <span className="hidden sm:inline">{t("a11y.short")}</span>
    </Button>
  );
}
