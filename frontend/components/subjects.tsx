/**
 * Colour identity of educational subjects. Colour is never the only signal: every use pairs it with
 * an icon and the subject's text label. Subject colours describe content, never children.
 */
import React from "react";
import { BookOpen, Calculator, Ear, FlaskConical, Languages, Palette, PenLine } from "lucide-react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

const cn = (...i: (string | undefined | false | null)[]) => twMerge(clsx(i));

export type SubjectKey = "math" | "reading" | "arabic" | "french" | "science" | "creativity" | "listening";

export interface SubjectTheme {
  key: SubjectKey;
  icon: React.ComponentType<{ className?: string }>;
  /** pastel surface + readable ink */
  soft: string;
  /** strong chip (icon background) */
  chip: string;
  /** two cover colours for illustrated book covers / banners */
  cover: [string, string];
  stripe: string;
}

export const SUBJECTS: Record<SubjectKey, SubjectTheme> = {
  math: { key: "math", icon: Calculator, soft: "bg-bg-sky border-sky-200 text-sky-800", chip: "bg-sky-600 text-white", cover: ["#7EC8F5", "#6941C6"], stripe: "#7EC8F5" },
  reading: { key: "reading", icon: BookOpen, soft: "bg-bg-peach border-peach-200 text-peach-800", chip: "bg-peach-600 text-white", cover: ["#FFB59D", "#FFD66B"], stripe: "#FFB59D" },
  arabic: { key: "arabic", icon: PenLine, soft: "bg-bg-mint border-mint-200 text-teal-800", chip: "bg-teal-600 text-white", cover: ["#80D4B2", "#1F8F82"], stripe: "#80D4B2" },
  french: { key: "french", icon: Languages, soft: "bg-bg-lavender border-brand-200 text-brand-800", chip: "bg-candy-500 text-white", cover: ["#B9AAED", "#F5A9D0"], stripe: "#B9AAED" },
  science: { key: "science", icon: FlaskConical, soft: "bg-pistachio-100 border-pistachio-300 text-pistachio-800", chip: "bg-pistachio-600 text-white", cover: ["#80D4B2", "#BDE49D"], stripe: "#BDE49D" },
  creativity: { key: "creativity", icon: Palette, soft: "bg-bg-pink border-candy-200 text-candy-800", chip: "bg-tangerine-600 text-white", cover: ["#F5A9D0", "#FF9860"], stripe: "#F5A9D0" },
  listening: { key: "listening", icon: Ear, soft: "bg-bg-peach border-peach-200 text-brand-800", chip: "bg-brand-600 text-white", cover: ["#FFB59D", "#6941C6"], stripe: "#FFB59D" },
};

/** Maps free-text subjects coming from the database ("Mathématiques", "math", "العربية"...) to a theme. */
export function subjectTheme(subject?: string | null): SubjectTheme {
  const s = (subject || "").toLowerCase();
  if (/math|رياض|calcul/.test(s)) return SUBJECTS.math;
  if (/arab|عرب/.test(s)) return SUBJECTS.arabic;
  if (/fran|فرنس/.test(s)) return SUBJECTS.french;
  if (/scien|علوم|éveil/.test(s)) return SUBJECTS.science;
  if (/lect|read|قراء/.test(s)) return SUBJECTS.reading;
  if (/art|créa|crea|رسم|إبداع/.test(s)) return SUBJECTS.creativity;
  if (/écoute|audio|listen|استماع/.test(s)) return SUBJECTS.listening;
  return SUBJECTS.math;
}

export function SubjectIcon({ subject, size = "md", className }: { subject?: string | null; size?: "sm" | "md" | "lg"; className?: string }) {
  const th = subjectTheme(subject);
  const Icon = th.icon;
  const dims = { sm: "w-8 h-8 rounded-xl [&>svg]:h-4 [&>svg]:w-4", md: "w-11 h-11 rounded-2xl [&>svg]:h-5 [&>svg]:w-5", lg: "w-14 h-14 rounded-2xl [&>svg]:h-7 [&>svg]:w-7" }[size];
  return (
    <span className={cn("grid place-items-center shrink-0 shadow-soft", th.chip, dims, className)} aria-hidden="true">
      <Icon />
    </span>
  );
}

/** Illustrated book cover (pure SVG) used on the library bookshelf and homework headers. */
export function BookCover({ subject, label, className }: { subject?: string | null; label?: string; className?: string }) {
  const th = subjectTheme(subject);
  const [a, b] = th.cover;
  const Icon = th.icon;
  return (
    <div className={cn("relative overflow-hidden rounded-e-2xl rounded-s-md border-2 border-ink/80 shadow-lift", className)} style={{ background: `linear-gradient(150deg, ${a} 0%, ${a} 55%, ${b} 100%)` }} aria-hidden="true">
      <span className="absolute inset-y-0 start-0 w-3 bg-ink/15" />
      <svg viewBox="0 0 100 130" className="absolute inset-0 w-full h-full" preserveAspectRatio="none">
        <circle cx="82" cy="18" r="22" fill="#FFFFFF" opacity="0.25" />
        <path d="M0 104 C30 90 60 118 100 98 V130 H0Z" fill="#FFFFFF" opacity="0.3" />
        <path d="M14 22 l2.4 5 5.6 .8 -4 3.9 1 5.5 -5 -2.6 -5 2.6 1 -5.5 -4 -3.9 5.6 -.8z" fill="#FFD66B" stroke="#243047" strokeWidth="1.2" />
      </svg>
      <span className="absolute top-1/2 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 -translate-y-1/2 grid place-items-center w-12 h-12 rounded-2xl bg-white/90 text-ink shadow-soft">
        <Icon className="h-6 w-6" />
      </span>
      {label && <span className="absolute bottom-2 inset-x-2 text-center text-[11px] font-extrabold text-ink bg-white/85 rounded-lg px-1 py-0.5 truncate">{label}</span>}
    </div>
  );
}
