"use client";

/**
 * Centralized internationalization for the platform (French / Arabic).
 *
 * - Dictionaries live in `locales/<lang>/<namespace>.json` and are bundled statically.
 * - The active locale is stored in the `edu_locale` cookie so the SERVER renders the
 *   correct `<html lang dir>` on first paint (no flash of French, no hydration mismatch).
 * - A missing key is NEVER silently replaced by French: in development it is logged and
 *   rendered as `⟦key⟧` so it is visible; `npm run i18n:check` fails on missing keys.
 */

import { useRouter } from "next/navigation";
import React, { createContext, useCallback, useContext, useMemo, useState } from "react";
import { lookup, translate, type Locale } from "./i18n-core";

export type { Locale };
export { translate };
type Params = Record<string, string | number | null | undefined>;
export const LOCALES: Locale[] = ["fr", "ar"];
export const LOCALE_COOKIE = "edu_locale";

interface I18nCtx {
  locale: Locale;
  dir: "ltr" | "rtl";
  setLocale: (l: Locale) => void;
  t: (key: string, params?: Params) => string;
  has: (key: string) => boolean;
  formatDate: (value: string | number | Date | null | undefined, opts?: Intl.DateTimeFormatOptions) => string;
  formatNumber: (value: number) => string;
}

function persistLocale(l: Locale) {
  if (typeof document === "undefined") return;
  document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  try {
    localStorage.setItem(LOCALE_COOKIE, l);
  } catch {
    /* storage unavailable */
  }
  document.documentElement.lang = l;
  document.documentElement.dir = l === "ar" ? "rtl" : "ltr";
}

export function currentLocale(): Locale {
  if (typeof document === "undefined") return "fr";
  return document.documentElement.lang === "ar" ? "ar" : "fr";
}

const Ctx = createContext<I18nCtx | null>(null);

export function I18nProvider({ children, initialLocale }: { children: React.ReactNode; initialLocale: Locale }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  const router = useRouter();

  const setLocale = useCallback((l: Locale) => {
    persistLocale(l);
    setLocaleState(l);
    // Server-rendered parts (e.g. server components) read the cookie: re-render them.
    router.refresh();
    // Keep the authenticated preference in sync (best effort, never blocks the switch).
    try {
      const token = localStorage.getItem("edu_access_token");
      const base = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
      if (token) {
        fetch(`${base}/api/me`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, "Accept-Language": l },
          body: JSON.stringify({ locale: l }),
        }).catch(() => undefined);
      }
    } catch {
      /* ignore */
    }
  }, [router]);

  const value = useMemo<I18nCtx>(() => {
    const intlLocale = locale === "ar" ? "ar-TN-u-nu-latn" : "fr-FR";
    return {
      locale,
      dir: locale === "ar" ? "rtl" : "ltr",
      setLocale,
      t: (key, params) => translate(locale, key, params),
      has: (key) => lookup(locale, key) !== undefined,
      formatDate: (v, opts) => {
        if (v === null || v === undefined || v === "") return "";
        const d = v instanceof Date ? v : new Date(v);
        if (Number.isNaN(d.getTime())) return String(v);
        return new Intl.DateTimeFormat(intlLocale, opts ?? { day: "numeric", month: "long", year: "numeric" }).format(d);
      },
      formatNumber: (n) => new Intl.NumberFormat(intlLocale).format(n),
    };
  }, [locale, setLocale]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useI18n must be used inside <I18nProvider>");
  return ctx;
}

/** Translates API error codes (never shows raw French backend messages to Arabic users). */
export function useErrorText() {
  const { t, has } = useI18n();
  return useCallback(
    (err: unknown, fallbackKey = "errors.generic") => {
      const e = err as { code?: string; status?: number } | null;
      const code = e?.code ? String(e.code).toLowerCase() : "";
      if (code && has(`errors.${code}`)) return t(`errors.${code}`);
      if (e?.status === 0 && has("errors.offline")) return t("errors.offline");
      if (e?.status === 401) return t("errors.session_expired");
      if (e?.status === 403) return t("errors.forbidden");
      if (e?.status === 404) return t("errors.not_found");
      return t(fallbackKey);
    },
    [t, has]
  );
}
